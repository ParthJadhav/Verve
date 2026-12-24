use super::shortcut::DEFAULT_SHORTCUT;
use directories::ProjectDirs;
use serde::{Deserialize, Serialize};
use std::{
    fs,
    path::Path,
    sync::atomic::{AtomicBool, Ordering},
};
use tauri::State;

#[derive(Serialize, Deserialize)]
struct Theme {
    primary_bg_color: String,
    secondary_bg_color: String,
    primary_text_color: String,
    secondary_text_color: String,
    primary_accent_color: String,
    secondary_accent_color: String,
    highlight_overlay: String,
    dark_overlay: String,
}

impl Default for Theme {
    fn default() -> Self {
        Self {
            primary_bg_color: String::from("rgba(20, 20, 30, 0.6)"),
            secondary_bg_color: String::from("rgba(84, 101, 115, 0.6)"),
            primary_text_color: String::from("#FFFFFF"),
            secondary_text_color: String::from("#878787"),
            primary_accent_color: String::from("#556CE5"),
            secondary_accent_color: String::from("#48A5FF"),
            highlight_overlay: String::from("rgba(255, 255, 255, 0.1)"),
            dark_overlay: String::from("rgba(0, 0, 0, 0.1)"),
        }
    }
}

#[derive(Serialize, Deserialize)]
struct Preferences {
    shortcut: String,
    launch_on_login: bool,
    menu_bar_icon: bool,
}

/// Whether the page still has to introduce Verve to someone new.
pub struct FirstLaunch(AtomicBool);

impl FirstLaunch {
    pub const fn new(first: bool) -> Self {
        Self(AtomicBool::new(first))
    }
}

/// True only once, so a reloaded page does not open Verve again.
#[tauri::command]
pub fn first_launch(first: State<FirstLaunch>) -> bool {
    first.0.swap(false, Ordering::Relaxed)
}

/// Returns true on the first launch, which is the one that creates the
/// preferences.
pub fn create_preferences_if_missing() -> bool {
    let Some(proj_dirs) = ProjectDirs::from("com", "parth jadhav", "verve") else {
        return false;
    };
    let dir = proj_dirs.config_dir();
    let preferences = Preferences {
        shortcut: String::from(DEFAULT_SHORTCUT),
        launch_on_login: true,
        menu_bar_icon: true,
    };
    let created = write_if_missing(&dir.join("preferences.json"), &preferences);
    write_if_missing(&dir.join("theme.json"), &Theme::default());
    created
}

/// Read here rather than in the page, so a hidden icon never flashes at launch.
pub fn menu_bar_icon_enabled() -> bool {
    ProjectDirs::from("com", "parth jadhav", "verve")
        .and_then(|dirs| fs::read(dirs.config_dir().join("preferences.json")).ok())
        .map_or(true, |text| menu_bar_icon(&text))
}

/// Only an explicit `false` hides the icon.
fn menu_bar_icon(preferences: &[u8]) -> bool {
    serde_json::from_slice(preferences).map_or(true, |saved: serde_json::Value| {
        saved["menu_bar_icon"] != false
    })
}

/// Verve can run on its defaults, so an unwritable folder must not stop it.
/// Returns true if the file was created.
fn write_if_missing(path: &Path, value: &impl Serialize) -> bool {
    if path.exists() {
        return false;
    }
    let result = path
        .parent()
        .map_or(Ok(()), fs::create_dir_all)
        .and_then(|()| fs::write(path, serde_json::to_string_pretty(value)?));
    if let Err(error) = &result {
        eprintln!("Could not create {}: {error}", path.display());
    }
    result.is_ok()
}

#[test]
fn only_an_explicit_choice_hides_the_menu_bar_icon() {
    assert!(!menu_bar_icon(br#"{"menu_bar_icon": false}"#));
    for text in [
        &br#"{"menu_bar_icon": true}"#[..],
        b"{}",
        b"[]",
        b"",
        b"{,}",
    ] {
        assert!(menu_bar_icon(text));
    }
}
