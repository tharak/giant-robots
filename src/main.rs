use bevy::prelude::*;
use bevy::window::WindowResolution;
use giant_robots::game::GamePlugin;

fn main() {
    #[cfg(target_arch = "wasm32")]
    std::panic::set_hook(Box::new(|info| {
        if let Some(document) = web_sys::window().and_then(|w| w.document())
            && let Some(error) = document.get_element_by_id("error")
        {
            error.set_text_content(Some(&format!("The game could not continue: {info}")));
            let _ = error.set_attribute("style", "display: grid");
        }
    }));
    let window = Window {
        title: "Dominion Isles".into(),
        resolution: WindowResolution::new(1280, 820),
        #[cfg(target_arch = "wasm32")]
        canvas: Some("#game".into()),
        #[cfg(target_arch = "wasm32")]
        fit_canvas_to_parent: true,
        ..default()
    };
    App::new()
        .add_plugins(DefaultPlugins.set(WindowPlugin { primary_window: Some(window), ..default() }))
        .add_plugins(GamePlugin)
        .add_systems(Startup, dev_start)
        .add_systems(Update, hide_splash)
        .run();
}

/// Developer switch: `GR_START=battle` skips the loadout screen on desktop.
fn dev_start(mut next: ResMut<NextState<giant_robots::game::Screen>>) {
    #[cfg(not(target_arch = "wasm32"))]
    if std::env::var("GR_START").is_ok_and(|v| v == "battle") {
        next.set(giant_robots::game::Screen::Battle);
    }
    #[cfg(target_arch = "wasm32")]
    let _ = &mut next;
}

/// Removes the HTML loading screen once a few frames have rendered.
fn hide_splash(mut frames: Local<u32>) {
    *frames += 1;
    #[cfg(target_arch = "wasm32")]
    if *frames == 3
        && let Some(el) = web_sys::window().and_then(|w| w.document()).and_then(|d| d.get_element_by_id("loading"))
    {
        let _ = el.set_attribute("style", "display: none");
    }
}
