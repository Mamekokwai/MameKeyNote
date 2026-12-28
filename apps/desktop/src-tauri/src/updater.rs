//! 应用内更新：下载安装包 → 校验 SHA256 → Windows 静默安装。
//! 仅暴露一个 Tauri 命令，进度通过事件推送到前端。

use base64::Engine;
use sha2::{Digest, Sha256};
use std::io::{Read, Write};
use std::path::PathBuf;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

/// 与前端 platform/updateService.ts 监听的事件名一致。
const PROGRESS_EVENT: &str = "mamekeynote-update-progress";
const MAX_INSTALLER_BYTES: u64 = 128 * 1024 * 1024;
/// 允许下载桌面端安装包的官方 HTTPS 域名白名单。
const ALLOWED_INSTALLER_HOSTS: &[&str] = &[
    "mamekeynote.nywerya.xyz",
    "github.com",
    "objects.githubusercontent.com",
    "release-assets.githubusercontent.com",
];
/// 允许在前端未提供 SHA256 时补拉 `.sha256` 清单的官方域名白名单。
const ALLOWED_MANIFEST_HOSTS: &[&str] = &["mamekeynote.nywerya.xyz"];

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

/// 从标准 `sha256sum` 清单内容（`<64hex>  <filename>` 或纯 `<64hex>`）解析目标安装包的 SHA256。
fn parse_sha256_manifest(raw: &str, expected_file_name: &str) -> Result<[u8; 32], String> {
    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let mut parts = trimmed.splitn(2, char::is_whitespace);
        let hash_part = parts.next().unwrap_or("");
        let file_part = parts
            .next()
            .map(|s| s.trim().trim_start_matches('*').trim())
            .filter(|s| !s.is_empty());
        if let Some(name) = file_part {
            if !name.eq_ignore_ascii_case(expected_file_name) {
                continue;
            }
        }
        if let Ok(parsed) = parse_sha256(hash_part) {
            return Ok(parsed);
        }
    }
    Err(format!(
        "校验清单中未找到与 {expected_file_name} 匹配的 SHA256"
    ))
}

fn is_exe_download_url(url: &str) -> bool {
    let without_query = url.split(['?', '#']).next().unwrap_or(url);
    without_query.to_ascii_lowercase().ends_with(".exe")
}

/// 强制校验更新链接使用 HTTPS、不含嵌入凭据、命中域名白名单，按需校验 `.exe` 后缀。
fn validate_update_url(
    raw_url: &str,
    allowed_hosts: &[&str],
    require_exe: bool,
) -> Result<reqwest::Url, String> {
    let trimmed = raw_url.trim();
    let parsed =
        reqwest::Url::parse(trimmed).map_err(|_| format!("非法的更新下载链接：{trimmed}"))?;
    if parsed.scheme() != "https" {
        return Err(format!("更新下载链接必须使用 HTTPS：{trimmed}"));
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("更新下载链接不允许包含认证信息".to_string());
    }
    let host = parsed
        .host_str()
        .map(|h| h.to_ascii_lowercase())
        .ok_or_else(|| "更新下载链接缺少主机名".to_string())?;
    if !allowed_hosts.iter().any(|allowed| *allowed == host) {
        return Err(format!("不允许的更新下载域名：{host}"));
    }
    if require_exe && !parsed.path().to_ascii_lowercase().ends_with(".exe") {
        return Err("更新下载链接必须指向 .exe 安装包".to_string());
    }
    Ok(parsed)
}

fn validate_manifest_url_for_installer(installer_url: &str) -> Result<reqwest::Url, String> {
    let installer = validate_update_url(installer_url, ALLOWED_MANIFEST_HOSTS, true)?;
    let manifest_raw = format!("{installer}.sha256");
    validate_update_url(&manifest_raw, ALLOWED_MANIFEST_HOSTS, false)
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
) -> Result<(reqwest::Response, String), String> {
    // 主链接必须通过 HTTPS + 官方域名白名单 + .exe 后缀校验。
    let primary = validate_update_url(url, ALLOWED_INSTALLER_HOSTS, true)?;
    let mut candidates = vec![primary.to_string()];
    if let Some(fb) = fallback_url {
        let trimmed = fb.trim();
        if !trimmed.is_empty() && trimmed != primary.as_str() && is_exe_download_url(trimmed) {
            if let Ok(valid_fb) = validate_update_url(trimmed, ALLOWED_INSTALLER_HOSTS, true) {
                candidates.push(valid_fb.to_string());
            }
        }
    }

    let mut last_err = String::new();
    for candidate in candidates {
        match client.get(&candidate).send().await {
            Ok(resp) if resp.status().is_success() => {
                // 重定向落点同样必须保持 HTTPS 且在官方白名单域名内，防止开放重定向降级。
                if let Err(err) =
                    validate_update_url(resp.url().as_str(), ALLOWED_INSTALLER_HOSTS, false)
                {
                    last_err = err;
                    continue;
                }
                let is_html = resp
                    .headers()
                    .get(reqwest::header::CONTENT_TYPE)
                    .and_then(|v| v.to_str().ok())
                    .map(|ct| ct.to_ascii_lowercase().contains("text/html"))
                    .unwrap_or(false);
                if is_html {
                    last_err = "下载链接返回了网页而非安装包文件".to_string();
                    continue;
                }
                return Ok((resp, candidate));
            }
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

async fn resolve_expected_sha256(
    client: &reqwest::Client,
    raw_sha256: &str,
    installer_url: &str,
    installer_name: &str,
) -> Result<[u8; 32], String> {
    if !raw_sha256.trim().is_empty() {
        return parse_sha256(raw_sha256);
    }
    // 仅允许从官方官网域名补拉 `.sha256` 清单，拒绝从第三方或任意镜像同源自取校验值。
    let manifest_url = validate_manifest_url_for_installer(installer_url)?;
    let resp = client
        .get(manifest_url)
        .send()
        .await
        .map_err(|e| format!("获取安装包校验清单失败：{e}"))?;
    if !resp.status().is_success() {
        return Err(format!(
            "获取安装包校验清单失败，服务器返回 {}",
            resp.status()
        ));
    }
    validate_update_url(resp.url().as_str(), ALLOWED_MANIFEST_HOSTS, false)?;
    let text = resp
        .text()
        .await
        .map_err(|e| format!("读取安装包校验清单失败：{e}"))?;
    parse_sha256_manifest(&text, installer_name)
}

fn compute_file_sha256(path: &std::path::Path) -> Result<[u8; 32], String> {
    let mut file =
        std::fs::File::open(path).map_err(|e| format!("无法读取缓存安装包：{e}"))?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 64 * 1024];
    loop {
        let n = file
            .read(&mut buf)
            .map_err(|e| format!("读取缓存安装包失败：{e}"))?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    let digest = hasher.finalize();
    let mut out = [0u8; 32];
    out.copy_from_slice(&digest);
    Ok(out)
}

async fn download_and_verify_installer(
    app: &AppHandle,
    url: &str,
    fallback_url: Option<&str>,
    sha256: &str,
    file_name: &str,
    emit_events: bool,
) -> Result<(PathBuf, u64, u64), String> {
    let installer_name = validate_installer_name(file_name)?.to_string();

    let cache_dir = app
        .path()
        .app_cache_dir()
        .map_err(|e| format!("无法获取缓存目录：{e}"))?
        .join("updates");
    std::fs::create_dir_all(&cache_dir)
        .map_err(|e| format!("无法创建更新缓存目录：{e}"))?;
    let target = cache_dir.join(&installer_name);

    let client = reqwest::Client::builder()
        .user_agent(crate::generated_meta::UPDATER_USER_AGENT)
        .timeout(Duration::from_secs(300))
        .build()
        .map_err(|e| format!("初始化下载客户端失败：{e}"))?;

    // 若前端已传入合法 sha256 且本地缓存文件已存在并校验一致，直接复用，避免重复下载
    if !sha256.trim().is_empty() && target.is_file() {
        if let Ok(expected) = parse_sha256(sha256) {
            if let Ok(actual) = compute_file_sha256(&target) {
                if actual == expected {
                    let size = std::fs::metadata(&target).map(|m| m.len()).unwrap_or(0);
                    return Ok((target, size, size));
                }
            }
        }
    }

    let (response, resolved_url) =
        fetch_installer_response(&client, url, fallback_url).await?;

    // 若前端受 CORS 限制未拿到校验值，则在下载前由 Rust 侧拉取同源 .sha256 清单，绝不跳过校验。
    let expected =
        resolve_expected_sha256(&client, sha256, &resolved_url, &installer_name).await?;

    // 二次检查缓存：前端未带 sha256 时，拿到清单后若本地已存在且校验一致同样直接复用
    if target.is_file() {
        if let Ok(actual) = compute_file_sha256(&target) {
            if actual == expected {
                let size = std::fs::metadata(&target).map(|m| m.len()).unwrap_or(0);
                return Ok((target, size, size));
            }
        }
    }

    let total = response.content_length().unwrap_or(0);
    if total > MAX_INSTALLER_BYTES {
        return Err("安装包体积异常，已中止下载".to_string());
    }

    let temp_target = cache_dir.join(format!("{installer_name}.part"));
    let mut file = std::fs::File::create(&temp_target)
        .map_err(|e| format!("无法创建安装包文件：{e}"))?;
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
            let _ = std::fs::remove_file(&temp_target);
            return Err("安装包体积超出限制，已中止下载".to_string());
        }
        file.write_all(&chunk)
            .map_err(|e| format!("写入安装包失败：{e}"))?;
        hasher.update(&chunk);
        if emit_events {
            let percent = if total > 0 {
                ((downloaded * 100) / total) as i64
            } else {
                -1
            };
            emit_progress(app, "downloading", downloaded, total, percent);
        }
    }
    file.flush()
        .map_err(|e| format!("刷新安装包文件失败：{e}"))?;
    drop(file);

    if emit_events {
        emit_progress(app, "verifying", downloaded, total, 100);
    }
    let actual = hasher.finalize();
    if actual.as_slice() != expected.as_slice() {
        let _ = std::fs::remove_file(&temp_target);
        return Err("安装包校验失败（SHA256 不符），已删除文件，请重试。".to_string());
    }

    let _ = std::fs::remove_file(&target);
    std::fs::rename(&temp_target, &target)
        .map_err(|e| format!("保存已校验安装包失败：{e}"))?;
    Ok((target, downloaded, total))
}

/// 后台静默下载并校验安装包（不立即安装退出）；校验通过后返回安装包文件名。
#[tauri::command]
pub async fn prepare_update_installer(
    app: AppHandle,
    url: String,
    fallback_url: Option<String>,
    sha256: String,
    file_name: String,
) -> Result<String, String> {
    let installer_name = validate_installer_name(&file_name)?.to_string();
    let _ = download_and_verify_installer(
        &app,
        &url,
        fallback_url.as_deref(),
        &sha256,
        &installer_name,
        false,
    )
    .await?;
    Ok(installer_name)
}

/// 安装已通过后台校验的缓存安装包；若缓存缺失或被篡改则自动补下校验后安装。
#[tauri::command]
pub async fn install_prepared_update(
    app: AppHandle,
    url: String,
    fallback_url: Option<String>,
    sha256: String,
    file_name: String,
) -> Result<(), String> {
    let (target, downloaded, total) = download_and_verify_installer(
        &app,
        &url,
        fallback_url.as_deref(),
        &sha256,
        &file_name,
        true,
    )
    .await?;

    emit_progress(&app, "installing", downloaded, total, 100);
    let current_exe = std::env::current_exe()
        .map_err(|e| format!("无法获取当前程序路径：{e}"))?;
    install_silent(&target, std::process::id(), &current_exe)?;
    emit_progress(&app, "done", downloaded, total, 100);
    app.exit(0);
    Ok(())
}

#[tauri::command]
pub async fn download_and_install_update(
    app: AppHandle,
    url: String,
    fallback_url: Option<String>,
    sha256: String,
    file_name: String,
) -> Result<(), String> {
    let (target, downloaded, total) = download_and_verify_installer(
        &app,
        &url,
        fallback_url.as_deref(),
        &sha256,
        &file_name,
        true,
    )
    .await?;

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

    #[test]
    fn parse_sha256_manifest_matches_standard_and_plain_formats() {
        let hex = "98ac9b742fc8a30929628b6d921b80fd3f1c2baf1bac22e640a1095a37f8f87b";
        let standard = format!("{hex}  MameKeyNote_0.3.1_x64-setup.exe\n");
        assert_eq!(
            parse_sha256_manifest(&standard, "MameKeyNote_0.3.1_x64-setup.exe").unwrap(),
            parse_sha256(hex).unwrap()
        );
        let binary_star = format!("{hex} *MameKeyNote_0.3.1_x64-setup.exe");
        assert_eq!(
            parse_sha256_manifest(&binary_star, "MameKeyNote_0.3.1_x64-setup.exe").unwrap(),
            parse_sha256(hex).unwrap()
        );
        assert_eq!(
            parse_sha256_manifest(hex, "MameKeyNote_0.3.1_x64-setup.exe").unwrap(),
            parse_sha256(hex).unwrap()
        );
        // 文件名不匹配应拒绝
        assert!(parse_sha256_manifest(&standard, "MameKeyNote_0.3.2_x64-setup.exe").is_err());
    }

    #[test]
    fn is_exe_download_url_distinguishes_exe_from_html_release_page() {
        assert!(is_exe_download_url(
            "https://mamekeynote.nywerya.xyz/downloads/MameKeyNote_0.3.2_x64-setup.exe"
        ));
        assert!(!is_exe_download_url(
            "https://github.com/Mamekokwai/MameKeyNote/releases/tag/0.3.2"
        ));
    }

    #[test]
    fn validate_update_url_enforces_https_host_whitelist_and_exe_suffix() {
        // 合法的官方 HTTPS .exe 链接
        assert!(validate_update_url(
            "https://mamekeynote.nywerya.xyz/downloads/MameKeyNote_0.3.3_x64-setup.exe",
            ALLOWED_INSTALLER_HOSTS,
            true
        )
        .is_ok());
        assert!(validate_update_url(
            "https://github.com/Mamekokwai/MameKeyNote/releases/download/0.3.3/MameKeyNote_0.3.3_x64-setup.exe",
            ALLOWED_INSTALLER_HOSTS,
            true
        )
        .is_ok());

        // 非 HTTPS、恶意域名、子域伪装、嵌凭据、非 .exe 后缀均须拒绝
        for bad in [
            "http://mamekeynote.nywerya.xyz/downloads/MameKeyNote_0.3.3_x64-setup.exe",
            "https://evil.example.com/MameKeyNote_0.3.3_x64-setup.exe",
            "https://mamekeynote.nywerya.xyz.evil.com/MameKeyNote_0.3.3_x64-setup.exe",
            "https://user:pass@mamekeynote.nywerya.xyz/downloads/MameKeyNote_0.3.3_x64-setup.exe",
            "https://github.com/Mamekokwai/MameKeyNote/releases/tag/0.3.3",
            "file:///C:/Windows/System32/calc.exe",
        ] {
            assert!(
                validate_update_url(bad, ALLOWED_INSTALLER_HOSTS, true).is_err(),
                "expected validate_update_url({bad:?}) to be rejected"
            );
        }
    }

    #[test]
    fn validate_manifest_url_for_installer_restricts_auto_sha256_to_official_host() {
        let ok = validate_manifest_url_for_installer(
            "https://mamekeynote.nywerya.xyz/downloads/MameKeyNote_0.3.3_x64-setup.exe",
        )
        .expect("official manifest url");
        assert_eq!(
            ok.as_str(),
            "https://mamekeynote.nywerya.xyz/downloads/MameKeyNote_0.3.3_x64-setup.exe.sha256"
        );

        // 非官网域名（含第三方或无 digest 的 GitHub 资产）禁止同源自动补拉 .sha256
        assert!(validate_manifest_url_for_installer(
            "https://github.com/evil/repo/releases/download/1.0.0/MameKeyNote_1.0.0_x64-setup.exe"
        )
        .is_err());
        assert!(validate_manifest_url_for_installer(
            "https://evil.example.com/MameKeyNote_1.0.0_x64-setup.exe"
        )
        .is_err());
    }
}
