//! 按键按压次数聚合采集器（默认关闭，需用户在「活动历史 → 按键」主动开启）。
//!
//! 隐私边界：
//! - 仅统计标准 W3C `KeyboardEvent.code` 聚合计数（如 `KeyA -> 42`）；
//! - 不使用全局低级键盘钩子，不阻塞/拦截任何输入；
//! - 不转换字符、不记录按键顺序、时间戳或前台窗口标题。

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::{Mutex, OnceLock};

static TRACKING_ENABLED: AtomicBool = AtomicBool::new(false);
static TRACKER_GEN: AtomicU32 = AtomicU32::new(0);
static KEYPRESS_BUFFER: OnceLock<Mutex<HashMap<String, u64>>> = OnceLock::new();

fn buffer_slot() -> &'static Mutex<HashMap<String, u64>> {
    KEYPRESS_BUFFER.get_or_init(|| Mutex::new(HashMap::new()))
}

const KEY_TABLE: &[(i32, &str)] = &[
    // Function row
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
    // Number row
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
    (0x2D, "Insert"),
    (0x24, "Home"),
    (0x21, "PageUp"),
    // Top alpha row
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
    (0x2E, "Delete"),
    (0x23, "End"),
    (0x22, "PageDown"),
    // Home row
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
    // Bottom alpha row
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
    (0x26, "ArrowUp"),
    // Modifier / bottom row
    (0xA2, "ControlLeft"),
    (0x5B, "MetaLeft"),
    (0xA4, "AltLeft"),
    (0x20, "Space"),
    (0xA5, "AltRight"),
    (0x5C, "MetaRight"),
    (0x5D, "ContextMenu"),
    (0xA3, "ControlRight"),
    (0x25, "ArrowLeft"),
    (0x28, "ArrowDown"),
    (0x27, "ArrowRight"),
    // Numpad
    (0x60, "Numpad0"),
    (0x61, "Numpad1"),
    (0x62, "Numpad2"),
    (0x63, "Numpad3"),
    (0x64, "Numpad4"),
    (0x65, "Numpad5"),
    (0x66, "Numpad6"),
    (0x67, "Numpad7"),
    (0x68, "Numpad8"),
    (0x69, "Numpad9"),
    (0x6A, "NumpadMultiply"),
    (0x6B, "NumpadAdd"),
    (0x6D, "NumpadSubtract"),
    (0x6E, "NumpadDecimal"),
    (0x6F, "NumpadDivide"),
];

fn record_hits(buf: &Mutex<HashMap<String, u64>>, codes: &[&str]) {
    if codes.is_empty() {
        return;
    }
    if let Ok(mut guard) = buf.lock() {
        for code in codes {
            *guard.entry((*code).to_string()).or_insert(0) += 1;
        }
    }
}

fn drain_map(buf: &Mutex<HashMap<String, u64>>) -> HashMap<String, u64> {
    match buf.lock() {
        Ok(mut guard) => std::mem::take(&mut *guard),
        Err(_) => HashMap::new(),
    }
}

#[cfg(target_os = "windows")]
mod win32 {
    use super::*;
    use std::time::Duration;

    #[link(name = "user32")]
    extern "system" {
        fn GetAsyncKeyState(vkey: i32) -> i16;
    }

    pub fn spawn_listener(gen: u32) {
        std::thread::spawn(move || {
            let mut prev_down = vec![false; KEY_TABLE.len()];
            // 初始化当前按键按下态，避免开启瞬间把按住中的按键误计为一次按下
            for (idx, (vk, _)) in KEY_TABLE.iter().enumerate() {
                prev_down[idx] = unsafe { (GetAsyncKeyState(*vk) as u16 & 0x8000) != 0 };
            }
            let mut hits: Vec<&'static str> = Vec::with_capacity(8);
            while TRACKING_ENABLED.load(Ordering::SeqCst)
                && TRACKER_GEN.load(Ordering::SeqCst) == gen
            {
                hits.clear();
                for (idx, (vk, code)) in KEY_TABLE.iter().enumerate() {
                    let is_down = unsafe { (GetAsyncKeyState(*vk) as u16 & 0x8000) != 0 };
                    if is_down && !prev_down[idx] {
                        hits.push(*code);
                    }
                    prev_down[idx] = is_down;
                }
                if !hits.is_empty() {
                    record_hits(buffer_slot(), &hits);
                }
                std::thread::sleep(Duration::from_millis(16));
            }
        });
    }
}

#[tauri::command]
pub fn set_keypress_tracking_enabled(enabled: bool) -> Result<bool, String> {
    let gen = TRACKER_GEN.fetch_add(1, Ordering::SeqCst).wrapping_add(1);
    TRACKING_ENABLED.store(enabled, Ordering::SeqCst);
    #[cfg(target_os = "windows")]
    if enabled {
        win32::spawn_listener(gen);
    }
    #[cfg(not(target_os = "windows"))]
    let _ = gen;
    Ok(enabled)
}

#[tauri::command]
pub fn drain_keypress_counts() -> Result<HashMap<String, u64>, String> {
    Ok(drain_map(buffer_slot()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    #[test]
    fn key_table_has_unique_vks_and_codes() {
        let mut vks = HashSet::new();
        let mut codes = HashSet::new();
        for (vk, code) in KEY_TABLE {
            assert!(vks.insert(*vk), "duplicate vk: {vk:#x}");
            assert!(codes.insert(*code), "duplicate code: {code}");
        }
        assert!(codes.contains("KeyA"));
        assert!(codes.contains("Space"));
        assert!(codes.contains("ControlLeft"));
        assert!(codes.contains("ControlRight"));
        assert!(codes.contains("ShiftLeft"));
        assert!(codes.contains("AltLeft"));
        assert!(codes.contains("ArrowUp"));
        assert!(codes.contains("F12"));
    }

    #[test]
    fn record_and_drain_resets_buffer_atomically() {
        let buf = Mutex::new(HashMap::new());
        record_hits(&buf, &["KeyA", "KeyA", "Space"]);
        let first = drain_map(&buf);
        assert_eq!(first.get("KeyA"), Some(&2));
        assert_eq!(first.get("Space"), Some(&1));
        let second = drain_map(&buf);
        assert!(second.is_empty());
    }
}
