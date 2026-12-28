//! 查阅模式独立按键编辑子窗（`keybinding-popover`）。
//!
//! 设计要点（规避 Windows WebView2 同步建窗死锁与闪烁）：
//! 1. `open_keybinding_popover` 必须是 `async fn`：在 Tokio 工作线程而非主 UI 线程调用
//!    `WebviewWindowBuilder::build()`，彻底避免 WebView2 COM STA 死锁白屏。
//! 2. 首次创建默认 `visible(false)`，待前端 `PopoverRoot` 渲染就绪并回调 `popover_ready`
//!    后再定位并 `show() + set_focus()`，消除首开白屏闪烁。
//! 3. 关闭时仅 `hide()` 保持热态（同一次查阅会话内再次点按键 <10ms 秒开）；退出查阅模式时
//!    调用 `destroy()` 彻底释放子窗内存。
//! 4. 不挂 `Focused(false)` 激进自毁（防止中文输入法候选框或下拉菜单触发误关）。

use serde::{Deserialize, Serialize};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, WebviewUrl, WebviewWindowBuilder,
};

pub const POPOVER_LABEL: &str = "keybinding-popover";
const POPOVER_WIDTH: f64 = 264.0;
const POPOVER_HEIGHT: f64 = 178.0;
const POPOVER_MIN_HEIGHT: f64 = 148.0;
const POPOVER_MAX_HEIGHT: f64 = 440.0;
const SCREEN_MARGIN: f64 = 8.0;
const ANCHOR_GAP: f64 = 6.0;

/// Windows 平台：将查阅主窗设为编辑子窗的 Win32 Owner（`GWLP_HWNDPARENT`）并置顶，
/// 由 Windows 窗口管理器保证编辑子窗在 Z-order 上永远严格高于查阅主窗、绝不被遮挡。
#[cfg(target_os = "windows")]
fn ensure_above_main(app: &AppHandle, pop: &tauri::WebviewWindow) {
    type HWND = *mut core::ffi::c_void;
    const GWLP_HWNDPARENT: i32 = -8;
    const HWND_TOPMOST: HWND = (-1isize) as HWND;
    const SWP_NOSIZE: u32 = 0x0001;
    const SWP_NOMOVE: u32 = 0x0002;
    const SWP_NOACTIVATE: u32 = 0x0010;

    #[link(name = "user32")]
    extern "system" {
        fn SetWindowLongPtrW(hwnd: HWND, index: i32, new_long: isize) -> isize;
        fn SetWindowPos(
            hwnd: HWND,
            hwnd_insert_after: HWND,
            x: i32,
            y: i32,
            cx: i32,
            cy: i32,
            flags: u32,
        ) -> i32;
    }

    let Ok(pop_hwnd) = pop.hwnd() else {
        return;
    };
    if let Some(main_win) = app.get_webview_window("main") {
        if let Ok(main_hwnd) = main_win.hwnd() {
            unsafe {
                SetWindowLongPtrW(pop_hwnd.0 as HWND, GWLP_HWNDPARENT, main_hwnd.0 as isize);
            }
        }
    }
    unsafe {
        SetWindowPos(
            pop_hwnd.0 as HWND,
            HWND_TOPMOST,
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
        );
    }
}

#[cfg(not(target_os = "windows"))]
fn ensure_above_main(_app: &AppHandle, _pop: &tauri::WebviewWindow) {}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PopoverAnchor {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Debug, Default)]
struct PopoverState {
    payload: Option<serde_json::Value>,
    target_pos: Option<(f64, f64)>,
    last_open_at: Option<Instant>,
}

fn state_slot() -> &'static Mutex<PopoverState> {
    static SLOT: OnceLock<Mutex<PopoverState>> = OnceLock::new();
    SLOT.get_or_init(|| Mutex::new(PopoverState::default()))
}

fn compute_target_position(app: &AppHandle, anchor: &PopoverAnchor) -> (f64, f64) {
    let Some(main_win) = app.get_webview_window("main") else {
        return (120.0, 120.0);
    };
    let scale = main_win.scale_factor().unwrap_or(1.0).max(0.5);
    let (win_x, win_y) = main_win
        .outer_position()
        .map(|p| (f64::from(p.x) / scale, f64::from(p.y) / scale))
        .unwrap_or((100.0, 100.0));

    let key_left = win_x + anchor.x;
    let key_top = win_y + anchor.y;
    let key_bottom = key_top + anchor.height;
    let key_center_x = key_left + anchor.width / 2.0;

    let (mon_left, mon_top, mon_right, mon_bottom) = main_win
        .current_monitor()
        .ok()
        .flatten()
        .map(|m| {
            let area = m.work_area();
            let left = f64::from(area.position.x) / scale;
            let top = f64::from(area.position.y) / scale;
            let width = f64::from(area.size.width) / scale;
            let height = f64::from(area.size.height) / scale;
            (left, top, left + width, top + height)
        })
        .unwrap_or((0.0, 0.0, 1920.0, 1040.0));

    let desired_x = key_center_x - POPOVER_WIDTH / 2.0;
    let min_x = mon_left + SCREEN_MARGIN;
    let max_x = (mon_right - POPOVER_WIDTH - SCREEN_MARGIN).max(min_x);
    let x = desired_x.clamp(min_x, max_x);

    // 优先放在键帽下方；下方空间不足时翻到键帽上方
    let below_y = key_bottom + ANCHOR_GAP;
    let desired_y = if below_y + POPOVER_HEIGHT <= mon_bottom - SCREEN_MARGIN {
        below_y
    } else {
        key_top - POPOVER_HEIGHT - ANCHOR_GAP
    };
    let min_y = mon_top + SCREEN_MARGIN;
    let max_y = (mon_bottom - POPOVER_HEIGHT - SCREEN_MARGIN).max(min_y);
    let y = desired_y.clamp(min_y, max_y);

    (x.round(), y.round())
}

#[tauri::command]
pub async fn open_keybinding_popover(
    app: AppHandle,
    payload: serde_json::Value,
    anchor: PopoverAnchor,
) -> Result<(), String> {
    let (target_x, target_y) = compute_target_position(&app, &anchor);

    if let Ok(mut guard) = state_slot().lock() {
        guard.payload = Some(payload.clone());
        guard.target_pos = Some((target_x, target_y));
        guard.last_open_at = Some(Instant::now());
    }

    if let Some(win) = app.get_webview_window(POPOVER_LABEL) {
        let _ = win.set_position(LogicalPosition::new(target_x, target_y));
        let _ = win.emit("popover://update", payload);
        ensure_above_main(&app, &win);
        let _ = win.show();
        let _ = win.set_focus();
        return Ok(());
    }

    let is_dark = payload
        .get("themeVariant")
        .and_then(|v| v.as_str())
        .is_some_and(|v| v == "dark");
    let bg_color = if is_dark {
        tauri::window::Color(0x23, 0x21, 0x1E, 0xFF)
    } else {
        tauri::window::Color(0xF5, 0xF3, 0xEB, 0xFF)
    };

    #[cfg(debug_assertions)]
    eprintln!(
        "[mkn-popover] create window at ({target_x}, {target_y}), dark={is_dark}"
    );

    // 复用主窗的 WindowConfig 以保证 WebView2 Environment 选项（additionalBrowserArgs /
    // browserExtensionsEnabled / generalAutofillEnabled）完全一致，避免 Windows WebView2
    // 因同一 userDataFolder 下选项不一致返回 ERROR_INVALID_STATE (0x8007139F)
    let builder = if let Some(main_cfg) = app.config().app.windows.first() {
        let mut cfg = main_cfg.clone();
        cfg.label = POPOVER_LABEL.to_string();
        cfg.url = WebviewUrl::App("index.html?window=keybinding-popover".into());
        cfg.title = "编辑快捷键".to_string();
        cfg.width = POPOVER_WIDTH;
        cfg.height = POPOVER_HEIGHT;
        cfg.min_width = None;
        cfg.min_height = None;
        cfg.x = Some(target_x);
        cfg.y = Some(target_y);
        cfg.decorations = false;
        cfg.transparent = false;
        cfg.resizable = false;
        cfg.always_on_top = true;
        cfg.skip_taskbar = true;
        cfg.shadow = true;
        cfg.visible = false;
        cfg.background_color = Some(bg_color);
        WebviewWindowBuilder::from_config(&app, &cfg)
            .map_err(|e| format!("初始化快捷键编辑子窗配置失败：{e}"))?
    } else {
        WebviewWindowBuilder::new(
            &app,
            POPOVER_LABEL,
            WebviewUrl::App("index.html?window=keybinding-popover".into()),
        )
        .title("编辑快捷键")
        .inner_size(POPOVER_WIDTH, POPOVER_HEIGHT)
        .position(target_x, target_y)
        .background_color(bg_color)
        .decorations(false)
        .resizable(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .shadow(true)
        .visible(false)
    };

    let win = builder.build().map_err(|e| {
        eprintln!("[mkn-popover] build() failed: {e}");
        format!("无法创建快捷键编辑子窗：{e}")
    })?;
    ensure_above_main(&app, &win);

    // 兜底：若前端未能在 500ms 内触发 popover_ready，直接 show 避免永远隐身
    let app_fallback = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(500));
        if let Some(w) = app_fallback.get_webview_window(POPOVER_LABEL) {
            if !w.is_visible().unwrap_or(true) {
                #[cfg(debug_assertions)]
                eprintln!("[mkn-popover] fallback show()");
                let _ = w.show();
                let _ = w.set_focus();
            }
        }
    });
    let _ = win;

    Ok(())
}

#[tauri::command]
pub fn get_keybinding_popover_payload() -> Option<serde_json::Value> {
    state_slot().lock().ok().and_then(|g| g.payload.clone())
}

#[tauri::command]
pub fn popover_ready(app: AppHandle) -> Result<(), String> {
    let target_pos = state_slot().lock().ok().and_then(|mut g| {
        g.last_open_at = Some(Instant::now());
        g.target_pos
    });
    if let Some(win) = app.get_webview_window(POPOVER_LABEL) {
        if let Some((x, y)) = target_pos {
            let _ = win.set_position(LogicalPosition::new(x, y));
        }
        ensure_above_main(&app, &win);
        let _ = win.show();
        let _ = win.set_focus();
    }
    Ok(())
}

/// 当编辑子窗失去焦点且焦点不在查阅主窗（即用户切到了其他外部软件）时，自动隐藏子窗。
pub fn handle_popover_blur(app: AppHandle) {
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(120));
        let recently_opened = state_slot()
            .lock()
            .ok()
            .and_then(|g| g.last_open_at)
            .is_some_and(|t| t.elapsed() < Duration::from_millis(350));
        if recently_opened {
            return;
        }
        let Some(pop) = app.get_webview_window(POPOVER_LABEL) else {
            return;
        };
        if !pop.is_visible().unwrap_or(false) {
            return;
        }
        let pop_focused = pop.is_focused().unwrap_or(false);
        let main_focused = app
            .get_webview_window("main")
            .and_then(|m| m.is_focused().ok())
            .unwrap_or(false);
        if !pop_focused && !main_focused {
            let _ = pop.hide();
        }
    });
}

#[tauri::command]
pub fn close_keybinding_popover(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window(POPOVER_LABEL) {
        let _ = win.hide();
    }
    Ok(())
}

#[tauri::command]
pub fn resize_keybinding_popover(app: AppHandle, height: f64) -> Result<(), String> {
    if !height.is_finite() {
        return Ok(());
    }
    let clamped = height.clamp(POPOVER_MIN_HEIGHT, POPOVER_MAX_HEIGHT).ceil();
    if let Some(win) = app.get_webview_window(POPOVER_LABEL) {
        let _ = win.set_size(LogicalSize::new(POPOVER_WIDTH, clamped));
    }
    Ok(())
}

#[tauri::command]
pub fn emit_popover_action(
    app: AppHandle,
    event_name: String,
    payload: serde_json::Value,
) -> Result<(), String> {
    const ALLOWED_EVENTS: &[&str] = &[
        "popover://save",
        "popover://delete",
        "popover://category-color",
        "popover://category-label",
        "popover://appearance",
        "popover://close",
    ];
    if !ALLOWED_EVENTS.contains(&event_name.as_str()) {
        return Err(format!("不支持的子窗事件：{event_name}"));
    }
    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.emit(&event_name, payload);
    }
    Ok(())
}

/// 退出查阅模式或应用退出时彻底销毁子窗并清空状态，不占用空闲内存。
pub fn destroy(app: &AppHandle) {
    if let Ok(mut guard) = state_slot().lock() {
        guard.payload = None;
        guard.target_pos = None;
    }
    if let Some(win) = app.get_webview_window(POPOVER_LABEL) {
        let _ = win.destroy();
    }
}
