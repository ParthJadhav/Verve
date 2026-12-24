#[allow(dead_code)]
#[path = "../src/util/search.rs"]
mod search;

use search::search_apps;
use std::path::Path;

fn found(root: &Path, query: &str) -> Vec<String> {
    search_apps(query, &[root.to_str().unwrap()])
}

/// Creates an app bundle under `root` and returns its full path.
fn app(root: &Path, path: &str) -> String {
    let path = root.join(path);
    std::fs::create_dir_all(&path).unwrap();
    path.to_str().unwrap().to_owned()
}

#[test]
fn apps_one_folder_down_are_found_once() {
    let root = tempfile::tempdir().unwrap();
    let suite = app(root.path(), "Suite 2026/Suite 2026.app");
    let web = app(root.path(), "Chrome Apps.localized/Web Thing.app");
    assert_eq!(found(root.path(), "suite"), [suite]);
    assert_eq!(found(root.path(), "web thing"), [web]);
}

#[test]
fn apps_directly_in_a_folder_are_still_found_once() {
    let root = tempfile::tempdir().unwrap();
    let direct = app(root.path(), "Direct.app");
    assert_eq!(found(root.path(), "direct"), [direct]);
}

#[test]
fn helpers_inside_bundles_and_deeper_apps_stay_hidden() {
    let root = tempfile::tempdir().unwrap();
    app(root.path(), "Host.app/Contents/Inner Helper.app");
    app(root.path(), "One/Two/Deep.app");
    assert!(found(root.path(), "inner helper").is_empty());
    assert!(found(root.path(), "deep").is_empty());
}

#[test]
fn system_utilities_are_found_once_through_system_applications() {
    let matches = search_apps("terminal", &["/System/Applications"]);
    let terminal = "/System/Applications/Utilities/Terminal.app";
    assert_eq!(matches.iter().filter(|path| *path == terminal).count(), 1);
}
