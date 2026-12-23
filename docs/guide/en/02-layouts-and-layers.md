# Custom Layouts & QMK / VIA Multi-Layer Keyboards

MameKeyNote ships with a standard ANSI-87 (TKL) layout and supports both **single-layer KLE layouts** and **QMK / VIA multi-layer compact keyboards** (such as 40%, 60%, and split boards). Switching physical layouts never modifies or pollutes your app shortcut JSON files.

## 1. Importing a Single-Layer KLE Layout

1. Open the **Layout** dropdown in the workbench and click **Import KLE** at the bottom.
2. Select a `.json` file exported from [keyboard-layout-editor.com](https://www.keyboard-layout-editor.com/) or paste the JSON text directly.
3. The parser automatically handles geometry (`x/y/w/h`), ISO Enter (`x2/y2/w2/h2`), rotated keys (`r/rx/ry`), and decals (`d`), while matching standard `KeyboardEvent.code` values.
4. For any unmatched or duplicate key, click it in the preview and press the physical key on your keyboard to record its code, or edit the label and code manually.
5. Saved layouts are stored in `<dataDir>/layouts/<id>.json`. If a custom layout file is missing or corrupted later, MameKeyNote safely falls back to ANSI-87 with a clear warning.

## 2. Importing QMK / VIA Multi-Layer Keyboards

Switch to the **VIA / QMK Layers** tab at the top of the layout import modal to build a multi-layer layout with hardware matrix coordinates in one step.

### VIA Import (Recommended)

Creating a new VIA multi-layer layout requires **both** standard JSON files as a pair (so you never end up with an empty `0,0` matrix):

1. **VIA Keyboard Definition (`*.json`)**: Contains `matrix` dimensions and `layouts.keymap` geometry (supports optional `layouts.labels` physical variants such as split spacebar or ISO Enter).
2. **VIA Keymap Backup (`*.layout.json`)**: Exported from VIA via **Save + Load → Save Current Layout**.

During import, MameKeyNote automatically performs:

- **VID / PID Verification**: Compares `vendorId / productId` against `vendorProductId` whenever both are present, blocking mismatched backups with a clear error.
- **Matrix-Exact Lookup**: Maps every physical key via `row * cols + col` and automatically skips unpopulated matrix slots.
- **Graceful Firmware Key Fallback**: Standard keys (including `KC_F13`–`KC_F24`, left/right modifiers, media, and numpad keys) map to standard codes; lighting (`RM_*` / `RGB_*`), system (`RESET` / `QK_BOOT` / `MAGIC_TOGGLE_NKRO`), and macro keys (`MACRO(n)`) receive concise readable labels (`RGB Tog`, `Boot`, `NKRO`, `M0`) without interrupting import.

### QMK Import (`info.json` + `keymap.json`)

Provide both your keyboard's `info.json` and exported `keymap.json`:

- Automatically selects the physical layout in `info.json` matching `keymap.json`'s `layout` field (with manual selection when multiple layouts exist).
- Aligns keys strictly by the physical layout's key order and rejects mismatched key counts.

### Re-Importing a Backup onto an Existing Layout

After remapping keys in VIA, you do not need to recreate the layout:

1. Click the **Edit** icon next to the layout in the Layout dropdown.
2. Expand **Import VIA / QMK keymap backup** at the top and choose the updated `.layout.json` or `keymap.json`.
3. Layouts with hardware `matrix` coordinates verify VID/PID and refresh Layer 0 keycaps plus all `layers` while **preserving original geometry, stable key IDs, `viaMeta`, and `manualMappings`**.
4. For matrix-less pure KLE layouts, MameKeyNote never silently aligns by index: it removes all-layer `KC_NO` empty slots and displays a highlighted **Layer 0 alignment preview** requiring explicit confirmation (and rejects imports when active slot counts do not match physical key counts).

## 3. Layer Switcher, Path Badges & Modifier Availability

When an app shortcut targets a logical key (such as `F1`) that sits on a higher layer reachable via `MO`, `TT`, `TG`, `TO`, or `LT`:

- **On-Demand Layout Layer Switcher**: A compact `Base | L1 (n) | L2 (n)` segmented control appears in the stage toolbar only when the active modifier layer actually contains layer-routed bindings.
- **Clear Visual Hierarchy**: Switching to `L1` redraws keycaps with that layer's effective output—highlighting the active layer-switch key, dimming transparent (`KC_TRNS`) keys in full view, and muting blocked (`KC_NO`) keys to prevent accidental clicks. In compact/sparse mode, non-base layers focus strictly on the active layer-switch key and native bound keys of that layer.
- **Path Badges**: Bound shortcuts stay in their original category with a concise path badge such as `⟨TT(1)+T⟩`. Clicking the item switches directly to the target layer and selects the key.
- **Modifier Availability Check**: If a combo (such as `Alt + F1`) requires a modifier that is overwritten or occupied on the target layer, MameKeyNote flags it in amber (**`Alt unavailable on path`**) rather than pink (**`Not in layout`**). Same-family right-side replacements (such as `KC_LCTL → KC_RCTL`) are accurately recognized as available.

## 4. Manual Layer Mappings

If you have not imported firmware layers yet and a key shows as **Not in layout**:

1. Click the warning item in the workbench and click **Add to layout mapping** in the right inspector.
2. Choose the layer trigger key, switch mode (`TT` / `MO` / `TG` / `LT` / `TO`), and target physical key.
3. The mapping is saved only to `manualMappings` inside `layouts/<id>.json`—never touching your app shortcut JSON—and can be removed anytime via **Remove layout mapping**.
