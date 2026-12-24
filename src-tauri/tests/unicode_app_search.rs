#[allow(dead_code)]
#[path = "../src/util/search.rs"]
mod search;

use search::search_apps;

#[test]
fn decomposed_app_names_match_composed_queries() {
    let root = tempfile::tempdir().unwrap();
    let location = root.path().to_str().unwrap();
    for (name, query) in [
        // Résumé
        ("Re\u{301}sume\u{301}.app", "r\u{e9}sum\u{e9}"),
        // 한글
        (
            "\u{1112}\u{1161}\u{11ab}\u{1100}\u{1173}\u{11af}.app",
            "\u{d55c}\u{ae00}",
        ),
        // ながい
        ("\u{306a}\u{304b}\u{3099}\u{3044}.app", "\u{304c}"),
    ] {
        let app = root.path().join(name);
        std::fs::create_dir(&app).unwrap();
        // The path must keep the name's own form, or it may not open.
        assert_eq!(
            search_apps(query, &[location]),
            [app.to_str().unwrap()],
            "{query}"
        );
    }
}

#[test]
fn decomposed_app_names_rank_by_their_better_form() {
    let root = tempfile::tempdir().unwrap();
    // École
    let app = root.path().join("E\u{301}cole.app");
    std::fs::create_dir(&app).unwrap();
    for name in ["Messages", "Reminders", "Preview", "News", "Freeform"] {
        std::fs::create_dir(root.path().join(format!("{name}.app"))).unwrap();
    }
    for query in ["e", "\u{e9}"] {
        let found = search_apps(query, &[root.path().to_str().unwrap()]);
        assert_eq!(found[0], app.to_str().unwrap(), "{query}");
    }
}
