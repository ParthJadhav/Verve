#[allow(dead_code)]
#[path = "../src/util/search.rs"]
mod search;

use search::{file_walk, rank_files};

fn assert_only_found(files: [&str; 2], query: &str, expected: &str) {
    let root = tempfile::tempdir().unwrap();
    for name in files {
        std::fs::write(root.path().join(name), "").unwrap();
    }
    let walk = file_walk(root.path().to_str().unwrap(), query).unwrap();
    let expected = root.path().join(expected);
    assert_eq!(
        rank_files(query, walk),
        [expected.to_str().unwrap()],
        "{query:?}"
    );
}

#[test]
fn spaces_around_a_file_query_are_ignored() {
    for query in [" report", "report ", "  report  "] {
        assert_only_found(["report.pdf", "other.pdf"], query, "report.pdf");
    }
}

#[test]
fn spaces_inside_a_file_query_still_count() {
    assert_only_found(
        ["annual report.pdf", "annualreport.pdf"],
        " annual report ",
        "annual report.pdf",
    );
}

#[test]
fn blank_file_queries_do_not_start_a_walk() {
    let root = tempfile::tempdir().unwrap();
    for query in ["", "  "] {
        assert!(
            file_walk(root.path().to_str().unwrap(), query).is_none(),
            "{query:?}"
        );
    }
}
