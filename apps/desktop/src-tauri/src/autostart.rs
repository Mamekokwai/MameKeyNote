//! Windows 开机自启动管理（读写当前用户注册表 `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`）。
//! 无需管理员权限，同时兼容安装版与便携版，并支持 `--autostart` 静默启动到系统托盘。

use serde::Serialize;

pub const AUTOSTART_ARG: &str = "--autostart";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AutostartStatus {
    pub enabled: bool,
    pub silent: bool,
    pub supported: bool,
}

/// 判断当前进程是否通过开机自启动静默参数启动。
pub fn is_autostart_launch() -> bool {
    std::env::args().any(|arg| arg == AUTOSTART_ARG)
}

fn format_run_command(exe_path: &str, silent: bool) -> String {
    if silent {
        format!("\"{exe_path}\" {AUTOSTART_ARG}")
    } else {
        format!("\"{exe_path}\"")
    }
}

fn parse_silent_flag(cmd: &str) -> bool {
    cmd.split_whitespace().any(|tok| tok == AUTOSTART_ARG)
}

#[cfg(target_os = "windows")]
mod win_impl {
    use super::{format_run_command, parse_silent_flag, AutostartStatus};
    use std::ffi::OsStr;
    use std::os::windows::ffi::{OsStrExt, OsStringExt};
    use std::ptr;

    type HKEY = *mut core::ffi::c_void;
    type LSTATUS = i32;

    const HKEY_CURRENT_USER: HKEY = 0x8000_0001usize as HKEY;
    const KEY_READ: u32 = 0x20019;
    const KEY_SET_VALUE: u32 = 0x0002;
    const REG_SZ: u32 = 1;
    const ERROR_SUCCESS: LSTATUS = 0;
    const ERROR_FILE_NOT_FOUND: LSTATUS = 2;

    const RUN_SUBKEY: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";
    const VALUE_NAME: &str = "MameKeyNote";

    #[link(name = "advapi32")]
    extern "system" {
        fn RegOpenKeyExW(
            hkey: HKEY,
            sub_key: *const u16,
            options: u32,
            sam_desired: u32,
            result: *mut HKEY,
        ) -> LSTATUS;
        fn RegCreateKeyExW(
            hkey: HKEY,
            sub_key: *const u16,
            reserved: u32,
            class: *const u16,
            options: u32,
            sam_desired: u32,
            security_attributes: *const core::ffi::c_void,
            result: *mut HKEY,
            disposition: *mut u32,
        ) -> LSTATUS;
        fn RegQueryValueExW(
            hkey: HKEY,
            value_name: *const u16,
            reserved: *const u32,
            value_type: *mut u32,
            data: *mut u8,
            data_len: *mut u32,
        ) -> LSTATUS;
        fn RegSetValueExW(
            hkey: HKEY,
            value_name: *const u16,
            reserved: u32,
            value_type: u32,
            data: *const u8,
            cb_data: u32,
        ) -> LSTATUS;
        fn RegDeleteValueW(hkey: HKEY, value_name: *const u16) -> LSTATUS;
        fn RegCloseKey(hkey: HKEY) -> LSTATUS;
    }

    fn to_wide_null(s: &str) -> Vec<u16> {
        OsStr::new(s)
            .encode_wide()
            .chain(std::iter::once(0))
            .collect()
    }

    pub fn get_status() -> Result<AutostartStatus, String> {
        let subkey_w = to_wide_null(RUN_SUBKEY);
        let value_w = to_wide_null(VALUE_NAME);
        let mut hkey: HKEY = ptr::null_mut();

        let open_res = unsafe {
            RegOpenKeyExW(HKEY_CURRENT_USER, subkey_w.as_ptr(), 0, KEY_READ, &mut hkey)
        };
        if open_res == ERROR_FILE_NOT_FOUND {
            return Ok(AutostartStatus {
                enabled: false,
                silent: false,
                supported: true,
            });
        }
        if open_res != ERROR_SUCCESS {
            return Err(format!("读取开机自启注册表项失败（错误码 {open_res}）"));
        }

        let mut value_type: u32 = 0;
        let mut byte_len: u32 = 0;
        let query_len = unsafe {
            RegQueryValueExW(
                hkey,
                value_w.as_ptr(),
                ptr::null(),
                &mut value_type,
                ptr::null_mut(),
                &mut byte_len,
            )
        };
        if query_len == ERROR_FILE_NOT_FOUND || byte_len == 0 {
            unsafe {
                RegCloseKey(hkey);
            }
            return Ok(AutostartStatus {
                enabled: false,
                silent: false,
                supported: true,
            });
        }
        if query_len != ERROR_SUCCESS {
            unsafe {
                RegCloseKey(hkey);
            }
            return Err(format!("读取开机自启键值长度失败（错误码 {query_len}）"));
        }

        let u16_len = (byte_len as usize).div_ceil(2);
        let mut buf = vec![0u16; u16_len];
        let mut actual_bytes = (buf.len() * 2) as u32;
        let query_val = unsafe {
            RegQueryValueExW(
                hkey,
                value_w.as_ptr(),
                ptr::null(),
                &mut value_type,
                buf.as_mut_ptr() as *mut u8,
                &mut actual_bytes,
            )
        };
        unsafe {
            RegCloseKey(hkey);
        }
        if query_val != ERROR_SUCCESS {
            return Err(format!("读取开机自启键值失败（错误码 {query_val}）"));
        }

        let end = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
        let cmd = std::ffi::OsString::from_wide(&buf[..end])
            .to_string_lossy()
            .trim()
            .to_string();
        if cmd.is_empty() {
            return Ok(AutostartStatus {
                enabled: false,
                silent: false,
                supported: true,
            });
        }

        Ok(AutostartStatus {
            enabled: true,
            silent: parse_silent_flag(&cmd),
            supported: true,
        })
    }

    pub fn set_config(enabled: bool, silent: bool) -> Result<AutostartStatus, String> {
        let subkey_w = to_wide_null(RUN_SUBKEY);
        let value_w = to_wide_null(VALUE_NAME);
        let mut hkey: HKEY = ptr::null_mut();

        let open_res = unsafe {
            RegCreateKeyExW(
                HKEY_CURRENT_USER,
                subkey_w.as_ptr(),
                0,
                ptr::null(),
                0,
                KEY_SET_VALUE | KEY_READ,
                ptr::null(),
                &mut hkey,
                ptr::null_mut(),
            )
        };
        if open_res != ERROR_SUCCESS {
            return Err(format!("打开开机自启注册表项失败（错误码 {open_res}）"));
        }

        let result = if enabled {
            let exe = std::env::current_exe()
                .map_err(|e| format!("获取当前可执行文件路径失败：{e}"))?;
            let exe_str = exe.to_string_lossy();
            let cmd = format_run_command(&exe_str, silent);
            let wide = to_wide_null(&cmd);
            let bytes = (wide.len() * 2) as u32;
            let set_res = unsafe {
                RegSetValueExW(
                    hkey,
                    value_w.as_ptr(),
                    0,
                    REG_SZ,
                    wide.as_ptr() as *const u8,
                    bytes,
                )
            };
            if set_res != ERROR_SUCCESS {
                Err(format!("写入开机自启配置失败（错误码 {set_res}）"))
            } else {
                Ok(AutostartStatus {
                    enabled: true,
                    silent,
                    supported: true,
                })
            }
        } else {
            let del_res = unsafe { RegDeleteValueW(hkey, value_w.as_ptr()) };
            if del_res != ERROR_SUCCESS && del_res != ERROR_FILE_NOT_FOUND {
                Err(format!("取消开机自启失败（错误码 {del_res}）"))
            } else {
                Ok(AutostartStatus {
                    enabled: false,
                    silent: false,
                    supported: true,
                })
            }
        };

        unsafe {
            RegCloseKey(hkey);
        }
        result
    }
}

#[cfg(not(target_os = "windows"))]
mod win_impl {
    use super::AutostartStatus;

    pub fn get_status() -> Result<AutostartStatus, String> {
        Ok(AutostartStatus {
            enabled: false,
            silent: false,
            supported: false,
        })
    }

    pub fn set_config(_enabled: bool, _silent: bool) -> Result<AutostartStatus, String> {
        Err("当前系统暂不支持通过注册表配置开机自启".to_string())
    }
}

#[tauri::command]
pub fn get_autostart_status() -> Result<AutostartStatus, String> {
    win_impl::get_status()
}

#[tauri::command]
pub fn set_autostart_config(enabled: bool, silent: bool) -> Result<AutostartStatus, String> {
    win_impl::set_config(enabled, silent)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn format_and_parse_autostart_command() {
        let normal = format_run_command("C:\\Program Files\\MameKeyNote\\MameKeyNote.exe", false);
        assert_eq!(normal, "\"C:\\Program Files\\MameKeyNote\\MameKeyNote.exe\"");
        assert!(!parse_silent_flag(&normal));

        let silent = format_run_command("C:\\Program Files\\MameKeyNote\\MameKeyNote.exe", true);
        assert_eq!(
            silent,
            "\"C:\\Program Files\\MameKeyNote\\MameKeyNote.exe\" --autostart"
        );
        assert!(parse_silent_flag(&silent));
    }
}
