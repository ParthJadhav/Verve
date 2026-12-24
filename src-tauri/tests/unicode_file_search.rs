#[allow(dead_code)]
#[path = "../src/util/search.rs"]
mod search;

use search::{file_walk, rank_files};

fn assert_found(name: &str, query: &str) {
    let root = tempfile::tempdir().unwrap();
    std::fs::write(root.path().join("Other.pdf"), "").unwrap();
    let file = root.path().join(name);
    std::fs::write(&file, "").unwrap();
    let walk = file_walk(root.path().to_str().unwrap(), query).unwrap();
    // The path must keep the name's own form, or it may not open.
    assert_eq!(rank_files(query, walk), [file.to_str().unwrap()], "{query}");
}

#[test]
fn decomposed_file_names_match_composed_queries() {
    // Résumé
    assert_found("Re\u{301}sume\u{301}.pdf", "r\u{e9}sum\u{e9}");
    // 한글
    assert_found(
        "\u{1112}\u{1161}\u{11ab}\u{1100}\u{1173}\u{11af}.pdf",
        "\u{d55c}\u{ae00}",
    );
    // ながい
    assert_found("\u{306a}\u{304b}\u{3099}\u{3044}.pdf", "\u{304c}");
}

#[test]
fn composed_file_names_match_decomposed_queries() {
    assert_found("R\u{e9}sum\u{e9}.pdf", "re\u{301}sume\u{301}");
}

#[test]
fn unaccented_queries_still_match_decomposed_file_names() {
    assert_found("Cafe\u{301}.pdf", "cafe");
}

#[test]
fn partial_decomposed_queries_still_match_decomposed_file_names() {
    // "tiê" is typed on the way to Tiếng, whose "ế" is stored as "e" plus two accents.
    assert_found("Tie\u{302}\u{301}ng.pdf", "tie\u{302}");
}
