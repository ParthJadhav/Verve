#[allow(dead_code)]
#[path = "../src"]
mod app {
    pub mod ns_panel;
    pub mod util;
}

// The app's own files refer to each other from the crate root.
use app::{ns_panel, util};
use std::{env, fs, os::unix::fs::PermissionsExt, path::Path, process::Command};

const INSTALLED: &str = "/Applications/verve.app";

/// Runs a copy of this test at `executable`, which turns "Start at login" on or
/// off from there, and returns the AppleScript it sent to macOS, if any.
/// Only the stand-in `osascript` is on its PATH, so no login item is touched.
fn script(root: &Path, executable: &str, enable: bool) -> String {
    let executable = root.join(executable);
    fs::create_dir_all(executable.parent().unwrap()).unwrap();
    fs::copy(env::current_exe().unwrap(), &executable).unwrap();

    let osascript = root.join("bin/osascript");
    fs::create_dir_all(root.join("bin")).unwrap();
    fs::write(&osascript, "#!/bin/sh\nprintf %s \"$2\" > \"$SENT\"\n").unwrap();
    fs::set_permissions(&osascript, fs::Permissions::from_mode(0o755)).unwrap();

    let sent = root.join("sent");
    fs::write(&sent, "").unwrap();
    let run = Command::new(&executable)
        .args(["--exact", "start_at_login_uses_the_running_app"])
        .env("START_AT_LOGIN", enable.to_string())
        .env("PATH", root.join("bin"))
        .env("SENT", &sent)
        .output()
        .unwrap();
    assert!(run.status.success(), "{run:?}");
    fs::read_to_string(sent).unwrap()
}

#[test]
fn start_at_login_uses_the_running_app() {
    if let Ok(enable) = env::var("START_AT_LOGIN") {
        util::launch_on_login(enable == "true");
        return;
    }
    let root = tempfile::tempdir().unwrap();
    let root = root.path();

    for (bundle, name) in [
        ("Applications/verve.app", "verve"),
        ("My Apps/Verve 2.app", "Verve 2"),
        ("Suite.app/Contents/Helpers/verve.app", "verve"),
    ] {
        let executable = format!("{bundle}/Contents/MacOS/verve");
        let path = format!("path:\"{}\"", root.join(bundle).display());
        let on = script(root, &executable, true);
        assert!(on.contains(&path), "{bundle} sent {on:?}");
        let off = script(root, &executable, false);
        assert!(off.ends_with(&format!("delete login item \"{name}\"")));
    }

    // Outside a bundle, or in a temporary copy, it is the usual install path.
    // Turning it on sends nothing when no app is installed there.
    for executable in [
        "target/debug/verve",
        "AppTranslocation/1A2B/d/Moved.app/Contents/MacOS/verve",
    ] {
        let on = script(root, executable, true);
        let installed = Path::new(INSTALLED).exists();
        assert_eq!(on.contains(&format!("path:\"{INSTALLED}\"")), installed);
        assert_eq!(on.is_empty(), !installed, "{executable} sent {on:?}");
        let off = script(root, executable, false);
        assert!(off.ends_with("delete login item \"verve\""), "{off:?}");
    }
}
