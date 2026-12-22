mod calculator;
pub mod icons;
pub mod menu_bar;
mod preferences;
mod search;
pub mod shortcut;

use auto_launch::AutoLaunchBuilder;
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
            &[
                "~/Applications",
                "/Applications",
                "/System/Applications",
                "/System/Applications/Utilities",
            ],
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
pub fn open_command(path: &str) {
    Command::new("open")
        .arg(path.trim())
        .spawn()
        .expect("failed to execute process");
}

#[tauri::command]
pub fn launch_on_login(enable: bool) -> bool {
    let auto = AutoLaunchBuilder::new()
        .set_app_name("verve")
        .set_app_path("/Applications/verve.app")
        .build()
        .unwrap();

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
}
