#[cfg(target_os = "windows")]
mod imp {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use std::ptr;

    const ERROR_ALREADY_EXISTS: u32 = 183;
    const SW_SHOW: i32 = 5;
    const SW_RESTORE: i32 = 9;
    type Handle = *mut core::ffi::c_void;
    type Hwnd = *mut core::ffi::c_void;

    #[link(name = "kernel32")]
    extern "system" {
        fn CreateMutexW(attrs: *mut core::ffi::c_void, owner: i32, name: *const u16) -> Handle;
        fn GetLastError() -> u32;
        fn CloseHandle(h: Handle) -> i32;
    }

    #[link(name = "user32")]
    extern "system" {
        fn FindWindowW(cls: *const u16, title: *const u16) -> Hwnd;
        fn IsIconic(hwnd: Hwnd) -> i32;
        fn ShowWindow(hwnd: Hwnd, cmd: i32) -> i32;
        fn SetForegroundWindow(hwnd: Hwnd) -> i32;
    }

    fn wide(s: &str) -> Vec<u16> {
        OsStr::new(s).encode_wide().chain(std::iter::once(0)).collect()
    }

    pub struct SingleInstanceGuard { handle: Handle }
    impl Drop for SingleInstanceGuard {
        fn drop(&mut self) {
            if !self.handle.is_null() {
                unsafe { CloseHandle(self.handle); }
                self.handle = ptr::null_mut();
            }
        }
    }

    pub fn try_acquire_named(name: &str) -> Option<SingleInstanceGuard> {
        let w = wide(name);
        unsafe {
            let h = CreateMutexW(ptr::null_mut(), 0, w.as_ptr());
            if h.is_null() { return Some(SingleInstanceGuard { handle: ptr::null_mut() }); }
            if GetLastError() == ERROR_ALREADY_EXISTS {
                CloseHandle(h);
                return None;
            }
            Some(SingleInstanceGuard { handle: h })
        }
    }

    pub fn focus_existing_window(title: &str) {
        let w = wide(title);
        unsafe {
            let hwnd = FindWindowW(ptr::null(), w.as_ptr());
            if !hwnd.is_null() {
                ShowWindow(hwnd, if IsIconic(hwnd) != 0 { SW_RESTORE } else { SW_SHOW });
                SetForegroundWindow(hwnd);
            }
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod imp {
    pub struct SingleInstanceGuard;
    pub fn try_acquire_named(_: &str) -> Option<SingleInstanceGuard> { Some(SingleInstanceGuard) }
    pub fn focus_existing_window(_: &str) {}
}

pub use imp::SingleInstanceGuard;

#[cfg(debug_assertions)]
const APP_MUTEX_NAME: &str = "Local\\MameKeyNote.Desktop.SingleInstance.Dev.v1";
#[cfg(not(debug_assertions))]
const APP_MUTEX_NAME: &str = "Local\\MameKeyNote.Desktop.SingleInstance.v1";
const MAIN_WINDOW_TITLE: &str = "MameKeyNote — 快捷键可视化记录工具";

pub fn acquire_or_focus_existing() -> Option<SingleInstanceGuard> {
    match imp::try_acquire_named(APP_MUTEX_NAME) {
        Some(guard) => Some(guard),
        None => {
            imp::focus_existing_window(MAIN_WINDOW_TITLE);
            None
        }
    }
}

#[cfg(test)]
mod tests {
    use super::imp::try_acquire_named;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn named_mutex_prevents_second_instance_until_guard_dropped() {
        let nanos = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
        let name = format!("Local\\MameKeyNote.Test.SingleInstance.{nanos}");
        let first = try_acquire_named(&name);
        assert!(first.is_some());
        #[cfg(target_os = "windows")]
        assert!(try_acquire_named(&name).is_none());
        drop(first);
        assert!(try_acquire_named(&name).is_some());
    }
}
