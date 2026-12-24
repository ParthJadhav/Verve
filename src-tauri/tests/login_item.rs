#[path = "../src/util/login_item.rs"]
mod login_item;

use login_item::bundle_path;
use std::path::Path;

const INSTALLED: &str = "/Applications/verve.app";

#[test]
fn the_running_bundle_is_registered_wherever_it_is() {
    for bundle in [
        INSTALLED,
        "/Users/me/Applications/verve.app",
        "/Volumes/Tools/My Apps/Verve 2.app",
        "/Applications/Suite.app/Contents/Helpers/verve.app",
    ] {
        let executable = Path::new(bundle).join("Contents/MacOS/verve");
        assert_eq!(bundle_path(&executable), bundle);
    }
}

#[test]
fn without_a_lasting_bundle_the_usual_path_is_registered() {
    for executable in [
        "",
        "/Users/me/verve/src-tauri/target/debug/verve",
        "/private/var/folders/x/T/AppTranslocation/1A2B/d/verve.app/Contents/MacOS/verve",
    ] {
        assert_eq!(bundle_path(Path::new(executable)), INSTALLED);
    }
}
