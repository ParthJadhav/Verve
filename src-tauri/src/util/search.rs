use rust_search::{CancellationToken, SearchBuilder, Walk};
use std::path::Path;
use std::sync::Mutex;
use strsim::jaro_winkler;
use unicode_normalization::UnicodeNormalization;

const MAX_RESULTS: usize = 5;

/// How a name matched, best first. Ties are ordered by similarity.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum Kind {
    Start,
    Initials, // "ss" for System Settings
    Contains,
    Words, // "vscode" for Visual Studio Code
}

fn file_match(name: &str, query: &str) -> Option<Kind> {
    name.to_lowercase()
        .contains(query)
        .then_some(Kind::Contains)
}

fn app_match(name: &str, query: &str) -> Option<Kind> {
    let lower = name.to_lowercase();
    if lower.starts_with(query) {
        return Some(Kind::Start);
    }
    // Leave sums and conversions such as "10 km" to the calculator.
    let letters: Vec<char> = query.chars().filter(|c| !c.is_whitespace()).collect();
    let abbreviation = letters.len() > 1
        && letters[0].is_alphabetic()
        && letters.iter().all(|c| c.is_alphanumeric());
    let words = if abbreviation { words(name) } else { vec![] };
    if !words.is_empty() && words.iter().map(|word| &word[0]).eq(&letters) {
        return Some(Kind::Initials);
    }
    if lower.contains(query) {
        return Some(Kind::Contains);
    }
    starts_of_words(&words, &letters).then_some(Kind::Words)
}

/// Splits on punctuation and inside names such as `QuickTime`, in lowercase.
fn words(name: &str) -> Vec<Vec<char>> {
    let mut words: Vec<Vec<char>> = vec![];
    let mut previous = ' ';
    for c in name.chars() {
        if c.is_alphanumeric() {
            let new_word =
                !previous.is_alphanumeric() || (c.is_uppercase() && previous.is_lowercase());
            if new_word {
                words.push(vec![]);
            }
            words.last_mut().unwrap().extend(c.to_lowercase());
        }
        previous = c;
    }
    words
}

/// Whether `letters` can be split, in order, into the starts of some `words`.
fn starts_of_words(words: &[Vec<char>], letters: &[char]) -> bool {
    letters.is_empty()
        || words.iter().enumerate().any(|(index, word)| {
            let shared = word.iter().zip(letters).take_while(|(a, b)| a == b);
            (1..=shared.count()).any(|n| starts_of_words(&words[index + 1..], &letters[n..]))
        })
}

fn best_matches(input: &str, paths: impl Iterator<Item = String>, apps: bool) -> Vec<String> {
    let query = input.trim().to_lowercase();
    if query.is_empty() {
        return vec![];
    }
    let composed_query = input.trim().nfc().collect::<String>().to_lowercase();
    let matches = if apps { app_match } else { file_match };
    // Bound memory without limiting the candidate set before scoring.
    let mut best: Vec<(Kind, f64, String)> = Vec::with_capacity(MAX_RESULTS + 1);
    for path in paths {
        let p = Path::new(&path);
        let name = if apps { p.file_stem() } else { p.file_name() };
        let Some(name) = name.and_then(|s| s.to_str()) else {
            continue;
        };
        // Finder stores "é" as "e" plus an accent, while keyboards type one character.
        // Also compare as stored and typed, so "cafe" still finds such a "Café",
        // and keep the better match.
        let composed: String = name.nfc().collect();
        let ranks = [(name, &query), (&composed, &composed_query)]
            .into_iter()
            .filter_map(|(name, query)| {
                let kind = matches(name, query)?;
                Some((kind, jaro_winkler(&name.to_lowercase(), query)))
            });
        let better = ranks.reduce(|a, b| if (b.0, -b.1) < (a.0, -a.1) { b } else { a });
        let Some((kind, score)) = better else {
            continue;
        };
        let index = best.partition_point(|(other_kind, other, existing)| {
            (*other_kind, -other, existing) < (kind, -score, &path)
        });
        if index < MAX_RESULTS {
            best.insert(index, (kind, score, path));
            best.truncate(MAX_RESULTS);
        }
    }
    best.into_iter().map(|(_, _, path)| path).collect()
}

pub fn search_apps(input: &str, locations: &[&str]) -> Vec<String> {
    let Some((root, others)) = locations.split_first() else {
        return vec![];
    };
    let apps = SearchBuilder::default()
        .location(root)
        .more_locations(others.to_vec())
        // One subfolder down, but not the helper apps in a bundle's `Contents`.
        .depth(2)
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

pub fn file_walk(root: &str, input: &str) -> Option<Walk> {
    // Trim as `best_matches` does, or the walk drops names it would match.
    let input = input.trim();
    if input.is_empty() {
        return None;
    }
    let mut search = SearchBuilder::default()
        .location(root)
        .files_and_directories()
        .ignore_case()
        .threads(2);
    // This compares names as stored, so leave accented input to `best_matches`.
    if input.is_ascii() {
        search = search.name_contains(input);
    }
    search.walk().ok()
}

pub fn rank_files(input: &str, walk: Walk) -> Vec<String> {
    let paths = walk
        .filter_map(Result::ok)
        .map(|entry| entry.into_path().to_string_lossy().into_owned());
    best_matches(input, paths, false)
}

pub async fn search_files(input: &str, request: u64) -> Vec<String> {
    let Some(walk) = file_walk("/Users/", input) else {
        return vec![];
    };
    let token = walk.cancellation_token();
    if let Some((_, old)) = FILE_SEARCH.lock().unwrap().replace((request, token)) {
        old.cancel();
    }
    let query = input.to_owned();
    let result = tauri::async_runtime::spawn_blocking(move || rank_files(&query, walk))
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

    fn apps(query: &str) -> Vec<String> {
        let names = [
            "Visual Studio Code",
            "System Settings",
            "Passwords",
            "Messages",
            "Google Chrome",
            "QuickTime Player",
            "1Password 7",
            "Code Notes",
        ];
        best_matches(query, names.map(String::from).into_iter(), true)
    }

    #[test]
    fn apps_are_found_by_initials_and_starts_of_words() {
        for (query, first) in [
            ("vsc", "Visual Studio Code"),
            ("vscode", "Visual Studio Code"),
            ("vs code", "Visual Studio Code"),
            ("gchrome", "Google Chrome"),
            ("qtp", "QuickTime Player"),
            ("ss", "System Settings"), // ahead of the "ss" inside Messages
            ("code", "Code Notes"),
            ("pass", "Passwords"),
        ] {
            assert_eq!(apps(query)[0], first, "{query}");
        }
        assert_eq!(apps("ss").len(), 4);
        assert_eq!(apps("ual"), ["Visual Studio Code"]);
    }

    #[test]
    fn abbreviations_do_not_hide_calculations_or_match_loosely() {
        for query in ["17", "1+7", "vz", "cg", "10 km to m", " "] {
            assert!(apps(query).is_empty(), "{query}");
        }
    }
}
