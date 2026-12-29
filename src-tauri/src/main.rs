#![warn(clippy::nursery, clippy::pedantic)]

mod ns_panel;
mod util;

use tauri::Manager;

#[allow(unused_imports)]
use window_vibrancy::{apply_vibrancy, NSVisualEffectMaterial};

use util::{
    cancel_file_search, create_preferences_if_missing, handle_input, is_login_item,
    launch_on_login, menu_bar::show_menu_bar_icon, menu_bar_icon_enabled, open_command,
    reveal_command,
};

fn main() {
    let first_launch = create_preferences_if_missing();
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            open_command,
            reveal_command,
            util::icons::get_icon,
            handle_input,
            cancel_file_search,
            is_login_item,
            launch_on_login,
            util::preferences::first_launch,
            util::shortcut::set_shortcut,
            util::menu_bar::show_menu_bar_icon,
            ns_panel::init_ns_panel,
            ns_panel::show_app,
            ns_panel::hide_app
        ])
        .setup(|app| {
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);
            let window = app.get_window("main").unwrap();
            #[cfg(target_os = "macos")]
            apply_vibrancy(&window, NSVisualEffectMaterial::HudWindow, None, Some(10.0))
                .expect("Unsupported platform! 'apply_vibrancy' is only supported on macOS");
            window.hide().unwrap();
            if menu_bar_icon_enabled() {
                show_menu_bar_icon(app.handle(), true)?;
            }
            Ok(())
        })
        .manage(ns_panel::State::default())
        .manage(util::preferences::FirstLaunch::new(first_launch))
        .manage(util::shortcut::ActiveShortcut::default())
        .manage(util::menu_bar::MenuBarIcon::default())
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
