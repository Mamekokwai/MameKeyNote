# Shortcut Store, Practice Mode & FAQ

## 1. Official Shortcut Store

Switch to the **Store** tab in the workbench navigation to browse and import community-maintained presets (repository: [MameKeyNote-Keymaps](https://github.com/Mamekokwai/MameKeyNote-Keymaps)):

- **Multi-Source Mirror Fallback**: Fetches in order from **Domestic Mirror (`mamekeynote.nywerya.xyz/keymaps`) → jsDelivr CDN → GitHub Raw**, verifying SHA256 content hashes on every download. When offline or all remote sources fail, it falls back to local cache with an explicit stale-cache banner.
- **Win / Mac Switching**: Preview Windows and macOS keymaps directly before importing.
- **Non-Destructive Smart Merge**: Importing into an existing app lists every conflict up front. Local bindings are preserved by default (adding only missing entries), or you can explicitly opt to overwrite.

## 2. Practice Mode

Click **Practice** in the workbench stage toolbar or an Obsidian code block header to drill muscle memory:

- **Hidden Answers**: Keycap action labels hide during practice while the prompt bar shows the target action and note. Press the physical shortcut combo (or click the target keycap) to answer with live accuracy, streak, and average speed stats.
- **Spoiler-Free Layer Hints**: Layer-routed shortcuts are verified by the logical key received by the OS. Path hints (`⟨TT(1)+T⟩`) and automatic layer reveals appear only when you click **Hint**, skip, or answer correctly—never spoiling the answer ahead of time.
- **Retry Missed**: After finishing a deck, drill only missed or hinted items in one click.

## 3. Live Key Radar

Enable **Key Radar** (press `Esc` to exit):

- Hold any physical modifier (including custom modifiers) to preview that modifier layer in real time.
- Press any key to highlight and select it immediately. On multi-layer layouts, pressing a layer-routed logical key jumps automatically to its primary layout layer, and pressing a base-layer key returns to the base layer.

## 4. Frequently Asked Questions (FAQ)

### Why are some shortcuts marked "Not in layout" or "Ctrl unavailable on path"?

- **Pink `Not in layout`**: The logical key does not exist on the current layout's base layer and is not reachable through any defined layer switch (for example, `Insert` on a 40% board). You can click **Add to layout mapping** in the workbench inspector or switch to ANSI-87; your shortcut data is never deleted.
- **Amber `Ctrl / Alt unavailable on path`**: The target key is reachable on a higher layer, but that layer overwrites or occupies the required modifier key position. This highlights combos that cannot physically be pressed with your current firmware map.

### Is it safe to edit the same JSON file from both Desktop and Obsidian?

Yes. Before saving, MameKeyNote checks the file fingerprint and performs field-level **3-way merging** when external edits are detected. If both sides modified the exact same shortcut differently, a conflict dialog lets you choose **Reload** or **Overwrite**—never silently losing data. Deleting apps moves files to the OS Recycle Bin on desktop, and corrupted JSON files open in read-only protection mode.

### Why is the Windows `.exe` installer hosted on the website instead of GitHub Releases?

Obsidian Community Plugin validation requires GitHub Releases to contain **only** the three Obsidian plugin bundle files (`main.js`, `manifest.json`, `styles.css`). Uploading `.exe` or `.msi` installers to GitHub Releases can cause automated review failures. Therefore:

- **Obsidian plugin assets** are published automatically to [GitHub Releases](https://github.com/Mamekokwai/MameKeyNote/releases);
- **Windows desktop installers** are hosted cleanly on the official website at [mamekeynote.nywerya.xyz/downloads/](https://mamekeynote.nywerya.xyz/) with 64-char SHA256 verification and versioned history.
