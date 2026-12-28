//! Windows 前台进程原生图标提取器（零外部图形 crate，纯 Win32 FFI + 无压缩 RGBA PNG 编码）。
//!
//! 仅用于查阅模式下展示前台软件的真实图标（如微信、企业微信、自建软件 SolidCraft 等），
//! 内存按 `exe_name` 缓存，每个进程仅提取一次，不落盘、不联网。

use base64::Engine;
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};

static ICON_CACHE: OnceLock<Mutex<HashMap<String, Option<String>>>> = OnceLock::new();

fn icon_cache() -> &'static Mutex<HashMap<String, Option<String>>> {
    ICON_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn crc32(data: &[u8]) -> u32 {
    let mut crc: u32 = 0xFFFF_FFFF;
    for &b in data {
        crc ^= b as u32;
        for _ in 0..8 {
            let mask = (crc & 1).wrapping_neg();
            crc = (crc >> 1) ^ (0xEDB8_8320 & mask);
        }
    }
    !crc
}

fn adler32(data: &[u8]) -> u32 {
    const MOD: u32 = 65521;
    let mut s1: u32 = 1;
    let mut s2: u32 = 0;
    for &b in data {
        s1 = (s1 + b as u32) % MOD;
        s2 = (s2 + s1) % MOD;
    }
    (s2 << 16) | s1
}

fn write_png_chunk(out: &mut Vec<u8>, chunk_type: &[u8; 4], data: &[u8]) {
    out.extend_from_slice(&(data.len() as u32).to_be_bytes());
    let start = out.len();
    out.extend_from_slice(chunk_type);
    out.extend_from_slice(data);
    let crc = crc32(&out[start..]);
    out.extend_from_slice(&crc.to_be_bytes());
}

/// 将 32-bit RGBA 像素编码为标准 PNG 字节流（zlib stored blocks，零外部依赖）。
pub fn encode_rgba_png(width: u32, height: u32, rgba: &[u8]) -> Option<Vec<u8>> {
    let expected = (width as usize).checked_mul(height as usize)?.checked_mul(4)?;
    if width == 0 || height == 0 || rgba.len() != expected {
        return None;
    }

    let stride = (width as usize) * 4;
    let mut raw = Vec::with_capacity((height as usize) * (stride + 1));
    for y in 0..(height as usize) {
        raw.push(0); // filter type 0 (None)
        raw.extend_from_slice(&rgba[y * stride..(y + 1) * stride]);
    }

    let mut zlib = Vec::with_capacity(raw.len() + 16);
    zlib.push(0x78); // CMF: deflate, 32K window
    zlib.push(0x01); // FLG: no dict, check bits
    let mut offset = 0;
    while offset < raw.len() {
        let remain = raw.len() - offset;
        let block_len = remain.min(65535);
        let is_final = offset + block_len >= raw.len();
        zlib.push(if is_final { 0x01 } else { 0x00 });
        let len16 = block_len as u16;
        zlib.extend_from_slice(&len16.to_le_bytes());
        zlib.extend_from_slice(&(!len16).to_le_bytes());
        zlib.extend_from_slice(&raw[offset..offset + block_len]);
        offset += block_len;
    }
    zlib.extend_from_slice(&adler32(&raw).to_be_bytes());

    let mut png = Vec::with_capacity(zlib.len() + 64);
    png.extend_from_slice(&[137, 80, 78, 71, 13, 10, 26, 10]);

    let mut ihdr = [0u8; 13];
    ihdr[0..4].copy_from_slice(&width.to_be_bytes());
    ihdr[4..8].copy_from_slice(&height.to_be_bytes());
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // RGBA
    write_png_chunk(&mut png, b"IHDR", &ihdr);
    write_png_chunk(&mut png, b"IDAT", &zlib);
    write_png_chunk(&mut png, b"IEND", &[]);
    Some(png)
}

pub fn rgba_to_png_data_url(width: u32, height: u32, rgba: &[u8]) -> Option<String> {
    let png = encode_rgba_png(width, height, rgba)?;
    let b64 = base64::engine::general_purpose::STANDARD.encode(png);
    Some(format!("data:image/png;base64,{b64}"))
}

#[cfg(target_os = "windows")]
mod win32 {
    use super::*;
    use std::ffi::c_void;
    use std::os::windows::ffi::OsStrExt;
    use std::path::Path;
    use std::ptr::null_mut;

    type HWND = *mut c_void;
    type HICON = *mut c_void;
    type HDC = *mut c_void;
    type HBITMAP = *mut c_void;
    type HGDIOBJ = *mut c_void;
    type HBRUSH = *mut c_void;
    type BOOL = i32;

    const ICON_SIZE: i32 = 32;
    const DI_MASK: u32 = 0x0001;
    const DI_NORMAL: u32 = 0x0003;
    const DIB_RGB_COLORS: u32 = 0;
    const BI_RGB: u32 = 0;
    const WM_GETICON: u32 = 0x007F;
    const ICON_BIG: usize = 1;
    const ICON_SMALL2: usize = 2;
    const SMTO_ABORTIFHUNG: u32 = 0x0002;
    const GCLP_HICON: i32 = -14;
    const GCLP_HICONSM: i32 = -34;

    #[repr(C)]
    struct BITMAPINFOHEADER {
        bi_size: u32,
        bi_width: i32,
        bi_height: i32,
        bi_planes: u16,
        bi_bit_count: u16,
        bi_compression: u32,
        bi_size_image: u32,
        bi_x_pels_per_meter: i32,
        bi_y_pels_per_meter: i32,
        bi_clr_used: u32,
        bi_clr_important: u32,
    }

    #[repr(C)]
    struct BITMAPINFO {
        bmi_header: BITMAPINFOHEADER,
        bmi_colors: [u32; 1],
    }

    #[link(name = "shell32")]
    extern "system" {
        fn ExtractIconExW(
            lpsz_file: *const u16,
            n_icon_index: i32,
            phicon_large: *mut HICON,
            phicon_small: *mut HICON,
            n_icons: u32,
        ) -> u32;
    }

    #[link(name = "user32")]
    extern "system" {
        fn DestroyIcon(hicon: HICON) -> BOOL;
        fn DrawIconEx(
            hdc: HDC,
            x_left: i32,
            y_top: i32,
            h_icon: HICON,
            cx_width: i32,
            cy_width: i32,
            istep_if_ani_cur: u32,
            hbr_flicker_free_draw: HBRUSH,
            di_flags: u32,
        ) -> BOOL;
        fn SendMessageTimeoutW(
            hwnd: HWND,
            msg: u32,
            wparam: usize,
            lparam: isize,
            fu_flags: u32,
            u_timeout: u32,
            lpdw_result: *mut usize,
        ) -> isize;
        fn GetClassLongPtrW(hwnd: HWND, n_index: i32) -> usize;
    }

    #[link(name = "gdi32")]
    extern "system" {
        fn CreateCompatibleDC(hdc: HDC) -> HDC;
        fn DeleteDC(hdc: HDC) -> BOOL;
        fn CreateDIBSection(
            hdc: HDC,
            pbmi: *const BITMAPINFO,
            usage: u32,
            ppv_bits: *mut *mut c_void,
            h_section: *mut c_void,
            offset: u32,
        ) -> HBITMAP;
        fn SelectObject(hdc: HDC, h: HGDIOBJ) -> HGDIOBJ;
        fn DeleteObject(ho: HGDIOBJ) -> BOOL;
    }

    unsafe fn render_hicon_to_rgba(hicon: HICON) -> Option<Vec<u8>> {
        if hicon.is_null() {
            return None;
        }
        let hdc = CreateCompatibleDC(null_mut());
        if hdc.is_null() {
            return None;
        }

        let bmi = BITMAPINFO {
            bmi_header: BITMAPINFOHEADER {
                bi_size: core::mem::size_of::<BITMAPINFOHEADER>() as u32,
                bi_width: ICON_SIZE,
                bi_height: -ICON_SIZE, // top-down
                bi_planes: 1,
                bi_bit_count: 32,
                bi_compression: BI_RGB,
                bi_size_image: 0,
                bi_x_pels_per_meter: 0,
                bi_y_pels_per_meter: 0,
                bi_clr_used: 0,
                bi_clr_important: 0,
            },
            bmi_colors: [0],
        };

        let mut bits: *mut c_void = null_mut();
        let hbmp = CreateDIBSection(hdc, &bmi, DIB_RGB_COLORS, &mut bits, null_mut(), 0);
        if hbmp.is_null() || bits.is_null() {
            DeleteDC(hdc);
            return None;
        }

        let px_count = (ICON_SIZE as usize) * (ICON_SIZE as usize);
        let byte_len = px_count * 4;
        let slice = core::slice::from_raw_parts_mut(bits as *mut u8, byte_len);
        slice.fill(0);

        let old = SelectObject(hdc, hbmp as HGDIOBJ);
        let drawn = DrawIconEx(
            hdc,
            0,
            0,
            hicon,
            ICON_SIZE,
            ICON_SIZE,
            0,
            null_mut(),
            DI_NORMAL,
        );
        if drawn == 0 {
            SelectObject(hdc, old);
            DeleteObject(hbmp as HGDIOBJ);
            DeleteDC(hdc);
            return None;
        }

        let mut rgba = vec![0u8; byte_len];
        let mut has_alpha = false;
        let mut has_color = false;
        for i in 0..px_count {
            let b = slice[i * 4];
            let g = slice[i * 4 + 1];
            let r = slice[i * 4 + 2];
            let a = slice[i * 4 + 3];
            rgba[i * 4] = r;
            rgba[i * 4 + 1] = g;
            rgba[i * 4 + 2] = b;
            rgba[i * 4 + 3] = a;
            if a != 0 {
                has_alpha = true;
            }
            if r != 0 || g != 0 || b != 0 {
                has_color = true;
            }
        }

        // 兼容旧式 1-bit Mask 图标（DrawIconEx 不会写 Alpha 通道）
        if !has_alpha && has_color {
            slice.fill(0xFF);
            let mask_ok = DrawIconEx(
                hdc,
                0,
                0,
                hicon,
                ICON_SIZE,
                ICON_SIZE,
                0,
                null_mut(),
                DI_MASK,
            );
            for i in 0..px_count {
                let opaque = if mask_ok != 0 {
                    slice[i * 4] == 0 && slice[i * 4 + 1] == 0 && slice[i * 4 + 2] == 0
                } else {
                    rgba[i * 4] != 0 || rgba[i * 4 + 1] != 0 || rgba[i * 4 + 2] != 0
                };
                rgba[i * 4 + 3] = if opaque { 255 } else { 0 };
            }
        }

        SelectObject(hdc, old);
        DeleteObject(hbmp as HGDIOBJ);
        DeleteDC(hdc);

        if !has_alpha && !has_color {
            return None;
        }
        Some(rgba)
    }

    unsafe fn extract_from_exe_path(exe_full_path: &str) -> Option<String> {
        let wide: Vec<u16> = Path::new(exe_full_path)
            .as_os_str()
            .encode_wide()
            .chain(std::iter::once(0))
            .collect();
        let mut large: HICON = null_mut();
        let mut small: HICON = null_mut();
        let count = ExtractIconExW(wide.as_ptr(), 0, &mut large, &mut small, 1);
        if count == 0 || count == u32::MAX {
            if !large.is_null() {
                DestroyIcon(large);
            }
            if !small.is_null() {
                DestroyIcon(small);
            }
            return None;
        }
        let chosen = if !large.is_null() { large } else { small };
        let res = render_hicon_to_rgba(chosen)
            .and_then(|rgba| rgba_to_png_data_url(ICON_SIZE as u32, ICON_SIZE as u32, &rgba));
        if !large.is_null() {
            DestroyIcon(large);
        }
        if !small.is_null() {
            DestroyIcon(small);
        }
        res
    }

    unsafe fn extract_from_hwnd(hwnd: HWND) -> Option<String> {
        if hwnd.is_null() {
            return None;
        }
        let mut hicon: usize = 0;
        for kind in [ICON_BIG, ICON_SMALL2] {
            let mut out: usize = 0;
            let ok = SendMessageTimeoutW(
                hwnd,
                WM_GETICON,
                kind,
                0,
                SMTO_ABORTIFHUNG,
                80,
                &mut out,
            );
            if ok != 0 && out != 0 {
                hicon = out;
                break;
            }
        }
        if hicon == 0 {
            hicon = GetClassLongPtrW(hwnd, GCLP_HICON);
        }
        if hicon == 0 {
            hicon = GetClassLongPtrW(hwnd, GCLP_HICONSM);
        }
        if hicon == 0 {
            return None;
        }
        render_hicon_to_rgba(hicon as HICON)
            .and_then(|rgba| rgba_to_png_data_url(ICON_SIZE as u32, ICON_SIZE as u32, &rgba))
    }

    pub fn get_or_extract_icon(
        exe_name: &str,
        exe_full_path: Option<&str>,
        hwnd: HWND,
    ) -> Option<String> {
        if let Ok(guard) = icon_cache().lock() {
            if let Some(cached) = guard.get(exe_name) {
                return cached.clone();
            }
        }
        let extracted = unsafe {
            exe_full_path
                .and_then(|p| extract_from_exe_path(p))
                .or_else(|| extract_from_hwnd(hwnd))
        };
        if let Ok(mut guard) = icon_cache().lock() {
            // 仅缓存有效图标或最多缓存 256 项，避免内存无限增长
            if guard.len() > 256 {
                guard.clear();
            }
            guard.insert(exe_name.to_string(), extracted.clone());
        }
        extracted
    }
}

#[cfg(target_os = "windows")]
pub fn get_process_icon_data_url(
    exe_name: &str,
    exe_full_path: Option<&str>,
    hwnd: *mut core::ffi::c_void,
) -> Option<String> {
    win32::get_or_extract_icon(exe_name, exe_full_path, hwnd)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encodes_valid_rgba_png_data_url() {
        let rgba = vec![255, 0, 128, 255, 0, 255, 64, 128, 10, 20, 30, 255, 0, 0, 0, 0];
        let png = encode_rgba_png(2, 2, &rgba).expect("png bytes");
        assert_eq!(&png[0..8], &[137, 80, 78, 71, 13, 10, 26, 10]);
        assert_eq!(&png[12..16], b"IHDR");
        let url = rgba_to_png_data_url(2, 2, &rgba).expect("data url");
        assert!(url.starts_with("data:image/png;base64,"));
    }

    #[test]
    fn rejects_invalid_rgba_dimensions() {
        assert!(encode_rgba_png(0, 2, &[]).is_none());
        assert!(encode_rgba_png(2, 2, &[0u8; 8]).is_none());
    }
}
