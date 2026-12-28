//! 机械键盘换层状态监听：通过 QMK Raw HID（usage page 0xFF60）读固件当前生效层。
//!
//! 协议（ny43 固件）：宿主发 `[0x20, 0…]` 32 字节即订阅，键盘此后每次换层推送 32 字节：
//! `[0]=0x20`，`[1]=当前生效层`，`[2..5]=layer_state`，`[6..9]=default_layer_state`（大端）。
//! 固件在没人订阅时不推送，所以打开设备后先发一次订阅。

use serde::Serialize;
use std::sync::atomic::{AtomicU32, Ordering};
use tauri::{AppHandle, Emitter};

static LISTENER_GEN: AtomicU32 = AtomicU32::new(0);

const EVENT_LIVE_LAYER: &str = "reference://live-layer";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct LiveLayerEvent {
    layer: u8,
}

/// 进入查阅模式时调用；重复调用会换代重启旧线程。
pub fn start(app: AppHandle) {
    let gen = LISTENER_GEN.fetch_add(1, Ordering::SeqCst).wrapping_add(1);
    std::thread::spawn(move || {
        #[cfg(target_os = "windows")]
        win32::listen(app, gen);
        #[cfg(not(target_os = "windows"))]
        let _ = (app, gen);
    });
}

/// 退出查阅模式时调用。
pub fn stop() {
    LISTENER_GEN.fetch_add(1, Ordering::SeqCst);
}

#[cfg(target_os = "windows")]
mod win32 {
    use super::*;
    use std::ffi::c_void;
    use std::mem::zeroed;
    use std::ptr::{null, null_mut};
    use std::time::Duration;

    type HANDLE = *mut c_void;
    type BOOL = i32;

    const KEYBOARD_VID: &str = "vid_aaaa";
    const KEYBOARD_PID: &str = "pid_aada";
    const RAW_HID_USAGE_PAGE: u16 = 0xFF60;
    const CMD_LAYER_STATE: u8 = 0x20;
    const RAW_REPORT_LEN: usize = 32;
    // HID 写报告缓冲区首字节是 report id（0），后面才是 32 字节负载
    const OUTPUT_REPORT_LEN: usize = RAW_REPORT_LEN + 1;

    const DIGCF_PRESENT: u32 = 0x02;
    const DIGCF_DEVICEINTERFACE: u32 = 0x10;
    const GENERIC_READ: u32 = 0x8000_0000;
    const GENERIC_WRITE: u32 = 0x4000_0000;
    const FILE_SHARE_RW: u32 = 0x03;
    const OPEN_EXISTING: u32 = 3;
    const FILE_FLAG_OVERLAPPED: u32 = 0x4000_0000;
    const ERROR_IO_PENDING: i32 = 997;
    const WAIT_OBJECT_0: u32 = 0;
    const WAIT_TIMEOUT: u32 = 258;
    const POLL_SLICE_MS: u32 = 200;

    const INVALID_HANDLE_VALUE: HANDLE = !0usize as HANDLE;

    #[repr(C)]
    #[derive(Clone, Copy)]
    struct GUID {
        data1: u32,
        data2: u16,
        data3: u16,
        data4: [u8; 8],
    }

    // {4D1E55B2-F16F-11CF-88CB-001111000030}：HID 设备接口类 GUID
    const HID_INTERFACE_GUID: GUID = GUID {
        data1: 0x4D1E_55B2,
        data2: 0xF16F,
        data3: 0x11CF,
        data4: [0x88, 0xCB, 0x00, 0x11, 0x11, 0x00, 0x00, 0x30],
    };

    #[repr(C)]
    struct SP_DEVICE_INTERFACE_DATA {
        cb_size: u32,
        interface_class_guid: GUID,
        flags: u32,
        // ULONG_PTR Reserved：漏了它 cbSize 会少 8 字节，枚举直接报 ERROR_INVALID_USER_BUFFER
        reserved: usize,
    }

    #[repr(C)]
    struct HIDP_CAPS {
        usage: u16,
        usage_page: u16,
        input_report_byte_length: u16,
        output_report_byte_length: u16,
        feature_report_byte_length: u16,
        reserved: [u16; 17],
        number_link_collection_nodes: u16,
        number_input_button_caps: u16,
        number_input_value_caps: u16,
        number_input_data_indices: u16,
        number_output_button_caps: u16,
        number_output_value_caps: u16,
        number_output_data_indices: u16,
        number_feature_button_caps: u16,
        number_feature_value_caps: u16,
        number_feature_data_indices: u16,
    }

    #[repr(C)]
    struct OVERLAPPED {
        internal: usize,
        internal_high: usize,
        offset: u32,
        offset_high: u32,
        event: HANDLE,
    }

    #[link(name = "setupapi")]
    extern "system" {
        fn SetupDiGetClassDevsW(
            class_guid: *const GUID,
            enumerator: *const u16,
            hwnd_parent: *mut c_void,
            flags: u32,
        ) -> HANDLE;
        fn SetupDiEnumDeviceInterfaces(
            device_info_set: HANDLE,
            device_info: *mut c_void,
            interface_class_guid: *const GUID,
            member_index: u32,
            device_interface_data: *mut SP_DEVICE_INTERFACE_DATA,
        ) -> BOOL;
        fn SetupDiGetDeviceInterfaceDetailW(
            device_info_set: HANDLE,
            device_interface_data: *mut SP_DEVICE_INTERFACE_DATA,
            detail_data: *mut c_void,
            detail_data_size: u32,
            required_size: *mut u32,
            device_info: *mut c_void,
        ) -> BOOL;
        fn SetupDiDestroyDeviceInfoList(device_info_set: HANDLE) -> BOOL;
    }

    #[link(name = "hid")]
    extern "system" {
        fn HidD_GetPreparsedData(hid_device: HANDLE, preparsed_data: *mut *mut c_void) -> BOOL;
        fn HidP_GetCaps(preparsed_data: *mut c_void, capabilities: *mut HIDP_CAPS) -> i32;
        fn HidD_FreePreparsedData(preparsed_data: *mut c_void) -> BOOL;
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn CreateFileW(
            file_name: *const u16,
            desired_access: u32,
            share_mode: u32,
            security_attributes: *mut c_void,
            creation_disposition: u32,
            flags_and_attributes: u32,
            template_file: HANDLE,
        ) -> HANDLE;
        fn CloseHandle(handle: HANDLE) -> BOOL;
        fn CreateEventW(
            event_attributes: *mut c_void,
            manual_reset: BOOL,
            initial_state: BOOL,
            name: *const u16,
        ) -> HANDLE;
        fn ResetEvent(event: HANDLE) -> BOOL;
        fn WaitForSingleObject(handle: HANDLE, milliseconds: u32) -> u32;
        fn ReadFile(
            file: HANDLE,
            buffer: *mut c_void,
            bytes_to_read: u32,
            bytes_read: *mut u32,
            overlapped: *mut OVERLAPPED,
        ) -> BOOL;
        fn WriteFile(
            file: HANDLE,
            buffer: *const c_void,
            bytes_to_write: u32,
            bytes_written: *mut u32,
            overlapped: *mut OVERLAPPED,
        ) -> BOOL;
        fn GetOverlappedResult(
            file: HANDLE,
            overlapped: *mut OVERLAPPED,
            bytes_transferred: *mut u32,
            wait: BOOL,
        ) -> BOOL;
        fn CancelIoEx(file: HANDLE, overlapped: *mut OVERLAPPED) -> BOOL;
    }

    struct RawHidDevice {
        handle: HANDLE,
        event: HANDLE,
    }

    impl RawHidDevice {
        fn close(&self) {
            unsafe {
                CancelIoEx(self.handle, null_mut());
                CloseHandle(self.event);
                CloseHandle(self.handle);
            }
        }
    }

    enum ReadOutcome {
        Layer(u8),
        Ignored,
        Gone,
        Stopped,
    }

    fn wide_path_is_keyboard(path: &[u16]) -> bool {
        let s: String = path
            .iter()
            .take_while(|&&c| c != 0)
            .map(|&c| char::from_u32(c as u32).unwrap_or('\0'))
            .collect::<String>()
            .to_ascii_lowercase();
        s.contains(KEYBOARD_VID) && s.contains(KEYBOARD_PID)
    }

    fn is_raw_hid_interface(handle: HANDLE) -> bool {
        unsafe {
            let mut preparsed: *mut c_void = null_mut();
            if HidD_GetPreparsedData(handle, &mut preparsed) == 0 || preparsed.is_null() {
                return false;
            }
            let mut caps: HIDP_CAPS = zeroed();
            let status = HidP_GetCaps(preparsed, &mut caps);
            HidD_FreePreparsedData(preparsed);
            status == 0x0011_0000 && caps.usage_page == RAW_HID_USAGE_PAGE
        }
    }

    /// 枚举 HID 设备接口，挑出 VID/PID 匹配且 usage page 为 Raw HID 的那个并打开。
    fn open_target() -> Option<RawHidDevice> {
        unsafe {
            let set = SetupDiGetClassDevsW(
                &HID_INTERFACE_GUID,
                null(),
                null_mut(),
                DIGCF_PRESENT | DIGCF_DEVICEINTERFACE,
            );
            if set.is_null() || set == INVALID_HANDLE_VALUE {
                return None;
            }

            let mut result = None;
            let mut index = 0u32;
            while result.is_none() {
                let mut iface: SP_DEVICE_INTERFACE_DATA = zeroed();
                iface.cb_size = std::mem::size_of::<SP_DEVICE_INTERFACE_DATA>() as u32;
                if SetupDiEnumDeviceInterfaces(set, null_mut(), &HID_INTERFACE_GUID, index, &mut iface)
                    == 0
                {
                    break;
                }
                index += 1;

                let mut required = 0u32;
                SetupDiGetDeviceInterfaceDetailW(
                    set,
                    &mut iface,
                    null_mut(),
                    0,
                    &mut required,
                    null_mut(),
                );
                if required == 0 {
                    continue;
                }
                // 用 u64 数组保证 8 字节对齐，cbSize 在 64 位下是 8
                let words = (required as usize + 7) / 8;
                let mut detail: Vec<u64> = vec![0; words];
                let detail_size: u32 = if cfg!(target_pointer_width = "64") { 8 } else { 6 };
                *(detail.as_mut_ptr() as *mut u32) = detail_size;
                if SetupDiGetDeviceInterfaceDetailW(
                    set,
                    &mut iface,
                    detail.as_mut_ptr() as *mut c_void,
                    required,
                    null_mut(),
                    null_mut(),
                ) == 0
                {
                    continue;
                }

                let path_ptr = (detail.as_ptr() as *const u8).add(4) as *const u16;
                let mut len = 0usize;
                while *path_ptr.add(len) != 0 && len < (required as usize) {
                    len += 1;
                }
                let path = std::slice::from_raw_parts(path_ptr, len + 1);
                if !wide_path_is_keyboard(path) {
                    continue;
                }

                let handle = CreateFileW(
                    path.as_ptr(),
                    GENERIC_READ | GENERIC_WRITE,
                    FILE_SHARE_RW,
                    null_mut(),
                    OPEN_EXISTING,
                    FILE_FLAG_OVERLAPPED,
                    null_mut(),
                );
                if handle == INVALID_HANDLE_VALUE {
                    continue;
                }
                if !is_raw_hid_interface(handle) {
                    CloseHandle(handle);
                    continue;
                }
                let event = CreateEventW(null_mut(), 0, 0, null());
                if event.is_null() {
                    CloseHandle(handle);
                    continue;
                }
                result = Some(RawHidDevice { handle, event });
            }
            SetupDiDestroyDeviceInfoList(set);
            result
        }
    }

    /// 发一次 0x20 查询：固件把它当成订阅开关，之后换层会主动推送。
    fn subscribe(dev: &RawHidDevice) {
        let mut buf = [0u8; OUTPUT_REPORT_LEN];
        buf[1] = CMD_LAYER_STATE;
        unsafe {
            let mut ov: OVERLAPPED = zeroed();
            ov.event = dev.event;
            let mut written = 0u32;
            ResetEvent(dev.event);
            let ok = WriteFile(
                dev.handle,
                buf.as_ptr() as *const c_void,
                OUTPUT_REPORT_LEN as u32,
                &mut written,
                &mut ov,
            );
            if ok == 0 && std::io::Error::last_os_error().raw_os_error() != Some(ERROR_IO_PENDING) {
                return;
            }
            if WaitForSingleObject(dev.event, 1000) == WAIT_OBJECT_0 {
                let mut done = 0u32;
                GetOverlappedResult(dev.handle, &mut ov, &mut done, 0);
            } else {
                CancelIoEx(dev.handle, &mut ov);
            }
        }
    }

    fn parse_layer_report(data: &[u8]) -> Option<u8> {
        if data.len() >= 10 && data[0] == CMD_LAYER_STATE {
            return Some(data[1]);
        }
        // 某些 Windows 路径会把 report id 0 一并带回来
        if data.len() >= 11 && data[0] == 0 && data[1] == CMD_LAYER_STATE {
            return Some(data[2]);
        }
        None
    }

    fn read_layer(dev: &RawHidDevice, gen: u32) -> ReadOutcome {
        let mut buf = [0u8; 64];
        unsafe {
            let mut ov: OVERLAPPED = zeroed();
            ov.event = dev.event;
            let mut read = 0u32;
            ResetEvent(dev.event);
            let ok = ReadFile(
                dev.handle,
                buf.as_mut_ptr() as *mut c_void,
                64,
                &mut read,
                &mut ov,
            );
            if ok == 0 {
                if std::io::Error::last_os_error().raw_os_error() != Some(ERROR_IO_PENDING) {
                    return ReadOutcome::Gone;
                }
                loop {
                    match WaitForSingleObject(dev.event, POLL_SLICE_MS) {
                        WAIT_OBJECT_0 => break,
                        WAIT_TIMEOUT => {
                            if LISTENER_GEN.load(Ordering::SeqCst) != gen {
                                CancelIoEx(dev.handle, &mut ov);
                                return ReadOutcome::Stopped;
                            }
                        }
                        _ => {
                            CancelIoEx(dev.handle, &mut ov);
                            return ReadOutcome::Gone;
                        }
                    }
                }
                let mut done = 0u32;
                if GetOverlappedResult(dev.handle, &mut ov, &mut done, 0) == 0 {
                    return ReadOutcome::Gone;
                }
                read = done;
            }
            match parse_layer_report(&buf[..read as usize]) {
                Some(layer) => ReadOutcome::Layer(layer),
                None => ReadOutcome::Ignored,
            }
        }
    }

    pub fn listen(app: AppHandle, gen: u32) {
        let mut last: Option<u8> = None;
        loop {
            if LISTENER_GEN.load(Ordering::SeqCst) != gen {
                return;
            }
            match open_target() {
                Some(dev) => {
                    subscribe(&dev);
                    loop {
                        if LISTENER_GEN.load(Ordering::SeqCst) != gen {
                            dev.close();
                            return;
                        }
                        match read_layer(&dev, gen) {
                            ReadOutcome::Layer(layer) => {
                                if last != Some(layer) {
                                    last = Some(layer);
                                    let _ = app.emit(EVENT_LIVE_LAYER, LiveLayerEvent { layer });
                                }
                            }
                            ReadOutcome::Ignored => {}
                            ReadOutcome::Gone => break,
                            ReadOutcome::Stopped => {
                                dev.close();
                                return;
                            }
                        }
                    }
                    dev.close();
                }
                None => {
                    if last != Some(0) {
                        last = Some(0);
                        let _ = app.emit(EVENT_LIVE_LAYER, LiveLayerEvent { layer: 0 });
                    }
                    // 键盘没插或没跑带订阅的固件：每 500ms 重试一次，换代可打断
                    for _ in 0..5 {
                        if LISTENER_GEN.load(Ordering::SeqCst) != gen {
                            return;
                        }
                        std::thread::sleep(Duration::from_millis(100));
                    }
                }
            }
        }
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn parses_layer_report_without_report_id() {
            let data = [0x20, 0x01, 0, 0, 0, 0x02, 0, 0, 0, 0x01, 0];
            assert_eq!(parse_layer_report(&data), Some(1));
        }

        #[test]
        fn parses_layer_report_with_report_id_prefix() {
            let data = [0x00, 0x20, 0x00, 0, 0, 0, 0, 0, 0, 0x01, 0];
            assert_eq!(parse_layer_report(&data), Some(0));
        }

        #[test]
        fn rejects_other_reports() {
            let data = [0xFF, 0x01, 0, 0, 0, 0, 0, 0, 0, 0];
            assert_eq!(parse_layer_report(&data), None);
        }

        /// 需要真机：插着跑 ny43 新固件的键盘时，订阅后应立刻收到一条层状态报告。
        #[test]
        #[ignore = "需要插着 ny43 键盘"]
        fn reads_live_layer_from_keyboard() {
            let Some(dev) = open_target() else {
                panic!("没找到 0xAAAA:0xAADA 的 raw HID 接口");
            };
            let gen = LISTENER_GEN.load(Ordering::SeqCst).wrapping_add(1);
            LISTENER_GEN.store(gen, Ordering::SeqCst);
            subscribe(&dev);
            let watchdog_gen = gen;
            let _watchdog = std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(2000));
                if LISTENER_GEN.load(Ordering::SeqCst) == watchdog_gen {
                    LISTENER_GEN.fetch_add(1, Ordering::SeqCst);
                }
            });
            let outcome = read_layer(&dev, gen);
            LISTENER_GEN.fetch_add(1, Ordering::SeqCst);
            dev.close();
            match outcome {
                ReadOutcome::Layer(layer) => assert!(layer < 32, "层号越界：{layer}"),
                ReadOutcome::Stopped => panic!("2 秒内没有应答层状态查询"),
                _ => panic!("读到的不是层状态报告"),
            }
        }
    }
}
