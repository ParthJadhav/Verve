use std::path::Path;

const INSTALLED: &str = "/Applications/verve.app";

/// The app bundle to open at login for the running `executable`. Falls back to
/// the usual install path outside a bundle, and when macOS runs the app from a
/// translocated copy, whose path is gone by the next login.
pub fn bundle_path(executable: &Path) -> &str {
    if executable.iter().any(|part| part == "AppTranslocation") {
        return INSTALLED;
    }
    executable
        .ancestors()
        .find(|path| path.extension().map_or(false, |kind| kind == "app"))
        .and_then(Path::to_str)
        .unwrap_or(INSTALLED)
}
