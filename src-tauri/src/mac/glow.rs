//! Vetro's edge glow: a soft light that bulges in from the screen edge being slid and follows
//! the finger. One clear, click-through window the size of the screen under the pointer. It is
//! invisible whenever no edge is being slid, so it costs nothing at rest.

use objc2::msg_send;
use objc2::runtime::{AnyClass, AnyObject, Bool};
use objc2_foundation::{NSPoint, NSRect, NSSize};
use std::ptr::null_mut;
use std::sync::atomic::{AtomicBool, AtomicPtr, AtomicU64, Ordering};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

pub const GLOW: &str = "glow";
/// The page fades the light out in about half a second; the window goes after that.
const HIDE_AFTER_MS: u64 = 700;

static GEN: AtomicU64 = AtomicU64::new(0);
static SHOWN: AtomicBool = AtomicBool::new(false);
/// The panel hosting the glow's web view (see `setup`); null until it exists.
static PANEL: AtomicPtr<AnyObject> = AtomicPtr::new(null_mut());

/// macOS only shows a window above another app's full-screen Space when it is a non-activating
/// panel, so the glow's web view is moved from its plain window into one. The plain window stays
/// as a fallback.
pub fn setup(app: &AppHandle) {
    let Some(win) = app.get_webview_window(GLOW) else { return };
    if let Ok(ns) = win.ns_window() {
        unsafe { configure(ns as *mut AnyObject) };
    }
    let _ = win.with_webview(|wv| unsafe {
        match make_panel(wv.inner() as *mut AnyObject) {
            Some(panel) => {
                PANEL.store(panel, Ordering::Release);
                log::info!("vetro: glow panel ready");
            }
            None => log::warn!("vetro: glow panel unavailable, using a plain window"),
        }
    });
}

/// Click-through, clear, above everything, on every Space including full-screen ones.
unsafe fn configure(w: *mut AnyObject) {
    let _: () = msg_send![w, setIgnoresMouseEvents: true];
    // The screen-saver level, above full-screen apps and the menu bar.
    let _: () = msg_send![w, setLevel: 1000isize];
    // canJoinAllSpaces | ignoresCycle | fullScreenAuxiliary. Not stationary: that makes a
    // window behave like a desktop widget, which full-screen Spaces leave out.
    let behavior: usize = (1 << 0) | (1 << 6) | (1 << 8);
    let _: () = msg_send![w, setCollectionBehavior: behavior];
    let _: () = msg_send![w, setCanHide: Bool::NO];
    let _: () = msg_send![w, setHasShadow: Bool::NO];
    let _: () = msg_send![w, setAlphaValue: 0.0f64];
}

unsafe fn make_panel(web: *mut AnyObject) -> Option<*mut AnyObject> {
    if web.is_null() {
        return None;
    }
    let cls = AnyClass::get(c"NSPanel")?;
    let rect = NSRect::new(NSPoint::new(0.0, 0.0), NSSize::new(800.0, 600.0));
    let alloc: *mut AnyObject = msg_send![cls, alloc];
    // Borderless, and non-activating (1 << 7), so it never takes focus from the app in front.
    let panel: *mut AnyObject = msg_send![
        alloc,
        initWithContentRect: rect,
        styleMask: 1usize << 7,
        backing: 2usize,
        defer: false
    ];
    if panel.is_null() {
        return None;
    }
    configure(panel);
    let clear: *mut AnyObject = msg_send![AnyClass::get(c"NSColor")?, clearColor];
    let _: () = msg_send![panel, setOpaque: false];
    let _: () = msg_send![panel, setBackgroundColor: clear];
    let _: () = msg_send![panel, setReleasedWhenClosed: false];
    let _: () = msg_send![panel, setHidesOnDeactivate: false];
    let _: () = msg_send![panel, setFloatingPanel: true];
    let _: () = msg_send![web, removeFromSuperview];
    let _: () = msg_send![web, setAutoresizingMask: 18usize]; // width and height follow the panel
    let _: () = msg_send![panel, setContentView: web];
    Some(panel)
}

/// The panel when it exists, otherwise the plain window.
fn target(app: &AppHandle) -> *mut AnyObject {
    let panel = PANEL.load(Ordering::Acquire);
    if !panel.is_null() {
        return panel;
    }
    match app.get_webview_window(GLOW).map(|w| w.ns_window()) {
        Some(Ok(ns)) => ns as *mut AnyObject,
        _ => null_mut(),
    }
}

/// `live` is the edge being slid ("left", "right", "top", "bottom") and the finger's place along it.
pub fn update(app: &AppHandle, live: Option<(&'static str, f32)>, look: &serde_json::Value) {
    match live {
        Some((edge, y)) => {
            GEN.fetch_add(1, Ordering::Relaxed);
            if !SHOWN.swap(true, Ordering::AcqRel) {
                let handle = app.clone();
                let _ = app.run_on_main_thread(move || place(&handle));
            }
            let mut msg = look.clone();
            msg["edge"] = edge.into();
            msg["y"] = serde_json::json!(y);
            let _ = app.emit_to(GLOW, "vetro://glow", msg);
        }
        None => {
            if !SHOWN.load(Ordering::Acquire) {
                return;
            }
            let _ = app.emit_to(GLOW, "vetro://glow", serde_json::Value::Null);
            let gen = GEN.fetch_add(1, Ordering::Relaxed) + 1;
            let app = app.clone();
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(HIDE_AFTER_MS));
                if GEN.load(Ordering::Relaxed) != gen {
                    return; // the finger came back
                }
                SHOWN.store(false, Ordering::Release);
                let handle = app.clone();
                let _ = app.run_on_main_thread(move || {
                    let w = target(&handle);
                    if !w.is_null() {
                        unsafe {
                            let _: () = msg_send![w, setAlphaValue: 0.0f64];
                        }
                    }
                });
            });
        }
    }
}

/// Covers the screen the pointer is on.
fn place(app: &AppHandle) {
    let w = target(app);
    if w.is_null() {
        return;
    }
    unsafe {
        let Some(ev) = AnyClass::get(c"NSEvent") else { return };
        let Some(scr) = AnyClass::get(c"NSScreen") else { return };
        let mouse: NSPoint = msg_send![ev, mouseLocation];
        let screens: *mut AnyObject = msg_send![scr, screens];
        let n: usize = msg_send![screens, count];
        for i in 0..n {
            let s: *mut AnyObject = msg_send![screens, objectAtIndex: i];
            let f: NSRect = msg_send![s, frame];
            if mouse.x >= f.origin.x
                && mouse.x <= f.origin.x + f.size.width
                && mouse.y >= f.origin.y
                && mouse.y <= f.origin.y + f.size.height
            {
                log::info!("vetro: glow over a {:.0}x{:.0} screen", f.size.width, f.size.height);
                let _: () = msg_send![w, setLevel: 1000isize];
                let behavior: usize = (1 << 0) | (1 << 6) | (1 << 8);
                let _: () = msg_send![w, setCollectionBehavior: behavior];
                let _: () = msg_send![w, setFrame: f, display: false];
                let _: () = msg_send![w, setAlphaValue: 1.0f64];
                let _: () = msg_send![w, orderFrontRegardless];
                return;
            }
        }
    }
}

/// Lights all four edges for a moment, so a change in Settings can be seen as it is made.
pub fn preview(app: &AppHandle, look: serde_json::Value) {
    let gen = GEN.fetch_add(1, Ordering::Relaxed) + 1;
    SHOWN.store(true, Ordering::Release);
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || place(&handle));
    let _ = app.emit_to(GLOW, "vetro://glow-preview", look.clone());
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(1800));
        if GEN.load(Ordering::Relaxed) == gen {
            update(&app, None, &look);
        }
    });
}

/// A flash of the light, for pushing against the end of a control.
pub fn bump(app: &AppHandle) {
    if SHOWN.load(Ordering::Acquire) {
        let _ = app.emit_to(GLOW, "vetro://glow-bump", ());
    }
}
