use rust_search::{CancellationToken, SearchBuilder};
use std::path::Path;
use std::sync::Mutex;
use strsim::jaro_winkler;

const MAX_RESULTS: usize = 5;

fn best_matches(input: &str, paths: impl Iterator<Item = String>, apps: bool) -> Vec<String> {
    let query = input.to_lowercase();
    // Bound memory without limiting the candidate set before scoring.
    let mut best: Vec<(f64, String)> = Vec::with_capacity(MAX_RESULTS + 1);
    for path in paths {
        let p = Path::new(&path);
        let name = if apps { p.file_stem() } else { p.file_name() };
        let Some(name) = name.and_then(|s| s.to_str()) else {
            continue;
        };
        let name = name.to_lowercase();
        if !name.contains(&query) {
            continue;
        }
        let score = jaro_winkler(&name, &query);
        let index = best.partition_point(|(other, existing)| {
            *other > score || (*other == score && existing < &path)
        });
        if index < MAX_RESULTS {
            best.insert(index, (score, path));
            best.truncate(MAX_RESULTS);
        }
    }
    best.into_iter().map(|(_, path)| path).collect()
}

pub fn search_apps(input: &str, locations: &[&str]) -> Vec<String> {
    let Some((root, others)) = locations.split_first() else {
        return vec![];
    };
    let apps = SearchBuilder::default()
        .location(root)
        .more_locations(others.to_vec())
        .depth(1)
        .ignore_case()
        .directories()
        .extensions(["app"])
        .build();
    best_matches(input, apps, true)
}

// A full /Users walk can outlive its query. Never queue it on the UI thread,
// and let a new edit stop it even when no matching paths have been yielded.
static FILE_SEARCH: Mutex<Option<(u64, CancellationToken)>> = Mutex::new(None);

pub fn cancel(request: u64) {
    let mut active = FILE_SEARCH.lock().unwrap();
    if active.as_ref().is_some_and(|(id, _)| *id == request) {
        if let Some((_, token)) = active.take() {
            token.cancel();
        }
    }
}

pub async fn search_files(input: &str, request: u64) -> Vec<String> {
    if input.is_empty() {
        return vec![];
    }
    let Ok(walk) = SearchBuilder::default()
        .location("/Users/")
        .files_and_directories()
        .name_contains(input)
        .ignore_case()
        .threads(2)
        .walk()
    else {
        return vec![];
    };
    let token = walk.cancellation_token();
    if let Some((_, old)) = FILE_SEARCH.lock().unwrap().replace((request, token)) {
        old.cancel();
    }
    let query = input.to_owned();
    let result = tauri::async_runtime::spawn_blocking(move || {
        let paths = walk
            .filter_map(Result::ok)
            .map(|entry| entry.into_path().to_string_lossy().into_owned());
        best_matches(&query, paths, false)
    })
    .await
    .unwrap_or_default();
    cancel(request);
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn late_exact_match_wins_regardless_of_traversal_order() {
        let paths = [
            "Maps Beta.app",
            "My Maps.app",
            "Maps B.app",
            "Maps A.app",
            "Maps C.app",
            "Maps.app",
        ];
        let ranked = best_matches("maps", paths.into_iter().map(String::from), true);
        assert_eq!(ranked.len(), 5);
        assert_eq!(ranked[0], "Maps.app");
        assert_eq!(
            ranked,
            best_matches("maps", paths.into_iter().rev().map(String::from), true)
        );
    }

    #[test]
    fn real_bundle_search_uses_all_roots_and_ignores_regular_files() {
        let root = tempfile::tempdir().unwrap();
        let more = tempfile::tempdir().unwrap();
        for n in 0..8 {
            std::fs::create_dir(root.path().join(format!("A(B) {n}.app"))).unwrap();
        }
        let exact = more.path().join("A(B).app");
        std::fs::create_dir(&exact).unwrap();
        let file = root.path().join("A(B).app");
        std::fs::write(&file, "").unwrap();
        let roots = vec![root.path().to_str().unwrap(), more.path().to_str().unwrap()];
        let matches = search_apps("a(b)", &roots);
        assert_eq!(matches.len(), 5);
        assert_eq!(Path::new(&matches[0]), exact);
        assert!(matches.iter().all(|p| Path::new(p).is_dir()));
        assert!(search_apps("maps", &[]).is_empty());
    }

    #[test]
    fn stale_cancellation_cannot_stop_a_new_file_search() {
        let token = CancellationToken::default();
        *FILE_SEARCH.lock().unwrap() = Some((2, token.clone()));
        cancel(1);
        assert!(!token.is_cancelled());
        cancel(2);
        assert!(token.is_cancelled());
    }

    #[test]
    fn punctuation_is_literal() {
        assert_eq!(
            best_matches(
                "(",
                ["Mail.app", "X (Beta).app"].into_iter().map(String::from),
                true
            ),
            ["X (Beta).app"]
        );
    }
}
