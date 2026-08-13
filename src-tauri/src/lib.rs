mod app_config;
mod db;

#[cfg(target_os = "macos")]
mod macos_window;

use serde::Serialize;
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager};

/// Must match `TRAY_ID` in `src/tray.ts`.
const TRAY_ID: &str = "okorunner-main-tray";

/// Emitted when the pointer enters the tray icon so JS can refresh the menu.
const TRAY_HOVER_EVENT: &str = "okorunner-tray-hover";

#[derive(Clone, Serialize)]
struct EmptyPayload {}

#[tauri::command]
fn raise_app_window(app: tauri::AppHandle, label: String) -> Result<(), String> {
    let window = app
        .get_webview_window(&label)
        .ok_or_else(|| format!("window not found: {label}"))?;

    #[cfg(target_os = "macos")]
    macos_window::raise_window(&window).map_err(|error| error.to_string())?;
    Ok(())
}

#[tauri::command]
fn quit_app(app: tauri::AppHandle) {
    app.exit(0);
}

#[tauri::command]
fn show_tray_menu(app: tauri::AppHandle) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    macos_window::activate_app();

    let tray = app
        .tray_by_id(TRAY_ID)
        .ok_or_else(|| "tray icon not found".to_string())?;

    tray.with_inner_tray_icon(|inner| {
        inner.show_menu();
    })
    .map_err(|error| error.to_string())?;

    Ok(())
}

#[tauri::command]
fn get_database_location(app: tauri::AppHandle) -> Result<app_config::DatabaseLocationInfo, String> {
    app_config::database_location_info(&app)
}

#[tauri::command]
fn set_database_path_copy(app: tauri::AppHandle, path: String) -> Result<(), String> {
    app_config::set_database_path_copy(&app, path)
}

#[tauri::command]
fn set_database_path_open(app: tauri::AppHandle, path: String) -> Result<(), String> {
    app_config::set_database_path_open(&app, path)
}

#[tauri::command]
fn reset_database_location(app: tauri::AppHandle) -> Result<(), String> {
    app_config::reset_database_location(&app)
}

fn open_manage_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("manage") {
        let _ = window.show();
        let _ = window.unminimize();
        #[cfg(target_os = "macos")]
        let _ = macos_window::raise_window(&window);
        let _ = window.center();
        let _ = window.set_focus();
    }
}

fn register_tray_icon(app: &tauri::App) -> tauri::Result<()> {
    // Create the status item in Rust with a real menu and native left-click
    // display. Menu.popup() from the hidden Accessory webview is unreliable on
    // macOS; NSStatusItem.performClick is the path that works.
    let icon = Image::from_bytes(include_bytes!("../icons/tray.png"))?;

    let loading = MenuItem::with_id(
        app,
        "loading",
        "提案を準備しています…",
        false,
        None::<&str>,
    )?;
    let manage = MenuItem::with_id(app, "manage", "設定を開く", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "終了", true, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(app, &[&loading, &sep1, &manage, &sep2, &quit])?;

    TrayIconBuilder::with_id(TRAY_ID)
        .icon(icon)
        .menu(&menu)
        .tooltip("やる気起こrunner")
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "quit" => app.exit(0),
            "manage" => open_manage_window(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| match event {
            TrayIconEvent::Enter { .. } => {
                let _ = tray.app_handle().emit(TRAY_HOVER_EVENT, EmptyPayload {});
            }
            TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Down,
                ..
            } => {
                #[cfg(target_os = "macos")]
                macos_window::activate_app();
            }
            _ => {}
        })
        .build(app)?;

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations(db::DATABASE_URL, db::migrations())
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            raise_app_window,
            quit_app,
            show_tray_menu,
            get_database_location,
            set_database_path_copy,
            set_database_path_open,
            reset_database_location
        ])
        .setup(|app| {
            // Apply custom DB symlink before any webview loads SQLite.
            app_config::apply_database_location(app.handle())?;

            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            register_tray_icon(app)?;

            #[cfg(target_os = "macos")]
            for label in ["main", "manage"] {
                if let Some(window) = app.get_webview_window(label) {
                    macos_window::configure_popover_for_active_space(&window)?;
                }
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("failed to run Tauri application")
}
