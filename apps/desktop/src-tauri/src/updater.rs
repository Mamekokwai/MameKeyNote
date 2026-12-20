//! 应用内更新：下载安装包 → 校验 SHA256 → Windows 静默安装。
//! 仅暴露一个 Tauri 命令，进度通过事件推送到前端。

use base64::Engine;
use sha2::{Digest, Sha256};
use std::io::Write;
use std::path::PathBuf;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

/// 与前端 platform/updateService.ts 监听的事件名一致。
const PROGRESS_EVENT: &str = "mamekeynote-update-progress";
const MAX_INSTALLER_BYTES: u64 = 128 * 1024 * 1024;

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct ProgressPayload {
    phase: String,
    downloaded: u64,
    total: u64,
    percent: i64,
}

fn emit_progress(
    app: &AppHandle,
    phase: &str,
    downloaded: u64,
    total: u64,
    percent: i64,
) {
    let _ = app.emit(
        PROGRESS_EVENT,
        ProgressPayload {
            phase: phase.to_string(),
            downloaded,
            total,
            percent,
        },
    );
}

/// 解析 64 位十六进制 SHA256（允许 sha256: 前缀）。
fn parse_sha256(raw: &str) -> Result<[u8; 32], String> {
    let hex = raw
        .trim()
        .strip_prefix("sha256:")
        .unwrap_or_else(|| raw.trim())
        .trim();
    if hex.len() != 64 || !hex.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err("安装包校验值格式无效".to_string());
    }
    let mut out = [0u8; 32];
    for idx in 0..32 {
        let pair = &hex[idx * 2..idx * 2 + 2];
        out[idx] = u8::from_str_radix(pair, 16)
            .map_err(|_| "安装包校验值包含非法字符".to_string())?;
    }
    Ok(out)
}

fn validate_installer_name(name: &str) -> Result<&str, String> {
    let trimmed = name.trim();
    if trimmed.is_empty()
        || trimmed.contains('/')
        || trimmed.contains('\\')
        || trimmed.contains("..")
        || trimmed.contains('\0')
        || !trimmed.to_ascii_lowercase().ends_with(".exe")
    {
        return Err(format!("非法的安装包文件名：{name}"));
    }
    Ok(trimmed)
}

fn install_silent(
    installer: &PathBuf,
    app_pid: u32,
    current_exe: &PathBuf,
) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;

        // 等待当前进程退出后再静默安装，避免 NSIS 覆盖正在运行的 exe 失败；
        // 安装完成后重新拉起新版本，兑现界面「完成后将自动重启」的提示。
        let path_literal = installer.to_string_lossy().replace('\'', "''");
        let exe_literal = current_exe.to_string_lossy().replace('\'', "''");
        let script = format!(
            "Wait-Process -Id {app_pid} -ErrorAction SilentlyContinue; \
             Start-Process -FilePath '{path_literal}' -ArgumentList '/S' -Wait; \
             if (Test-Path '{exe_literal}') {{ Start-Process -FilePath '{exe_literal}' }}"
        );
        let utf16: Vec<u8> = script.encode_utf16().flat_map(|u| u.to_le_bytes()).collect();
        let encoded = base64::engine::general_purpose::STANDARD.encode(utf16);

        std::process::Command::new("powershell.exe")
            .creation_flags(0x0800_0000) // CREATE_NO_WINDOW
            .args([
                "-NoProfile",
                "-NonInteractive",
                "-WindowStyle",
                "Hidden",
                "-EncodedCommand",
                &encoded,
            ])
            .spawn()
            .map_err(|e| format!("启动安装程序失败：{e}"))?;
        Ok(())
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (installer, app_pid, current_exe);
        Err("应用内安装目前仅支持 Windows".to_string())
    }
}

async fn fetch_installer_response(
    client: &reqwest::Client,
    url: &str,
    fallback_url: Option<&str>,
) -> Result<reqwest::Response, String> {
    let mut candidates = vec![url];
    if let Some(fb) = fallback_url {
        let trimmed = fb.trim();
        if !trimmed.is_empty() && trimmed != url {
            candidates.push(trimmed);
        }
    }

    let mut last_err = String::new();
    for candidate in candidates {
        match client.get(candidate).send().await {
            Ok(resp) if resp.status().is_success() => return Ok(resp),
            Ok(resp) => {
                last_err = format!("下载失败，服务器返回 {}", resp.status());
            }
            Err(e) => {
                last_err = format!("下载安装包失败：{e}");
            }
        }
    }
    Err(last_err)
}

#[tauri::command]
pub async fn download_and_install_update(
    app: AppHandle,
    url: String,
    fallback_url: Option<String>,
    sha256: String,
    file_name: String,
) -> Result<(), String> {
    let installer_name = validate_installer_name(&file_name)?.to_string();
    let expected = parse_sha256(&sha256)?;

    let client = reqwest::Client::builder()
        .user_agent(crate::generated_meta::UPDATER_USER_AGENT)
        .timeout(Duration::from_secs(300))
        .build()
        .map_err(|e| format!("初始化下载客户端失败：{e}"))?;

    let response =
        fetch_installer_response(&client, &url, fallback_url.as_deref()).await?;

    let total = response.content_length().unwrap_or(0);
    if total > MAX_INSTALLER_BYTES {
        return Err("安装包体积异常，已中止下载".to_string());
    }

    let cache_dir = app
        .path()
        .app_cache_dir()
        .map_err(|e| format!("无法获取缓存目录：{e}"))?
        .join("updates");
    std::fs::create_dir_all(&cache_dir)
        .map_err(|e| format!("无法创建更新缓存目录：{e}"))?;
    let target = cache_dir.join(&installer_name);

    let mut file =
        std::fs::File::create(&target).map_err(|e| format!("无法创建安装包文件：{e}"))?;
    let mut hasher = Sha256::new();
    let mut downloaded: u64 = 0;

    let mut response = response;
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|e| format!("下载中断：{e}"))?
    {
        downloaded = downloaded
            .checked_add(chunk.len() as u64)
            .ok_or_else(|| "安装包大小计算溢出".to_string())?;
        if downloaded > MAX_INSTALLER_BYTES {
            let _ = std::fs::remove_file(&target);
            return Err("安装包体积超出限制，已中止下载".to_string());
        }
        file.write_all(&chunk)
            .map_err(|e| format!("写入安装包失败：{e}"))?;
        hasher.update(&chunk);
        let percent = if total > 0 {
            ((downloaded * 100) / total) as i64
        } else {
            -1
        };
        emit_progress(&app, "downloading", downloaded, total, percent);
    }
    file.flush()
        .map_err(|e| format!("刷新安装包文件失败：{e}"))?;
    drop(file);

    emit_progress(&app, "verifying", downloaded, total, 100);
    let actual = hasher.finalize();
    if actual.as_slice() != expected.as_slice() {
        let _ = std::fs::remove_file(&target);
        return Err("安装包校验失败（SHA256 不符），已删除文件，请重试。".to_string());
    }

    emit_progress(&app, "installing", downloaded, total, 100);
    let current_exe = std::env::current_exe()
        .map_err(|e| format!("无法获取当前程序路径：{e}"))?;
    install_silent(&target, std::process::id(), &current_exe)?;
    emit_progress(&app, "done", downloaded, total, 100);

    // 交由 PowerShell 脚本等待本进程退出后再安装，这里主动关闭应用。
    app.exit(0);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_sha256_accepts_plain_and_prefixed_hashes() {
        let hex = "37e019c8a31c7f9aa33335f1766b6540140b3d352589cf9ebe2105bee5f34ba7";
        let plain = parse_sha256(hex).expect("plain sha256");
        let prefixed = parse_sha256(&format!("  sha256:{hex}  ")).expect("prefixed sha256");
        assert_eq!(plain, prefixed);
        assert_eq!(plain[0], 0x37);
        assert_eq!(plain[31], 0xa7);
    }

    #[test]
    fn parse_sha256_rejects_invalid_length_and_chars() {
        assert!(parse_sha256("").is_err());
        assert!(parse_sha256("abcd").is_err());
        assert!(parse_sha256(&"g".repeat(64)).is_err());
    }

    #[test]
    fn validate_installer_name_enforces_safe_exe_filename() {
        assert_eq!(
            validate_installer_name("MameKeyNote_0.2.7_x64-setup.exe").unwrap(),
            "MameKeyNote_0.2.7_x64-setup.exe"
        );
        for bad in [
            "",
            "../evil.exe",
            "sub/app.exe",
            "sub\\app.exe",
            "installer.msi",
            "installer.bat",
            "a\0b.exe",
        ] {
            assert!(
                validate_installer_name(bad).is_err(),
                "expected validate_installer_name({bad:?}) to fail"
            );
        }
    }
}
