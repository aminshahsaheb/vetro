//! Detents: an edge should feel like a control with stops, not a smooth ramp. A firmer tap
//! lands at the midpoint and at both ends, and pushing on against an end gives a thud and a
//! flash of the glow. The steps in between keep the ordinary tick.

use super::levels::{Hud, Kind};
use super::output;
use crate::settings::Haptic;
use crate::Shared;
use std::sync::atomic::{AtomicU32, AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

const UNKNOWN: u32 = u32::MAX;
/// The last level of volume, brightness and keyboard light, in thousandths.
static LAST: [AtomicU32; 3] = [AtomicU32::new(UNKNOWN), AtomicU32::new(UNKNOWN), AtomicU32::new(UNKNOWN)];
static LAST_BUMP: AtomicU64 = AtomicU64::new(0);

fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

pub fn detent(shared: &Shared, h: &Hud) {
    let slot = match h.kind {
        Kind::Volume => 0,
        Kind::Brightness | Kind::Monitor => 1,
        Kind::Keyboard => 2,
        _ => return,
    };
    let now = (h.level.clamp(0.0, 1.0) * 1000.0).round() as u32;
    let prev = LAST[slot].swap(now, Ordering::Relaxed);
    if prev == UNKNOWN {
        return;
    }
    let end = now == 0 || now == 1000;
    if end && prev == now {
        // Pushing on against an end stop.
        let t = now_ms();
        if t.saturating_sub(LAST_BUMP.load(Ordering::Relaxed)) > 280 {
            LAST_BUMP.store(t, Ordering::Relaxed);
            if shared.settings.read().haptic != Haptic::Off {
                output::haptic(Haptic::Strong);
            }
            if let Some(app) = shared.app.get() {
                super::glow::bump(app);
            }
        }
    } else if (prev < 500 && now >= 500) || (prev > 500 && now <= 500) || end {
        // The middle, or arriving at an end.
        if shared.settings.read().haptic != Haptic::Off {
            output::haptic(Haptic::Strong);
        }
    }
}
