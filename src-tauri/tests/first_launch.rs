#[allow(dead_code, unused_imports)]
#[path = "../src"]
mod app {
    pub mod util;
}

/// `util/shortcut.rs` expects this module at the crate root.
mod ns_panel {
    pub fn toggle(_: &tauri::AppHandle) {}
}

use app::util::create_preferences_if_missing;
use std::{env, fs};

#[test]
fn only_the_launch_that_creates_the_preferences_is_the_first() {
    let dir = tempfile::tempdir().unwrap();
    env::set_var("HOME", dir.path());
    assert!(create_preferences_if_missing());
    assert!(!create_preferences_if_missing());

    // Nothing can be created below a file. Every launch would look like the
    // first one if that counted.
    let file = dir.path().join("file");
    fs::write(&file, "").unwrap();
    env::set_var("HOME", &file);
    assert!(!create_preferences_if_missing());
}
