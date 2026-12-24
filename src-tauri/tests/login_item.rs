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

/// Runs `test` from a copy of this file at `executable`, with `variable` set,
/// and returns the AppleScript it sent to macOS, if any. Only a stand-in for
/// `osascript`, which ends with `reply`, is on its PATH, so no login item is
/// touched.
fn script(
    root: &Path,
    executable: &str,
    test: &str,
    variable: (&str, bool),
    reply: &str,
) -> String {
    let executable = root.join(executable);
    fs::create_dir_all(executable.parent().unwrap()).unwrap();
    // macOS can kill a program whose file was rewritten after it last ran.
    if !executable.exists() {
        fs::copy(env::current_exe().unwrap(), &executable).unwrap();
    }

    let osascript = root.join("bin/osascript");
    fs::create_dir_all(root.join("bin")).unwrap();
    let stand_in = format!("#!/bin/sh\nprintf %s \"$2\" >> \"$SENT\"\n{reply}\n");
    fs::write(&osascript, stand_in).unwrap();
    fs::set_permissions(&osascript, fs::Permissions::from_mode(0o755)).unwrap();

    let sent = root.join("sent");
    fs::write(&sent, "").unwrap();
    let run = Command::new(&executable)
        .args(["--exact", test])
        .env(variable.0, variable.1.to_string())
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
    let script = |root: &Path, executable: &str, enable: bool| {
        let test = "start_at_login_uses_the_running_app";
        script(root, executable, test, ("START_AT_LOGIN", enable), "")
    };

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

/// Used only when the app has no such command, so that the test below fails
/// instead of keeping this file from compiling.
#[allow(dead_code)]
fn is_login_item() -> bool {
    panic!("Verve cannot tell whether it is a login item")
}

#[test]
fn checking_for_a_login_item_changes_nothing() {
    #[allow(unused_imports)]
    use util::*;

    if let Ok(listed) = env::var("IS_LOGIN_ITEM") {
        assert_eq!(is_login_item().to_string(), listed);
        return;
    }
    let root = tempfile::tempdir().unwrap();

    for (bundle, reply, listed) in [
        ("verve.app", "echo Dropbox, verve", true),
        ("Verve 2.app", "echo Verve 2, Dropbox", true),
        ("Verve 2.app", "echo Dropbox, verve", false),
        ("verve.app", "echo", false),
        // Such as when Verve may not control System Events.
        ("verve.app", "echo verve; exit 1", false),
    ] {
        let sent = script(
            root.path(),
            &format!("{bundle}/Contents/MacOS/verve"),
            "checking_for_a_login_item_changes_nothing",
            ("IS_LOGIN_ITEM", listed),
            reply,
        );
        assert_eq!(
            sent,
            "tell application \"System Events\" to get the name of every login item"
        );
    }
}
