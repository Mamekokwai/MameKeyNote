use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

const MIGRATION_MARKER_FILE: &str = ".migration-handled";

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PortableDetection {
    Inactive,
    Active(PathBuf),
    ReadOnlyFallback(PathBuf),
}

#[derive(Debug, Clone)]
pub struct PortableRuntimeState {
    pub detection: PortableDetection,
    pub keymaps_empty_at_boot: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PortableStatusPayload {
    pub is_portable: bool,
    pub data_root: Option<String>,
    pub read_only_fallback: bool,
    pub can_migrate_from_system: bool,
    pub legacy_keymap_count: usize,
    pub legacy_source_dir: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MigratePortableResult {
    pub copied_keymaps: usize,
    pub copied_layouts: usize,
}

static PORTABLE_STATE: OnceLock<PortableRuntimeState> = OnceLock::new();

fn probe_dir_writable(dir: &Path) -> bool {
    let probe_path = dir.join(format!(".mkn_write_probe_{}", std::process::id()));
    match fs::File::create(&probe_path) {
        Ok(file) => {
            drop(file);
            let _ = fs::remove_file(&probe_path);
            true
        }
        Err(_) => false,
    }
}

/// 在给定 `exe` 所在目录下探测便携数据目录（优先 `Data`，其次 `data`）。
pub fn detect_portable_root_in(exe_dir: &Path) -> PortableDetection {
    for candidate_name in ["Data", "data"] {
        let candidate = exe_dir.join(candidate_name);
        if candidate.is_dir() {
            if probe_dir_writable(&candidate) {
                return PortableDetection::Active(candidate);
            }
            return PortableDetection::ReadOnlyFallback(candidate);
        }
    }
    PortableDetection::Inactive
}

pub fn count_keymap_files_in(dir: &Path) -> usize {
    let Ok(entries) = fs::read_dir(dir) else {
        return 0;
    };
    entries
        .filter_map(Result::ok)
        .filter(|entry| {
            let p = entry.path();
            p.is_file()
                && p.extension()
                    .and_then(|e| e.to_str())
                    .is_some_and(|ext| {
                        ext.eq_ignore_ascii_case("json") || ext.eq_ignore_ascii_case("mamekey")
                    })
        })
        .count()
}

/// 进程启动最早期初始化便携模式（必须在创建 Tauri/WebView2 窗口前调用）。
pub fn init_portable_mode() -> &'static PortableRuntimeState {
    PORTABLE_STATE.get_or_init(|| {
        let detection = std::env::current_exe()
            .ok()
            .and_then(|exe| exe.parent().map(Path::to_path_buf))
            .map(|dir| detect_portable_root_in(&dir))
            .unwrap_or(PortableDetection::Inactive);

        let keymaps_empty_at_boot = match &detection {
            PortableDetection::Active(root) => {
                // 若未外部显式指定 WEBVIEW2_USER_DATA_FOLDER，则将 WebView2 缓存与 localStorage 收口到 Data/webview2
                if std::env::var_os("WEBVIEW2_USER_DATA_FOLDER").is_none() {
                    let webview_dir = root.join("webview2");
                    if fs::create_dir_all(&webview_dir).is_ok() {
                        // SAFETY: 在应用单线程启动入口（tauri::Builder 之前）设置当前进程环境变量
                        unsafe {
                            std::env::set_var("WEBVIEW2_USER_DATA_FOLDER", &webview_dir);
                        }
                    }
                }
                count_keymap_files_in(&root.join("keymaps")) == 0
            }
            _ => false,
        };

        PortableRuntimeState {
            detection,
            keymaps_empty_at_boot,
        }
    })
}

pub fn get_portable_runtime_state() -> &'static PortableRuntimeState {
    init_portable_mode()
}

pub fn portable_data_root() -> Option<&'static Path> {
    match &get_portable_runtime_state().detection {
        PortableDetection::Active(root) => Some(root.as_path()),
        _ => None,
    }
}

pub fn is_migration_handled(data_root: &Path) -> bool {
    data_root.join(MIGRATION_MARKER_FILE).exists()
}

pub fn mark_migration_handled(data_root: &Path) -> Result<(), String> {
    let marker = data_root.join(MIGRATION_MARKER_FILE);
    fs::write(&marker, b"handled\n").map_err(|e| format!("写入便携模式标记失败：{e}"))
}

fn copy_dir_files_recursive(src: &Path, dst: &Path) -> Result<usize, String> {
    if !src.is_dir() {
        return Ok(0);
    }
    fs::create_dir_all(dst).map_err(|e| format!("无法创建目标目录：{}（{e}）", dst.display()))?;
    let mut copied = 0usize;
    let entries =
        fs::read_dir(src).map_err(|e| format!("无法读取源目录：{}（{e}）", src.display()))?;
    for entry in entries.filter_map(Result::ok) {
        let from = entry.path();
        let to = dst.join(entry.file_name());
        if from.is_dir() {
            copied += copy_dir_files_recursive(&from, &to)?;
        } else if from.is_file() {
            fs::copy(&from, &to).map_err(|e| {
                format!("复制文件失败：{} -> {}（{e}）", from.display(), to.display())
            })?;
            copied += 1;
        }
    }
    Ok(copied)
}

/// 仅复制（绝不剪切/删除原文件）：将系统默认目录的快捷键、自定义配列与历史快照复制到便携目录。
pub fn copy_system_keymaps_to_portable(
    src_keymaps_dir: &Path,
    dst_keymaps_dir: &Path,
) -> Result<MigratePortableResult, String> {
    if !src_keymaps_dir.is_dir() {
        return Err("未找到系统默认数据目录".to_string());
    }
    fs::create_dir_all(dst_keymaps_dir)
        .map_err(|e| format!("无法创建便携数据目录：{e}"))?;

    let mut copied_keymaps = 0usize;
    let entries = fs::read_dir(src_keymaps_dir)
        .map_err(|e| format!("无法读取系统数据目录：{e}"))?;
    for entry in entries.filter_map(Result::ok) {
        let from = entry.path();
        if !from.is_file() {
            continue;
        }
        let is_keymap = from
            .extension()
            .and_then(|e| e.to_str())
            .is_some_and(|ext| {
                ext.eq_ignore_ascii_case("json") || ext.eq_ignore_ascii_case("mamekey")
            });
        if !is_keymap {
            continue;
        }
        let to = dst_keymaps_dir.join(entry.file_name());
        fs::copy(&from, &to)
            .map_err(|e| format!("复制快捷键文件失败：{}（{e}）", from.display()))?;
        copied_keymaps += 1;
    }

    let copied_layouts =
        copy_dir_files_recursive(&src_keymaps_dir.join("layouts"), &dst_keymaps_dir.join("layouts"))?;
    let _ = copy_dir_files_recursive(
        &src_keymaps_dir.join(".snapshots"),
        &dst_keymaps_dir.join(".snapshots"),
    )?;

    Ok(MigratePortableResult {
        copied_keymaps,
        copied_layouts,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn make_temp(label: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let dir = std::env::temp_dir().join(format!(
            "mkn-portable-{label}-{}-{nanos}",
            std::process::id()
        ));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn detect_portable_root_detects_data_dir_presence() {
        let root = make_temp("detect");
        assert_eq!(detect_portable_root_in(&root), PortableDetection::Inactive);

        let data_dir = root.join("Data");
        fs::create_dir_all(&data_dir).unwrap();
        assert_eq!(
            detect_portable_root_in(&root),
            PortableDetection::Active(data_dir.clone())
        );

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn copy_migration_copies_keymaps_and_layouts_without_deleting_source() {
        let root = make_temp("migrate");
        let src = root.join("system-keymaps");
        let dst = root.join("portable-data").join("keymaps");
        fs::create_dir_all(src.join("layouts")).unwrap();
        fs::write(src.join("Blender.json"), r#"{"version":1,"app":"Blender"}"#).unwrap();
        fs::write(src.join("layouts").join("ny43.json"), r#"{"id":"ny43"}"#).unwrap();

        let res = copy_system_keymaps_to_portable(&src, &dst).unwrap();
        assert_eq!(res.copied_keymaps, 1);
        assert_eq!(res.copied_layouts, 1);
        assert!(dst.join("Blender.json").is_file());
        assert!(dst.join("layouts").join("ny43.json").is_file());
        // 原目录文件必须完好保留（绝不剪切）
        assert!(src.join("Blender.json").is_file());
        assert!(src.join("layouts").join("ny43.json").is_file());

        let _ = fs::remove_dir_all(&root);
    }
}
