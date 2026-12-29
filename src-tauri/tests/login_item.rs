#[allow(dead_code)]
#[path = "../src"]
mod app {
    pub mod ns_panel;
    pub mod util;
}

// The app's own files refer to each other from the crate root.
use app::{ns_panel, util};
use std::{
    env, fs,
    future::Future,
    os::unix::fs::PermissionsExt,
    path::Path,
    process::Command,
    task::{Context, Poll, Waker},
    time::{Duration, Instant},
};

const INSTALLED: &str = "/Applications/verve.app";

// The original synchronous command returned the answer itself.
// Exercise both command signatures through the same caller-visible result.
trait LoginReply<T> {
    /// Starts the command the way Tauri does, then waits for the answer.
    /// Also returns how long the caller, Verve's main thread, was held up.
    fn finish(self, started: Instant) -> (bool, Duration);
}

impl LoginReply<()> for bool {
    fn finish(self, started: Instant) -> (bool, Duration) {
        (self, started.elapsed())
    }
}

impl<F: Future<Output = bool>> LoginReply<bool> for F {
    fn finish(self, started: Instant) -> (bool, Duration) {
        let mut reply = Box::pin(self);
        let first = reply.as_mut().poll(&mut Context::from_waker(Waker::noop()));
        let held_up = started.elapsed();
        match first {
            Poll::Ready(done) => (done, held_up),
            Poll::Pending => (tauri::async_runtime::block_on(reply), held_up),
        }
    }
}

fn launch_on_login(enable: bool) -> (bool, Duration) {
    let started = Instant::now();
    util::launch_on_login(enable).finish(started)
}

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
        launch_on_login(enable == "true");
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

#[test]
fn waiting_for_permission_does_not_hold_up_the_app() {
    if let Ok(enable) = env::var("SLOW_START_AT_LOGIN") {
        let (done, held_up) = launch_on_login(enable == "true");
        assert!(!done, "a refused change was reported as done");
        assert!(held_up < Duration::from_secs(1), "held up for {held_up:?}");
        return;
    }
    let root = tempfile::tempdir().unwrap();

    for enable in [true, false] {
        let started = Instant::now();
        let sent = script(
            root.path(),
            "verve.app/Contents/MacOS/verve",
            "waiting_for_permission_does_not_hold_up_the_app",
            ("SLOW_START_AT_LOGIN", enable),
            // As when the prompt is left open for a while, then refused.
            "/bin/sleep 2; exit 1",
        );
        assert!(sent.contains("login item"), "sent {sent:?}");
        assert!(started.elapsed() >= Duration::from_secs(2));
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
