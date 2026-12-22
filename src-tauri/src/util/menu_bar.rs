use std::sync::Mutex;
use tauri::{
    AppHandle, CustomMenuItem, Manager, SystemTray, SystemTrayEvent, SystemTrayHandle,
    SystemTrayMenu, SystemTrayMenuItem, Wry,
};

/// The icon while it is shown. Tauri keeps handing out removed icons by ID.
#[derive(Default)]
pub struct MenuBarIcon(Mutex<Option<SystemTrayHandle<Wry>>>);

/// Shows or removes the menu bar icon. Settings stay reachable without it by
/// pressing ⌘, in the launcher.
#[tauri::command]
pub fn show_menu_bar_icon(app: AppHandle<Wry>, visible: bool) -> Result<(), String> {
    let icon = app.state::<MenuBarIcon>();
    let mut icon = icon.0.lock().unwrap();
    if !visible {
        return icon
            .take()
            .map_or(Ok(()), |shown| shown.destroy())
            .map_err(|error| error.to_string());
    }
    if icon.is_none() {
        *icon = Some(create(&app).map_err(|error| error.to_string())?);
    }
    Ok(())
}

fn create(app: &AppHandle<Wry>) -> tauri::Result<SystemTrayHandle<Wry>> {
    let item = |name: &str| CustomMenuItem::new(name, name);
    let menu = SystemTrayMenu::new()
        .add_item(item("Show"))
        .add_item(item("Hide"))
        .add_item(item("Preferences"))
        .add_native_item(SystemTrayMenuItem::Separator)
        .add_item(item("Quit"));
    let handle = app.clone();
    SystemTray::new()
        .with_menu(menu)
        .on_event(move |event| {
            if let SystemTrayEvent::MenuItemClick { id, .. } = event {
                select(&handle, &id);
            }
        })
        .build(app)
}

fn select(app: &AppHandle<Wry>, item: &str) {
    let window = app.get_window("main").unwrap();
    match item {
        "Hide" => window.hide().unwrap(),
        "Show" => {
            window.show().unwrap();
            window.center().unwrap();
        }
        "Preferences" => {
            window.emit("PreferencesClicked", Some("Yes")).unwrap();
            window.show().unwrap();
            window.center().unwrap();
        }
        "Quit" => std::process::exit(0),
        _ => {}
    }
}
