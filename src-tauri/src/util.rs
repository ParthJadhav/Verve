mod calculator;
pub mod icons;
mod login_item;
pub mod menu_bar;
pub mod preferences;
mod search;
pub mod shortcut;

use auto_launch::{AutoLaunch, AutoLaunchBuilder};
use calculator::calculate;
use std::{process::Command, time::Instant};

pub use preferences::{create_preferences_if_missing, menu_bar_icon_enabled};
use search::{search_apps, search_files};

pub enum ResultType {
    Applications = 1,
    Files = 2,
    Calculation = 3,
}

#[tauri::command]
pub fn cancel_file_search(request: u64) {
    search::cancel(request);
}

#[tauri::command]
pub async fn handle_input(input: String, request: u64) -> (Vec<String>, f32, i32) {
    let mut result: Vec<String>;
    let mut result_type: ResultType;
    let start_time = Instant::now();
    if !input.starts_with("/") {
        result = search_apps(
            input.as_str(),
            &["~/Applications", "/Applications", "/System/Applications"],
        );
        result_type = ResultType::Applications;
    } else {
        result = search_files(input.trim_start_matches('/'), request).await;
        result_type = ResultType::Files;
    }
    if result.len() == 0 {
        let calculation_result = calculate(input.as_str());
        if calculation_result != "" {
            result.push(calculation_result);
            result_type = ResultType::Calculation;
        }
    }
    let time_taken = start_time.elapsed().as_secs_f32();
    return (result, time_taken, result_type as i32);
}

#[tauri::command]
pub async fn open_command(path: &str) -> Result<(), String> {
    run_open(&[path]).await
}

/// Selects the item in a Finder window instead of opening it.
#[tauri::command]
pub async fn reveal_command(path: &str) -> Result<(), String> {
    run_open(&["-R", path]).await
}

async fn run_open(args: &[&str]) -> Result<(), String> {
    let mut command = Command::new("open");
    command.args(args);
    let status = tauri::async_runtime::spawn_blocking(move || command.status())
        .await
        .map_err(|err| err.to_string())?
        .map_err(|err| err.to_string())?;
    if status.success() {
        Ok(())
    } else {
        Err(format!("open failed with {status}"))
    }
}

fn auto_launch() -> AutoLaunch {
    let executable = std::env::current_exe().unwrap_or_default();
    AutoLaunchBuilder::new()
        .set_app_name("verve")
        .set_app_path(login_item::bundle_path(&executable))
        .build()
        .unwrap()
}

/// Only asks macOS, so nothing changes. Runs off the main thread because the
/// answer can wait for a permission prompt.
#[tauri::command(async)]
pub fn is_login_item() -> bool {
    auto_launch().is_enabled().unwrap_or(false)
}

/// Runs off the main thread for the same reason, so callers send one request at
/// a time to keep them in order.
#[tauri::command]
pub async fn launch_on_login(enable: bool) -> bool {
    tauri::async_runtime::spawn_blocking(move || {
        let auto = auto_launch();

        if enable {
            match auto.enable() {
                Ok(_) => return true,
                Err(_) => {
                    println!("Failed");
                    false
                }
            }
        } else {
            match auto.disable() {
                Ok(_) => return true,
                Err(_) => return false,
            }
        }
    })
    .await
    .unwrap_or(false)
}
