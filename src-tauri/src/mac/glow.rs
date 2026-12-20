//! Vetro's edge glow: a soft light that bulges in from the screen edge being slid and follows
//! the finger. One clear, click-through window the size of the screen under the pointer. It is
//! invisible whenever no edge is being slid, so it costs nothing at rest.

use objc2::msg_send;
use objc2::runtime::{AnyClass, AnyObject, Bool};
use objc2_foundation::{NSPoint, NSRect};
use std::ffi::c_void;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

pub const GLOW: &str = "glow";
/// The page fades the light out in about half a second; the window goes after that.
const HIDE_AFTER_MS: u64 = 700;

static GEN: AtomicU64 = AtomicU64::new(0);
static SHOWN: AtomicBool = AtomicBool::new(false);

pub fn setup(ns: *mut c_void) {
    if ns.is_null() {
        return;
    }
    unsafe {
        let w = ns as *mut AnyObject;
        let _: () = msg_send![w, setIgnoresMouseEvents: true];
        // Above full-screen apps and the menu bar (the screen-saver level).
        let _: () = msg_send![w, setLevel: 1000isize];
        // canJoinAllSpaces | ignoresCycle | fullScreenAuxiliary. Not stationary: that makes a
        // window behave like a desktop widget, which full-screen Spaces leave out.
        let behavior: usize = (1 << 0) | (1 << 6) | (1 << 8);
        let _: () = msg_send![w, setCollectionBehavior: behavior];
        let _: () = msg_send![w, setHasShadow: Bool::NO];
        let _: () = msg_send![w, setAlphaValue: 0.0f64];
    }
}

/// `live` is the edge being slid ("left", "right", "top", "bottom") and the finger's place along it.
pub fn update(app: &AppHandle, live: Option<(&'static str, f32)>) {
    match live {
        Some((edge, y)) => {
            GEN.fetch_add(1, Ordering::Relaxed);
            if !SHOWN.swap(true, Ordering::AcqRel) {
                let handle = app.clone();
                let _ = app.run_on_main_thread(move || place(&handle));
            }
            let _ = app.emit_to(GLOW, "vetro://glow", serde_json::json!({ "edge": edge, "y": y }));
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
                    if let Some(Ok(ns)) = handle.get_webview_window(GLOW).map(|w| w.ns_window()) {
                        unsafe {
                            let _: () = msg_send![ns as *mut AnyObject, setAlphaValue: 0.0f64];
                        }
                    }
                });
            });
        }
    }
}

/// Covers the screen the pointer is on.
fn place(app: &AppHandle) {
    let Some(Ok(ns)) = app.get_webview_window(GLOW).map(|w| w.ns_window()) else { return };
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
                let w = ns as *mut AnyObject;
                // Set again on every show, in case anything reset them.
                let _: () = msg_send![w, setLevel: 1000isize];
                let behavior: usize = (1 << 0) | (1 << 6) | (1 << 8);
                let _: () = msg_send![w, setCollectionBehavior: behavior];
                let _: () = msg_send![w, setCanHide: Bool::NO];
                log::info!("vetro: glow over a {:.0}x{:.0} screen", f.size.width, f.size.height);
                let _: () = msg_send![w, setFrame: f, display: false];
                let _: () = msg_send![w, setAlphaValue: 1.0f64];
                let _: () = msg_send![w, orderFrontRegardless];
                return;
            }
        }
    }
}

/// A short sweep along all four edges, so the light can be seen without touching the trackpad.
pub fn demo(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        for edge in ["right", "left", "top", "bottom"] {
            for i in 0..40 {
                update(&app, Some((edge, 0.1 + 0.8 * (i as f32 / 39.0))));
                std::thread::sleep(Duration::from_millis(28));
            }
        }
        update(&app, None);
    });
}
