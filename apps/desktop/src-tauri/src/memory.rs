//! Windows 进程树工作集（Working Set）按需回收模块。
//!
//! 当主窗口最小化、失焦闲置或启动冷页沉淀后，递归扫描当前宿主进程及其派生的
//! WebView2 子进程（Renderer / GPU / Manager / Network Utility），调用 Win32
//! `SetProcessWorkingSetSize(-1, -1)` 提示系统将冷内存页移出活跃工作集，
//! 不丢失任何前端状态，切回窗口时毫秒级恢复。

use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Duration;

static TRIM_GENERATION: AtomicU64 = AtomicU64::new(0);

/// 纯逻辑：根据 `(pid, parent_pid)` 表收集 `root_pid` 的全部后代 PID（含循环保护）。
pub fn collect_descendant_pids(root_pid: u32, pairs: &[(u32, u32)]) -> Vec<u32> {
    let mut children_map: HashMap<u32, Vec<u32>> = HashMap::new();
    for &(pid, ppid) in pairs {
        if pid == 0 || pid == ppid {
            continue;
        }
        children_map.entry(ppid).or_default().push(pid);
    }

    let mut visited = HashSet::new();
    visited.insert(root_pid);
    let mut stack = vec![root_pid];
    let mut result = Vec::new();

    while let Some(curr) = stack.pop() {
        if let Some(children) = children_map.get(&curr) {
            for &child in children {
                if visited.insert(child) {
                    result.push(child);
                    stack.push(child);
                }
            }
        }
    }
    result
}

#[cfg(target_os = "windows")]
mod imp {
    use super::collect_descendant_pids;
    use std::ffi::c_void;
    use std::mem::{size_of, zeroed};

    type Handle = *mut c_void;

    const INVALID_HANDLE_VALUE: Handle = (-1isize) as Handle;
    const TH32CS_SNAPPROCESS: u32 = 0x0000_0002;
    const PROCESS_SET_QUOTA: u32 = 0x0100;
    const PROCESS_QUERY_LIMITED_INFORMATION: u32 = 0x1000;

    #[repr(C)]
    struct ProcessEntry32W {
        dw_size: u32,
        cnt_usage: u32,
        th32_process_id: u32,
        th32_default_heap_id: usize,
        th32_module_id: u32,
        cnt_threads: u32,
        th32_parent_process_id: u32,
        pc_pri_class_base: i32,
        dw_flags: u32,
        sz_exe_file: [u16; 260],
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn GetCurrentProcess() -> Handle;
        fn OpenProcess(desired_access: u32, inherit_handle: i32, process_id: u32) -> Handle;
        fn CloseHandle(handle: Handle) -> i32;
        fn SetProcessWorkingSetSize(
            process: Handle,
            min_working_set_size: usize,
            max_working_set_size: usize,
        ) -> i32;
        fn CreateToolhelp32Snapshot(flags: u32, th32_process_id: u32) -> Handle;
        fn Process32FirstW(snapshot: Handle, entry: *mut ProcessEntry32W) -> i32;
        fn Process32NextW(snapshot: Handle, entry: *mut ProcessEntry32W) -> i32;
    }

    fn snapshot_process_pairs() -> Vec<(u32, u32)> {
        let mut pairs = Vec::new();
        unsafe {
            let snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
            if snap.is_null() || snap == INVALID_HANDLE_VALUE {
                return pairs;
            }
            let mut entry: ProcessEntry32W = zeroed();
            entry.dw_size = size_of::<ProcessEntry32W>() as u32;
            if Process32FirstW(snap, &mut entry) != 0 {
                loop {
                    pairs.push((entry.th32_process_id, entry.th32_parent_process_id));
                    if Process32NextW(snap, &mut entry) == 0 {
                        break;
                    }
                }
            }
            CloseHandle(snap);
        }
        pairs
    }

    pub fn trim_process_tree_now() {
        let self_pid = std::process::id();
        let pairs = snapshot_process_pairs();
        let descendants = collect_descendant_pids(self_pid, &pairs);

        unsafe {
            // 1. 回收所有 WebView2 子进程工作集
            for pid in descendants {
                let h = OpenProcess(
                    PROCESS_SET_QUOTA | PROCESS_QUERY_LIMITED_INFORMATION,
                    0,
                    pid,
                );
                if !h.is_null() {
                    SetProcessWorkingSetSize(h, usize::MAX, usize::MAX);
                    CloseHandle(h);
                }
            }
            // 2. 回收当前 Rust 宿主工作集
            SetProcessWorkingSetSize(GetCurrentProcess(), usize::MAX, usize::MAX);
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod imp {
    pub fn trim_process_tree_now() {}
}

/// 取消尚未执行的延迟回收任务（例如窗口重新获得焦点时调用）。
pub fn cancel_scheduled_trim() {
    TRIM_GENERATION.fetch_add(1, Ordering::SeqCst);
}

/// 在延迟 `delay` 后回收整个进程树的冷内存工作集；若期间被取消或有新调度则跳过。
pub fn schedule_trim_process_tree(delay: Duration) {
    let gen = TRIM_GENERATION.fetch_add(1, Ordering::SeqCst) + 1;
    std::thread::spawn(move || {
        std::thread::sleep(delay);
        if TRIM_GENERATION.load(Ordering::SeqCst) == gen {
            imp::trim_process_tree_now();
        }
    });
}

#[cfg(test)]
mod tests {
    use super::collect_descendant_pids;

    #[test]
    fn collect_descendant_pids_finds_nested_webview_children_and_guards_cycles() {
        let pairs = vec![
            (100, 1),    // root host
            (200, 100),  // WebView2 Manager
            (201, 200),  // WebView2 Renderer
            (202, 200),  // WebView2 GPU Process
            (203, 200),  // WebView2 Network Utility
            (999, 50),   // unrelated process
            (200, 201),  // artificial cycle
        ];
        let mut descendants = collect_descendant_pids(100, &pairs);
        descendants.sort_unstable();
        assert_eq!(descendants, vec![200, 201, 202, 203]);
    }
}
