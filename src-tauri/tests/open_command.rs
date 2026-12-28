#[allow(dead_code, unused_imports)]
#[path = "../src"]
mod src {
    pub mod util;
}

/// `util/shortcut.rs` expects this module at the crate root.
mod ns_panel {
    pub fn toggle(_: &tauri::AppHandle) {}
}

use src::util::open_command;
use std::{
    env, fs,
    future::Future,
    os::unix::fs::PermissionsExt,
    path::Path,
    sync::Mutex,
    thread::sleep,
    time::{Duration, Instant},
};

static PATH_LOCK: Mutex<()> = Mutex::new(());

// The original synchronous command returned () to signal success.
// Exercise both command signatures through the same caller-visible result.
trait OpenReply<T> {
    fn finish(self) -> Result<(), String>;
}

impl OpenReply<()> for () {
    fn finish(self) -> Result<(), String> {
        Ok(())
    }
}

impl<F: Future<Output = Result<(), String>>> OpenReply<Result<(), String>> for F {
    fn finish(self) -> Result<(), String> {
        tauri::async_runtime::block_on(self)
    }
}

/// Puts a fake `open` first in `PATH` that saves its first argument to `output`.
fn fake_open(dir: &Path, output: &Path, code: u8) {
    let script = dir.join("open");
    let output = output.display();
    fs::write(
        &script,
        format!("#!/bin/sh\nsleep 0.1\nprintf '%s' \"$1\" > '{output}.part'\nmv '{output}.part' '{output}'\nexit {code}\n"),
    )
    .unwrap();
    fs::set_permissions(&script, fs::Permissions::from_mode(0o755)).unwrap();
}

fn run_open(path: &str, code: u8) -> Result<(), String> {
    let _guard = PATH_LOCK.lock().unwrap();
    let dir = tempfile::tempdir().unwrap();
    let output = dir.path().join("opened");
    fake_open(dir.path(), &output, code);
    let original = env::var_os("PATH").unwrap_or_default();
    let dirs = std::iter::once(dir.path().to_owned()).chain(env::split_paths(&original));
    env::set_var("PATH", env::join_paths(dirs).unwrap());
    let result = open_command(path).finish();
    env::set_var("PATH", original);
    // Keep the fake alive even if the command returned immediately.
    let deadline = Instant::now() + Duration::from_secs(10);
    while !output.exists() && Instant::now() < deadline {
        sleep(Duration::from_millis(10));
    }
    assert_eq!(fs::read_to_string(output).unwrap(), path);
    result
}

#[test]
fn a_trailing_space_in_a_name_reaches_open() {
    run_open("/Users/me/Invoices ", 0).unwrap();
}

#[test]
fn a_failed_open_is_reported_after_the_process_exits() {
    assert!(run_open("/Users/me/Missing", 1).is_err());
}
