//! Windows 10/11 原生 GPU 三层「电子玻璃」引擎（WinRT `Windows.UI.Composition`）。
//!
//! 支持 **背景底板（backdrop）**、**顶部菜单栏（header）** 与 **独立键帽（keycaps）** 三层各自拥有独立的：
//! - `enabled`: 毛玻璃开关
//! - `blur_radius`: 0.0–30.0px 连续 GPU 高斯模糊半径（`CLSID_D2D1GaussianBlur`）
//! - `glass_opacity`: 0.0–1.0 真实模糊层不透明度（`Visual::SetOpacity`）
//!
//! 全部基于 `Compositor::CreateHostBackdropBrush()`，零截屏、纯 GPU `dwm.exe` 合成、失焦持续生效。

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GlassLayerConfig {
    pub enabled: bool,
    pub blur_radius: f32,
    pub glass_opacity: f32,
}

impl Default for GlassLayerConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            blur_radius: 14.0,
            glass_opacity: 1.0,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GlassRect {
    pub x: f32,
    pub y: f32,
    pub w: f32,
    pub h: f32,
    pub rx: f32,
}

#[derive(Debug, Clone, PartialEq)]
pub struct GlassSceneConfig {
    /// 全局有效窗口开关（任一层启用且处于查阅模式时为 true）
    pub active: bool,
    /// 底板窗口圆角偏好：2 = 大圆角(8px), 3 = 小圆角(4px), 1 = 直角(0px)
    pub corner_pref: u32,
    /// DPI 缩放系数（将前端 CSS 逻辑像素换算到底托物理像素）
    pub scale_factor: f32,
    pub backdrop: GlassLayerConfig,
    pub header: GlassLayerConfig,
    pub header_rect: Option<GlassRect>,
    pub keycaps: GlassLayerConfig,
    pub keycap_rects: Vec<GlassRect>,
}

impl Default for GlassSceneConfig {
    fn default() -> Self {
        Self {
            active: false,
            corner_pref: 2,
            scale_factor: 1.0,
            backdrop: GlassLayerConfig::default(),
            header: GlassLayerConfig::default(),
            header_rect: None,
            keycaps: GlassLayerConfig::default(),
            keycap_rects: Vec::new(),
        }
    }
}

#[cfg(target_os = "windows")]
mod win_impl {
    use super::{GlassRect, GlassSceneConfig};
    use std::cell::RefCell;
    use std::ffi::c_void;
    use std::sync::{Mutex, OnceLock};
    use windows::core::{h, implement, w, BOOL, GUID, HSTRING, Interface, Result as WinResult};
    use windows::Foundation::{IPropertyValue, PropertyValue};
    use windows::Graphics::Effects::{
        IGraphicsEffect, IGraphicsEffect_Impl, IGraphicsEffectSource, IGraphicsEffectSource_Impl,
    };
    use windows::System::DispatcherQueueController;
    use windows::UI::Composition::Desktop::DesktopWindowTarget;
    use windows::UI::Composition::{
        CompositionEffectBrush, CompositionEffectSourceParameter, Compositor, ContainerVisual,
        SpriteVisual,
    };
    use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, RECT, WPARAM};
    use windows::Win32::Graphics::Direct2D::{
        CLSID_D2D1GaussianBlur, D2D1_GAUSSIANBLUR_OPTIMIZATION_BALANCED,
        D2D1_GAUSSIANBLUR_PROP_BORDER_MODE, D2D1_GAUSSIANBLUR_PROP_OPTIMIZATION,
        D2D1_GAUSSIANBLUR_PROP_STANDARD_DEVIATION,
    };
    use windows::Win32::Graphics::Dwm::{
        DwmSetWindowAttribute, DWMWA_BORDER_COLOR, DWMWA_USE_HOSTBACKDROPBRUSH,
        DWMWA_WINDOW_CORNER_PREFERENCE,
    };
    use windows::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows::Win32::System::WinRT::Composition::ICompositorDesktopInterop;
    use windows::Win32::System::WinRT::Graphics::Direct2D::{
        GRAPHICS_EFFECT_PROPERTY_MAPPING, GRAPHICS_EFFECT_PROPERTY_MAPPING_DIRECT,
        IGraphicsEffectD2D1Interop, IGraphicsEffectD2D1Interop_Impl,
    };
    use windows::Win32::System::WinRT::{
        CreateDispatcherQueueController, DispatcherQueueOptions, RoInitialize,
        DQTAT_COM_NONE, DQTYPE_THREAD_CURRENT, RO_INIT_SINGLETHREADED,
    };
    use windows::Win32::UI::Accessibility::{SetWinEventHook, UnhookWinEvent, HWINEVENTHOOK};
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, DispatchMessageW, GetMessageW, GetWindowRect,
        GetWindowThreadProcessId, IsWindowVisible, PostMessageW, RegisterClassExW, SetWindowPos,
        ShowWindow, TranslateMessage, EVENT_OBJECT_HIDE, EVENT_OBJECT_LOCATIONCHANGE,
        EVENT_OBJECT_SHOW, HTTRANSPARENT, MA_NOACTIVATE, MSG, OBJID_WINDOW, SWP_NOACTIVATE,
        SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW, SW_HIDE, WINEVENT_OUTOFCONTEXT, WM_APP,
        WM_MOUSEACTIVATE, WM_NCHITTEST, WNDCLASSEXW, WS_EX_LAYERED, WS_EX_NOACTIVATE,
        WS_EX_NOREDIRECTIONBITMAP, WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT, WS_POPUP,
    };
    use windows_collections::IIterable;
    use windows_numerics::{Vector2, Vector3};

    const WM_GLASS_APPLY: u32 = WM_APP + 101;
    const WM_GLASS_SYNC_POS: u32 = WM_APP + 102;
    const DWMWA_COLOR_NONE: u32 = 0xFFFF_FFFE;

    #[implement(IGraphicsEffect, IGraphicsEffectSource, IGraphicsEffectD2D1Interop)]
    struct GaussianBlurEffect {
        name: HSTRING,
        blur_amount: f32,
        source: IGraphicsEffectSource,
    }

    impl IGraphicsEffectSource_Impl for GaussianBlurEffect_Impl {}

    impl IGraphicsEffect_Impl for GaussianBlurEffect_Impl {
        fn Name(&self) -> WinResult<HSTRING> {
            Ok(self.name.clone())
        }
        fn SetName(&self, _name: &HSTRING) -> WinResult<()> {
            Ok(())
        }
    }

    impl IGraphicsEffectD2D1Interop_Impl for GaussianBlurEffect_Impl {
        fn GetEffectId(&self) -> WinResult<GUID> {
            Ok(CLSID_D2D1GaussianBlur)
        }

        fn GetNamedPropertyMapping(
            &self,
            name: &windows::core::PCWSTR,
            index: *mut u32,
            mapping: *mut GRAPHICS_EFFECT_PROPERTY_MAPPING,
        ) -> WinResult<()> {
            let prop_name = unsafe { name.to_string().unwrap_or_default() };
            unsafe {
                if prop_name.eq_ignore_ascii_case("BlurAmount") {
                    *index = D2D1_GAUSSIANBLUR_PROP_STANDARD_DEVIATION.0 as u32;
                    *mapping = GRAPHICS_EFFECT_PROPERTY_MAPPING_DIRECT;
                    Ok(())
                } else {
                    Err(windows::core::Error::from_hresult(
                        windows::Win32::Foundation::E_INVALIDARG,
                    ))
                }
            }
        }

        fn GetPropertyCount(&self) -> WinResult<u32> {
            Ok(3)
        }

        fn GetProperty(&self, index: u32) -> WinResult<IPropertyValue> {
            const D2D1_BORDER_MODE_HARD: u32 = 1;
            if index == D2D1_GAUSSIANBLUR_PROP_STANDARD_DEVIATION.0 as u32 {
                PropertyValue::CreateSingle(self.blur_amount)?.cast()
            } else if index == D2D1_GAUSSIANBLUR_PROP_OPTIMIZATION.0 as u32 {
                PropertyValue::CreateUInt32(D2D1_GAUSSIANBLUR_OPTIMIZATION_BALANCED.0 as u32)?.cast()
            } else if index == D2D1_GAUSSIANBLUR_PROP_BORDER_MODE.0 as u32 {
                PropertyValue::CreateUInt32(D2D1_BORDER_MODE_HARD)?.cast()
            } else {
                Err(windows::core::Error::from_hresult(
                    windows::Win32::Foundation::E_INVALIDARG,
                ))
            }
        }

        fn GetSource(&self, index: u32) -> WinResult<IGraphicsEffectSource> {
            if index == 0 {
                Ok(self.source.clone())
            } else {
                Err(windows::core::Error::from_hresult(
                    windows::Win32::Foundation::E_INVALIDARG,
                ))
            }
        }

        fn GetSourceCount(&self) -> WinResult<u32> {
            Ok(1)
        }
    }

    struct PendingUpdate {
        main_hwnd: isize,
        config: GlassSceneConfig,
    }

    struct EngineHandle {
        underlay_hwnd: isize,
        available: bool,
    }

    static PENDING: OnceLock<Mutex<Option<PendingUpdate>>> = OnceLock::new();
    static ENGINE: OnceLock<Mutex<Option<EngineHandle>>> = OnceLock::new();

    struct ThreadState {
        _dq: DispatcherQueueController,
        compositor: Compositor,
        _target: DesktopWindowTarget,
        _root_container: ContainerVisual,
        // Layer 1: 背景底板
        backdrop_visual: SpriteVisual,
        backdrop_brush: CompositionEffectBrush,
        // Layer 2: 顶部菜单栏
        header_visual: SpriteVisual,
        header_brush: CompositionEffectBrush,
        // Layer 3: 独立键帽（每颗键帽一枚圆角裁切 SpriteVisual，共用 keycap_brush）
        keycaps_container: ContainerVisual,
        keycap_brush: CompositionEffectBrush,
        last_keycap_rects: Vec<GlassRect>,
        last_scale: f32,
        underlay_hwnd: HWND,
        main_hwnd: HWND,
        hook: HWINEVENTHOOK,
        config: GlassSceneConfig,
    }

    thread_local! {
        static STATE: RefCell<Option<ThreadState>> = const { RefCell::new(None) };
    }

    fn has_any_visible_layer(cfg: &GlassSceneConfig) -> bool {
        if !cfg.active {
            return false;
        }
        (cfg.backdrop.enabled && cfg.backdrop.glass_opacity > 0.001)
            || (cfg.header.enabled && cfg.header.glass_opacity > 0.001 && cfg.header_rect.is_some())
            || (cfg.keycaps.enabled
                && cfg.keycaps.glass_opacity > 0.001
                && !cfg.keycap_rects.is_empty())
    }

    unsafe extern "system" fn win_event_proc(
        _hook: HWINEVENTHOOK,
        event: u32,
        hwnd: HWND,
        id_object: i32,
        _id_child: i32,
        _event_thread: u32,
        _event_time: u32,
    ) {
        if id_object != OBJID_WINDOW.0 {
            return;
        }
        STATE.with(|cell| {
            let borrow = cell.borrow();
            let Some(st) = borrow.as_ref() else { return };
            if hwnd != st.main_hwnd || !has_any_visible_layer(&st.config) {
                return;
            }
            if event == EVENT_OBJECT_HIDE {
                let _ = ShowWindow(st.underlay_hwnd, SW_HIDE);
            } else if event == EVENT_OBJECT_LOCATIONCHANGE || event == EVENT_OBJECT_SHOW {
                sync_underlay_bounds_and_zorder(st.underlay_hwnd, st.main_hwnd, true);
            }
        });
    }

    unsafe fn sync_underlay_bounds_and_zorder(underlay: HWND, main: HWND, show: bool) {
        if main.0.is_null() {
            return;
        }
        if !show || !IsWindowVisible(main).as_bool() {
            let _ = ShowWindow(underlay, SW_HIDE);
            return;
        }
        let mut rect = RECT::default();
        if GetWindowRect(main, &mut rect).is_ok() {
            let w = (rect.right - rect.left).max(1);
            let h = (rect.bottom - rect.top).max(1);
            let _ = SetWindowPos(
                underlay,
                Some(main),
                rect.left,
                rect.top,
                w,
                h,
                SWP_NOACTIVATE | SWP_SHOWWINDOW,
            );
        }
    }

    fn rebuild_keycap_visuals(st: &mut ThreadState, rects: &[GlassRect], scale: f32) {
        let Ok(children) = st.keycaps_container.Children() else {
            return;
        };
        let _ = children.RemoveAll();
        for r in rects {
            let pw = (r.w * scale).max(1.0);
            let ph = (r.h * scale).max(1.0);
            let px = r.x * scale;
            let py = r.y * scale;
            let prx = (r.rx * scale).clamp(0.0, pw.min(ph) * 0.5);

            let Ok(vis) = st.compositor.CreateSpriteVisual() else {
                continue;
            };
            let _ = vis.SetOffset(Vector3 { X: px, Y: py, Z: 0.0 });
            let _ = vis.SetSize(Vector2 { X: pw, Y: ph });
            let _ = vis.SetBrush(&st.keycap_brush);
            if prx > 0.5 {
                if let Ok(geom) = st.compositor.CreateRoundedRectangleGeometry() {
                    let _ = geom.SetSize(Vector2 { X: pw, Y: ph });
                    let _ = geom.SetCornerRadius(Vector2 { X: prx, Y: prx });
                    if let Ok(clip) = st.compositor.CreateGeometricClipWithGeometry(&geom) {
                        let _ = vis.SetClip(&clip);
                    }
                }
            }
            let _ = children.InsertAtTop(&vis);
        }
    }

    unsafe fn apply_pending_on_thread() {
        let update = PENDING
            .get_or_init(|| Mutex::new(None))
            .lock()
            .ok()
            .and_then(|mut g| g.take());
        let Some(update) = update else { return };

        STATE.with(|cell| {
            let mut borrow = cell.borrow_mut();
            let Some(st) = borrow.as_mut() else { return };

            let next_main = HWND(update.main_hwnd as *mut c_void);
            if next_main != st.main_hwnd {
                if !st.hook.0.is_null() {
                    let _ = UnhookWinEvent(st.hook);
                    st.hook = HWINEVENTHOOK::default();
                }
                st.main_hwnd = next_main;
                if !next_main.0.is_null() {
                    let mut pid: u32 = 0;
                    let tid = GetWindowThreadProcessId(next_main, Some(&mut pid));
                    if pid != 0 && tid != 0 {
                        st.hook = SetWinEventHook(
                            EVENT_OBJECT_LOCATIONCHANGE,
                            EVENT_OBJECT_LOCATIONCHANGE,
                            None,
                            Some(win_event_proc),
                            pid,
                            tid,
                            WINEVENT_OUTOFCONTEXT,
                        );
                    }
                }
            }

            st.config = update.config;
            let scale = st.config.scale_factor.clamp(0.5, 4.0);

            // 底板开启时按用户选择设圆角；底板关闭（如纯悬浮键帽毛玻璃）时取消窗口级圆角裁剪，避免角落裁切键帽
            let corner_pref = if st.config.backdrop.enabled {
                st.config.corner_pref
            } else {
                1
            };
            let _ = DwmSetWindowAttribute(
                st.underlay_hwnd,
                DWMWA_WINDOW_CORNER_PREFERENCE,
                &corner_pref as *const u32 as *const c_void,
                std::mem::size_of::<u32>() as u32,
            );

            // 1. 背景底板层
            let bd_on = st.config.active && st.config.backdrop.enabled;
            let bd_opacity = if bd_on {
                st.config.backdrop.glass_opacity.clamp(0.0, 1.0)
            } else {
                0.0
            };
            if let Ok(props) = st.backdrop_brush.Properties() {
                let _ = props.InsertScalar(
                    h!("Blur.BlurAmount"),
                    st.config.backdrop.blur_radius.clamp(0.0, 30.0),
                );
            }
            let _ = st.backdrop_visual.SetOpacity(bd_opacity);

            // 2. 顶部菜单栏层
            let hd_on =
                st.config.active && st.config.header.enabled && st.config.header_rect.is_some();
            let hd_opacity = if hd_on {
                st.config.header.glass_opacity.clamp(0.0, 1.0)
            } else {
                0.0
            };
            if let Ok(props) = st.header_brush.Properties() {
                let _ = props.InsertScalar(
                    h!("Blur.BlurAmount"),
                    st.config.header.blur_radius.clamp(0.0, 30.0),
                );
            }
            if let Some(hr) = st.config.header_rect {
                let pw = (hr.w * scale).max(1.0);
                let ph = (hr.h * scale).max(1.0);
                let px = hr.x * scale;
                let py = hr.y * scale;
                let prx = (hr.rx * scale).clamp(0.0, pw.min(ph) * 0.5);
                let _ = st.header_visual.SetOffset(Vector3 { X: px, Y: py, Z: 0.0 });
                let _ = st.header_visual.SetSize(Vector2 { X: pw, Y: ph });
                if prx > 0.5 {
                    if let Ok(geom) = st.compositor.CreateRoundedRectangleGeometry() {
                        let _ = geom.SetSize(Vector2 { X: pw, Y: ph });
                        let _ = geom.SetCornerRadius(Vector2 { X: prx, Y: prx });
                        if let Ok(clip) = st.compositor.CreateGeometricClipWithGeometry(&geom) {
                            let _ = st.header_visual.SetClip(&clip);
                        }
                    }
                } else {
                    let _ = st.header_visual.SetClip(None);
                }
            }
            let _ = st.header_visual.SetOpacity(hd_opacity);

            // 3. 独立键帽层
            let kc_on = st.config.active
                && st.config.keycaps.enabled
                && !st.config.keycap_rects.is_empty();
            let kc_opacity = if kc_on {
                st.config.keycaps.glass_opacity.clamp(0.0, 1.0)
            } else {
                0.0
            };
            if let Ok(props) = st.keycap_brush.Properties() {
                let _ = props.InsertScalar(
                    h!("Blur.BlurAmount"),
                    st.config.keycaps.blur_radius.clamp(0.0, 30.0),
                );
            }
            if kc_on
                && (st.last_keycap_rects != st.config.keycap_rects
                    || (st.last_scale - scale).abs() > 0.001)
            {
                let cloned = st.config.keycap_rects.clone();
                rebuild_keycap_visuals(st, &cloned, scale);
                st.last_keycap_rects = cloned;
                st.last_scale = scale;
            }
            let _ = st.keycaps_container.SetOpacity(kc_opacity);

            // 4. 统一显隐底托窗口
            let should_show = has_any_visible_layer(&st.config);
            sync_underlay_bounds_and_zorder(st.underlay_hwnd, st.main_hwnd, should_show);
        });
    }

    unsafe extern "system" fn wnd_proc(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        match msg {
            WM_NCHITTEST => LRESULT(HTTRANSPARENT as isize),
            WM_MOUSEACTIVATE => LRESULT(MA_NOACTIVATE as isize),
            WM_GLASS_APPLY => {
                apply_pending_on_thread();
                LRESULT(0)
            }
            WM_GLASS_SYNC_POS => {
                STATE.with(|cell| {
                    if let Some(st) = cell.borrow().as_ref() {
                        if has_any_visible_layer(&st.config) {
                            sync_underlay_bounds_and_zorder(st.underlay_hwnd, st.main_hwnd, true);
                        }
                    }
                });
                LRESULT(0)
            }
            _ => DefWindowProcW(hwnd, msg, wparam, lparam),
        }
    }

    fn init_on_thread() -> WinResult<ThreadState> {
        unsafe {
            let _ = RoInitialize(RO_INIT_SINGLETHREADED);
            let dq_opts = DispatcherQueueOptions {
                dwSize: std::mem::size_of::<DispatcherQueueOptions>() as u32,
                threadType: DQTYPE_THREAD_CURRENT,
                apartmentType: DQTAT_COM_NONE,
            };
            let dq = CreateDispatcherQueueController(dq_opts)?;
            let compositor = Compositor::new()?;
            let host_backdrop = compositor.CreateHostBackdropBrush()?;

            let source_param = CompositionEffectSourceParameter::Create(h!("Backdrop"))?;
            let source_iface: IGraphicsEffectSource = source_param.cast()?;
            let blur_effect: IGraphicsEffect = GaussianBlurEffect {
                name: HSTRING::from("Blur"),
                blur_amount: 14.0,
                source: source_iface,
            }
            .into();

            let animatable: IIterable<HSTRING> = vec![HSTRING::from("Blur.BlurAmount")].into();
            let factory = compositor.CreateEffectFactoryWithProperties(&blur_effect, &animatable)?;

            let make_brush = || -> WinResult<CompositionEffectBrush> {
                let b = factory.CreateBrush()?;
                b.SetSourceParameter(h!("Backdrop"), &host_backdrop)?;
                Ok(b)
            };

            let backdrop_brush = make_brush()?;
            let header_brush = make_brush()?;
            let keycap_brush = make_brush()?;

            let hinstance = GetModuleHandleW(None)?;
            let class_name = w!("MameKeyNoteElectronicGlassUnderlay");
            let wc = WNDCLASSEXW {
                cbSize: std::mem::size_of::<WNDCLASSEXW>() as u32,
                lpfnWndProc: Some(wnd_proc),
                hInstance: hinstance.into(),
                lpszClassName: class_name,
                ..Default::default()
            };
            let _ = RegisterClassExW(&wc);

            // 关键：必须同时具备 WS_EX_LAYERED | WS_EX_TRANSPARENT（且不能带 WS_DISABLED），
            // 否则主窗开启点击穿透后，鼠标事件会打在底托窗口上并触发 Windows 无法操作提示音。
            let ex_style = WS_EX_NOREDIRECTIONBITMAP
                | WS_EX_LAYERED
                | WS_EX_TOOLWINDOW
                | WS_EX_NOACTIVATE
                | WS_EX_TRANSPARENT;
            let underlay_hwnd = CreateWindowExW(
                ex_style,
                class_name,
                w!(""),
                WS_POPUP,
                0,
                0,
                1,
                1,
                None,
                None,
                Some(hinstance.into()),
                None,
            )?;

            let enable_host_backdrop = BOOL(1);
            let _ = DwmSetWindowAttribute(
                underlay_hwnd,
                DWMWA_USE_HOSTBACKDROPBRUSH,
                &enable_host_backdrop as *const BOOL as *const c_void,
                std::mem::size_of::<BOOL>() as u32,
            );
            let _ = DwmSetWindowAttribute(
                underlay_hwnd,
                DWMWA_BORDER_COLOR,
                &DWMWA_COLOR_NONE as *const u32 as *const c_void,
                std::mem::size_of::<u32>() as u32,
            );
            let round_pref: u32 = 2;
            let _ = DwmSetWindowAttribute(
                underlay_hwnd,
                DWMWA_WINDOW_CORNER_PREFERENCE,
                &round_pref as *const u32 as *const c_void,
                std::mem::size_of::<u32>() as u32,
            );

            let interop: ICompositorDesktopInterop = compositor.cast()?;
            let target = interop.CreateDesktopWindowTarget(underlay_hwnd, false)?;

            let root_container = compositor.CreateContainerVisual()?;
            root_container.SetRelativeSizeAdjustment(Vector2 { X: 1.0, Y: 1.0 })?;

            let backdrop_visual = compositor.CreateSpriteVisual()?;
            backdrop_visual.SetRelativeSizeAdjustment(Vector2 { X: 1.0, Y: 1.0 })?;
            backdrop_visual.SetBrush(&backdrop_brush)?;
            backdrop_visual.SetOpacity(0.0)?;

            let header_visual = compositor.CreateSpriteVisual()?;
            header_visual.SetBrush(&header_brush)?;
            header_visual.SetOpacity(0.0)?;

            let keycaps_container = compositor.CreateContainerVisual()?;
            keycaps_container.SetRelativeSizeAdjustment(Vector2 { X: 1.0, Y: 1.0 })?;
            keycaps_container.SetOpacity(0.0)?;

            let children = root_container.Children()?;
            children.InsertAtTop(&backdrop_visual)?;
            children.InsertAtTop(&header_visual)?;
            children.InsertAtTop(&keycaps_container)?;

            target.SetRoot(&root_container)?;

            let _ = SetWindowPos(
                underlay_hwnd,
                None,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
            );

            Ok(ThreadState {
                _dq: dq,
                compositor,
                _target: target,
                _root_container: root_container,
                backdrop_visual,
                backdrop_brush,
                header_visual,
                header_brush,
                keycaps_container,
                keycap_brush,
                last_keycap_rects: Vec::new(),
                last_scale: 1.0,
                underlay_hwnd,
                main_hwnd: HWND::default(),
                hook: HWINEVENTHOOK::default(),
                config: GlassSceneConfig::default(),
            })
        }
    }

    fn ensure_engine() -> Option<isize> {
        let cell = ENGINE.get_or_init(|| Mutex::new(None));
        let mut guard = cell.lock().ok()?;
        if let Some(ref handle) = *guard {
            return if handle.available {
                Some(handle.underlay_hwnd)
            } else {
                None
            };
        }

        let (tx, rx) = std::sync::mpsc::channel::<Result<isize, String>>();
        std::thread::Builder::new()
            .name("mkn-electronic-glass".to_string())
            .spawn(move || match init_on_thread() {
                Ok(state) => {
                    let hwnd_val = state.underlay_hwnd.0 as isize;
                    STATE.with(|c| *c.borrow_mut() = Some(state));
                    let _ = tx.send(Ok(hwnd_val));
                    unsafe {
                        let mut msg = MSG::default();
                        while GetMessageW(&mut msg, None, 0, 0).as_bool() {
                            let _ = TranslateMessage(&msg);
                            DispatchMessageW(&msg);
                        }
                    }
                }
                Err(e) => {
                    let _ = tx.send(Err(format!("{e:?}")));
                }
            })
            .ok()?;

        match rx.recv() {
            Ok(Ok(hwnd_val)) => {
                *guard = Some(EngineHandle {
                    underlay_hwnd: hwnd_val,
                    available: true,
                });
                Some(hwnd_val)
            }
            Ok(Err(err)) => {
                #[cfg(debug_assertions)]
                eprintln!("[mkn-glass] HostBackdropBrush unavailable, fallback: {err}");
                *guard = Some(EngineHandle {
                    underlay_hwnd: 0,
                    available: false,
                });
                None
            }
            Err(_) => {
                *guard = Some(EngineHandle {
                    underlay_hwnd: 0,
                    available: false,
                });
                None
            }
        }
    }

    pub fn apply(main_hwnd: isize, config: GlassSceneConfig) -> bool {
        if !has_any_visible_layer(&config) {
            if let Some(cell) = ENGINE.get() {
                if let Ok(guard) = cell.lock() {
                    if let Some(ref h) = *guard {
                        if h.available && h.underlay_hwnd != 0 {
                            if let Ok(mut p) = PENDING.get_or_init(|| Mutex::new(None)).lock() {
                                *p = Some(PendingUpdate { main_hwnd, config });
                            }
                            unsafe {
                                let _ = PostMessageW(
                                    Some(HWND(h.underlay_hwnd as *mut c_void)),
                                    WM_GLASS_APPLY,
                                    WPARAM(0),
                                    LPARAM(0),
                                );
                            }
                            return true;
                        }
                    }
                }
            }
            return true;
        }

        let Some(underlay_hwnd) = ensure_engine() else {
            return false;
        };
        if let Ok(mut p) = PENDING.get_or_init(|| Mutex::new(None)).lock() {
            *p = Some(PendingUpdate { main_hwnd, config });
        }
        unsafe {
            let _ = PostMessageW(
                Some(HWND(underlay_hwnd as *mut c_void)),
                WM_GLASS_APPLY,
                WPARAM(0),
                LPARAM(0),
            );
        }
        true
    }

    pub fn sync_position() {
        if let Some(cell) = ENGINE.get() {
            if let Ok(guard) = cell.lock() {
                if let Some(ref h) = *guard {
                    if h.available && h.underlay_hwnd != 0 {
                        unsafe {
                            let _ = PostMessageW(
                                Some(HWND(h.underlay_hwnd as *mut c_void)),
                                WM_GLASS_SYNC_POS,
                                WPARAM(0),
                                LPARAM(0),
                            );
                        }
                    }
                }
            }
        }
    }
}

#[cfg(target_os = "windows")]
pub use win_impl::{apply, sync_position};

#[cfg(not(target_os = "windows"))]
pub fn apply(_main_hwnd: isize, _config: GlassSceneConfig) -> bool {
    false
}

#[cfg(not(target_os = "windows"))]
pub fn sync_position() {}
