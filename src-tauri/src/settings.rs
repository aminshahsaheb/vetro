use serde::{Deserialize, Serialize};
use std::path::PathBuf;

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "lowercase")]
pub enum Haptic {
    Off,
    Light,
    Medium,
    Strong,
}

/// Where along the edge a slide is allowed to start (fraction of height, from the bottom).
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ActiveArea {
    Anywhere,
    Threequarters,
    Half,
    Quarter,
}

impl ActiveArea {
    pub fn max_start_y(self) -> f32 {
        match self {
            ActiveArea::Anywhere => 1.0,
            ActiveArea::Threequarters => 0.75,
            ActiveArea::Half => 0.5,
            ActiveArea::Quarter => 0.25,
        }
    }
}

/// What the panel's glass refracts.
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Backdrop {
    Ribbons,
    Wallpaper,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Appearance {
    Light,
    Dark,
}

/// What a double-tap in a trackpad corner does.
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum CornerAction {
    Off,
    Mute,
    MuteMic,
    PlayPause,
    NextTrack,
    MissionControl,
    AppWindows,
    ShowDesktop,
    Spotlight,
    Screenshot,
    LockScreen,
    SleepDisplay,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(default, rename_all = "camelCase")]
pub struct Corners {
    pub top_left: CornerAction,
    pub top_right: CornerAction,
    pub bottom_left: CornerAction,
    pub bottom_right: CornerAction,
}

impl Default for Corners {
    /// Top-right mutes, as Quick Mute always has; the rest wait to be picked.
    fn default() -> Self {
        Self { top_left: CornerAction::Off, top_right: CornerAction::Mute, bottom_left: CornerAction::Off, bottom_right: CornerAction::Off }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Settings {
    pub enabled: bool,
    pub haptic: Haptic,
    /// Double-tap a corner for its action (`corners`). Named for the first one, Quick Mute.
    pub quick_mute: bool,
    pub corners: Corners,
    pub media_strip: bool,
    /// Slide the top edge left/right for the keyboard backlight.
    pub top_strip: bool,
    pub reverse_swipe: bool,
    pub tap_to_play: bool,
    /// Slide the bottom strip to jump back/forward in what's playing; off swipes to skip tracks.
    pub bottom_seek: bool,
    /// 0.5x .. 3.0x — how far a finger travels per step.
    pub sensitivity: f32,
    /// Edge width as a fraction of trackpad width (0.03 .. 0.15).
    pub edge_width: f32,
    pub swap_sides: bool,
    pub active_area: ActiveArea,
    pub require_modifier: bool,
    pub freeze_cursor: bool,
    pub fine_control: bool,
    pub precise_sliding: bool,
    /// Vetro sets the levels itself and shows its own HUD with the percentage, instead of
    /// pressing the keys (macOS's HUD has no number).
    pub level_hud: bool,
    /// A soft light along the screen edge being slid, following the finger.
    #[serde(default = "on")]
    pub edge_glow: bool,
    /// How strong and deep the edge glow is, from faint to full.
    #[serde(default = "half")]
    pub edge_glow_level: f32,
    /// Show the title and app of what's playing while seeking, and light the edge in its colour.
    #[serde(default = "on")]
    pub now_playing: bool,
    /// Where the level HUD appears: "bottom" or "top".
    #[serde(default = "bottom")]
    pub hud_position: String,
    /// The language of the panel and HUD: "en" or "fa".
    #[serde(default = "english")]
    pub language: String,
    /// Colours of the edge glow: jewel, neon, mono, sunset or accent.
    #[serde(default = "jewel")]
    pub glow_palette: String,
    /// Own colours for the right, left, top and bottom light, as "r,g,b"; empty for the palette.
    #[serde(default)]
    pub glow_colors: Vec<String>,
    /// How far along the edge the light spreads.
    #[serde(default = "half")]
    pub glow_length: f32,
    /// The version whose "what's new" card was dismissed.
    #[serde(default)]
    pub last_seen_version: String,
    /// Brightness for external monitors over DDC/CI (Apple silicon), on monitors that answer it.
    /// Saved under a new name: the old beta switch was off for everyone, and this default is on.
    #[serde(rename = "monitorBrightness")]
    pub external_monitors: bool,
    pub appearance: Appearance,
    pub backdrop: Backdrop,
    pub open_at_login: bool,
    pub magic_mouse: bool,
    /// Two-finger swipes on the top strip of a window.
    pub window_gestures: bool,
    /// Two-finger swipes on an app in the Dock.
    pub dock_gestures: bool,
    /// Dragging the edge between two windows Vetro placed side by side resizes both.
    pub drag_dividers: bool,
    /// Control-Option shortcuts for the same window spots.
    pub window_keys: bool,
    pub onboarded: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            enabled: true,
            haptic: Haptic::Medium,
            quick_mute: true,
            corners: Corners::default(),
            media_strip: true,
            top_strip: true,
            reverse_swipe: false,
            tap_to_play: false,
            bottom_seek: true,
            sensitivity: 2.0,
            edge_width: 0.12,
            swap_sides: false,
            active_area: ActiveArea::Anywhere,
            require_modifier: false,
            freeze_cursor: true,
            fine_control: true,
            precise_sliding: false,
            level_hud: true,
            edge_glow: true,
            edge_glow_level: 0.5,
            now_playing: true,
            hud_position: bottom(),
            language: english(),
            glow_palette: jewel(),
            glow_colors: Vec::new(),
            glow_length: 0.5,
            last_seen_version: String::new(),
            // Only used on monitors that answer a DDC/CI read; others get the key.
            external_monitors: true,
            appearance: Appearance::Dark,
            backdrop: Backdrop::Ribbons,
            open_at_login: false,
            magic_mouse: false,
            window_gestures: true,
            dock_gestures: true,
            drag_dividers: true,
            // Off by default: Control-Option keys mean something in some apps (Emacs-style
            // editing in a terminal, VoiceOver).
            window_keys: false,
            onboarded: false,
        }
    }
}

impl Settings {
    pub fn path() -> Option<PathBuf> {
        let home = std::env::var_os("HOME")?;
        Some(PathBuf::from(home).join("Library/Application Support/com.aminshahsaheb.vetro/settings.json"))
    }

    pub fn load() -> Self {
        Self::path()
            .and_then(|p| std::fs::read(p).ok())
            .and_then(|b| serde_json::from_slice::<Settings>(&b).ok())
            .map(|s| s.clamped())
            .unwrap_or_default()
    }

    pub fn save(&self) {
        let Some(p) = Self::path() else { return };
        if let Some(dir) = p.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        let Ok(json) = serde_json::to_vec_pretty(self) else { return };
        // Write beside the file, then rename over it, so a crash never leaves half a file.
        let tmp = p.with_extension("json.tmp");
        if let Err(e) = std::fs::write(&tmp, json).and_then(|_| std::fs::rename(&tmp, &p)) {
            log::warn!("vetro: could not save settings: {e}");
        }
    }

    pub fn clamped(mut self) -> Self {
        if self.hud_position != "top" {
            self.hud_position = bottom();
        }
        if self.language != "fa" {
            self.language = english();
        }
        let rgb = |c: &String| {
            let parts: Vec<_> = c.split(',').collect();
            parts.len() == 3 && parts.iter().all(|v| v.parse::<u8>().is_ok())
        };
        if self.glow_colors.len() != 4 || !self.glow_colors.iter().all(rgb) {
            self.glow_colors.clear();
        }
        self.glow_length = self.glow_length.clamp(0.2, 1.0);
        self.edge_glow_level = self.edge_glow_level.clamp(0.1, 1.0);
        if !["jewel", "neon", "sunset", "mono", "accent"].contains(&self.glow_palette.as_str()) {
            self.glow_palette = jewel();
        }
        self.sensitivity = self.sensitivity.clamp(0.5, 3.0);
        self.edge_width = self.edge_width.clamp(0.03, 0.15);
        self
    }
}

fn on() -> bool {
    true
}

fn half() -> f32 {
    0.5
}

fn jewel() -> String {
    "jewel".into()
}

fn bottom() -> String {
    "bottom".into()
}

fn english() -> String {
    "en".into()
}

impl Settings {
    /// How the edge light looks, as its page reads it.
    pub fn look(&self) -> serde_json::Value {
        serde_json::json!({ "g": self.edge_glow_level, "pal": self.glow_palette, "colors": self.glow_colors, "len": self.glow_length })
    }
}
