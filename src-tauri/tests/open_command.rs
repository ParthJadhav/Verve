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
    os::unix::fs::PermissionsExt,
    path::Path,
    thread::sleep,
    time::{Duration, Instant},
};

/// Puts a fake `open` first in `PATH` that saves its first argument to `output`.
fn fake_open(dir: &Path, output: &Path) {
    let script = dir.join("open");
    let output = output.display();
    fs::write(
        &script,
        format!("#!/bin/sh\nprintf '%s' \"$1\" > '{output}.part'\nmv '{output}.part' '{output}'\n"),
    )
    .unwrap();
    fs::set_permissions(&script, fs::Permissions::from_mode(0o755)).unwrap();

    let path = env::var_os("PATH").unwrap_or_default();
    let dirs = std::iter::once(dir.to_owned()).chain(env::split_paths(&path));
    env::set_var("PATH", env::join_paths(dirs).unwrap());
}

#[test]
fn a_trailing_space_in_a_name_reaches_open() {
    let dir = tempfile::tempdir().unwrap();
    let output = dir.path().join("opened");
    fake_open(dir.path(), &output);

    open_command("/Users/me/Invoices ");

    // The command does not wait for `open` to finish.
    let deadline = Instant::now() + Duration::from_secs(10);
    while !output.exists() && Instant::now() < deadline {
        sleep(Duration::from_millis(10));
    }
    assert_eq!(fs::read_to_string(&output).unwrap(), "/Users/me/Invoices ");
}
