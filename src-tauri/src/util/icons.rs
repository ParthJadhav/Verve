use cocoa::{
    base::{id, nil},
    foundation::{NSPoint, NSRect, NSSize, NSString},
};
use objc::{class, msg_send, rc::autoreleasepool, sel, sel_impl};
use std::sync::Mutex;

/// Rows show icons at 24 points; macOS doubles this on Retina displays.
const POINTS: f64 = 32.0;
const PNG: usize = 4; // NSBitmapImageFileTypePNG

/// Returns the icon Finder shows for an app, file or folder as a data URL.
#[tauri::command]
pub async fn get_icon(path: String) -> Option<String> {
    let png = tauri::async_runtime::spawn_blocking(move || finder_icon(&path))
        .await
        .ok()??;
    Some(format!("data:image/png;base64,{}", base64::encode(png)))
}

fn finder_icon(path: &str) -> Option<Vec<u8>> {
    // Keep AppKit image work off the UI thread, but on one thread at a time.
    static APPKIT: Mutex<()> = Mutex::new(());
    let _guard = APPKIT.lock().ok()?;

    autoreleasepool(|| unsafe {
        let workspace: id = msg_send![class!(NSWorkspace), sharedWorkspace];
        let path: id = msg_send![NSString::alloc(nil).init_str(path), autorelease];
        let image: id = msg_send![workspace, iconForFile: path];
        // Picks the best size the icon has, instead of its full 1024 pixels.
        let mut rect = NSRect::new(NSPoint::new(0.0, 0.0), NSSize::new(POINTS, POINTS));
        let rect: *mut NSRect = &mut rect;
        let bitmap: id = msg_send![image, CGImageForProposedRect: rect context: nil hints: nil];
        if bitmap == nil {
            return None;
        }
        let rep: id = msg_send![class!(NSBitmapImageRep), alloc];
        let rep: id = msg_send![rep, initWithCGImage: bitmap];
        let rep: id = msg_send![rep, autorelease];
        let properties: id = msg_send![class!(NSDictionary), dictionary];
        let data: id = msg_send![rep, representationUsingType: PNG properties: properties];
        if data == nil {
            return None;
        }
        let bytes: *const u8 = msg_send![data, bytes];
        let length: usize = msg_send![data, length];
        Some(std::slice::from_raw_parts(bytes, length).to_vec())
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn apps_folders_and_file_types_get_their_own_small_icons() {
        let dir = tempfile::tempdir().unwrap();
        let file = |name: &str| {
            let path = dir.path().join(name);
            std::fs::write(&path, "").unwrap();
            path.to_str().unwrap().to_owned()
        };
        let icons = [
            "/System/Applications/Calendar.app".to_owned(),
            dir.path().to_str().unwrap().to_owned(),
            file("notes.txt"),
            file("archive.zip"),
        ]
        .map(|path| finder_icon(&path).unwrap());

        for (index, icon) in icons.iter().enumerate() {
            assert!(icon.starts_with(b"\x89PNG"));
            let width = u32::from_be_bytes(icon[16..20].try_into().unwrap());
            assert!((32..=128).contains(&width), "{width}px");
            assert!(!icons[..index].contains(icon), "icon {index} is a repeat");
        }
    }

    #[test]
    fn a_deleted_file_does_not_crash_the_icon_lookup() {
        finder_icon("/nowhere/at all.txt");
        finder_icon("");
    }
}
