use octos_core::ui_protocol::UiNotification;
use serde_json::Value;
use std::collections::BTreeMap;
use std::io;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut fixtures: BTreeMap<String, Vec<Value>> = serde_json::from_reader(io::stdin().lock())?;
    let mut count = 0;
    for (fixture, frames) in &mut fixtures {
        for frame in frames.iter_mut().filter(|frame| !frame.is_string()) {
            let input = serde_json::from_value(frame.take())?;
            let notification = UiNotification::from_rpc_notification(input)
                .map_err(|error| format!("{fixture}: {error:?}"))?;
            *frame = serde_json::to_value(notification.into_rpc_notification()?)?;
            count += 1;
        }
    }
    if count == 0 {
        return Err("no OUP fixture notifications supplied".into());
    }
    eprintln!(
        "Core round-tripped {count} notifications in {} scenarios",
        fixtures.len()
    );
    serde_json::to_writer(io::stdout().lock(), &fixtures)?;
    Ok(())
}
