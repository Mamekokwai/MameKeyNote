mod autostart;
mod frost_glass;
mod generated_meta;
mod keyboard_hid;
mod keypress_stats;
mod memory;
mod popover;
mod portable;
mod reference;
mod single_instance;
mod updater;
mod win_icon;

use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::menu::{MenuBuilder, MenuItemBuilder};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow, WindowEvent};

const EXAMPLE_SOLIDWORKS: &str = include_str!("../../../../data/examples/SolidWorks.json");
const EXAMPLE_VSCODE: &str = include_str!("../../../../data/examples/VSCode.json");

#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AppSettings {
    data_dir: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct LoadedKeymapPayload {
    raw: String,
    fingerprint: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ObsidianPathPayload {
    ok: bool,
    relative_path: Option<String>,
    reason: Option<String>,
    conflict: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct RawLayoutEntry {
    id: String,
    raw: String,
}

fn settings_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    if let Some(portable_root) = portable::portable_data_root() {
        fs::create_dir_all(portable_root).map_err(|e| format!("无法访问便携配置目录：{e}"))?;
        return Ok(portable_root.join("settings.json"));
    }
    let config_dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("无法获取应用配置目录：{e}"))?;
    fs::create_dir_all(&config_dir).map_err(|e| format!("无法创建应用配置目录：{e}"))?;
    Ok(config_dir.join("settings.json"))
}

fn system_default_data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("无法获取应用数据目录：{e}"))?;
    Ok(base.join("keymaps"))
}

fn default_data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    if let Some(portable_root) = portable::portable_data_root() {
        return Ok(portable_root.join("keymaps"));
    }
    system_default_data_dir(app)
}

fn read_settings(app: &AppHandle) -> AppSettings {
    let Ok(path) = settings_file_path(app) else {
        return AppSettings::default();
    };
    let Ok(raw) = fs::read_to_string(&path) else {
        return AppSettings::default();
    };
    match serde_json::from_str::<AppSettings>(&raw) {
        Ok(settings) => settings,
        Err(err) => {
            eprintln!("[MameKeyNote] settings.json 损坏，已备份为 .corrupt 并回退默认配置: {err}");
            let backup = path.with_extension("json.corrupt");
            let _ = fs::copy(&path, &backup);
            AppSettings::default()
        }
    }
}

fn write_settings(app: &AppHandle, settings: &AppSettings) -> Result<(), String> {
    let path = settings_file_path(app)?;
    let content =
        serde_json::to_string_pretty(settings).map_err(|e| format!("序列化配置失败：{e}"))?;
    atomic_write(&path, content.as_bytes())
}

fn resolve_data_dir(app: &AppHandle) -> Result<(PathBuf, bool), String> {
    if let Ok(override_dir) = std::env::var("MAMEKEYNOTE_DATA_DIR") {
        let trimmed = override_dir.trim();
        if !trimmed.is_empty() {
            let dir = PathBuf::from(trimmed);
            fs::create_dir_all(&dir).map_err(|e| format!("无法访问指定数据目录：{e}"))?;
            return Ok((dir, false));
        }
    }

    let settings = read_settings(app);
    if let Some(custom) = settings.data_dir {
        let trimmed = custom.trim();
        if !trimmed.is_empty() {
            let dir = PathBuf::from(trimmed);
            fs::create_dir_all(&dir).map_err(|e| format!("无法访问自定义数据目录：{e}"))?;
            return Ok((dir, false));
        }
    }

    let dir = default_data_dir(app)?;
    fs::create_dir_all(&dir).map_err(|e| format!("无法创建默认数据目录：{e}"))?;
    Ok((dir, true))
}

fn seed_examples_if_empty(dir: &Path) -> Result<(), String> {
    let has_json = fs::read_dir(dir)
        .map_err(|e| format!("无法读取数据目录：{e}"))?
        .filter_map(Result::ok)
        .any(|entry| {
            entry
                .path()
                .extension()
                .and_then(|ext| ext.to_str())
                .is_some_and(|ext| ext.eq_ignore_ascii_case("json"))
        });

    if !has_json {
        atomic_write(&dir.join("SolidWorks.json"), EXAMPLE_SOLIDWORKS.as_bytes())?;
        atomic_write(&dir.join("VSCode.json"), EXAMPLE_VSCODE.as_bytes())?;
    }
    Ok(())
}

const WINDOWS_RESERVED_STEMS: &[&str] = &[
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
    "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];

fn validate_safe_stem(name: &str) -> Result<String, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("文件名不能为空".to_string());
    }
    if trimmed == "."
        || trimmed == ".."
        || trimmed.contains('/')
        || trimmed.contains('\\')
        || trimmed.contains("..")
        || trimmed.contains('\0')
        || trimmed.ends_with('.')
        || trimmed
            .chars()
            .any(|ch| matches!(ch, ':' | '*' | '?' | '"' | '<' | '>' | '|') || ch.is_control())
    {
        return Err(format!("非法的文件名：{trimmed}"));
    }
    let upper = trimmed.to_ascii_uppercase();
    let base_stem = upper.split('.').next().unwrap_or("");
    if WINDOWS_RESERVED_STEMS.contains(&base_stem) {
        return Err(format!("不允许使用系统保留文件名：{trimmed}"));
    }
    Ok(trimmed.to_string())
}

fn is_keymap_extension(ext: &str) -> bool {
    ext.eq_ignore_ascii_case("json") || ext.eq_ignore_ascii_case("mamekey")
}

fn keymap_file_path(dir: &Path, name: &str) -> Result<PathBuf, String> {
    let stem = validate_safe_stem(name)?;
    Ok(dir.join(format!("{stem}.json")))
}

/// 解析已存在的快捷键文件路径（优先 .json，兼容 .mamekey；均不存在时默认返回 .json）。
fn resolve_existing_keymap_path(dir: &Path, name: &str) -> Result<PathBuf, String> {
    let stem = validate_safe_stem(name)?;
    let json_path = dir.join(format!("{stem}.json"));
    if json_path.exists() {
        return Ok(json_path);
    }
    let mamekey_path = dir.join(format!("{stem}.mamekey"));
    if mamekey_path.exists() {
        return Ok(mamekey_path);
    }
    Ok(json_path)
}

/// 基于文件内容字节生成确定性指纹（双 64-bit 哈希 + 字节长度），避免依赖文件系统 mtime 精度。
fn compute_fingerprint(bytes: &[u8]) -> String {
    let mut h1: u64 = 0xcbf29ce484222325;
    let mut h2: u64 = 0x100000001b3;
    for &b in bytes {
        h1 ^= u64::from(b);
        h1 = h1.wrapping_mul(0x100000001b3);
        h2 = h2.wrapping_mul(31).wrapping_add(u64::from(b)).wrapping_add(1);
    }
    format!("{:016x}{:016x}-{}", h1, h2, bytes.len())
}

/// 原子写入：先写入同目录临时文件并刷盘，再替换为目标文件，防止半写入损坏原文件。
fn atomic_write(target: &Path, bytes: &[u8]) -> Result<(), String> {
    let parent = target
        .parent()
        .ok_or_else(|| "无法确定目标文件父目录".to_string())?;
    fs::create_dir_all(parent).map_err(|e| format!("无法创建目录：{e}"))?;

    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let file_name = target
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("keymap.json");
    let tmp_path = parent.join(format!(".{file_name}.tmp.{}.{nanos}", std::process::id()));

    let write_result = (|| -> Result<(), String> {
        let mut file =
            fs::File::create(&tmp_path).map_err(|e| format!("创建临时文件失败：{e}"))?;
        file.write_all(bytes)
            .map_err(|e| format!("写入临时文件失败：{e}"))?;
        file.sync_all()
            .map_err(|e| format!("刷新临时文件失败：{e}"))?;
        drop(file);
        fs::rename(&tmp_path, target).map_err(|e| format!("原子替换目标文件失败：{e}"))?;
        Ok(())
    })();

    if write_result.is_err() {
        let _ = fs::remove_file(&tmp_path);
    }

    write_result
}

#[tauri::command]
fn get_data_dir(app: AppHandle) -> Result<String, String> {
    let (dir, _) = resolve_data_dir(&app)?;
    Ok(dir.to_string_lossy().to_string())
}

#[tauri::command]
fn set_data_dir(app: AppHandle, path: String) -> Result<String, String> {
    reference::ensure_writable_mode()?;
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("目录路径不能为空".to_string());
    }
    let dir = PathBuf::from(trimmed);
    fs::create_dir_all(&dir).map_err(|e| format!("无法创建或访问所选目录：{e}"))?;

    let mut settings = read_settings(&app);
    settings.data_dir = Some(dir.to_string_lossy().to_string());
    write_settings(&app, &settings)?;
    Ok(dir.to_string_lossy().to_string())
}

#[tauri::command]
fn reset_data_dir(app: AppHandle) -> Result<String, String> {
    reference::ensure_writable_mode()?;
    let mut settings = read_settings(&app);
    settings.data_dir = None;
    write_settings(&app, &settings)?;
    let (dir, _) = resolve_data_dir(&app)?;
    Ok(dir.to_string_lossy().to_string())
}

fn is_internal_metadata_stem(stem: &str) -> bool {
    let lower = stem.to_ascii_lowercase();
    lower == "activity-stats" || lower.starts_with("activity-stats.")
}

#[tauri::command]
fn list_keymaps(app: AppHandle) -> Result<Vec<String>, String> {
    let (dir, is_default) = resolve_data_dir(&app)?;
    if is_default {
        seed_examples_if_empty(&dir)?;
    }

    let mut names: Vec<String> = fs::read_dir(&dir)
        .map_err(|e| format!("无法读取数据目录：{e}"))?
        .filter_map(Result::ok)
        .filter_map(|entry| {
            let path = entry.path();
            if !path.is_file() {
                return None;
            }
            let is_supported = path
                .extension()
                .and_then(|ext| ext.to_str())
                .is_some_and(is_keymap_extension);
            if !is_supported {
                return None;
            }
            let stem = path.file_stem().and_then(|stem| stem.to_str())?;
            if is_internal_metadata_stem(stem) {
                return None;
            }
            Some(stem.to_string())
        })
        .collect();

    names.sort_by(|a, b| a.to_lowercase().cmp(&b.to_lowercase()));
    names.dedup_by(|a, b| a.eq_ignore_ascii_case(b));
    Ok(names)
}

#[tauri::command]
fn load_keymap(app: AppHandle, name: String) -> Result<LoadedKeymapPayload, String> {
    let (dir, _) = resolve_data_dir(&app)?;
    let path = resolve_existing_keymap_path(&dir, &name)?;
    let bytes = fs::read(&path).map_err(|e| format!("无法读取文件 {}：{e}", path.display()))?;
    let fingerprint = compute_fingerprint(&bytes);
    let raw = String::from_utf8(bytes)
        .map_err(|e| format!("文件不是有效的 UTF-8 文本：{e}"))?;
    Ok(LoadedKeymapPayload { raw, fingerprint })
}

#[tauri::command]
fn save_keymap(
    app: AppHandle,
    name: String,
    content: String,
    expected_fingerprint: Option<String>,
    force: bool,
) -> Result<String, String> {
    reference::ensure_writable_mode()?;
    let (dir, _) = resolve_data_dir(&app)?;
    let path = resolve_existing_keymap_path(&dir, &name)?;

    if !force && path.exists() {
        let current_bytes =
            fs::read(&path).map_err(|e| format!("保存前校验原文件失败：{e}"))?;
        let current_fp = compute_fingerprint(&current_bytes);
        let matches = expected_fingerprint
            .as_deref()
            .is_some_and(|expected| expected == current_fp);
        if !matches {
            return Err(format!(
                "CONFLICT:文件「{name}.json」已被外部程序修改，请选择重新载入或覆盖保存"
            ));
        }
    }

    let bytes = content.as_bytes();
    atomic_write(&path, bytes)?;
    Ok(compute_fingerprint(bytes))
}

/// 查阅模式白名单写盘：仅允许从快捷键商店新建全新的本地键位表文件，严禁覆盖任何已有文件。
#[tauri::command]
fn import_store_keymap_in_reference(
    app: AppHandle,
    name: String,
    content: String,
) -> Result<String, String> {
    let (dir, _) = resolve_data_dir(&app)?;
    let path = resolve_existing_keymap_path(&dir, &name)?;
    if path.exists() {
        return Err(format!("文件「{name}.json」已存在，请更换名称后再新建"));
    }
    let bytes = content.as_bytes();
    atomic_write(&path, bytes)?;
    Ok(compute_fingerprint(bytes))
}

/// 校验查阅模式单条绑定写入通道：仅允许在原键位表基础上增/删/改至多 1 条绑定，
/// 或仅修改分类颜色/多语言标签，严禁批量篡改或替换其他软件文件。
fn validate_reference_single_binding_edit(
    existing_raw: &str,
    incoming_raw: &str,
) -> Result<(), String> {
    let old_val: serde_json::Value =
        serde_json::from_str(existing_raw).map_err(|e| format!("读取原键位表 JSON 失败：{e}"))?;
    let new_val: serde_json::Value =
        serde_json::from_str(incoming_raw).map_err(|e| format!("解析新键位表 JSON 失败：{e}"))?;

    if old_val.get("app") != new_val.get("app") {
        return Err("查阅模式编辑通道禁止修改软件名称".to_string());
    }
    if old_val.get("layout") != new_val.get("layout") {
        return Err("查阅模式编辑通道禁止切换键盘配列".to_string());
    }

    let old_bindings = old_val
        .get("bindings")
        .and_then(|v| v.as_array())
        .ok_or_else(|| "原键位表缺少 bindings 数组".to_string())?;
    let new_bindings = new_val
        .get("bindings")
        .and_then(|v| v.as_array())
        .ok_or_else(|| "新键位表缺少 bindings 数组".to_string())?;

    let binding_key = |item: &serde_json::Value| -> String {
        let code = item.get("code").and_then(|v| v.as_str()).unwrap_or("");
        let mut mods: Vec<&str> = item
            .get("mods")
            .and_then(|v| v.as_array())
            .map(|arr| arr.iter().filter_map(|m| m.as_str()).collect())
            .unwrap_or_default();
        mods.sort_unstable();
        format!("{}::{}", mods.join("+"), code)
    };

    let mut old_map = std::collections::HashMap::with_capacity(old_bindings.len());
    for item in old_bindings {
        old_map.insert(binding_key(item), item);
    }
    let mut new_map = std::collections::HashMap::with_capacity(new_bindings.len());
    for item in new_bindings {
        new_map.insert(binding_key(item), item);
    }

    let mut diff_count = 0usize;
    for (k, old_item) in &old_map {
        match new_map.get(k) {
            None => diff_count += 1,
            Some(new_item) if new_item != old_item => diff_count += 1,
            _ => {}
        }
    }
    for k in new_map.keys() {
        if !old_map.contains_key(k) {
            diff_count += 1;
        }
    }

    if diff_count > 1 {
        return Err(format!(
            "查阅模式单条写入通道拒绝批量变更（检测到 {diff_count} 条绑定差异）"
        ));
    }
    Ok(())
}

/// 查阅模式白名单快速编辑写盘：仅允许更新已有键位表文件内容（最多变更 1 条绑定，走原子写盘）。
#[tauri::command]
fn save_keymap_in_reference(
    app: AppHandle,
    name: String,
    content: String,
) -> Result<String, String> {
    let (dir, _) = resolve_data_dir(&app)?;
    let path = resolve_existing_keymap_path(&dir, &name)?;
    if !path.exists() {
        return Err("查阅模式仅允许修改已存在的本地键位表".to_string());
    }
    let existing =
        fs::read_to_string(&path).map_err(|e| format!("读取原键位表失败：{e}"))?;
    validate_reference_single_binding_edit(&existing, &content)?;
    let bytes = content.as_bytes();
    atomic_write(&path, bytes)?;
    Ok(compute_fingerprint(bytes))
}

#[tauri::command]
fn delete_keymap(app: AppHandle, name: String) -> Result<(), String> {
    reference::ensure_writable_mode()?;
    let (dir, _) = resolve_data_dir(&app)?;
    let path = resolve_existing_keymap_path(&dir, &name)?;
    if path.exists() {
        trash::delete(&path).map_err(|e| format!("移入回收站失败：{e}"))?;
    }
    Ok(())
}

#[tauri::command]
fn rename_keymap(
    app: AppHandle,
    old_name: String,
    new_name: String,
    content: String,
) -> Result<String, String> {
    reference::ensure_writable_mode()?;
    let (dir, _) = resolve_data_dir(&app)?;
    let old_path = resolve_existing_keymap_path(&dir, &old_name)?;
    let ext = old_path
        .extension()
        .and_then(|e| e.to_str())
        .filter(|e| is_keymap_extension(e))
        .unwrap_or("json");
    let new_stem = validate_safe_stem(&new_name)?;
    let new_path = dir.join(format!("{new_stem}.{ext}"));

    let same_ignore_case = old_name.eq_ignore_ascii_case(&new_name);
    if !same_ignore_case && new_path.exists() {
        return Err(format!("目标文件「{new_name}.json」已存在，请更换名称"));
    }

    let bytes = content.as_bytes();
    if same_ignore_case && old_path != new_path && old_path.exists() {
        // Windows 大小写变更：通过两步临时名重命名后再原子写入，保证事务一致
        let temp_swap = dir.join(format!(".{new_stem}.rename-swap.{ext}"));
        fs::rename(&old_path, &temp_swap)
            .map_err(|e| format!("重命名临时切换失败: {e}"))?;
        if let Err(e) = fs::rename(&temp_swap, &new_path) {
            let _ = fs::rename(&temp_swap, &old_path);
            return Err(format!("重命名目标写入失败（已回滚）: {e}"));
        }
        atomic_write(&new_path, bytes)?;
    } else {
        atomic_write(&new_path, bytes)?;
        if old_path != new_path && !same_ignore_case && old_path.exists() {
            if let Err(e) = fs::remove_file(&old_path) {
                let _ = fs::remove_file(&new_path);
                return Err(format!("删除旧文件失败（已回滚新文件）: {e}"));
            }
        }
    }

    Ok(compute_fingerprint(bytes))
}

#[tauri::command]
fn resolve_obsidian_relative_path(
    app: AppHandle,
    name: String,
) -> Result<ObsidianPathPayload, String> {
    let (dir, _) = resolve_data_dir(&app)?;
    let target = resolve_existing_keymap_path(&dir, &name)?;

    let mut current: Option<&Path> = Some(dir.as_path());
    while let Some(ancestor) = current {
        if ancestor.join(".obsidian").is_dir() {
            let rel = target
                .strip_prefix(ancestor)
                .map_err(|e| format!("计算仓库相对路径失败：{e}"))?;
            let posix = rel
                .components()
                .map(|c| c.as_os_str().to_string_lossy().into_owned())
                .collect::<Vec<_>>()
                .join("/");
            return Ok(ObsidianPathPayload {
                ok: true,
                relative_path: Some(posix),
                reason: None,
                conflict: false,
            });
        }
        current = ancestor.parent();
    }

    Ok(ObsidianPathPayload {
        ok: false,
        relative_path: None,
        reason: Some(format!(
            "当前数据目录（{}）及其上级目录中未找到 .obsidian 文件夹。",
            dir.display()
        )),
        conflict: false,
    })
}

#[tauri::command]
fn export_keymap_to_path(target_path: String, content: String) -> Result<(), String> {
    let trimmed = target_path.trim();
    if trimmed.is_empty() {
        return Err("导出路径不能为空".to_string());
    }
    atomic_write(Path::new(trimmed), content.as_bytes())
}

#[tauri::command]
fn export_binary_to_path(target_path: String, bytes: Vec<u8>) -> Result<(), String> {
    let trimmed = target_path.trim();
    if trimmed.is_empty() {
        return Err("导出路径不能为空".to_string());
    }
    atomic_write(Path::new(trimmed), &bytes)
}

fn resolve_non_conflicting_json_path(dir: &Path, stem: &str) -> PathBuf {
    let base = dir.join(format!("{stem}.json"));
    if !base.exists() {
        return base;
    }
    for idx in 2..=9999 {
        let candidate = dir.join(format!("{stem} ({idx}).json"));
        if !candidate.exists() {
            return candidate;
        }
    }
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    dir.join(format!("{stem}-{nanos}.json"))
}

#[tauri::command]
fn save_keymap_to_vault_dir(
    dir_path: String,
    name: String,
    content: String,
    conflict_policy: Option<String>,
) -> Result<ObsidianPathPayload, String> {
    let dir = PathBuf::from(dir_path.trim());
    fs::create_dir_all(&dir).map_err(|e| format!("无法访问所选目录：{e}"))?;
    let stem = validate_safe_stem(&name)?;
    let initial_target = keymap_file_path(&dir, &stem)?;

    let mut current: Option<&Path> = Some(dir.as_path());
    while let Some(ancestor) = current {
        if ancestor.join(".obsidian").is_dir() {
            let policy = conflict_policy.as_deref().unwrap_or("check");
            let target = if initial_target.exists() {
                match policy {
                    "overwrite" => initial_target,
                    "rename" => resolve_non_conflicting_json_path(&dir, &stem),
                    _ => {
                        let rel = initial_target
                            .strip_prefix(ancestor)
                            .map_err(|e| format!("计算仓库相对路径失败：{e}"))?;
                        let posix = rel
                            .components()
                            .map(|c| c.as_os_str().to_string_lossy().into_owned())
                            .collect::<Vec<_>>()
                            .join("/");
                        return Ok(ObsidianPathPayload {
                            ok: false,
                            relative_path: Some(posix),
                            reason: Some(format!(
                                "目标目录已存在同名文件「{stem}.json」，请选择覆盖或自动重命名副本。"
                            )),
                            conflict: true,
                        });
                    }
                }
            } else {
                initial_target
            };

            atomic_write(&target, content.as_bytes())?;
            let rel = target
                .strip_prefix(ancestor)
                .map_err(|e| format!("计算仓库相对路径失败：{e}"))?;
            let posix = rel
                .components()
                .map(|c| c.as_os_str().to_string_lossy().into_owned())
                .collect::<Vec<_>>()
                .join("/");
            return Ok(ObsidianPathPayload {
                ok: true,
                relative_path: Some(posix),
                reason: None,
                conflict: false,
            });
        }
        current = ancestor.parent();
    }

    Ok(ObsidianPathPayload {
        ok: false,
        relative_path: None,
        reason: Some(format!(
            "所选目录（{}）及其上级目录中不包含 .obsidian 文件夹，请重新选择 Obsidian 仓库内的文件夹。",
            dir.display()
        )),
        conflict: false,
    })
}

const SNAPSHOT_DIR_NAME: &str = ".mamekeynote-history";
const DEFAULT_SNAPSHOT_MAX_COUNT: usize = 20;
const DEFAULT_SNAPSHOT_MAX_TOTAL_BYTES: u64 = 20 * 1024 * 1024;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SnapshotMetaPayload {
    id: String,
    file_name: String,
    created_at: String,
    reason: String,
    binding_count: usize,
    bytes: u64,
}

fn validate_snapshot_reason(reason: &str) -> String {
    let cleaned: String = reason
        .trim()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .take(32)
        .collect();
    if cleaned.is_empty() {
        "manual".to_string()
    } else {
        cleaned
    }
}

fn validate_snapshot_id(id: &str) -> Result<String, String> {
    let trimmed = id.trim();
    if trimmed.is_empty()
        || trimmed.contains('/')
        || trimmed.contains('\\')
        || trimmed.contains("..")
        || !trimmed
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Err(format!("非法的快照标识：{id}"));
    }
    Ok(trimmed.to_string())
}

fn parse_snapshot_id_parts(id: &str) -> (u64, String) {
    if let Some((ts_str, reason)) = id.split_once('-') {
        let ts = ts_str.parse::<u64>().unwrap_or(0);
        return (ts, reason.to_string());
    }
    (0, "periodic".to_string())
}

fn format_epoch_ms_iso(ms: u64) -> String {
    // 轻量 UTC ISO-8601 格式化，避免引入 chrono 依赖
    let total_secs = (ms / 1000) as i64;
    let millis = ms % 1000;
    let days_since_epoch = total_secs.div_euclid(86_400);
    let secs_of_day = total_secs.rem_euclid(86_400);
    let hour = secs_of_day / 3600;
    let minute = (secs_of_day % 3600) / 60;
    let second = secs_of_day % 60;

    // Howard Hinnant civil_from_days 算法
    let z = days_since_epoch + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = (yoe as i64) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = y + if m <= 2 { 1 } else { 0 };

    format!(
        "{year:04}-{m:02}-{d:02}T{hour:02}:{minute:02}:{second:02}.{millis:03}Z"
    )
}

fn count_bindings_in_json(raw: &str) -> usize {
    serde_json::from_str::<serde_json::Value>(raw)
        .ok()
        .and_then(|v| v.get("bindings")?.as_array().map(|a| a.len()))
        .unwrap_or(0)
}

fn save_snapshot_in_dir(
    data_dir: &Path,
    name: &str,
    content: &str,
    reason: &str,
    max_count: usize,
    max_total_bytes: u64,
) -> Result<SnapshotMetaPayload, String> {
    let stem = validate_safe_stem(name)?;
    let safe_reason = validate_snapshot_reason(reason);
    let max_keep = max_count.clamp(1, 100);
    let max_bytes = max_total_bytes.max(1024 * 1024);

    let history_root = data_dir.join(SNAPSHOT_DIR_NAME);
    let app_history_dir = history_root.join(&stem);
    fs::create_dir_all(&app_history_dir)
        .map_err(|e| format!("无法创建历史快照目录：{e}"))?;

    let now_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    let mut id = format!("{now_ms}-{safe_reason}");
    let mut target = app_history_dir.join(format!("{id}.json"));
    let mut seq: u32 = 1;
    while target.exists() {
        id = format!("{}-{safe_reason}", now_ms + u64::from(seq));
        target = app_history_dir.join(format!("{id}.json"));
        seq += 1;
    }

    let bytes = content.as_bytes();
    atomic_write(&target, bytes)?;

    // 1) 单软件按保留份数 FIFO 清理最旧快照
    let mut app_entries: Vec<(String, PathBuf)> = fs::read_dir(&app_history_dir)
        .map_err(|e| format!("读取快照目录失败：{e}"))?
        .filter_map(Result::ok)
        .filter_map(|entry| {
            let path = entry.path();
            if !path.is_file() {
                return None;
            }
            let stem_str = path.file_stem()?.to_str()?.to_string();
            Some((stem_str, path))
        })
        .collect();
    app_entries.sort_by(|a, b| a.0.cmp(&b.0));
    if app_entries.len() > max_keep {
        let remove_n = app_entries.len() - max_keep;
        for (_, old_path) in app_entries.iter().take(remove_n) {
            let _ = fs::remove_file(old_path);
        }
    }

    // 2) 全快照目录按总容量上限 FIFO 清理（不删除刚刚写入的最新一份）
    let mut all_files: Vec<(u64, PathBuf, u64)> = Vec::new();
    let mut total_size: u64 = 0;
    if let Ok(sub_dirs) = fs::read_dir(&history_root) {
        for sub in sub_dirs.filter_map(Result::ok) {
            let sub_path = sub.path();
            if !sub_path.is_dir() {
                continue;
            }
            if let Ok(files) = fs::read_dir(&sub_path) {
                for f in files.filter_map(Result::ok) {
                    let p = f.path();
                    if !p.is_file() {
                        continue;
                    }
                    let size = f.metadata().map(|m| m.len()).unwrap_or(0);
                    total_size = total_size.saturating_add(size);
                    let id_str = p
                        .file_stem()
                        .and_then(|s| s.to_str())
                        .unwrap_or_default();
                    let (ts, _) = parse_snapshot_id_parts(id_str);
                    all_files.push((ts, p, size));
                }
            }
        }
    }
    if total_size > max_bytes {
        all_files.sort_by_key(|(ts, _, _)| *ts);
        for (_, old_path, size) in all_files {
            if total_size <= max_bytes {
                break;
            }
            if old_path == target {
                continue;
            }
            if fs::remove_file(&old_path).is_ok() {
                total_size = total_size.saturating_sub(size);
            }
        }
    }

    let (ts_ms, parsed_reason) = parse_snapshot_id_parts(&id);
    Ok(SnapshotMetaPayload {
        id,
        file_name: stem,
        created_at: format_epoch_ms_iso(ts_ms),
        reason: parsed_reason,
        binding_count: count_bindings_in_json(content),
        bytes: bytes.len() as u64,
    })
}

fn list_snapshots_in_dir(
    data_dir: &Path,
    name: &str,
) -> Result<Vec<SnapshotMetaPayload>, String> {
    let stem = validate_safe_stem(name)?;
    let app_history_dir = data_dir.join(SNAPSHOT_DIR_NAME).join(&stem);
    if !app_history_dir.is_dir() {
        return Ok(Vec::new());
    }
    let mut items: Vec<(u64, SnapshotMetaPayload)> = Vec::new();
    let entries = fs::read_dir(&app_history_dir)
        .map_err(|e| format!("无法读取历史快照目录：{e}"))?;
    for entry in entries.filter_map(Result::ok) {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let is_json = path
            .extension()
            .and_then(|e| e.to_str())
            .is_some_and(|e| e.eq_ignore_ascii_case("json"));
        if !is_json {
            continue;
        }
        let Some(id) = path.file_stem().and_then(|s| s.to_str()).map(str::to_string) else {
            continue;
        };
        let bytes = entry.metadata().map(|m| m.len()).unwrap_or(0);
        let raw = fs::read_to_string(&path).unwrap_or_default();
        let (ts_ms, reason) = parse_snapshot_id_parts(&id);
        items.push((
            ts_ms,
            SnapshotMetaPayload {
                id,
                file_name: stem.clone(),
                created_at: format_epoch_ms_iso(ts_ms),
                reason,
                binding_count: count_bindings_in_json(&raw),
                bytes,
            },
        ));
    }
    items.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| b.1.id.cmp(&a.1.id)));
    Ok(items.into_iter().map(|(_, meta)| meta).collect())
}

fn load_snapshot_in_dir(
    data_dir: &Path,
    name: &str,
    snapshot_id: &str,
) -> Result<String, String> {
    let stem = validate_safe_stem(name)?;
    let safe_id = validate_snapshot_id(snapshot_id)?;
    let target = data_dir
        .join(SNAPSHOT_DIR_NAME)
        .join(&stem)
        .join(format!("{safe_id}.json"));
    fs::read_to_string(&target).map_err(|e| format!("读取历史快照失败：{e}"))
}

#[tauri::command]
fn save_keymap_snapshot(
    app: AppHandle,
    name: String,
    content: String,
    reason: String,
    max_count: Option<usize>,
    max_total_bytes: Option<u64>,
) -> Result<SnapshotMetaPayload, String> {
    reference::ensure_writable_mode()?;
    let (dir, _) = resolve_data_dir(&app)?;
    save_snapshot_in_dir(
        &dir,
        &name,
        &content,
        &reason,
        max_count.unwrap_or(DEFAULT_SNAPSHOT_MAX_COUNT),
        max_total_bytes.unwrap_or(DEFAULT_SNAPSHOT_MAX_TOTAL_BYTES),
    )
}

#[tauri::command]
fn list_keymap_snapshots(
    app: AppHandle,
    name: String,
) -> Result<Vec<SnapshotMetaPayload>, String> {
    let (dir, _) = resolve_data_dir(&app)?;
    list_snapshots_in_dir(&dir, &name)
}

#[tauri::command]
fn load_keymap_snapshot(
    app: AppHandle,
    name: String,
    snapshot_id: String,
) -> Result<String, String> {
    let (dir, _) = resolve_data_dir(&app)?;
    load_snapshot_in_dir(&dir, &name, &snapshot_id)
}


#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ActivityFilesPayload {
    data_dir: String,
    entries: Vec<String>,
    has_sync_marker: bool,
}

fn validate_activity_file_name(name: &str) -> Result<String, String> {
    let trimmed = name.trim();
    if trimmed.is_empty()
        || !trimmed.starts_with("activity-stats")
        || trimmed.contains('/')
        || trimmed.contains('\\')
        || trimmed.contains("..")
    {
        return Err(format!("非法的活动统计文件名：{name}"));
    }
    let lower = trimmed.to_ascii_lowercase();
    if !(lower.ends_with(".json") || lower.ends_with(".bak") || lower.ends_with(".corrupt")) {
        return Err(format!("不支持的活动统计文件后缀：{name}"));
    }
    Ok(trimmed.to_string())
}

#[tauri::command]
fn list_activity_stats_files(app: AppHandle) -> Result<ActivityFilesPayload, String> {
    let (dir, _) = resolve_data_dir(&app)?;
    let mut entries = Vec::new();
    let mut has_sync_marker = false;
    if let Ok(read_dir) = fs::read_dir(&dir) {
        for entry in read_dir.filter_map(Result::ok) {
            let name = entry.file_name().to_string_lossy().into_owned();
            if matches!(name.as_str(), ".stfolder" | ".obsidian" | ".dropbox" | ".SyncID") {
                has_sync_marker = true;
            }
            if entry.path().is_file() && name.starts_with("activity-stats") {
                entries.push(name);
            }
        }
    }
    entries.sort();
    Ok(ActivityFilesPayload {
        data_dir: dir.to_string_lossy().into_owned(),
        entries,
        has_sync_marker,
    })
}

#[tauri::command]
fn read_activity_stats_file(app: AppHandle, file_name: String) -> Result<Option<String>, String> {
    let (dir, _) = resolve_data_dir(&app)?;
    let safe = validate_activity_file_name(&file_name)?;
    let path = dir.join(safe);
    if !path.is_file() {
        return Ok(None);
    }
    fs::read_to_string(&path).map(Some).map_err(|e| format!("读取统计文件失败：{e}"))
}

#[tauri::command]
fn write_activity_stats_file(app: AppHandle, file_name: String, content: String) -> Result<(), String> {
    reference::ensure_writable_mode()?;
    let (dir, _) = resolve_data_dir(&app)?;
    let safe = validate_activity_file_name(&file_name)?;
    atomic_write(&dir.join(safe), content.as_bytes())
}

#[tauri::command]
fn rename_activity_stats_file(app: AppHandle, from_name: String, to_name: String) -> Result<(), String> {
    reference::ensure_writable_mode()?;
    let (dir, _) = resolve_data_dir(&app)?;
    let from = dir.join(validate_activity_file_name(&from_name)?);
    let to = dir.join(validate_activity_file_name(&to_name)?);
    if !from.exists() {
        return Ok(());
    }
    fs::rename(&from, &to).map_err(|e| format!("重命名统计文件失败：{e}"))
}

#[tauri::command]
fn list_custom_layouts(app: AppHandle) -> Result<Vec<RawLayoutEntry>, String> {
    let (dir, _) = resolve_data_dir(&app)?;
    let layouts_dir = dir.join("layouts");
    if !layouts_dir.is_dir() {
        return Ok(Vec::new());
    }
    let mut result = Vec::new();
    let entries = fs::read_dir(&layouts_dir)
        .map_err(|e| format!("无法读取 layouts 目录：{e}"))?;
    for entry in entries.filter_map(Result::ok) {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let is_json = path
            .extension()
            .and_then(|e| e.to_str())
            .is_some_and(|e| e.eq_ignore_ascii_case("json"));
        if !is_json {
            continue;
        }
        let Some(stem) = path.file_stem().and_then(|s| s.to_str()) else {
            continue;
        };
        if let Ok(raw) = fs::read_to_string(&path) {
            result.push(RawLayoutEntry {
                id: stem.to_string(),
                raw,
            });
        }
    }
    result.sort_by(|a, b| a.id.to_lowercase().cmp(&b.id.to_lowercase()));
    Ok(result)
}

#[tauri::command]
fn save_custom_layout(app: AppHandle, id: String, content: String) -> Result<(), String> {
    reference::ensure_writable_mode()?;
    let (dir, _) = resolve_data_dir(&app)?;
    let stem = validate_safe_stem(&id)?;
    let target = dir.join("layouts").join(format!("{stem}.json"));
    atomic_write(&target, content.as_bytes())
}

#[tauri::command]
fn delete_custom_layout(app: AppHandle, id: String) -> Result<(), String> {
    reference::ensure_writable_mode()?;
    let (dir, _) = resolve_data_dir(&app)?;
    let stem = validate_safe_stem(&id)?;
    let target = dir.join("layouts").join(format!("{stem}.json"));
    if target.exists() {
        trash::delete(&target).map_err(|e| format!("移入回收站失败：{e}"))?;
    }
    Ok(())
}

fn read_be_u16(data: &[u8], offset: usize) -> Option<u16> {
    let bytes = data.get(offset..offset + 2)?;
    Some(u16::from_be_bytes([bytes[0], bytes[1]]))
}

fn read_be_u32(data: &[u8], offset: usize) -> Option<u32> {
    let bytes = data.get(offset..offset + 4)?;
    Some(u32::from_be_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]))
}

/// 单个 SFNT 表目录条目数上限，防止损坏文件触发超长循环。
const SFNT_MAX_TABLES: usize = 256;
/// `name` 表字节切片读取上限（512 KiB），避免损坏文件触发巨量读盘。
const NAME_TABLE_MAX_BYTES: usize = 512 * 1024;

/// 在完整文件字节切片中定位单个 SFNT 的 `name` 表切片。
/// 返回 `(name_table_bytes, None)`；找不到时返回 `None`。
/// 仅用于单元测试（构造内存 SFNT 字节流直接调用），生产路径走 `extract_sfnt_family_names_from_file` 流式读取。
#[cfg(test)]
fn find_sfnt_name_table_slice(data: &[u8], sfnt_offset: usize) -> Option<&[u8]> {
    let Some(num_tables_raw) = read_be_u16(data, sfnt_offset + 4) else {
        return None;
    };
    let num_tables = usize::from(num_tables_raw).min(SFNT_MAX_TABLES);
    let table_dir_start = sfnt_offset + 12;
    let mut name_off = None;
    let mut name_len = None;
    for i in 0..num_tables {
        let rec = table_dir_start + i * 16;
        let tag = data.get(rec..rec + 4)?;
        if tag == b"name" {
            name_off = read_be_u32(data, rec + 8).map(|v| v as usize);
            name_len = read_be_u32(data, rec + 12).map(|v| v as usize);
            break;
        }
    }
    let (off, len) = (name_off?, name_len?);
    let safe_len = len.min(NAME_TABLE_MAX_BYTES);
    data.get(off..off + safe_len)
}

/// 解析 `name` 表字节切片，将 `nameID 16`（Preferred Family）与 `nameID 1`（Family Name）
/// 中非空且不以 `.` 或 `@` 开头的有效名称**全部**加入 `out`（`BTreeSet` 自动去重排序）。
fn extract_names_from_name_table(
    name_table: &[u8],
    out: &mut std::collections::BTreeSet<String>,
) {
    if name_table.len() < 6 {
        return;
    }
    let Some(count) = read_be_u16(name_table, 2) else {
        return;
    };
    let Some(string_offset) = read_be_u16(name_table, 4) else {
        return;
    };
    let storage_base = usize::from(string_offset);

    for i in 0..usize::from(count) {
        let rec = 6 + i * 12;
        let (
            Some(platform_id),
            Some(encoding_id),
            Some(name_id),
            Some(length),
            Some(str_off),
        ) = (
            read_be_u16(name_table, rec),
            read_be_u16(name_table, rec + 2),
            read_be_u16(name_table, rec + 6),
            read_be_u16(name_table, rec + 8),
            read_be_u16(name_table, rec + 10),
        ) else {
            break;
        };
        if name_id != 1 && name_id != 16 {
            continue;
        }
        let start = storage_base + usize::from(str_off);
        let end = start + usize::from(length);
        let Some(raw) = name_table.get(start..end) else {
            continue;
        };

        // Platform 3 (Windows) 或 Platform 0 (Unicode) -> UTF-16BE（含中文字体名与英文名）
        let decoded = if platform_id == 3 || platform_id == 0 {
            if raw.len() % 2 != 0 {
                continue;
            }
            let units: Vec<u16> = raw
                .chunks_exact(2)
                .map(|c| u16::from_be_bytes([c[0], c[1]]))
                .collect();
            String::from_utf16(&units).ok()
        } else if platform_id == 1 && encoding_id == 0 {
            // Macintosh Roman ASCII subset
            if raw.iter().all(|&b| b >= 0x20 && b < 0x7f) {
                String::from_utf8(raw.to_vec()).ok()
            } else {
                None
            }
        } else {
            None
        };

        if let Some(s) = decoded {
            let trimmed = s.trim();
            if !trimmed.is_empty()
                && !trimmed.starts_with('.')
                && !trimmed.starts_with('@')
            {
                out.insert(trimmed.to_string());
            }
        }
    }
}

/// 解析单个 SFNT 的家族名（基于完整文件字节切片，供单测构造内存 SFNT 字节流直接调用）。
/// 生产路径使用 `extract_sfnt_family_names_from_file` 流式按需读取，避免整文件入内存。
#[cfg(test)]
fn extract_sfnt_family_names(
    data: &[u8],
    sfnt_offset: usize,
    out: &mut std::collections::BTreeSet<String>,
) {
    let Some(name_table) = find_sfnt_name_table_slice(data, sfnt_offset) else {
        return;
    };
    extract_names_from_name_table(name_table, out);
}

/// 从已打开的文件中按需 `seek`+`read` 切片：彻底避免将整个几十 MB 的 `.ttf`/`.ttc` 读入内存。
fn read_file_slice(file: &mut fs::File, offset: u64, len: usize) -> Option<Vec<u8>> {
    use std::io::{Read, Seek, SeekFrom};
    file.seek(SeekFrom::Start(offset)).ok()?;
    let mut buf = vec![0u8; len];
    file.read_exact(&mut buf).ok()?;
    Some(buf)
}

/// 流式解析单个 SFNT：仅读取 12 字节头 + 表目录（上限 256 表）+ `name` 表切片（上限 512 KiB）。
fn extract_sfnt_family_names_from_file(
    file: &mut fs::File,
    sfnt_offset: u64,
    out: &mut std::collections::BTreeSet<String>,
) {
    let Some(header) = read_file_slice(file, sfnt_offset, 12) else {
        return;
    };
    let Some(num_tables_raw) = read_be_u16(&header, 4) else {
        return;
    };
    let num_tables = usize::from(num_tables_raw).min(SFNT_MAX_TABLES);
    let table_dir_size = num_tables * 16;
    let Some(table_dir) = read_file_slice(file, sfnt_offset + 12, table_dir_size) else {
        return;
    };

    let mut name_off = None;
    let mut name_len = None;
    for i in 0..num_tables {
        let rec = i * 16;
        let Some(tag) = table_dir.get(rec..rec + 4) else {
            break;
        };
        if tag == b"name" {
            name_off = read_be_u32(&table_dir, rec + 8).map(|v| v as u64);
            name_len = read_be_u32(&table_dir, rec + 12).map(|v| v as usize);
            break;
        }
    }
    let (Some(off), Some(len)) = (name_off, name_len) else {
        return;
    };
    let safe_len = len.min(NAME_TABLE_MAX_BYTES);
    let Some(name_table) = read_file_slice(file, off, safe_len) else {
        return;
    };
    extract_names_from_name_table(&name_table, out);
}

/// 流式提取字体文件家族名：先读 12 字节头判断 `ttcf` 或单 SFNT，
/// 每个 SFNT 仅 `seek` 读取表目录与 `name` 表切片，绝不整文件读入内存。
fn extract_font_file_families(path: &Path, out: &mut std::collections::BTreeSet<String>) {
    let Ok(mut file) = fs::File::open(path) else {
        return;
    };
    let Some(header) = read_file_slice(&mut file, 0, 12) else {
        return;
    };
    if header.len() < 12 {
        return;
    }
    if &header[0..4] == b"ttcf" {
        let Some(num_fonts) = read_be_u32(&header, 8) else {
            return;
        };
        let cap = (num_fonts as usize).min(64);
        let Some(offsets_buf) = read_file_slice(&mut file, 12, cap * 4) else {
            return;
        };
        for i in 0..cap {
            if let Some(off) = read_be_u32(&offsets_buf, i * 4) {
                extract_sfnt_family_names_from_file(&mut file, off as u64, out);
            }
        }
    } else {
        extract_sfnt_family_names_from_file(&mut file, 0, out);
    }
}

/// 进程级系统字体列表缓存：首次扫描后命中即返回克隆，`refresh=true` 强制重扫。
static SYSTEM_FONTS_CACHE: std::sync::OnceLock<std::sync::Mutex<Option<Vec<String>>>> =
    std::sync::OnceLock::new();

/// 同步扫描系统字体目录并返回家族名列表（供 `spawn_blocking` 调用）。
fn scan_system_fonts_sync() -> Vec<String> {
    let mut dirs: Vec<PathBuf> = Vec::new();
    #[cfg(target_os = "windows")]
    {
        if let Ok(windir) = std::env::var("WINDIR") {
            dirs.push(PathBuf::from(windir).join("Fonts"));
        } else {
            dirs.push(PathBuf::from("C:\\Windows\\Fonts"));
        }
        if let Ok(local_app) = std::env::var("LOCALAPPDATA") {
            dirs.push(
                PathBuf::from(local_app)
                    .join("Microsoft")
                    .join("Windows")
                    .join("Fonts"),
            );
        }
    }
    #[cfg(target_os = "macos")]
    {
        dirs.push(PathBuf::from("/System/Library/Fonts"));
        dirs.push(PathBuf::from("/Library/Fonts"));
    }
    #[cfg(target_os = "linux")]
    {
        dirs.push(PathBuf::from("/usr/share/fonts"));
        if let Ok(home) = std::env::var("HOME") {
            dirs.push(PathBuf::from(home).join(".local/share/fonts"));
        }
    }

    let mut names = std::collections::BTreeSet::new();
    for dir in dirs {
        let Ok(entries) = fs::read_dir(dir) else {
            continue;
        };
        for entry in entries.filter_map(Result::ok) {
            let path = entry.path();
            if !path.is_file() {
                continue;
            }
            let is_font = path
                .extension()
                .and_then(|e| e.to_str())
                .is_some_and(|e| {
                    e.eq_ignore_ascii_case("ttf")
                        || e.eq_ignore_ascii_case("otf")
                        || e.eq_ignore_ascii_case("ttc")
                });
            if !is_font {
                continue;
            }
            extract_font_file_families(&path, &mut names);
        }
    }
    names.into_iter().collect()
}

/// 列出系统已安装字体家族名（兼容旧无参调用）。
///
/// - `refresh` 为 `Some(true)` 时强制重扫并刷新缓存；
/// - `refresh` 为 `None` 或 `Some(false)` 且缓存命中时直接返回克隆列表；
/// - 实际扫描在 `tauri::async_runtime::spawn_blocking` 中执行，避免阻塞 IPC 线程。
#[tauri::command]
async fn list_system_fonts(refresh: Option<bool>) -> Vec<String> {
    let refresh = refresh.unwrap_or(false);
    let cache = SYSTEM_FONTS_CACHE.get_or_init(|| std::sync::Mutex::new(None));

    if !refresh {
        if let Ok(guard) = cache.lock() {
            if let Some(cached) = guard.as_ref() {
                return cached.clone();
            }
        }
    }

    let names = tauri::async_runtime::spawn_blocking(scan_system_fonts_sync)
        .await
        .unwrap_or_default();

    if let Ok(mut guard) = cache.lock() {
        *guard = Some(names.clone());
    }
    names
}

#[tauri::command]
fn get_portable_status(app: AppHandle) -> portable::PortableStatusPayload {
    let state = portable::get_portable_runtime_state();
    match &state.detection {
        portable::PortableDetection::Active(root) => {
            let mut can_migrate = false;
            let mut legacy_count = 0usize;
            let mut legacy_dir_str: Option<String> = None;

            if state.keymaps_empty_at_boot && !portable::is_migration_handled(root) {
                if let Ok(sys_dir) = system_default_data_dir(&app) {
                    if sys_dir != root.join("keymaps") {
                        let count = portable::count_keymap_files_in(&sys_dir);
                        if count > 0 {
                            can_migrate = true;
                            legacy_count = count;
                            legacy_dir_str = Some(sys_dir.to_string_lossy().to_string());
                        }
                    }
                }
            }

            portable::PortableStatusPayload {
                is_portable: true,
                data_root: Some(root.to_string_lossy().to_string()),
                read_only_fallback: false,
                can_migrate_from_system: can_migrate,
                legacy_keymap_count: legacy_count,
                legacy_source_dir: legacy_dir_str,
            }
        }
        portable::PortableDetection::ReadOnlyFallback(root) => portable::PortableStatusPayload {
            is_portable: false,
            data_root: Some(root.to_string_lossy().to_string()),
            read_only_fallback: true,
            can_migrate_from_system: false,
            legacy_keymap_count: 0,
            legacy_source_dir: None,
        },
        portable::PortableDetection::Inactive => portable::PortableStatusPayload {
            is_portable: false,
            data_root: None,
            read_only_fallback: false,
            can_migrate_from_system: false,
            legacy_keymap_count: 0,
            legacy_source_dir: None,
        },
    }
}

#[tauri::command]
fn migrate_system_data_to_portable(app: AppHandle) -> Result<portable::MigratePortableResult, String> {
    let Some(root) = portable::portable_data_root() else {
        return Err("当前未处于便携模式".to_string());
    };
    let sys_dir = system_default_data_dir(&app)?;
    let dst_dir = root.join("keymaps");
    let result = portable::copy_system_keymaps_to_portable(&sys_dir, &dst_dir)?;
    portable::mark_migration_handled(root)?;
    Ok(result)
}

#[tauri::command]
fn dismiss_portable_migration() -> Result<(), String> {
    if let Some(root) = portable::portable_data_root() {
        portable::mark_migration_handled(root)?;
    }
    Ok(())
}

fn validate_external_https_url(url: &str) -> Result<String, String> {
    let trimmed = url.trim();
    if !trimmed.starts_with("https://") {
        return Err("仅允许打开 https:// 协议的外部链接".to_string());
    }
    if trimmed.len() <= "https://".len() || trimmed.len() > 2048 {
        return Err("外部链接长度无效".to_string());
    }
    if trimmed
        .chars()
        .any(|c| c.is_control() || c.is_whitespace() || matches!(c, '"' | '\'' | '`'))
    {
        return Err("外部链接包含非法字符".to_string());
    }
    Ok(trimmed.to_string())
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct RuntimeDiagnosticsPayload {
    os_info: String,
    runtime_info: String,
}

#[tauri::command]
fn get_runtime_diagnostics() -> RuntimeDiagnosticsPayload {
    let os_info = format!("{} ({})", std::env::consts::OS, std::env::consts::ARCH);
    let runtime_info = match tauri::webview_version() {
        Ok(ver) if !ver.trim().is_empty() => format!("WebView2 {ver}"),
        _ => "Tauri WebView".to_string(),
    };
    RuntimeDiagnosticsPayload {
        os_info,
        runtime_info,
    }
}

#[tauri::command]
fn open_data_dir(app: AppHandle) -> Result<(), String> {
    let (dir, _) = resolve_data_dir(&app)?;
    if !dir.exists() {
        fs::create_dir_all(&dir)
            .map_err(|e| format!("无法创建数据目录 {}：{e}", dir.display()))?;
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer.exe")
            .arg(&dir)
            .spawn()
            .map_err(|e| format!("无法打开数据目录：{e}"))?;
        return Ok(());
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&dir)
            .spawn()
            .map_err(|e| format!("无法打开数据目录：{e}"))?;
        return Ok(());
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        std::process::Command::new("xdg-open")
            .arg(&dir)
            .spawn()
            .map_err(|e| format!("无法打开数据目录：{e}"))?;
        return Ok(());
    }
}

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    let validated = validate_external_https_url(&url)?;
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("rundll32.exe")
            .args(["url.dll,FileProtocolHandler", &validated])
            .spawn()
            .map_err(|e| format!("无法打开外部浏览器：{e}"))?;
        return Ok(());
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&validated)
            .spawn()
            .map_err(|e| format!("无法打开外部浏览器：{e}"))?;
        return Ok(());
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        std::process::Command::new("xdg-open")
            .arg(&validated)
            .spawn()
            .map_err(|e| format!("无法打开外部浏览器：{e}"))?;
        return Ok(());
    }
}

fn show_main_window(app: &AppHandle) {
    memory::cancel_scheduled_trim();
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
}

#[tauri::command]
fn hide_main_window_to_tray(window: WebviewWindow) -> Result<(), String> {
    let _ = window.hide();
    memory::schedule_trim_process_tree(std::time::Duration::from_secs(1));
    Ok(())
}

#[tauri::command]
fn quit_application(app: AppHandle) {
    reference::mark_allow_exit();
    popover::destroy(&app);
    reference::cleanup_on_exit();
    app.exit(0);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let _single_instance_guard = match single_instance::acquire_or_focus_existing() {
        Some(guard) => guard,
        None => return,
    };
    portable::init_portable_mode();
    let start_hidden_to_tray = autostart::is_autostart_launch();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(move |app| {
            let show_item =
                MenuItemBuilder::with_id("tray_show_main", "显示主窗口").build(app)?;
            let toggle_item =
                MenuItemBuilder::with_id("tray_toggle_ref", "切换查阅模式 / 恢复编辑窗口")
                    .build(app)?;
            let disable_pt_item =
                MenuItemBuilder::with_id("tray_disable_passthrough", "取消点击穿透")
                    .build(app)?;
            let quit_item =
                MenuItemBuilder::with_id("tray_quit", "退出 MameKeyNote").build(app)?;
            let menu = MenuBuilder::new(app)
                .items(&[&show_item, &toggle_item, &disable_pt_item, &quit_item])
                .build()?;

            let mut tray_builder = TrayIconBuilder::with_id("mamekeynote-tray")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .tooltip("MameKeyNote");
            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }
            tray_builder
                .on_tray_icon_event(|tray, event| match event {
                    TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    }
                    | TrayIconEvent::DoubleClick {
                        button: MouseButton::Left,
                        ..
                    } => {
                        show_main_window(tray.app_handle());
                    }
                    _ => {}
                })
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "tray_show_main" => {
                        show_main_window(app);
                    }
                    "tray_toggle_ref" => {
                        show_main_window(app);
                        let _ = app.emit("reference://toggle-requested", ());
                    }
                    "tray_disable_passthrough" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = reference::set_reference_click_through(win, false);
                        }
                        let _ = app.emit("reference://passthrough-disabled", ());
                    }
                    "tray_quit" => {
                        reference::mark_allow_exit();
                        popover::destroy(app);
                        reference::cleanup_on_exit();
                        app.exit(0);
                    }
                    _ => {}
                })
                .build(app)?;

            // 无边框透明主窗默认缺少 DWM 投影：启动时立即开启编辑窗口阴影与 Win11 边框
            if let Some(win) = app.get_webview_window("main") {
                reference::apply_editor_window_shadow(&win, true);
            }
            // 开机静默自启：启动后立即隐藏主窗口驻留托盘
            if start_hidden_to_tray {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.hide();
                }
            }
            // 启动冷页沉淀后执行一次轻量工作集回收
            memory::schedule_trim_process_tree(std::time::Duration::from_secs(8));
            // 编辑模式下也启动 QMK Raw HID 换层监听，方便实时捕捉 TT 等固件换层
            keyboard_hid::start(app.handle().clone());
            Ok(())
        })
        .on_window_event(|window, event| {
            match event {
            WindowEvent::CloseRequested { api, .. } => {
                if window.label() == popover::POPOVER_LABEL {
                    api.prevent_close();
                    let _ = window.hide();
                    return;
                }
                if window.label() != "main" {
                    return;
                }
                if reference::is_reference_mode() && !reference::is_exit_allowed() {
                    api.prevent_close();
                    let _ = window.emit("reference://exit-requested", ());
                } else {
                    popover::destroy(window.app_handle());
                    reference::cleanup_on_exit();
                }
            }
            WindowEvent::Focused(true) => {
                memory::cancel_scheduled_trim();
            }
            WindowEvent::Focused(false) => {
                if window.label() == popover::POPOVER_LABEL {
                    popover::handle_popover_blur(window.app_handle().clone());
                    return;
                }
                memory::schedule_trim_process_tree(std::time::Duration::from_secs(15));
            }
            WindowEvent::Resized(_) => {
                if window.is_minimized().unwrap_or(false) {
                    memory::schedule_trim_process_tree(std::time::Duration::from_secs(1));
                }
            }
            _ => {}
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_portable_status,
            migrate_system_data_to_portable,
            dismiss_portable_migration,
            get_runtime_diagnostics,
            open_data_dir,
            open_external_url,
            hide_main_window_to_tray,
            quit_application,
            autostart::get_autostart_status,
            autostart::set_autostart_config,
            reference::enter_reference_mode,
            reference::exit_reference_mode,
            reference::resize_reference_window,
            reference::get_reference_edge_dock,
            reference::update_reference_tracking_whitelist,
            reference::set_reference_opacity,
            reference::set_reference_shadow,
            reference::set_editor_window_shadow,
            reference::set_reference_window_effect,
            reference::set_reference_click_through,
            reference::set_reference_auto_switch,
            reference::set_reference_live_key_press,
            reference::reference_request_focus,
            reference::reference_release_focus,
            reference::register_reference_hotkey,
            popover::open_keybinding_popover,
            popover::get_keybinding_popover_payload,
            popover::popover_ready,
            popover::close_keybinding_popover,
            popover::resize_keybinding_popover,
            popover::emit_popover_action,
            import_store_keymap_in_reference,
            save_keymap_in_reference,
            get_data_dir,
            set_data_dir,
            reset_data_dir,
            list_keymaps,
            load_keymap,
            save_keymap,
            delete_keymap,
            rename_keymap,
            resolve_obsidian_relative_path,
            export_keymap_to_path,
            export_binary_to_path,
            save_keymap_to_vault_dir,
            list_custom_layouts,
            save_custom_layout,
            delete_custom_layout,
            save_keymap_snapshot,
            list_keymap_snapshots,
            load_keymap_snapshot,
            list_activity_stats_files,
            read_activity_stats_file,
            write_activity_stats_file,
            rename_activity_stats_file,
            keypress_stats::set_keypress_tracking_enabled,
            keypress_stats::drain_keypress_counts,
            list_system_fonts,
            updater::prepare_update_installer,
            updater::install_prepared_update,
            updater::download_and_install_update,
        ])
        .run(tauri::generate_context!())
        .expect("启动 MameKeyNote 桌面端失败");
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_temp_dir(label: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let dir = std::env::temp_dir().join(format!(
            "mamekeynote-test-{label}-{}-{nanos}",
            std::process::id()
        ));
        fs::create_dir_all(&dir).expect("create temp test dir");
        dir
    }

    #[test]
    fn validate_safe_stem_accepts_valid_and_rejects_unsafe_names() {
        assert_eq!(validate_safe_stem("SolidWorks").unwrap(), "SolidWorks");
        assert_eq!(validate_safe_stem("  中文软件_1  ").unwrap(), "中文软件_1");

        for bad in [
            "",
            "   ",
            ".",
            "..",
            "../evil",
            "a/b",
            "a\\b",
            "app:1",
            "app*name",
            "app?name",
            "app\"name",
            "app<name>",
            "app|name",
            "trailing.",
            "CON",
            "nul",
            "com1.bak",
            "LPT9",
        ] {
            assert!(
                validate_safe_stem(bad).is_err(),
                "expected validate_safe_stem({bad:?}) to fail"
            );
        }
    }

    #[test]
    fn compute_fingerprint_is_deterministic_and_sensitive_to_changes() {
        let fp1 = compute_fingerprint(b"{\"app\":\"VSCode\"}");
        let fp2 = compute_fingerprint(b"{\"app\":\"VSCode\"}");
        let fp3 = compute_fingerprint(b"{\"app\":\"VSCode!\"}");
        assert_eq!(fp1, fp2);
        assert_ne!(fp1, fp3);
    }

    #[test]
    fn atomic_write_creates_and_replaces_existing_file_cleanly() {
        let dir = make_temp_dir("atomic");
        let target = dir.join("Demo.json");
        atomic_write(&target, b"v1").expect("initial atomic write");
        assert_eq!(fs::read_to_string(&target).unwrap(), "v1");

        atomic_write(&target, b"v2-updated").expect("overwrite atomic write");
        assert_eq!(fs::read_to_string(&target).unwrap(), "v2-updated");

        // 不应残留临时文件
        let left_tmp = fs::read_dir(&dir)
            .unwrap()
            .filter_map(Result::ok)
            .any(|e| e.file_name().to_string_lossy().contains(".tmp."));
        assert!(!left_tmp);

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn snapshots_save_list_load_and_prune_fifo_by_count() {
        let dir = make_temp_dir("snapshots");
        let make_json = |n: usize| {
            let bindings: Vec<String> = (0..n)
                .map(|i| format!(r#"{{"mods":[],"code":"KeyA","action":"a{i}","note":"","category":""}}"#))
                .collect();
            format!(r#"{{"version":1,"app":"Demo","layout":"ansi-87","bindings":[{}]}}"#, bindings.join(","))
        };

        let m1 = save_snapshot_in_dir(&dir, "Demo", &make_json(1), "before-delete", 2, 10 * 1024 * 1024).unwrap();
        let m2 = save_snapshot_in_dir(&dir, "Demo", &make_json(2), "periodic", 2, 10 * 1024 * 1024).unwrap();
        let m3 = save_snapshot_in_dir(&dir, "Demo", &make_json(3), "before-clear-layer", 2, 10 * 1024 * 1024).unwrap();

        let listed = list_snapshots_in_dir(&dir, "Demo").unwrap();
        assert_eq!(listed.len(), 2);
        assert_eq!(listed[0].id, m3.id);
        assert_eq!(listed[0].binding_count, 3);
        assert_eq!(listed[1].id, m2.id);
        assert_eq!(listed[1].binding_count, 2);
        assert!(load_snapshot_in_dir(&dir, "Demo", &m1.id).is_err());

        let loaded = load_snapshot_in_dir(&dir, "Demo", &m2.id).unwrap();
        assert!(loaded.contains(r#""action":"a1""#));

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn resolve_non_conflicting_json_path_appends_incrementing_suffix() {
        let dir = make_temp_dir("nonconflict");
        let first = resolve_non_conflicting_json_path(&dir, "Blender");
        assert_eq!(first.file_name().unwrap(), "Blender.json");

        fs::write(&first, "{}").unwrap();
        let second = resolve_non_conflicting_json_path(&dir, "Blender");
        assert_eq!(second.file_name().unwrap(), "Blender (2).json");

        fs::write(&second, "{}").unwrap();
        let third = resolve_non_conflicting_json_path(&dir, "Blender");
        assert_eq!(third.file_name().unwrap(), "Blender (3).json");

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn extract_sfnt_family_names_extracts_both_nameid_16_and_nameid_1() {
        // 手工构造最小内存 SFNT 字节流：仅含一张 `name` 表，承载
        //   nameID 16（Preferred Family）= "TestFamily"
        //   nameID 1 （Family Name）     = "TestFamily Light"
        // 均以 platformID=3 (Windows) / encodingID=1 的 UTF-16BE 编码，
        // 验证解析函数在有 nameID 16 时仍会同时提取 nameID 1，不再丢弃子字族名。
        fn u16_be(v: u16) -> [u8; 2] {
            v.to_be_bytes()
        }
        fn u32_be(v: u32) -> [u8; 4] {
            v.to_be_bytes()
        }
        fn utf16_be(s: &str) -> Vec<u8> {
            s.encode_utf16().flat_map(|u| u.to_be_bytes()).collect()
        }

        let name_16 = utf16_be("TestFamily");
        let name_1 = utf16_be("TestFamily Light");
        let string_offset = (6 + 2 * 12) as u16;

        let mut name_table: Vec<u8> = Vec::new();
        name_table.extend_from_slice(&u16_be(0)); // format
        name_table.extend_from_slice(&u16_be(2)); // count
        name_table.extend_from_slice(&u16_be(string_offset)); // stringOffset
        // 记录 0：nameID 16
        name_table.extend_from_slice(&u16_be(3)); // platformID
        name_table.extend_from_slice(&u16_be(1)); // encodingID
        name_table.extend_from_slice(&u16_be(0)); // languageID
        name_table.extend_from_slice(&u16_be(16)); // nameID
        name_table.extend_from_slice(&u16_be(name_16.len() as u16));
        name_table.extend_from_slice(&u16_be(0)); // offset
        // 记录 1：nameID 1
        name_table.extend_from_slice(&u16_be(3));
        name_table.extend_from_slice(&u16_be(1));
        name_table.extend_from_slice(&u16_be(0));
        name_table.extend_from_slice(&u16_be(1)); // nameID = 1
        name_table.extend_from_slice(&u16_be(name_1.len() as u16));
        name_table.extend_from_slice(&u16_be(name_16.len() as u16)); // offset
        // 字符串存储区
        name_table.extend_from_slice(&name_16);
        name_table.extend_from_slice(&name_1);

        let name_table_offset: u32 = 12 + 16; // SFNT 头 + 单张表目录条目
        let mut sfnt: Vec<u8> = Vec::new();
        sfnt.extend_from_slice(&u32_be(0x00010000)); // sfnt version (TrueType)
        sfnt.extend_from_slice(&u16_be(1)); // numTables
        sfnt.extend_from_slice(&u16_be(16)); // searchRange
        sfnt.extend_from_slice(&u16_be(0)); // entrySelector
        sfnt.extend_from_slice(&u16_be(0)); // rangeShift
        // 表目录：单条 `name` 条目
        sfnt.extend_from_slice(b"name"); // tag
        sfnt.extend_from_slice(&u32_be(0)); // checksum（解析器不校验）
        sfnt.extend_from_slice(&u32_be(name_table_offset)); // offset
        sfnt.extend_from_slice(&u32_be(name_table.len() as u32)); // length
        // name 表字节
        sfnt.extend_from_slice(&name_table);

        let mut names = std::collections::BTreeSet::new();
        extract_sfnt_family_names(&sfnt, 0, &mut names);

        assert!(
            names.contains("TestFamily"),
            "expected nameID 16 family name, got: {names:?}"
        );
        assert!(
            names.contains("TestFamily Light"),
            "expected nameID 1 sub-family name, got: {names:?}"
        );
    }

    #[test]
    fn validate_external_https_url_accepts_https_and_rejects_unsafe_schemes() {
        assert_eq!(
            validate_external_https_url("https://github.com/mamekokwai/MameKeyNote-Keymaps")
                .unwrap(),
            "https://github.com/mamekokwai/MameKeyNote-Keymaps"
        );
        assert!(
            validate_external_https_url("https://example.com/path?a=1&b=2#sec").is_ok()
        );
        assert!(validate_external_https_url("http://example.com").is_err());
        assert!(validate_external_https_url("file:///C:/Windows/win.ini").is_err());
        assert!(validate_external_https_url("javascript:alert(1)").is_err());
        assert!(validate_external_https_url("https://example.com/a b").is_err());
        assert!(validate_external_https_url("https://example.com/\"bad").is_err());
    }

    #[test]
    fn validate_activity_file_name_restricts_prefix_and_suffix() {
        assert!(validate_activity_file_name("activity-stats.json").is_ok());
        assert!(validate_activity_file_name("activity-stats.devA1.json").is_ok());
        assert!(validate_activity_file_name("activity-stats.migrated-123.bak").is_ok());
        assert!(validate_activity_file_name("activity-stats.json.corrupt").is_ok());
        assert!(validate_activity_file_name("other.json").is_err());
        assert!(validate_activity_file_name("../activity-stats.json").is_err());
        assert!(validate_activity_file_name("activity-stats.exe").is_err());
        assert!(is_internal_metadata_stem("activity-stats"));
        assert!(is_internal_metadata_stem("activity-stats.devA1"));
        assert!(!is_internal_metadata_stem("blender"));
    }

    #[test]
    fn validate_reference_single_binding_edit_allows_single_and_rejects_bulk() {
        let base = r#"{"version":1,"app":"VSCode","layout":"ansi-87","bindings":[{"mods":["Ctrl"],"code":"KeyC","action":"复制","note":"","category":"编辑"},{"mods":["Ctrl"],"code":"KeyV","action":"粘贴","note":"","category":"编辑"}]}"#;
        let single_mod = r#"{"version":1,"app":"VSCode","layout":"ansi-87","bindings":[{"mods":["Ctrl"],"code":"KeyC","action":"复制行","note":"","category":"编辑"},{"mods":["Ctrl"],"code":"KeyV","action":"粘贴","note":"","category":"编辑"}]}"#;
        let bulk_mod = r#"{"version":1,"app":"VSCode","layout":"ansi-87","bindings":[{"mods":["Ctrl"],"code":"KeyC","action":"复制行","note":"","category":"编辑"},{"mods":["Ctrl"],"code":"KeyV","action":"粘贴行","note":"","category":"编辑"}]}"#;
        let rename_app = r#"{"version":1,"app":"Other","layout":"ansi-87","bindings":[{"mods":["Ctrl"],"code":"KeyC","action":"复制","note":"","category":"编辑"},{"mods":["Ctrl"],"code":"KeyV","action":"粘贴","note":"","category":"编辑"}]}"#;

        assert!(validate_reference_single_binding_edit(base, single_mod).is_ok());
        assert!(validate_reference_single_binding_edit(base, bulk_mod).is_err());
        assert!(validate_reference_single_binding_edit(base, rename_app).is_err());
    }
}
