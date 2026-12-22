use std::sync::Mutex;
use tauri::{AppHandle, GlobalShortcutManager, State, Wry};

pub const DEFAULT_SHORTCUT: &str = "Command+Shift+G";

/// The shortcut that currently opens Verve.
#[derive(Default)]
pub struct ActiveShortcut(Mutex<Option<String>>);

/// Rewrites a saved shortcut into one Tauri can register on macOS, or returns
/// `None`. Tauri panics on names it does not know, so nothing may reach its
/// shortcut manager without passing through here.
fn normalize(shortcut: &str) -> Option<String> {
    let mut tokens: Vec<&str> = shortcut.split('+').map(str::trim).collect();
    let key = key_name(tokens.pop()?)?;
    let mut parts = tokens
        .into_iter()
        .map(modifier_name)
        .collect::<Option<Vec<_>>>()?;
    parts.push(&key);
    Some(parts.join("+"))
}

fn modifier_name(token: &str) -> Option<&'static str> {
    Some(match token.to_uppercase().as_str() {
        "META" | "COMMAND" | "CMD" | "SUPER" | "COMMANDORCONTROL" | "COMMANDORCTRL"
        | "CMDORCONTROL" | "CMDORCTRL" => "Command",
        "CONTROL" | "CTRL" => "Control",
        "ALT" | "OPTION" => "Alt",
        "SHIFT" => "Shift",
        _ => return None,
    })
}

/// Accepts Tauri's key names and the browser's `KeyboardEvent.code` names.
fn key_name(token: &str) -> Option<String> {
    let upper = token.to_uppercase();
    let key = upper
        .strip_prefix("KEY")
        .or_else(|| upper.strip_prefix("DIGIT"))
        .unwrap_or(&upper);
    if let [byte] = key.as_bytes() {
        let known = byte.is_ascii_alphanumeric() || b"`[],=-.';/".contains(byte);
        return known.then(|| key.to_owned());
    }
    if let Some(number) = key.strip_prefix('F') {
        return matches!(number.parse(), Ok(1..=20)).then(|| key.to_owned());
    }
    let key = match key {
        "EQUAL" => "=",
        "MINUS" => "-",
        "UP" => "ArrowUp",
        "DOWN" => "ArrowDown",
        "LEFT" => "ArrowLeft",
        "RIGHT" => "ArrowRight",
        _ => [
            "Backquote",
            "Backslash",
            "BracketLeft",
            "BracketRight",
            "Comma",
            "Period",
            "Quote",
            "Semicolon",
            "Slash",
            "Space",
            "Enter",
            "Tab",
            "Backspace",
            "Delete",
            "Escape",
            "Home",
            "End",
            "PageUp",
            "PageDown",
            "ArrowUp",
            "ArrowDown",
            "ArrowLeft",
            "ArrowRight",
        ]
        .into_iter()
        .find(|name| name.eq_ignore_ascii_case(key))?,
    };
    Some(key.to_owned())
}

/// Makes `shortcut` open Verve and returns its registered spelling. The old
/// shortcut keeps working unless the new one was registered.
pub fn register(app: &AppHandle<Wry>, active: &ActiveShortcut, shortcut: &str) -> Option<String> {
    let new = normalize(shortcut)?;
    let mut active = active.0.lock().unwrap();
    if active.as_ref() == Some(&new) {
        return Some(new);
    }
    let mut manager = app.global_shortcut_manager();
    let handle = app.clone();
    if let Err(error) = manager.register(&new, move || crate::ns_panel::toggle(&handle)) {
        eprintln!("Could not register {new}: {error}");
        return None;
    }
    if let Some(old) = active.replace(new.clone()) {
        if let Err(error) = manager.unregister(&old) {
            eprintln!("Could not unregister {old}: {error}");
        }
    }
    Some(new)
}

#[tauri::command]
pub fn set_shortcut(
    app: AppHandle<Wry>,
    active: State<ActiveShortcut>,
    shortcut: &str,
) -> Result<String, String> {
    register(&app, &active, shortcut).ok_or_else(|| format!("{shortcut} cannot be used"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shortcuts_recorded_by_the_settings_page_become_registrable() {
        for (saved, registered) in [
            ("Command+Shift+G", "Command+Shift+G"),
            ("Meta+Alt+Digit1", "Command+Alt+1"),
            ("Command+Shift+Equal", "Command+Shift+="),
            ("Control+Minus", "Control+-"),
            ("Alt+Space", "Alt+Space"),
            ("cmd + option + arrowup", "Command+Alt+ArrowUp"),
            ("F19", "F19"),
        ] {
            assert_eq!(normalize(saved).as_deref(), Some(registered), "{saved}");
        }
        assert_eq!(
            normalize(DEFAULT_SHORTCUT).as_deref(),
            Some(DEFAULT_SHORTCUT)
        );
    }

    #[test]
    fn unusable_shortcuts_are_rejected_instead_of_reaching_tauri() {
        for saved in [
            "",
            "+",
            "Command+Shift+Alt",
            "Command",
            "G+Command",
            "Command+A+B",
            "Command+F21",
            "Command+Fn",
            "Command+AudioVolumeUp",
            "Command+é",
        ] {
            assert_eq!(normalize(saved), None, "{saved}");
        }
    }
}
