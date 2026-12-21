mod generated_meta;
mod updater;

use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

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
    let config_dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("无法获取应用配置目录：{e}"))?;
    fs::create_dir_all(&config_dir).map_err(|e| format!("无法创建应用配置目录：{e}"))?;
    Ok(config_dir.join("settings.json"))
}

fn default_data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("无法获取应用数据目录：{e}"))?;
    Ok(base.join("keymaps"))
}

fn read_settings(app: &AppHandle) -> AppSettings {
    let Ok(path) = settings_file_path(app) else {
        return AppSettings::default();
    };
    let Ok(raw) = fs::read_to_string(path) else {
        return AppSettings::default();
    };
    serde_json::from_str(&raw).unwrap_or_default()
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
    let mut settings = read_settings(&app);
    settings.data_dir = None;
    write_settings(&app, &settings)?;
    let (dir, _) = resolve_data_dir(&app)?;
    Ok(dir.to_string_lossy().to_string())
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
            path.file_stem()
                .and_then(|stem| stem.to_str())
                .map(|s| s.to_string())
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

#[tauri::command]
fn delete_keymap(app: AppHandle, name: String) -> Result<(), String> {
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
    atomic_write(&new_path, bytes)?;

    if old_path != new_path && !same_ignore_case && old_path.exists() {
        let _ = fs::remove_file(&old_path);
    } else if same_ignore_case && old_path != new_path && old_path.exists() {
        // Windows 大小写不敏感重命名：先写临时再替换确保大小写更新
        let _ = fs::rename(&old_path, &new_path);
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
    let (dir, _) = resolve_data_dir(&app)?;
    let stem = validate_safe_stem(&id)?;
    let target = dir.join("layouts").join(format!("{stem}.json"));
    atomic_write(&target, content.as_bytes())
}

fn read_be_u16(data: &[u8], offset: usize) -> Option<u16> {
    let bytes = data.get(offset..offset + 2)?;
    Some(u16::from_be_bytes([bytes[0], bytes[1]]))
}

fn read_be_u32(data: &[u8], offset: usize) -> Option<u32> {
    let bytes = data.get(offset..offset + 4)?;
    Some(u32::from_be_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]))
}

fn extract_sfnt_family_names(
    data: &[u8],
    sfnt_offset: usize,
    out: &mut std::collections::BTreeSet<String>,
) {
    let Some(num_tables) = read_be_u16(data, sfnt_offset + 4) else {
        return;
    };
    let table_dir_start = sfnt_offset + 12;
    let mut name_table_offset = None;
    for i in 0..usize::from(num_tables) {
        let rec = table_dir_start + i * 16;
        let Some(tag) = data.get(rec..rec + 4) else {
            break;
        };
        if tag == b"name" {
            name_table_offset = read_be_u32(data, rec + 8).map(|v| v as usize);
            break;
        }
    }
    let Some(name_off) = name_table_offset else {
        return;
    };
    let Some(count) = read_be_u16(data, name_off + 2) else {
        return;
    };
    let Some(string_offset) = read_be_u16(data, name_off + 4) else {
        return;
    };
    let storage_base = name_off + usize::from(string_offset);

    let mut preferred = Vec::new();
    let mut basic = Vec::new();

    for i in 0..usize::from(count) {
        let rec = name_off + 6 + i * 12;
        let (Some(platform_id), Some(encoding_id), Some(name_id), Some(length), Some(str_off)) = (
            read_be_u16(data, rec),
            read_be_u16(data, rec + 2),
            read_be_u16(data, rec + 6),
            read_be_u16(data, rec + 8),
            read_be_u16(data, rec + 10),
        ) else {
            break;
        };
        if name_id != 1 && name_id != 16 {
            continue;
        }
        let start = storage_base + usize::from(str_off);
        let end = start + usize::from(length);
        let Some(raw) = data.get(start..end) else {
            continue;
        };

        // Platform 3 (Windows) or Platform 0 (Unicode) -> UTF-16BE (包含中文字体名与英文名)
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
            if !trimmed.is_empty() && !trimmed.starts_with('.') {
                if name_id == 16 {
                    preferred.push(trimmed.to_string());
                } else {
                    basic.push(trimmed.to_string());
                }
            }
        }
    }

    if !preferred.is_empty() {
        for n in preferred {
            out.insert(n);
        }
    } else {
        for n in basic {
            out.insert(n);
        }
    }
}

fn extract_font_file_families(
    path: &Path,
    out: &mut std::collections::BTreeSet<String>,
) {
    let Ok(data) = fs::read(path) else {
        return;
    };
    if data.len() < 12 {
        return;
    }
    if &data[0..4] == b"ttcf" {
        let Some(num_fonts) = read_be_u32(&data, 8) else {
            return;
        };
        let cap = (num_fonts as usize).min(64);
        for i in 0..cap {
            if let Some(off) = read_be_u32(&data, 12 + i * 4) {
                extract_sfnt_family_names(&data, off as usize, out);
            }
        }
    } else {
        extract_sfnt_family_names(&data, 0, out);
    }
}

#[tauri::command]
fn list_system_fonts() -> Vec<String> {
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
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
            list_system_fonts,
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
}
