#[allow(dead_code, unused_imports)]
#[path = "../src"]
mod src {
    pub mod util;
}

/// `util/shortcut.rs` expects this module at the crate root.
mod ns_panel {
    pub fn toggle(_: &tauri::AppHandle) {}
}

use src::util::reveal_command;
use std::{env, fs, os::unix::fs::PermissionsExt, sync::Mutex};

static PATH_LOCK: Mutex<()> = Mutex::new(());

/// Runs the command with a fake `open` first in `PATH` that saves each of its
/// arguments on a line of its own.
fn reveal(path: &str, code: u8) -> (Result<(), String>, String) {
    let _guard = PATH_LOCK.lock().unwrap();
    let dir = tempfile::tempdir().unwrap();
    let output = dir.path().join("arguments");
    let script = dir.path().join("open");
    fs::write(
        &script,
        format!(
            "#!/bin/sh\nprintf '%s\\n' \"$@\" > '{}'\nexit {code}\n",
            output.display()
        ),
    )
    .unwrap();
    fs::set_permissions(&script, fs::Permissions::from_mode(0o755)).unwrap();

    let original = env::var_os("PATH").unwrap_or_default();
    let dirs = std::iter::once(dir.path().to_owned()).chain(env::split_paths(&original));
    env::set_var("PATH", env::join_paths(dirs).unwrap());
    let result = tauri::async_runtime::block_on(reveal_command(path));
    env::set_var("PATH", original);
    (result, fs::read_to_string(output).unwrap())
}

#[test]
fn reveal_asks_finder_to_select_the_exact_path() {
    let (result, arguments) = reveal("/Users/me/Invoices ", 0);
    assert_eq!(result, Ok(()));
    assert_eq!(arguments, "-R\n/Users/me/Invoices \n");
}

#[test]
fn a_failed_reveal_is_reported() {
    let (result, arguments) = reveal("/Users/me/Missing", 1);
    assert!(result.is_err());
    assert_eq!(arguments, "-R\n/Users/me/Missing\n");
}
