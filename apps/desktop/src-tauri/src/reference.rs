use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, AtomicIsize, AtomicU32, AtomicU8, Ordering};
use std::sync::{Mutex, OnceLock};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewWindow};

const MODE_EDITOR: u8 = 0;
const MODE_REFERENCE: u8 = 1;

static WINDOW_MODE: AtomicU8 = AtomicU8::new(MODE_EDITOR);
static ALLOW_EXIT: AtomicBool = AtomicBool::new(false);
static WATCHER_GEN: AtomicU32 = AtomicU32::new(0);
static KEY_TRACKING_RUNNING: AtomicBool = AtomicBool::new(false);
static LIVE_KEY_PRESS_ENABLED: AtomicBool = AtomicBool::new(false);
static HOTKEY_THREAD_STOP: AtomicBool = AtomicBool::new(false);
static PREV_FOREGROUND_HWND: AtomicIsize = AtomicIsize::new(0);

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedWindowGeometry {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub maximized: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReferenceBounds {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HotkeyRegisterResult {
    pub ok: bool,
    pub conflict: bool,
    pub combo: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ForegroundProcessEvent {
    exe_name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    icon_data_url: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct LiveModsEvent {
    mods: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct LiveKeyHitEvent {
    mods: Vec<String>,
    code: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct LiveKeysEvent {
    codes: Vec<String>,
}

const ALL_TRACKABLE_KEYS: &[(i32, &str)] = &[
    (0x1B, "Escape"),
    (0x70, "F1"),
    (0x71, "F2"),
    (0x72, "F3"),
    (0x73, "F4"),
    (0x74, "F5"),
    (0x75, "F6"),
    (0x76, "F7"),
    (0x77, "F8"),
    (0x78, "F9"),
    (0x79, "F10"),
    (0x7A, "F11"),
    (0x7B, "F12"),
    (0x2C, "PrintScreen"),
    (0x91, "ScrollLock"),
    (0x13, "Pause"),
    (0xC0, "Backquote"),
    (0x31, "Digit1"),
    (0x32, "Digit2"),
    (0x33, "Digit3"),
    (0x34, "Digit4"),
    (0x35, "Digit5"),
    (0x36, "Digit6"),
    (0x37, "Digit7"),
    (0x38, "Digit8"),
    (0x39, "Digit9"),
    (0x30, "Digit0"),
    (0xBD, "Minus"),
    (0xBB, "Equal"),
    (0x08, "Backspace"),
    (0x09, "Tab"),
    (0x51, "KeyQ"),
    (0x57, "KeyW"),
    (0x45, "KeyE"),
    (0x52, "KeyR"),
    (0x54, "KeyT"),
    (0x59, "KeyY"),
    (0x55, "KeyU"),
    (0x49, "KeyI"),
    (0x4F, "KeyO"),
    (0x50, "KeyP"),
    (0xDB, "BracketLeft"),
    (0xDD, "BracketRight"),
    (0xDC, "Backslash"),
    (0x14, "CapsLock"),
    (0x41, "KeyA"),
    (0x53, "KeyS"),
    (0x44, "KeyD"),
    (0x46, "KeyF"),
    (0x47, "KeyG"),
    (0x48, "KeyH"),
    (0x4A, "KeyJ"),
    (0x4B, "KeyK"),
    (0x4C, "KeyL"),
    (0xBA, "Semicolon"),
    (0xDE, "Quote"),
    (0x0D, "Enter"),
    (0xA0, "ShiftLeft"),
    (0x5A, "KeyZ"),
    (0x58, "KeyX"),
    (0x43, "KeyC"),
    (0x56, "KeyV"),
    (0x42, "KeyB"),
    (0x4E, "KeyN"),
    (0x4D, "KeyM"),
    (0xBC, "Comma"),
    (0xBE, "Period"),
    (0xBF, "Slash"),
    (0xA1, "ShiftRight"),
    (0xA2, "ControlLeft"),
    (0x5B, "MetaLeft"),
    (0xA4, "AltLeft"),
    (0x20, "Space"),
    (0xA5, "AltRight"),
    (0x5C, "MetaRight"),
    (0x5D, "ContextMenu"),
    (0xA3, "ControlRight"),
    (0x2D, "Insert"),
    (0x24, "Home"),
    (0x21, "PageUp"),
    (0x2E, "Delete"),
    (0x23, "End"),
    (0x22, "PageDown"),
    (0x26, "ArrowUp"),
    (0x25, "ArrowLeft"),
    (0x28, "ArrowDown"),
    (0x27, "ArrowRight"),
    (0x90, "NumLock"),
    (0x6F, "NumpadDivide"),
    (0x6A, "NumpadMultiply"),
    (0x6D, "NumpadSubtract"),
    (0x67, "Numpad7"),
    (0x68, "Numpad8"),
    (0x69, "Numpad9"),
    (0x6B, "NumpadAdd"),
    (0x64, "Numpad4"),
    (0x65, "Numpad5"),
    (0x66, "Numpad6"),
    (0x61, "Numpad1"),
    (0x62, "Numpad2"),
    (0x63, "Numpad3"),
    (0x60, "Numpad0"),
    (0x6E, "NumpadDecimal"),
];

static TRACKING_WHITELIST: OnceLock<Mutex<Vec<(i32, String)>>> = OnceLock::new();

fn tracking_whitelist_slot() -> &'static Mutex<Vec<(i32, String)>> {
    TRACKING_WHITELIST.get_or_init(|| Mutex::new(Vec::new()))
}

fn dom_code_to_vk(code: &str) -> Option<i32> {
    if code.len() == 4 && code.starts_with("Key") {
        let ch = code.as_bytes()[3];
        if ch.is_ascii_uppercase() {
            return Some(ch as i32);
        }
    }
    if code.len() == 6 && code.starts_with("Digit") {
        let ch = code.as_bytes()[5];
        if ch.is_ascii_digit() {
            return Some(ch as i32);
        }
    }
    if let Some(rest) = code.strip_prefix('F') {
        if let Ok(n) = rest.parse::<i32>() {
            if (1..=24).contains(&n) {
                return Some(0x6F + n);
            }
        }
    }
    match code {
        "Space" => Some(0x20),
        "Enter" | "NumpadEnter" => Some(0x0D),
        "Tab" => Some(0x09),
        "Escape" => Some(0x1B),
        "Backspace" => Some(0x08),
        "Delete" => Some(0x2E),
        "Insert" => Some(0x2D),
        "Home" => Some(0x24),
        "End" => Some(0x23),
        "PageUp" => Some(0x21),
        "PageDown" => Some(0x22),
        "ArrowLeft" => Some(0x25),
        "ArrowUp" => Some(0x26),
        "ArrowRight" => Some(0x27),
        "ArrowDown" => Some(0x28),
        "Semicolon" => Some(0xBA),
        "Equal" => Some(0xBB),
        "Comma" => Some(0xBC),
        "Minus" => Some(0xBD),
        "Period" => Some(0xBE),
        "Slash" => Some(0xBF),
        "Backquote" => Some(0xC0),
        "BracketLeft" => Some(0xDB),
        "Backslash" => Some(0xDC),
        "BracketRight" => Some(0xDD),
        "Quote" => Some(0xDE),
        "Numpad0" => Some(0x60),
        "Numpad1" => Some(0x61),
        "Numpad2" => Some(0x62),
        "Numpad3" => Some(0x63),
        "Numpad4" => Some(0x64),
        "Numpad5" => Some(0x65),
        "Numpad6" => Some(0x66),
        "Numpad7" => Some(0x67),
        "Numpad8" => Some(0x68),
        "Numpad9" => Some(0x69),
        "NumpadMultiply" => Some(0x6A),
        "NumpadAdd" => Some(0x6B),
        "NumpadSubtract" => Some(0x6D),
        "NumpadDecimal" => Some(0x6E),
        "NumpadDivide" => Some(0x6F),
        _ => None,
    }
}

static SAVED_EDITOR_GEOMETRY: OnceLock<Mutex<Option<SavedWindowGeometry>>> = OnceLock::new();
static CURRENT_HOTKEY_THREAD_ID: AtomicU8 = AtomicU8::new(0);
static CLICK_THROUGH_ACTIVE: AtomicBool = AtomicBool::new(false);

fn editor_geometry_slot() -> &'static Mutex<Option<SavedWindowGeometry>> {
    SAVED_EDITOR_GEOMETRY.get_or_init(|| Mutex::new(None))
}

pub fn is_reference_mode() -> bool {
    WINDOW_MODE.load(Ordering::SeqCst) == MODE_REFERENCE
}

pub fn is_exit_allowed() -> bool {
    ALLOW_EXIT.load(Ordering::SeqCst)
}

pub fn mark_allow_exit() {
    ALLOW_EXIT.store(true, Ordering::SeqCst);
}

/// Rust 侧内容写盘门控：查阅态下拒绝任何内容数据写盘命令，UI 偏好与窗口几何不受此限。
pub fn ensure_writable_mode() -> Result<(), String> {
    if is_reference_mode() {
        return Err("ERR_REFERENCE_READ_ONLY: 查阅状态下仅允许只读查看，请返回编辑状态后再保存".to_string());
    }
    Ok(())
}

/// 将快捷键字符串（如 `Alt+Shift+K`、`Ctrl+Alt+Space`）解析为 Win32 `(fsModifiers, vk)`。
pub fn parse_hotkey_combo(combo: &str) -> Result<(u32, u32), String> {
    const MOD_ALT: u32 = 0x0001;
    const MOD_CONTROL: u32 = 0x0002;
    const MOD_SHIFT: u32 = 0x0004;
    const MOD_WIN: u32 = 0x0008;
    const MOD_NOREPEAT: u32 = 0x4000;

    let parts: Vec<&str> = combo
        .split('+')
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
        .collect();
    if parts.is_empty() {
        return Err("快捷键不能为空".to_string());
    }

    let mut mods: u32 = MOD_NOREPEAT;
    let mut key_part: Option<&str> = None;

    for part in parts {
        match part.to_ascii_lowercase().as_str() {
            "ctrl" | "control" => mods |= MOD_CONTROL,
            "alt" => mods |= MOD_ALT,
            "shift" => mods |= MOD_SHIFT,
            "meta" | "win" | "super" | "cmd" => mods |= MOD_WIN,
            _ => key_part = Some(part),
        }
    }

    let Some(key) = key_part else {
        return Err("快捷键必须包含一个非修饰键".to_string());
    };
    if (mods & !MOD_NOREPEAT) == 0 {
        return Err("全局快捷键至少需要包含一个修饰键（Ctrl / Alt / Shift）".to_string());
    }

    let upper = key.to_ascii_uppercase();
    let vk: u32 = if upper.len() == 1 {
        let b = upper.as_bytes()[0];
        if b.is_ascii_uppercase() || b.is_ascii_digit() {
            b as u32
        } else {
            match b {
                b'`' => 0xC0,
                b'-' => 0xBD,
                b'=' => 0xBB,
                b'[' => 0xDB,
                b']' => 0xDD,
                b'\\' => 0xDC,
                b';' => 0xBA,
                b'\'' => 0xDE,
                b',' => 0xBC,
                b'.' => 0xBE,
                b'/' => 0xBF,
                _ => return Err(format!("不支持的全局快捷键按键：{key}")),
            }
        }
    } else if let Some(rest) = upper.strip_prefix('F') {
        let n: u32 = rest
            .parse()
            .map_err(|_| format!("不支持的功能键：{key}"))?;
        if (1..=12).contains(&n) {
            0x70 + (n - 1)
        } else {
            return Err(format!("仅支持 F1–F12：{key}"));
        }
    } else {
        match upper.as_str() {
            "SPACE" => 0x20,
            "TAB" => 0x09,
            "ENTER" => 0x0D,
            "ESC" | "ESCAPE" => 0x1B,
            "BACKSPACE" => 0x08,
            "DELETE" => 0x2E,
            "INSERT" => 0x2D,
            "HOME" => 0x24,
            "END" => 0x23,
            "PAGEUP" => 0x21,
            "PAGEDOWN" => 0x22,
            "BACKQUOTE" => 0xC0,
            "MINUS" => 0xBD,
            "EQUAL" => 0xBB,
            "BRACKETLEFT" => 0xDB,
            "BRACKETRIGHT" => 0xDD,
            "BACKSLASH" => 0xDC,
            "SEMICOLON" => 0xBA,
            "QUOTE" => 0xDE,
            "COMMA" => 0xBC,
            "PERIOD" => 0xBE,
            "SLASH" => 0xBF,
            _ => return Err(format!("不支持的全局快捷键按键：{key}")),
        }
    };

    Ok((mods, vk))
}

#[cfg(target_os = "windows")]
mod win32 {
    use super::*;
    use std::ffi::OsString;
    use std::os::windows::ffi::OsStringExt;
    use std::path::Path;
    use std::ptr::null_mut;
    use std::sync::atomic::AtomicU32;
    use std::time::{Duration, Instant};

    pub type HWND = *mut core::ffi::c_void;
    type HANDLE = *mut core::ffi::c_void;
    type HMONITOR = *mut core::ffi::c_void;
    type HWINEVENTHOOK = *mut core::ffi::c_void;
    type BOOL = i32;
    type LPARAM = isize;

    const GWL_EXSTYLE: i32 = -20;
    const WS_EX_TRANSPARENT: u32 = 0x0000_0020;
    const WS_EX_LAYERED: u32 = 0x0008_0000;
    const WS_EX_NOACTIVATE: u32 = 0x0800_0000;
    const SWP_NOSIZE: u32 = 0x0001;
    const SWP_NOMOVE: u32 = 0x0002;
    const SWP_NOZORDER: u32 = 0x0004;
    const SWP_NOACTIVATE: u32 = 0x0010;
    const SWP_FRAMECHANGED: u32 = 0x0020;
    const SWP_SHOWWINDOW: u32 = 0x0040;
    const SWP_NOOWNERZORDER: u32 = 0x0200;
    const SW_SHOWNOACTIVATE: i32 = 4;
    const SW_RESTORE: i32 = 9;
    const HWND_TOPMOST: HWND = (-1isize) as HWND;
    const MONITOR_DEFAULTTONEAREST: u32 = 2;
    const SPI_GETWORKAREA: u32 = 0x0030;
    const FLASHW_ALL: u32 = 0x0000_0003;
    const PROCESS_QUERY_LIMITED_INFORMATION: u32 = 0x1000;
    const EVENT_SYSTEM_FOREGROUND: u32 = 0x0003;
    const WINEVENT_OUTOFCONTEXT: u32 = 0x0000;
    const WINEVENT_SKIPOWNPROCESS: u32 = 0x0002;
    const PM_REMOVE: u32 = 0x0001;
    const WM_HOTKEY: u32 = 0x0312;
    const ERROR_HOTKEY_ALREADY_REGISTERED: u32 = 1409;

    #[repr(C)]
    #[derive(Clone, Copy)]
    pub struct RECT {
        pub left: i32,
        pub top: i32,
        pub right: i32,
        pub bottom: i32,
    }

    #[repr(C)]
    struct MONITORINFO {
        cb_size: u32,
        rc_monitor: RECT,
        rc_work: RECT,
        dw_flags: u32,
    }

    #[repr(C)]
    struct FLASHWINFO {
        cb_size: u32,
        hwnd: HWND,
        dw_flags: u32,
        u_count: u32,
        dw_timeout: u32,
    }

    #[repr(C)]
    struct POINT {
        x: i32,
        y: i32,
    }

    #[repr(C)]
    struct MSG {
        hwnd: HWND,
        message: u32,
        wparam: usize,
        lparam: isize,
        time: u32,
        pt: POINT,
    }

    #[link(name = "user32")]
    extern "system" {
        fn GetWindowLongPtrW(hwnd: HWND, index: i32) -> isize;
        fn GetAsyncKeyState(vkey: i32) -> i16;
        fn SetWindowLongPtrW(hwnd: HWND, index: i32, new_long: isize) -> isize;
        fn SetWindowPos(
            hwnd: HWND,
            hwnd_insert_after: HWND,
            x: i32,
            y: i32,
            cx: i32,
            cy: i32,
            flags: u32,
        ) -> BOOL;
        fn GetForegroundWindow() -> HWND;
        fn SetForegroundWindow(hwnd: HWND) -> BOOL;
        fn AttachThreadInput(id_attach: u32, id_attach_to: u32, attach: BOOL) -> BOOL;
        fn BringWindowToTop(hwnd: HWND) -> BOOL;
        fn ShowWindow(hwnd: HWND, cmd_show: i32) -> BOOL;
        fn IsIconic(hwnd: HWND) -> BOOL;
        fn IsWindowVisible(hwnd: HWND) -> BOOL;
        fn FlashWindowEx(pfwi: *const FLASHWINFO) -> BOOL;
        fn MonitorFromRect(lprc: *const RECT, dw_flags: u32) -> HMONITOR;
        fn GetMonitorInfoW(hmonitor: HMONITOR, lpmi: *mut MONITORINFO) -> BOOL;
        fn SystemParametersInfoW(
            ui_action: u32,
            ui_param: u32,
            pv_param: *mut core::ffi::c_void,
            f_win_ini: u32,
        ) -> BOOL;
        fn GetWindowThreadProcessId(hwnd: HWND, process_id: *mut u32) -> u32;
        fn GetClassNameW(hwnd: HWND, buf: *mut u16, max_count: i32) -> i32;
        fn EnumChildWindows(
            parent: HWND,
            cb: unsafe extern "system" fn(HWND, LPARAM) -> BOOL,
            lparam: LPARAM,
        ) -> BOOL;
        fn SetWinEventHook(
            event_min: u32,
            event_max: u32,
            hmod: HANDLE,
            cb: unsafe extern "system" fn(HWINEVENTHOOK, u32, HWND, i32, i32, u32, u32),
            id_process: u32,
            id_thread: u32,
            dw_flags: u32,
        ) -> HWINEVENTHOOK;
        fn UnhookWinEvent(hook: HWINEVENTHOOK) -> BOOL;
        fn PeekMessageW(
            msg: *mut MSG,
            hwnd: HWND,
            filter_min: u32,
            filter_max: u32,
            remove: u32,
        ) -> BOOL;
        fn TranslateMessage(msg: *const MSG) -> BOOL;
        fn DispatchMessageW(msg: *const MSG) -> isize;
        fn RegisterHotKey(hwnd: HWND, id: i32, fs_modifiers: u32, vk: u32) -> BOOL;
        fn UnregisterHotKey(hwnd: HWND, id: i32) -> BOOL;
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn GetCurrentProcessId() -> u32;
        fn OpenProcess(access: u32, inherit: BOOL, pid: u32) -> HANDLE;
        fn CloseHandle(h: HANDLE) -> BOOL;
        fn QueryFullProcessImageNameW(
            process: HANDLE,
            flags: u32,
            exe_name: *mut u16,
            size: *mut u32,
        ) -> BOOL;
        fn GetLastError() -> u32;
        fn GetCurrentThreadId() -> u32;
    }

    pub fn window_hwnd(window: &WebviewWindow) -> Option<HWND> {
        window.hwnd().ok().map(|h| h.0 as HWND)
    }

    pub fn set_no_activate(window: &WebviewWindow, enable: bool) {
        let Some(hwnd) = window_hwnd(window) else { return };
        unsafe {
            let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
            let next = if enable {
                ex | WS_EX_NOACTIVATE
            } else {
                ex & !WS_EX_NOACTIVATE
            };
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, next as isize);
        }
    }

    /// 以不抢占前台焦点的方式显示并置顶查阅窗口（兼容最小化与托盘隐藏态）。
    pub fn show_no_activate(window: &WebviewWindow, bounds: ReferenceBounds) {
        let win_clone = window.clone();
        let _ = window.run_on_main_thread(move || unsafe {
            let Some(hwnd) = window_hwnd(&win_clone) else { return };
            set_no_activate(&win_clone, true);
            if IsIconic(hwnd) != 0 || IsWindowVisible(hwnd) == 0 {
                let _ = ShowWindow(hwnd, SW_SHOWNOACTIVATE);
            }
            let _ = SetWindowPos(
                hwnd,
                HWND_TOPMOST,
                bounds.x,
                bounds.y,
                bounds.width as i32,
                bounds.height as i32,
                SWP_NOACTIVATE | SWP_SHOWWINDOW,
            );
        });
    }

    /// 主窗已开启每像素透明（`transparent: true`），全局与细分透明度由前端 CSS
    /// 按像素叠乘渲染，此处不再叠加 `LWA_ALPHA` 以免与 DWM 每像素 Alpha 冲突。
    pub fn set_opacity(_window: &WebviewWindow, _percent: u8) {}

    pub fn set_click_through(window: &WebviewWindow, enable: bool) {
        CLICK_THROUGH_ACTIVE.store(enable, Ordering::SeqCst);
        // 先调用 Tauri/tao API 保持内部 WindowFlags::IGNORE_CURSOR_EVENT 一致；
        // tao 内部会将样式更新异步投递到主 UI 线程，因此我们也在主 UI 线程顺序执行
        // GWL_EXSTYLE 补齐与 SetWindowPos(SWP_FRAMECHANGED)，避免线程竞态把 WS_EX_LAYERED 覆盖掉。
        let _ = window.set_ignore_cursor_events(enable);
        let win_clone = window.clone();
        let _ = window.run_on_main_thread(move || {
            let Some(hwnd) = window_hwnd(&win_clone) else {
                return;
            };
            unsafe {
                let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
                let next = if enable {
                    ex | WS_EX_LAYERED | WS_EX_TRANSPARENT
                } else {
                    ex & !WS_EX_TRANSPARENT
                };
                SetWindowLongPtrW(hwnd, GWL_EXSTYLE, next as isize);
                SetWindowPos(
                    hwnd,
                    null_mut(),
                    0,
                    0,
                    0,
                    0,
                    SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED,
                );
            }
            crate::frost_glass::sync_position();
        });
    }

    /// 获取窗口所在（或最近）显示器的可见工作区（多显示器与不同 DPI 均准确）。
    pub fn get_monitor_work_area_for_rect(x: i32, y: i32, width: u32, height: u32) -> RECT {
        let mut work = RECT {
            left: 0,
            top: 0,
            right: 1280,
            bottom: 720,
        };
        unsafe {
            let valid_pos = x > i32::MIN / 4 && y > i32::MIN / 4;
            if valid_pos {
                let rect = RECT {
                    left: x,
                    top: y,
                    right: x.saturating_add(width.max(1) as i32),
                    bottom: y.saturating_add(height.max(1) as i32),
                };
                let mon = MonitorFromRect(&rect, MONITOR_DEFAULTTONEAREST);
                if !mon.is_null() {
                    let mut info = MONITORINFO {
                        cb_size: std::mem::size_of::<MONITORINFO>() as u32,
                        rc_monitor: work,
                        rc_work: work,
                        dw_flags: 0,
                    };
                    if GetMonitorInfoW(mon, &mut info) != 0 {
                        return info.rc_work;
                    }
                }
            }
            SystemParametersInfoW(
                SPI_GETWORKAREA,
                0,
                (&mut work as *mut RECT) as *mut core::ffi::c_void,
                0,
            );
            work
        }
    }

    /// 校验窗口矩形并将其钳位在所在显示器可见工作区内（兼容 6px 贴边细条、28px 胶囊与 200% DPI 展开键盘）。
    pub fn clamp_bounds_to_visible_monitor(
        x: i32,
        y: i32,
        width: u32,
        height: u32,
    ) -> ReferenceBounds {
        let w = width.clamp(6, 4096);
        let h = height.clamp(24, 3072);
        let work = get_monitor_work_area_for_rect(x, y, w, h);
        let valid_pos = x > i32::MIN / 4 && y > i32::MIN / 4;
        if !valid_pos {
            let margin = 24;
            let safe_x = (work.right - w as i32 - margin).max(work.left + margin);
            let safe_y = (work.bottom - h as i32 - margin).max(work.top + margin);
            return ReferenceBounds {
                x: safe_x,
                y: safe_y,
                width: w,
                height: h,
            };
        }
        let max_x = (work.right - w as i32).max(work.left);
        let max_y = (work.bottom - h as i32).max(work.top);
        let safe_x = x.clamp(work.left, max_x);
        let safe_y = y.clamp(work.top, max_y);
        ReferenceBounds {
            x: safe_x,
            y: safe_y,
            width: w,
            height: h,
        }
    }

    /// 纯几何判定：窗口紧贴或已被显示器左右边缘遮挡（超出工作区左右边界）时均判定为对应侧贴边。
    pub fn detect_edge_dock_side_in_work_area(
        work: RECT,
        x: i32,
        width: u32,
        threshold_px: i32,
    ) -> Option<&'static str> {
        let right = x.saturating_add(width as i32);
        let near_or_past_left = x <= work.left.saturating_add(threshold_px);
        let near_or_past_right = right >= work.right.saturating_sub(threshold_px);
        match (near_or_past_left, near_or_past_right) {
            (true, false) => Some("left"),
            (false, true) => Some("right"),
            (true, true) => {
                // 极窄屏幕或超宽窗口同时触及两侧时，按越界更深 / 距离更近的一侧贴边
                let left_overhang = work.left.saturating_sub(x);
                let right_overhang = right.saturating_sub(work.right);
                if left_overhang >= right_overhang {
                    Some("left")
                } else {
                    Some("right")
                }
            }
            (false, false) => None,
        }
    }

    /// 检测窗口当前是否紧贴或已被所在显示器工作区的左/右边缘遮挡。
    pub fn detect_edge_dock_side(
        x: i32,
        y: i32,
        width: u32,
        height: u32,
        threshold_px: i32,
    ) -> Option<&'static str> {
        let work = get_monitor_work_area_for_rect(x, y, width, height);
        detect_edge_dock_side_in_work_area(work, x, width, threshold_px)
    }

    pub fn focus_for_search_atomic(window: &WebviewWindow) {
        let Some(_hwnd) = window_hwnd(window) else { return };
        let win_clone = window.clone();
        let _ = window.run_on_main_thread(move || unsafe {
            let Some(hwnd) = window_hwnd(&win_clone) else { return };
            let cur_fg = GetForegroundWindow();
            if !cur_fg.is_null() && cur_fg != hwnd {
                PREV_FOREGROUND_HWND.store(cur_fg as isize, Ordering::SeqCst);
            }
            set_no_activate(&win_clone, false);
            if IsIconic(hwnd) != 0 || IsWindowVisible(hwnd) == 0 {
                let _ = ShowWindow(hwnd, SW_RESTORE);
            }

            let target_tid = GetWindowThreadProcessId(hwnd, std::ptr::null_mut());
            let fg_tid = if !cur_fg.is_null() && cur_fg != hwnd {
                GetWindowThreadProcessId(cur_fg, std::ptr::null_mut())
            } else {
                0
            };
            let cur_tid = GetCurrentThreadId();

            let attached_fg =
                fg_tid != 0 && fg_tid != cur_tid && AttachThreadInput(cur_tid, fg_tid, 1) != 0;
            let attached_target = target_tid != 0
                && target_tid != cur_tid
                && target_tid != fg_tid
                && AttachThreadInput(cur_tid, target_tid, 1) != 0;

            let _ = BringWindowToTop(hwnd);
            let _ = SetForegroundWindow(hwnd);
            let _ = win_clone.set_focus();

            if GetForegroundWindow() != hwnd {
                let _ = SetWindowPos(
                    hwnd,
                    std::ptr::null_mut(),
                    0,
                    0,
                    0,
                    0,
                    SWP_NOMOVE | SWP_NOSIZE | SWP_NOOWNERZORDER,
                );
                let _ = SetForegroundWindow(hwnd);
                let _ = win_clone.set_focus();
            }

            if attached_target {
                let _ = AttachThreadInput(cur_tid, target_tid, 0);
            }
            if attached_fg {
                let _ = AttachThreadInput(cur_tid, fg_tid, 0);
            }
        });
    }

    pub fn release_focus_to_previous(window: &WebviewWindow) {
        let win_clone = window.clone();
        let _ = window.run_on_main_thread(move || unsafe {
            if is_reference_mode() {
                set_no_activate(&win_clone, true);
            }
            let prev = PREV_FOREGROUND_HWND.swap(0, Ordering::SeqCst) as HWND;
            if !prev.is_null() {
                let Some(hwnd) = window_hwnd(&win_clone) else {
                    let _ = SetForegroundWindow(prev);
                    return;
                };
                if prev != hwnd {
                    let cur_fg = GetForegroundWindow();
                    // 仅当本窗口仍持有前台焦点时才归还给上一个窗口；
                    // 若用户已主动点击切到其他软件，则不再把焦点拉回旧窗口。
                    if cur_fg == hwnd {
                        let cur_tid = GetCurrentThreadId();
                        let fg_tid = GetWindowThreadProcessId(cur_fg, std::ptr::null_mut());
                        let prev_tid = GetWindowThreadProcessId(prev, std::ptr::null_mut());
                        let attached_fg = fg_tid != 0
                            && fg_tid != cur_tid
                            && AttachThreadInput(cur_tid, fg_tid, 1) != 0;
                        let attached_prev = prev_tid != 0
                            && prev_tid != cur_tid
                            && prev_tid != fg_tid
                            && AttachThreadInput(cur_tid, prev_tid, 1) != 0;

                        let _ = SetForegroundWindow(prev);
                        let _ = BringWindowToTop(prev);

                        if attached_prev {
                            let _ = AttachThreadInput(cur_tid, prev_tid, 0);
                        }
                        if attached_fg {
                            let _ = AttachThreadInput(cur_tid, fg_tid, 0);
                        }
                    }
                }
            }
        });
    }

    unsafe fn get_class_name(hwnd: HWND) -> String {
        let mut buf = [0u16; 256];
        let len = GetClassNameW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
        if len <= 0 {
            return String::new();
        }
        OsString::from_wide(&buf[..len as usize])
            .to_string_lossy()
            .into_owned()
    }

    unsafe fn query_exe_by_pid(pid: u32) -> Option<(String, String)> {
        if pid == 0 {
            return None;
        }
        let h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if h.is_null() {
            return None;
        }
        let mut buf = [0u16; 1024];
        let mut size = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(h, 0, buf.as_mut_ptr(), &mut size);
        CloseHandle(h);
        if ok == 0 || size == 0 {
            return None;
        }
        let full = OsString::from_wide(&buf[..size as usize])
            .to_string_lossy()
            .into_owned();
        let name = Path::new(&full)
            .file_name()
            .and_then(|s| s.to_str())
            .map(|s| s.to_ascii_lowercase())?;
        Some((name, full))
    }

    struct UwpProbe {
        host_pid: u32,
        real_pid: Option<u32>,
    }

    unsafe extern "system" fn uwp_child_cb(child: HWND, lparam: LPARAM) -> BOOL {
        let probe = &mut *(lparam as *mut UwpProbe);
        let mut cpid = 0u32;
        GetWindowThreadProcessId(child, &mut cpid);
        if cpid != 0 && cpid != probe.host_pid {
            probe.real_pid = Some(cpid);
            return 0;
        }
        1
    }

    fn is_ignored_shell_class(class_name: &str) -> bool {
        matches!(
            class_name,
            "Shell_TrayWnd"
                | "Shell_SecondaryTrayWnd"
                | "NotifyIconOverflowWindow"
                | "MultitaskingViewFrame"
                | "XamlExplorerHostIslandWindow"
                | "Windows.UI.Core.CoreWindow"
        )
    }

    fn is_ignored_shell_exe(exe: &str) -> bool {
        matches!(
            exe,
            "shellexperiencehost.exe"
                | "searchhost.exe"
                | "startmenuexperiencehost.exe"
                | "lockapp.exe"
        )
    }

    /// 严格隐私：仅读取进程 exe basename 与可执行文件图标，绝不调用 GetWindowTextW。
    unsafe fn resolve_foreground_info(hwnd: HWND, self_pid: u32) -> Option<(String, String)> {
        if hwnd.is_null() {
            return None;
        }
        let class_name = get_class_name(hwnd);
        if is_ignored_shell_class(&class_name) {
            return None;
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, &mut pid);
        if pid == 0 || pid == self_pid {
            return None;
        }
        let (mut exe, mut full_path) = query_exe_by_pid(pid)?;
        if exe == "applicationframehost.exe" {
            let mut probe = UwpProbe {
                host_pid: pid,
                real_pid: None,
            };
            EnumChildWindows(hwnd, uwp_child_cb, (&mut probe as *mut UwpProbe) as LPARAM);
            if let Some(real_pid) = probe.real_pid {
                if let Some((real_exe, real_full)) = query_exe_by_pid(real_pid) {
                    exe = real_exe;
                    full_path = real_full;
                }
            }
        }
        if is_ignored_shell_exe(&exe) {
            return None;
        }
        Some((exe, full_path))
    }

    static PENDING_FG_HWND: AtomicIsize = AtomicIsize::new(0);
    static PENDING_FG_GEN: AtomicU32 = AtomicU32::new(0);

    unsafe extern "system" fn win_event_proc(
        _hook: HWINEVENTHOOK,
        _event: u32,
        hwnd: HWND,
        _id_object: i32,
        _id_child: i32,
        _event_thread: u32,
        _event_time: u32,
    ) {
        PENDING_FG_HWND.store(hwnd as isize, Ordering::Relaxed);
        PENDING_FG_GEN.fetch_add(1, Ordering::Relaxed);
    }

    pub fn start_foreground_watcher(app: AppHandle) {
        let my_gen = WATCHER_GEN.fetch_add(1, Ordering::SeqCst).wrapping_add(1);
        if my_gen == 0 {
            let _ = WATCHER_GEN.compare_exchange(0, 1, Ordering::SeqCst, Ordering::SeqCst);
        }
        let active_gen = WATCHER_GEN.load(Ordering::SeqCst);
        std::thread::spawn(move || unsafe {
            let self_pid = GetCurrentProcessId();
            let hook = SetWinEventHook(
                EVENT_SYSTEM_FOREGROUND,
                EVENT_SYSTEM_FOREGROUND,
                null_mut(),
                win_event_proc,
                0,
                0,
                WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS,
            );

            // 首次立即采样一次当前前台进程
            let mut last_emitted = String::new();
            let initial_hwnd = GetForegroundWindow();
            if let Some((initial_exe, initial_full)) = resolve_foreground_info(initial_hwnd, self_pid) {
                last_emitted = initial_exe.clone();
                let icon_data_url = crate::win_icon::get_process_icon_data_url(
                    &initial_exe,
                    Some(&initial_full),
                    initial_hwnd,
                );
                let _ = app.emit(
                    "reference://foreground-process",
                    ForegroundProcessEvent {
                        exe_name: initial_exe,
                        icon_data_url,
                    },
                );
            }

            let mut last_gen = PENDING_FG_GEN.load(Ordering::Relaxed);
            let mut last_polled_hwnd: isize = GetForegroundWindow() as isize;
            let mut last_poll_at = Instant::now();
            let mut pending_since: Option<Instant> = None;
            let mut msg = MSG {
                hwnd: null_mut(),
                message: 0,
                wparam: 0,
                lparam: 0,
                time: 0,
                pt: POINT { x: 0, y: 0 },
            };

            while WATCHER_GEN.load(Ordering::SeqCst) == active_gen {
                while PeekMessageW(&mut msg, null_mut(), 0, 0, PM_REMOVE) != 0 {
                    TranslateMessage(&msg);
                    DispatchMessageW(&msg);
                }

                // 兜底轮询 GetForegroundWindow（180ms 一次），防止部分 Windows 环境或非 GUI 线程未收到 WinEvent 回调
                if last_poll_at.elapsed() >= Duration::from_millis(180) {
                    last_poll_at = Instant::now();
                    let cur_hwnd = GetForegroundWindow() as isize;
                    if cur_hwnd != 0 && cur_hwnd != last_polled_hwnd {
                        last_polled_hwnd = cur_hwnd;
                        PENDING_FG_HWND.store(cur_hwnd, Ordering::Relaxed);
                        PENDING_FG_GEN.fetch_add(1, Ordering::Relaxed);
                    }
                }

                let cur_gen = PENDING_FG_GEN.load(Ordering::Relaxed);
                if cur_gen != last_gen {
                    last_gen = cur_gen;
                    pending_since = Some(Instant::now());
                }

                if let Some(since) = pending_since {
                    if since.elapsed() >= Duration::from_millis(120) {
                        pending_since = None;
                        let hwnd = PENDING_FG_HWND.load(Ordering::Relaxed) as HWND;
                        if let Some((exe, full_path)) = resolve_foreground_info(hwnd, self_pid) {
                            if exe != last_emitted {
                                last_emitted = exe.clone();
                                let icon_data_url = crate::win_icon::get_process_icon_data_url(
                                    &exe,
                                    Some(&full_path),
                                    hwnd,
                                );
                                let _ = app.emit(
                                    "reference://foreground-process",
                                    ForegroundProcessEvent {
                                        exe_name: exe,
                                        icon_data_url,
                                    },
                                );
                            }
                        }
                    }
                }

                std::thread::sleep(Duration::from_millis(25));
            }

            if !hook.is_null() {
                UnhookWinEvent(hook);
            }
        });
    }

    pub fn stop_foreground_watcher() {
        WATCHER_GEN.store(0, Ordering::SeqCst);
    }

    #[cfg(test)]
    pub fn probe_current_foreground_exe_for_test() -> Option<String> {
        unsafe { resolve_foreground_info(GetForegroundWindow(), 0).map(|(exe, _)| exe) }
    }

    pub fn start_key_tracking(app: AppHandle) {
        if KEY_TRACKING_RUNNING.swap(true, Ordering::SeqCst) {
            return;
        }
        std::thread::spawn(move || {
            let mut prev_mods: Vec<String> = Vec::new();
            let mut prev_down: std::collections::HashSet<i32> = std::collections::HashSet::new();
            let mut prev_live_keys: Vec<String> = Vec::new();
            while KEY_TRACKING_RUNNING.load(Ordering::SeqCst) && is_reference_mode() {
                let mut cur_mods: Vec<String> = Vec::with_capacity(4);
                unsafe {
                    if (GetAsyncKeyState(0x11) as u16 & 0x8000) != 0 {
                        cur_mods.push("Ctrl".to_string());
                    }
                    if (GetAsyncKeyState(0x10) as u16 & 0x8000) != 0 {
                        cur_mods.push("Shift".to_string());
                    }
                    if (GetAsyncKeyState(0x12) as u16 & 0x8000) != 0 {
                        cur_mods.push("Alt".to_string());
                    }
                    if (GetAsyncKeyState(0x5B) as u16 & 0x8000) != 0
                        || (GetAsyncKeyState(0x5C) as u16 & 0x8000) != 0
                    {
                        cur_mods.push("Meta".to_string());
                    }
                }

                if cur_mods != prev_mods {
                    prev_mods = cur_mods.clone();
                    let _ = app.emit(
                        "reference://live-mods",
                        LiveModsEvent {
                            mods: cur_mods.clone(),
                        },
                    );
                }
                let snapshot: Vec<(i32, String)> = tracking_whitelist_slot()
                    .lock()
                    .map(|g| g.clone())
                    .unwrap_or_default();

                let mut next_down: std::collections::HashSet<i32> =
                    std::collections::HashSet::with_capacity(snapshot.len());
                for (vk, code) in snapshot {
                    let is_down = unsafe { (GetAsyncKeyState(vk) as u16 & 0x8000) != 0 };
                    if is_down {
                        next_down.insert(vk);
                        if !prev_down.contains(&vk) {
                            let _ = app.emit(
                                "reference://live-key-hit",
                                LiveKeyHitEvent {
                                    mods: cur_mods.clone(),
                                    code,
                                },
                            );
                        }
                    }
                }
                prev_down = next_down;

                if LIVE_KEY_PRESS_ENABLED.load(Ordering::SeqCst) {
                    let mut cur_live_keys: Vec<String> = Vec::with_capacity(8);
                    for &(vk, code) in ALL_TRACKABLE_KEYS {
                        let is_down = unsafe { (GetAsyncKeyState(vk) as u16 & 0x8000) != 0 };
                        if is_down {
                            cur_live_keys.push(code.to_string());
                        }
                    }
                    if cur_live_keys != prev_live_keys {
                        prev_live_keys = cur_live_keys.clone();
                        let _ = app.emit(
                            "reference://live-keys",
                            LiveKeysEvent {
                                codes: cur_live_keys,
                            },
                        );
                    }
                } else if !prev_live_keys.is_empty() {
                    prev_live_keys.clear();
                    let _ = app.emit(
                        "reference://live-keys",
                        LiveKeysEvent { codes: Vec::new() },
                    );
                }

                std::thread::sleep(std::time::Duration::from_millis(24));
            }
            KEY_TRACKING_RUNNING.store(false, Ordering::SeqCst);
        });
    }

    pub fn stop_key_tracking() {
        KEY_TRACKING_RUNNING.store(false, Ordering::SeqCst);
    }

    pub fn register_global_invoke_hotkey(app: AppHandle, combo: &str) -> HotkeyRegisterResult {
        // 先停止旧热键线程
        HOTKEY_THREAD_STOP.store(true, Ordering::SeqCst);
        let gen = CURRENT_HOTKEY_THREAD_ID.fetch_add(1, Ordering::SeqCst).wrapping_add(1);
        std::thread::sleep(Duration::from_millis(45));

        if combo.trim().is_empty() {
            return HotkeyRegisterResult {
                ok: true,
                conflict: false,
                combo: String::new(),
                message: "已禁用全局唤起快捷键".to_string(),
            };
        }

        let (mods, vk) = match parse_hotkey_combo(combo) {
            Ok(parsed) => parsed,
            Err(err) => {
                return HotkeyRegisterResult {
                    ok: false,
                    conflict: false,
                    combo: combo.to_string(),
                    message: err,
                };
            }
        };

        HOTKEY_THREAD_STOP.store(false, Ordering::SeqCst);
        let (tx, rx) = std::sync::mpsc::channel::<Result<(), u32>>();
        let combo_owned = combo.to_string();

        std::thread::spawn(move || unsafe {
            const HOTKEY_ID: i32 = 9001;
            let ok = RegisterHotKey(null_mut(), HOTKEY_ID, mods, vk);
            if ok == 0 {
                let err = GetLastError();
                let _ = tx.send(Err(err));
                return;
            }
            let _ = tx.send(Ok(()));

            let mut msg = MSG {
                hwnd: null_mut(),
                message: 0,
                wparam: 0,
                lparam: 0,
                time: 0,
                pt: POINT { x: 0, y: 0 },
            };

            while !HOTKEY_THREAD_STOP.load(Ordering::SeqCst)
                && CURRENT_HOTKEY_THREAD_ID.load(Ordering::SeqCst) == gen
            {
                while PeekMessageW(&mut msg, null_mut(), 0, 0, PM_REMOVE) != 0 {
                    if msg.message == WM_HOTKEY && msg.wparam == HOTKEY_ID as usize {
                        if let Some(win) = app.get_webview_window("main") {
                            if is_reference_mode() {
                                if CLICK_THROUGH_ACTIVE.load(Ordering::SeqCst) {
                                    set_click_through(&win, false);
                                    let _ = app.emit("reference://passthrough-disabled", ());
                                } else {
                                    focus_for_search_atomic(&win);
                                    let _ = app.emit("reference://focus-search", ());
                                }
                            } else {
                                let _ = app.emit("reference://toggle-requested", ());
                            }
                        }
                    }
                    TranslateMessage(&msg);
                    DispatchMessageW(&msg);
                }
                std::thread::sleep(Duration::from_millis(20));
            }

            UnregisterHotKey(null_mut(), HOTKEY_ID);
        });

        match rx.recv_timeout(Duration::from_millis(500)) {
            Ok(Ok(())) => HotkeyRegisterResult {
                ok: true,
                conflict: false,
                combo: combo_owned,
                message: format!("已注册全局唤起快捷键：{combo}"),
            },
            Ok(Err(code)) if code == ERROR_HOTKEY_ALREADY_REGISTERED => HotkeyRegisterResult {
                ok: false,
                conflict: true,
                combo: combo_owned,
                message: format!("{combo} 已被其他软件占用，请选择其他组合"),
            },
            Ok(Err(code)) => HotkeyRegisterResult {
                ok: false,
                conflict: false,
                combo: combo_owned,
                message: format!("注册全局快捷键失败（系统错误码 {code}）"),
            },
            Err(_) => HotkeyRegisterResult {
                ok: false,
                conflict: false,
                combo: combo_owned,
                message: "注册全局快捷键超时".to_string(),
            },
        }
    }
}

#[tauri::command]
pub fn enter_reference_mode(
    app: AppHandle,
    window: WebviewWindow,
    bounds: Option<ReferenceBounds>,
    opacity: Option<u8>,
    auto_switch: Option<bool>,
) -> Result<ReferenceBounds, String> {
    crate::memory::cancel_scheduled_trim();
    if !is_reference_mode() {
        let maximized = window.is_maximized().unwrap_or(false);
        let minimized = window.is_minimized().unwrap_or(false);
        let visible = window.is_visible().unwrap_or(true);
        if !minimized && visible {
            let pos = window
                .outer_position()
                .unwrap_or(PhysicalPosition { x: 100, y: 100 });
            let size = window
                .outer_size()
                .unwrap_or(PhysicalSize { width: 1280, height: 800 });

            if let Ok(mut guard) = editor_geometry_slot().lock() {
                *guard = Some(SavedWindowGeometry {
                    x: pos.x,
                    y: pos.y,
                    width: size.width,
                    height: size.height,
                    maximized,
                });
            }
        }

        if maximized {
            let _ = window.unmaximize();
        }
    }

    WINDOW_MODE.store(MODE_REFERENCE, Ordering::SeqCst);
    LAST_SHADOW_STATE.store(0, Ordering::SeqCst);
    #[cfg(target_os = "windows")]
    win32::set_no_activate(&window, true);
    let _ = window.set_min_size(Some(PhysicalSize {
        width: 6,
        height: 24,
    }));

    let desired = bounds.unwrap_or(ReferenceBounds {
        x: i32::MIN / 2,
        y: i32::MIN / 2,
        width: 560,
        height: 360,
    });

    #[cfg(target_os = "windows")]
    let safe_bounds = win32::clamp_bounds_to_visible_monitor(
        desired.x,
        desired.y,
        desired.width,
        desired.height,
    );
    #[cfg(not(target_os = "windows"))]
    let safe_bounds = desired;

    let _ = window.set_size(PhysicalSize {
        width: safe_bounds.width,
        height: safe_bounds.height,
    });
    let _ = window.set_position(PhysicalPosition {
        x: safe_bounds.x,
        y: safe_bounds.y,
    });
    let _ = window.set_always_on_top(true);
    let _ = window.set_skip_taskbar(true);
    let _ = window.set_resizable(false);

    #[cfg(target_os = "windows")]
    {
        win32::set_opacity(&window, opacity.unwrap_or(94));
        win32::show_no_activate(&window, safe_bounds.clone());
        if auto_switch.unwrap_or(true) {
            win32::start_foreground_watcher(app.clone());
        }
        crate::keyboard_hid::start(app.clone());
        win32::start_key_tracking(app);
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = (app, opacity, auto_switch);
    }

    Ok(safe_bounds)
}

#[tauri::command]
pub fn exit_reference_mode(window: WebviewWindow) -> Result<Option<ReferenceBounds>, String> {
    let cur_bounds = if is_reference_mode() {
        let pos = window.outer_position().ok();
        let size = window.outer_size().ok();
        match (pos, size) {
            (Some(p), Some(s)) => Some(ReferenceBounds {
                x: p.x,
                y: p.y,
                width: s.width,
                height: s.height,
            }),
            _ => None,
        }
    } else {
        None
    };

    crate::popover::destroy(window.app_handle());

    #[cfg(target_os = "windows")]
    {
        crate::keyboard_hid::stop();
        win32::stop_key_tracking();
        win32::stop_foreground_watcher();
        win32::set_click_through(&window, false);
        win32::set_no_activate(&window, false);
        win32::set_opacity(&window, 100);
    }

    WINDOW_MODE.store(MODE_EDITOR, Ordering::SeqCst);
    LAST_SHADOW_STATE.store(0, Ordering::SeqCst);
    let _ = set_reference_window_effect(
        window.clone(),
        "none".to_string(),
        None,
        None,
        None,
        None,
        None,
        None,
        None,
        None,
        None,
        None,
        None,
    );
    apply_editor_window_shadow(&window, EDITOR_WINDOW_SHADOW.load(Ordering::SeqCst));
    let _ = window.set_always_on_top(false);
    let _ = window.set_skip_taskbar(false);
    let _ = window.set_resizable(true);
    let _ = window.set_min_size(Some(PhysicalSize {
        width: 860,
        height: 600,
    }));

    let saved = editor_geometry_slot()
        .lock()
        .ok()
        .and_then(|mut guard| guard.take());
    if let Some(geom) = saved {
        #[cfg(target_os = "windows")]
        let clamped = win32::clamp_bounds_to_visible_monitor(
            geom.x,
            geom.y,
            geom.width.max(860),
            geom.height.max(600),
        );
        #[cfg(not(target_os = "windows"))]
        let clamped = ReferenceBounds {
            x: geom.x,
            y: geom.y,
            width: geom.width.max(860),
            height: geom.height.max(600),
        };
        let _ = window.set_size(PhysicalSize {
            width: clamped.width,
            height: clamped.height,
        });
        let _ = window.set_position(PhysicalPosition {
            x: clamped.x,
            y: clamped.y,
        });
        if geom.maximized {
            let _ = window.maximize();
        }
    }

    let _ = window.show();
    let _ = window.set_focus();
    Ok(cur_bounds)
}

#[tauri::command]
pub fn update_reference_tracking_whitelist(allowed_codes: Vec<String>) -> Result<(), String> {
    let mut mapped: Vec<(i32, String)> = Vec::with_capacity(allowed_codes.len());
    let mut seen_vks: std::collections::HashSet<i32> = std::collections::HashSet::new();
    for code in allowed_codes {
        if let Some(vk) = dom_code_to_vk(&code) {
            if seen_vks.insert(vk) {
                mapped.push((vk, code));
            }
        }
    }
    if let Ok(mut guard) = tracking_whitelist_slot().lock() {
        *guard = mapped;
    }
    Ok(())
}

#[tauri::command]
pub fn set_reference_opacity(window: WebviewWindow, opacity: u8) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    win32::set_opacity(&window, opacity);
    #[cfg(not(target_os = "windows"))]
    let _ = (window, opacity);
    Ok(())
}

static LAST_SHADOW_STATE: AtomicU8 = AtomicU8::new(0);
static EDITOR_WINDOW_SHADOW: AtomicBool = AtomicBool::new(true);

/// 为编辑主窗口统一施加系统阴影、Win11 边框色与圆角偏好：
/// - `transparent: true` + `decorations: false` 窗口启动时默认缺少 DWM 阴影，必须显式调用 `set_shadow(true)`；
/// - 从查阅模式返回编辑模式时同步恢复 `DWMWA_BORDER_COLOR = DEFAULT`，防止残留 `COLOR_NONE` 导致无边界。
pub fn apply_editor_window_shadow(window: &WebviewWindow, enabled: bool) {
    let _ = window.set_shadow(enabled);
    #[cfg(target_os = "windows")]
    if let Ok(hwnd) = window.hwnd() {
        const DWMWA_WINDOW_CORNER_PREFERENCE: u32 = 33;
        const DWMWA_BORDER_COLOR: u32 = 34;
        // 0xFFFFFFFF = DWMWA_COLOR_DEFAULT，0xFFFFFFFE = DWMWA_COLOR_NONE
        let border_color: u32 = if enabled { 0xFFFF_FFFF } else { 0xFFFF_FFFE };
        let corner_pref: u32 = 2; // DWMWCP_ROUND (8px)
        #[link(name = "dwmapi")]
        extern "system" {
            fn DwmSetWindowAttribute(
                hwnd: *mut core::ffi::c_void,
                dw_attribute: u32,
                pv_attribute: *const core::ffi::c_void,
                cb_attribute: u32,
            ) -> i32;
        }
        unsafe {
            let raw_hwnd = hwnd.0 as *mut core::ffi::c_void;
            let _ = DwmSetWindowAttribute(
                raw_hwnd,
                DWMWA_BORDER_COLOR,
                &border_color as *const u32 as *const core::ffi::c_void,
                std::mem::size_of::<u32>() as u32,
            );
            let _ = DwmSetWindowAttribute(
                raw_hwnd,
                DWMWA_WINDOW_CORNER_PREFERENCE,
                &corner_pref as *const u32 as *const core::ffi::c_void,
                std::mem::size_of::<u32>() as u32,
            );
        }
    }
}

#[tauri::command]
pub fn set_editor_window_shadow(window: WebviewWindow, enabled: bool) -> Result<(), String> {
    EDITOR_WINDOW_SHADOW.store(enabled, Ordering::SeqCst);
    if !is_reference_mode() {
        apply_editor_window_shadow(&window, enabled);
    }
    Ok(())
}

#[tauri::command]
pub fn set_reference_shadow(window: WebviewWindow, enabled: bool) -> Result<(), String> {
    let desired = if enabled { 2 } else { 1 };
    if LAST_SHADOW_STATE.swap(desired, Ordering::SeqCst) == desired {
        return Ok(());
    }
    let prev_inner = window.inner_size().ok();
    let _ = window.set_shadow(enabled);
    #[cfg(target_os = "windows")]
    if let Ok(hwnd) = window.hwnd() {
        const DWMWA_BORDER_COLOR: u32 = 34;
        // 0xFFFFFFFF = DWMWA_COLOR_DEFAULT（跟随系统边框），0xFFFFFFFE = DWMWA_COLOR_NONE（彻底隐藏 Win11 1px 灰框）
        let border_color: u32 = if enabled { 0xFFFF_FFFF } else { 0xFFFF_FFFE };
        #[link(name = "dwmapi")]
        extern "system" {
            fn DwmSetWindowAttribute(
                hwnd: *mut core::ffi::c_void,
                dw_attribute: u32,
                pv_attribute: *const core::ffi::c_void,
                cb_attribute: u32,
            ) -> i32;
        }
        unsafe {
            let _ = DwmSetWindowAttribute(
                hwnd.0 as *mut core::ffi::c_void,
                DWMWA_BORDER_COLOR,
                &border_color as *const u32 as *const core::ffi::c_void,
                std::mem::size_of::<u32>() as u32,
            );
        }
    }
    // Windows 下切换无边框窗口阴影若引起内区尺寸漂移，仅在实际变化时回填原尺寸，避免无谓重排抽搐
    if is_reference_mode() {
        if let Some(size) = prev_inner {
            if window.inner_size().ok() != Some(size) {
                let _ = window.set_size(size);
            }
        }
    }
    Ok(())
}

/// Windows 10/11 原生毛玻璃（SetWindowCompositionAttribute + Win11 原生圆角 + 多参数实时可调，失焦不失效）。
///
/// - `effect`: `"acrylic"` 开启毛玻璃，`"none"` 关闭；
/// - `frost_style`: `"acrylic"`（亚克力强磨砂，state 4）或 `"blur"`（柔和通透模糊，state 3）；
/// - `frost_strength`: `0..=100`（`0%` 为极淡纯透毛玻璃，Alpha=`0x01`，不会关闭模糊）；
/// - `frost_tint`: `"auto"`（跟随浅/深色）| `"light"`（浅白）| `"dark"`（深烟）；
/// - `frost_corner`: `"round"`（8px 大圆角）| `"small"`（4px 小圆角）| `"square"`（直角）。
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub fn set_reference_window_effect(
    window: WebviewWindow,
    effect: String,
    dark_mode: Option<bool>,
    frost_strength: Option<u8>,
    frost_opacity: Option<u8>,
    blur_radius: Option<f32>,
    frost_style: Option<String>,
    frost_corner: Option<String>,
    frost_tint: Option<String>,
    header_glass: Option<crate::frost_glass::GlassLayerConfig>,
    header_rect: Option<crate::frost_glass::GlassRect>,
    keycap_glass: Option<crate::frost_glass::GlassLayerConfig>,
    keycap_rects: Option<Vec<crate::frost_glass::GlassRect>>,
) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        if let Ok(hwnd) = window.hwnd() {
            const DWMWA_USE_IMMERSIVE_DARK_MODE: u32 = 20;
            const DWMWA_WINDOW_CORNER_PREFERENCE: u32 = 33;
            const DWMWA_SYSTEMBACKDROP_TYPE: u32 = 38;
            const WCA_ACCENT_POLICY: u32 = 19;
            const ACCENT_DISABLED: u32 = 0;
            const ACCENT_ENABLE_BLURBEHIND: u32 = 3;
            const ACCENT_ENABLE_ACRYLICBLURBEHIND: u32 = 4;

            #[repr(C)]
            struct AccentPolicy {
                accent_state: u32,
                accent_flags: u32,
                gradient_color: u32,
                animation_id: u32,
            }

            #[repr(C)]
            struct WindowCompositionAttribData {
                attrib: u32,
                pv_data: *mut core::ffi::c_void,
                cb_data: usize,
            }

            #[link(name = "dwmapi")]
            extern "system" {
                fn DwmSetWindowAttribute(
                    hwnd: *mut core::ffi::c_void,
                    dw_attribute: u32,
                    pv_attribute: *const core::ffi::c_void,
                    cb_attribute: u32,
                ) -> i32;
            }

            #[link(name = "kernel32")]
            extern "system" {
                fn GetModuleHandleA(lp_module_name: *const u8) -> *mut core::ffi::c_void;
                fn GetProcAddress(
                    h_module: *mut core::ffi::c_void,
                    lp_proc_name: *const u8,
                ) -> *const core::ffi::c_void;
            }

            #[repr(C)]
            struct RtlOsVersionInfoW {
                dw_os_version_info_size: u32,
                dw_major_version: u32,
                dw_minor_version: u32,
                dw_build_number: u32,
                dw_platform_id: u32,
                sz_csd_version: [u16; 128],
            }

            type RtlGetVersionFn = unsafe extern "system" fn(*mut RtlOsVersionInfoW) -> i32;

            type SetWcaFn = unsafe extern "system" fn(
                *mut core::ffi::c_void,
                *mut WindowCompositionAttribData,
            ) -> i32;

            // 检测 Windows 11（Build >= 22000）；Win10 上 ACCENT_ENABLE_ACRYLICBLURBEHIND 拖动存在系统级卡顿，自动降级为流畅的 BLURBEHIND
            let is_win11 = unsafe {
                let ntdll = GetModuleHandleA(b"ntdll.dll\0".as_ptr());
                if ntdll.is_null() {
                    true
                } else {
                    let proc = GetProcAddress(ntdll, b"RtlGetVersion\0".as_ptr());
                    if proc.is_null() {
                        true
                    } else {
                        let rtl_get_ver: RtlGetVersionFn = core::mem::transmute(proc);
                        let mut info = RtlOsVersionInfoW {
                            dw_os_version_info_size: std::mem::size_of::<RtlOsVersionInfoW>() as u32,
                            dw_major_version: 0,
                            dw_minor_version: 0,
                            dw_build_number: 0,
                            dw_platform_id: 0,
                            sz_csd_version: [0u16; 128],
                        };
                        if rtl_get_ver(&mut info) == 0 {
                            info.dw_build_number >= 22000
                        } else {
                            true
                        }
                    }
                }
            };

            let effective_opacity = frost_opacity.unwrap_or(100).min(100);
            let is_frosted = effect == "acrylic" && effective_opacity > 0;
            let radius = blur_radius.unwrap_or(14.0).clamp(0.0, 30.0);
            let _ = frost_strength;
            let style = frost_style.as_deref().unwrap_or("acrylic");
            let corner = frost_corner.as_deref().unwrap_or("round");
            let tint = frost_tint.as_deref().unwrap_or("auto");

            let use_dark_tint = match tint {
                "dark" => true,
                "light" => false,
                _ => dark_mode.unwrap_or(false),
            };
            let dark_val: u32 = if use_dark_tint { 1 } else { 0 };
            // 始终关闭 DWMSBT_TRANSIENTWINDOW（避免系统 80% 浓底色且失焦自动失效）
            let dwm_backdrop_none: u32 = 1;
            // Win11 圆角偏好：1 = DONOTROUND, 2 = ROUND (8px), 3 = ROUNDSMALL (4px)
            // 非毛玻璃/胶囊态必须设为 DONOTROUND(1)，否则 Win11 DWM 会给透明宿主窗口套一层 8px 圆角矩形外壳与阴影，
            // 与内部 14px 胶囊圆角明显错位。
            let corner_pref: u32 = if !is_reference_mode() {
                2
            } else if !is_frosted {
                1
            } else {
                match corner {
                    "small" => 3,
                    "square" => 1,
                    _ => 2,
                }
            };

            let scale_factor = window.scale_factor().unwrap_or(1.0).max(0.5) as f32;
            let backdrop_layer = crate::frost_glass::GlassLayerConfig {
                enabled: is_frosted,
                blur_radius: radius,
                glass_opacity: (effective_opacity as f32) / 100.0,
            };
            let header_layer = header_glass.unwrap_or_default();
            let keycap_layer = keycap_glass.unwrap_or_default();
            let any_glass = is_reference_mode()
                && (backdrop_layer.enabled || header_layer.enabled || keycap_layer.enabled);

            // 优先使用 WinRT Windows.UI.Composition 三层独立电子玻璃引擎（底板 / 顶栏 / 键帽）
            let glass_used = crate::frost_glass::apply(
                hwnd.0 as isize,
                crate::frost_glass::GlassSceneConfig {
                    active: any_glass,
                    corner_pref,
                    scale_factor,
                    backdrop: backdrop_layer,
                    header: header_layer,
                    header_rect,
                    keycaps: keycap_layer,
                    keycap_rects: keycap_rects.unwrap_or_default(),
                },
            );

            // 若 HostBackdropBrush 已接管底托，主窗本身关闭 WCA_ACCENT_POLICY，避免双层模糊叠影；
            // 若在无 GPU 合成的远程桌面（RDP）下降级，则回退到 WCA_ACCENT_POLICY。
            let bgr: u32 = if use_dark_tint { 0x0022_201E } else { 0x00F2_F5F7 };
            let _ = style;
            let use_blur_behind = !is_win11;

            let accent_state = if !is_frosted || glass_used {
                ACCENT_DISABLED
            } else if use_blur_behind {
                ACCENT_ENABLE_BLURBEHIND
            } else {
                ACCENT_ENABLE_ACRYLICBLURBEHIND
            };

            let mut policy = AccentPolicy {
                accent_state,
                accent_flags: if is_frosted && !glass_used { 2 } else { 0 },
                gradient_color: if is_frosted && !glass_used && !use_blur_behind {
                    (1u32 << 24) | bgr
                } else {
                    0
                },
                animation_id: 0,
            };
            let mut data = WindowCompositionAttribData {
                attrib: WCA_ACCENT_POLICY,
                pv_data: &mut policy as *mut AccentPolicy as *mut core::ffi::c_void,
                cb_data: std::mem::size_of::<AccentPolicy>(),
            };

            unsafe {
                let raw_hwnd = hwnd.0 as *mut core::ffi::c_void;
                let _ = DwmSetWindowAttribute(
                    raw_hwnd,
                    DWMWA_USE_IMMERSIVE_DARK_MODE,
                    &dark_val as *const u32 as *const core::ffi::c_void,
                    std::mem::size_of::<u32>() as u32,
                );
                let _ = DwmSetWindowAttribute(
                    raw_hwnd,
                    DWMWA_SYSTEMBACKDROP_TYPE,
                    &dwm_backdrop_none as *const u32 as *const core::ffi::c_void,
                    std::mem::size_of::<u32>() as u32,
                );
                let _ = DwmSetWindowAttribute(
                    raw_hwnd,
                    DWMWA_WINDOW_CORNER_PREFERENCE,
                    &corner_pref as *const u32 as *const core::ffi::c_void,
                    std::mem::size_of::<u32>() as u32,
                );
                let user32 = GetModuleHandleA(b"user32.dll\0".as_ptr());
                if !user32.is_null() {
                    let proc = GetProcAddress(user32, b"SetWindowCompositionAttribute\0".as_ptr());
                    if !proc.is_null() {
                        let set_wca: SetWcaFn = core::mem::transmute(proc);
                        let _ = set_wca(raw_hwnd, &mut data);
                    }
                }
            }
        }
    }
    #[cfg(not(target_os = "windows"))]
    let _ = (
        window,
        effect,
        dark_mode,
        frost_strength,
        frost_opacity,
        blur_radius,
        frost_style,
        frost_corner,
        frost_tint,
        header_glass,
        header_rect,
        keycap_glass,
        keycap_rects,
    );
    Ok(())
}

#[tauri::command]
pub fn resize_reference_window(
    window: WebviewWindow,
    width: f64,
    height: f64,
    anchor_edge: Option<String>,
    dpr: Option<f64>,
) -> Result<(), String> {
    if !is_reference_mode() {
        return Ok(());
    }
    let win_scale = window.scale_factor().unwrap_or(1.0).max(0.5);
    // 优先采用 WebView2 实际 CSS devicePixelRatio，避免 Windows 11 26H2 或非整数 DPI（125%/175%）
    // 场景下宿主 scale_factor 与 WebView2 视口比例短暂/持续偏差导致右侧裁切；并用 ceil 向上取整防少 1px。
    let scale = dpr
        .filter(|d| d.is_finite() && *d >= 0.5 && *d <= 4.0)
        .unwrap_or(win_scale);
    let phys_w = (width.clamp(6.0, 2400.0) * scale).ceil().max(6.0) as u32;
    let phys_h = (height.clamp(24.0, 1600.0) * scale).ceil().max(24.0) as u32;
    let pos = window.outer_position().ok();
    let cur_x = pos.map(|p| p.x).unwrap_or(i32::MIN / 2);
    let cur_y = pos.map(|p| p.y).unwrap_or(i32::MIN / 2);

    #[cfg(target_os = "windows")]
    let mut clamped = win32::clamp_bounds_to_visible_monitor(cur_x, cur_y, phys_w, phys_h);
    #[cfg(not(target_os = "windows"))]
    let mut clamped = ReferenceBounds {
        x: cur_x,
        y: cur_y,
        width: phys_w,
        height: phys_h,
    };

    #[cfg(target_os = "windows")]
    if let Some(edge) = anchor_edge.as_deref() {
        let work = win32::get_monitor_work_area_for_rect(
            clamped.x,
            clamped.y,
            clamped.width,
            clamped.height,
        );
        if edge == "left" {
            clamped.x = work.left;
        } else if edge == "right" {
            clamped.x = (work.right - clamped.width as i32).max(work.left);
        }
    }
    #[cfg(not(target_os = "windows"))]
    let _ = anchor_edge;

    let _ = window.set_size(PhysicalSize {
        width: clamped.width,
        height: clamped.height,
    });
    let _ = window.set_position(PhysicalPosition {
        x: clamped.x,
        y: clamped.y,
    });
    crate::frost_glass::sync_position();
    Ok(())
}

#[tauri::command]
pub fn get_reference_edge_dock(window: WebviewWindow) -> Result<Option<String>, String> {
    if !is_reference_mode() {
        return Ok(None);
    }
    #[cfg(target_os = "windows")]
    {
        let scale = window.scale_factor().unwrap_or(1.0).max(0.5);
        let threshold = (14.0 * scale).round() as i32;
        let Ok(pos) = window.outer_position() else {
            return Ok(None);
        };
        let Ok(size) = window.outer_size() else {
            return Ok(None);
        };
        Ok(
            win32::detect_edge_dock_side(pos.x, pos.y, size.width, size.height, threshold)
                .map(|s| s.to_string()),
        )
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = window;
        Ok(None)
    }
}

#[tauri::command]
pub fn set_reference_click_through(window: WebviewWindow, enabled: bool) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    win32::set_click_through(&window, enabled);
    #[cfg(not(target_os = "windows"))]
    let _ = window.set_ignore_cursor_events(enabled);
    Ok(())
}

#[tauri::command]
pub fn set_reference_auto_switch(app: AppHandle, enabled: bool) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        if enabled && is_reference_mode() {
            win32::start_foreground_watcher(app);
        } else {
            win32::stop_foreground_watcher();
        }
    }
    #[cfg(not(target_os = "windows"))]
    let _ = (app, enabled);
    Ok(())
}

#[tauri::command]
pub fn set_reference_live_key_press(enabled: bool) -> Result<(), String> {
    LIVE_KEY_PRESS_ENABLED.store(enabled, Ordering::SeqCst);
    Ok(())
}

#[tauri::command]
pub fn reference_request_focus(window: WebviewWindow) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    win32::focus_for_search_atomic(&window);
    #[cfg(not(target_os = "windows"))]
    let _ = window;
    Ok(())
}

#[tauri::command]
pub fn reference_release_focus(window: WebviewWindow) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    win32::release_focus_to_previous(&window);
    #[cfg(not(target_os = "windows"))]
    let _ = window;
    Ok(())
}

#[tauri::command]
pub fn register_reference_hotkey(app: AppHandle, combo: String) -> HotkeyRegisterResult {
    #[cfg(target_os = "windows")]
    {
        win32::register_global_invoke_hotkey(app, &combo)
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = app;
        HotkeyRegisterResult {
            ok: false,
            conflict: false,
            combo,
            message: "全局快捷键暂仅支持 Windows".to_string(),
        }
    }
}

pub fn cleanup_on_exit() {
    HOTKEY_THREAD_STOP.store(true, Ordering::SeqCst);
    crate::keyboard_hid::stop();
    #[cfg(target_os = "windows")]
    win32::stop_foreground_watcher();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_hotkey_combo_parses_modifiers_and_keys() {
        let (mods, vk) = parse_hotkey_combo("Alt+Shift+K").unwrap();
        assert_eq!(mods, 0x4000 | 0x0001 | 0x0004);
        assert_eq!(vk, b'K' as u32);

        let (mods2, vk2) = parse_hotkey_combo("Ctrl+Alt+F9").unwrap();
        assert_eq!(mods2, 0x4000 | 0x0002 | 0x0001);
        assert_eq!(vk2, 0x78);

        let (mods3, vk3) = parse_hotkey_combo("Ctrl+Alt+`").unwrap();
        assert_eq!(mods3, 0x4000 | 0x0002 | 0x0001);
        assert_eq!(vk3, 0xC0);

        let (mods4, vk4) = parse_hotkey_combo("Alt+Shift+/").unwrap();
        assert_eq!(mods4, 0x4000 | 0x0001 | 0x0004);
        assert_eq!(vk4, 0xBF);

        assert!(parse_hotkey_combo("K").is_err());
        assert!(parse_hotkey_combo("Ctrl+Shift").is_err());
        assert!(parse_hotkey_combo("").is_err());
    }

    #[test]
    fn ensure_writable_mode_blocks_writes_in_reference_mode() {
        WINDOW_MODE.store(MODE_EDITOR, Ordering::SeqCst);
        assert!(ensure_writable_mode().is_ok());

        WINDOW_MODE.store(MODE_REFERENCE, Ordering::SeqCst);
        let err = ensure_writable_mode().unwrap_err();
        assert!(err.starts_with("ERR_REFERENCE_READ_ONLY"));

        WINDOW_MODE.store(MODE_EDITOR, Ordering::SeqCst);
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn detect_edge_dock_treats_flush_and_occluded_edges_as_docked() {
        let work = win32::RECT {
            left: 0,
            top: 0,
            right: 1920,
            bottom: 1040,
        };
        // 居中未贴边
        assert_eq!(
            win32::detect_edge_dock_side_in_work_area(work, 500, 600, 14),
            None
        );
        // 紧贴左边缘 & 被左边缘遮挡（拖出屏外）
        assert_eq!(
            win32::detect_edge_dock_side_in_work_area(work, 10, 600, 14),
            Some("left")
        );
        assert_eq!(
            win32::detect_edge_dock_side_in_work_area(work, -180, 600, 14),
            Some("left")
        );
        // 紧贴右边缘 & 被右边缘遮挡（拖出屏外）
        assert_eq!(
            win32::detect_edge_dock_side_in_work_area(work, 1315, 600, 14),
            Some("right")
        );
        assert_eq!(
            win32::detect_edge_dock_side_in_work_area(work, 1520, 600, 14),
            Some("right")
        );
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn probe_foreground_exe_works_on_windows() {
        let exe = win32::probe_current_foreground_exe_for_test();
        println!("PROBED_FOREGROUND_EXE={:?}", exe);
        if let Some(name) = exe {
            assert!(name.ends_with(".exe"));
        }
    }
}
