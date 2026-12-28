//! 原生窗口原位淡入淡出动效（对标 Argus `window_motion.rs` 与 `shell/flyout.rs`）。
//!
//! 工程原则：
//! - 零外部 crate，直接走 Win32 FFI（保持安装包 ~2.2 MB 轻量体积）；
//! - 显示/恢复采用 180ms 三次缓出，关闭/隐藏采用 140ms 二次缓入；
//! - 托盘浮窗采用 167ms 淡入、120ms 淡出，并设置 Win11 原生圆角；
//! - 静止状态立即剥离 `WS_EX_LAYERED`，零常驻合成开销；
//! - 严格遵循用户「界面动画」开关（`set_enabled(false)` 时瞬间完成无动画）。

use std::sync::atomic::{AtomicBool, Ordering};

static MOTION_ENABLED: AtomicBool = AtomicBool::new(true);

pub fn is_enabled() -> bool {
    MOTION_ENABLED.load(Ordering::Relaxed)
}

pub fn set_enabled(enabled: bool) {
    MOTION_ENABLED.store(enabled, Ordering::Relaxed);
}

#[cfg(target_os = "windows")]
mod win {
    use std::ffi::c_void;
    use std::thread;
    use std::time::{Duration, Instant};

    const GWL_EXSTYLE: i32 = -20;
    const WS_EX_LAYERED: isize = 0x0008_0000;
    const LWA_ALPHA: u32 = 0x0000_0002;
    const DWMWA_WINDOW_CORNER_PREFERENCE: u32 = 33;
    const DWMWCP_ROUND: u32 = 2;

    #[repr(C)]
    #[derive(Clone, Copy, Default)]
    pub struct Point {
        pub x: i32,
        pub y: i32,
    }

    #[repr(C)]
    #[derive(Clone, Copy, Default)]
    pub struct Rect {
        pub left: i32,
        pub top: i32,
        pub right: i32,
        pub bottom: i32,
    }

    #[repr(C)]
    struct MonitorInfo {
        cb_size: u32,
        rc_monitor: Rect,
        rc_work: Rect,
        dw_flags: u32,
    }

    const MONITOR_DEFAULTTONEAREST: u32 = 2;

    #[link(name = "user32")]
    unsafe extern "system" {
        fn GetWindowLongPtrW(hwnd: isize, n_index: i32) -> isize;
        fn SetWindowLongPtrW(hwnd: isize, n_index: i32, dw_new_long: isize) -> isize;
        fn SetLayeredWindowAttributes(hwnd: isize, cr_key: u32, b_alpha: u8, dw_flags: u32) -> i32;
        fn GetCursorPos(lp_point: *mut Point) -> i32;
        fn MonitorFromPoint(pt: Point, dw_flags: u32) -> isize;
        fn GetMonitorInfoW(h_monitor: isize, lpmi: *mut MonitorInfo) -> i32;
    }

    #[link(name = "dwmapi")]
    unsafe extern "system" {
        fn DwmSetWindowAttribute(
            hwnd: isize,
            dw_attribute: u32,
            pv_attribute: *const c_void,
            cb_attribute: u32,
        ) -> i32;
    }

    pub fn apply_rounded_corners(hwnd: isize) {
        let pref = DWMWCP_ROUND;
        unsafe {
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_WINDOW_CORNER_PREFERENCE,
                (&pref as *const u32).cast::<c_void>(),
                std::mem::size_of::<u32>() as u32,
            );
        }
    }

    pub fn set_alpha(hwnd: isize, alpha: Option<u8>) {
        unsafe {
            let style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            let is_layered = (style & WS_EX_LAYERED) != 0;
            match alpha {
                Some(a) => {
                    if !is_layered {
                        SetWindowLongPtrW(hwnd, GWL_EXSTYLE, style | WS_EX_LAYERED);
                    }
                    let _ = SetLayeredWindowAttributes(hwnd, 0, a, LWA_ALPHA);
                }
                None => {
                    if is_layered {
                        SetWindowLongPtrW(hwnd, GWL_EXSTYLE, style & !WS_EX_LAYERED);
                    }
                }
            }
        }
    }

    /// 阻塞式轻量整窗淡入/淡出（运行在短生命周期后台线程或退出路径上）。
    pub fn fade_sync(hwnd: isize, from: u8, to: u8, duration_ms: u64, ease_out: bool) {
        if !super::is_enabled() || duration_ms == 0 {
            if to == 255 {
                set_alpha(hwnd, None);
            } else {
                set_alpha(hwnd, Some(to));
            }
            return;
        }
        let duration = Duration::from_millis(duration_ms);
        let start = Instant::now();
        set_alpha(hwnd, Some(from));
        loop {
            let elapsed = start.elapsed();
            if elapsed >= duration {
                break;
            }
            let t = elapsed.as_secs_f64() / duration.as_secs_f64();
            let eased = if ease_out {
                1.0 - (1.0 - t).powi(3)
            } else {
                t * t
            };
            let val = (f64::from(from) + f64::from(i16::from(to) - i16::from(from)) * eased)
                .round()
                .clamp(0.0, 255.0) as u8;
            set_alpha(hwnd, Some(val));
            thread::sleep(Duration::from_millis(8));
        }
        if to == 255 {
            set_alpha(hwnd, None);
        } else {
            set_alpha(hwnd, Some(to));
        }
    }

    /// 计算托盘浮窗在当前光标所在显示器工作区内的锚点坐标（距任务栏与屏幕边缘保留 12px 呼吸间距）。
    pub fn compute_flyout_position(width_px: i32, height_px: i32, gap_px: i32) -> (i32, i32) {
        let mut cursor = Point::default();
        unsafe {
            let _ = GetCursorPos(&mut cursor);
        }
        let mut work = Rect {
            left: 0,
            top: 0,
            right: 1920,
            bottom: 1040,
        };
        unsafe {
            let monitor = MonitorFromPoint(cursor, MONITOR_DEFAULTTONEAREST);
            if monitor != 0 {
                let mut info = MonitorInfo {
                    cb_size: std::mem::size_of::<MonitorInfo>() as u32,
                    rc_monitor: Rect::default(),
                    rc_work: Rect::default(),
                    dw_flags: 0,
                };
                if GetMonitorInfoW(monitor, &mut info) != 0 {
                    work = info.rc_work;
                }
            }
        }
        let min_x = work.left + gap_px;
        let max_x = (work.right - width_px - gap_px).max(min_x);
        let x = (cursor.x - width_px / 2).clamp(min_x, max_x);

        let min_y = work.top + gap_px;
        let max_y = (work.bottom - height_px - gap_px).max(min_y);
        // 任务栏通常在底部：贴工作区底边上方 gap_px；若光标在顶部区域则贴顶边下方 gap_px
        let y = if cursor.y < (work.top + work.bottom) / 2 {
            min_y
        } else {
            max_y
        };
        (x, y)
    }
}

#[cfg(target_os = "windows")]
pub fn hwnd_of(window: &tauri::WebviewWindow) -> Option<isize> {
    window.hwnd().ok().map(|h| h.0 as isize)
}

#[cfg(not(target_os = "windows"))]
pub fn hwnd_of(_window: &tauri::WebviewWindow) -> Option<isize> {
    None
}

pub fn apply_rounded_corners(window: &tauri::WebviewWindow) {
    #[cfg(target_os = "windows")]
    if let Some(hwnd) = hwnd_of(window) {
        win::apply_rounded_corners(hwnd);
    }
    #[cfg(not(target_os = "windows"))]
    let _ = window;
}

pub fn set_alpha(window: &tauri::WebviewWindow, alpha: Option<u8>) {
    #[cfg(target_os = "windows")]
    if let Some(hwnd) = hwnd_of(window) {
        win::set_alpha(hwnd, alpha);
    }
    #[cfg(not(target_os = "windows"))]
    let _ = (window, alpha);
}

pub fn fade_in_async(window: &tauri::WebviewWindow, duration_ms: u64) {
    #[cfg(target_os = "windows")]
    if let Some(hwnd) = hwnd_of(window) {
        if !is_enabled() {
            win::set_alpha(hwnd, None);
            return;
        }
        win::set_alpha(hwnd, Some(0));
        std::thread::spawn(move || {
            win::fade_sync(hwnd, 0, 255, duration_ms, true);
        });
    }
    #[cfg(not(target_os = "windows"))]
    let _ = (window, duration_ms);
}

pub fn fade_out_then(window: &tauri::WebviewWindow, duration_ms: u64, on_done: impl FnOnce() + Send + 'static) {
    #[cfg(target_os = "windows")]
    if let Some(hwnd) = hwnd_of(window) {
        if !is_enabled() {
            on_done();
            return;
        }
        std::thread::spawn(move || {
            win::fade_sync(hwnd, 255, 0, duration_ms, false);
            on_done();
        });
        return;
    }
    #[cfg(not(target_os = "windows"))]
    let _ = (window, duration_ms);
    on_done();
}

pub fn compute_flyout_position(width_px: i32, height_px: i32, gap_px: i32) -> (i32, i32) {
    #[cfg(target_os = "windows")]
    {
        win::compute_flyout_position(width_px, height_px, gap_px)
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (width_px, height_px, gap_px);
        (100, 100)
    }
}

#[cfg(test)]
mod tests {
    use super::{is_enabled, set_enabled};

    #[test]
    fn toggle_window_motion_flag() {
        set_enabled(false);
        assert!(!is_enabled());
        set_enabled(true);
        assert!(is_enabled());
    }
}
