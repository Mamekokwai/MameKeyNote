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

## 5. Real-Time Hardware Layer Switching (QMK / VIA Raw HID)

Standard USB keyboards process layer keys (`MO(1)`, `TT(1)`, `TG(1)`, `TO(1)`, `LT(1, ...)`) entirely inside keyboard firmware and **never emit OS key events** for them. As a result, regular OS-level key listeners cannot detect when you hold or toggle a hardware layer key.

If your keyboard runs QMK / VIA firmware, you can report the active layer to MameKeyNote in real time over **Raw HID (Usage Page `0xFF60`)**. Once enabled, entering **Reference Mode** on desktop automatically switches the floating keyboard to match your physical layer (such as Base / L1 / L2).

### Protocol Specification

- **Transport**: QMK Raw HID (`Usage Page: 0xFF60`, 32-byte report; on Windows, the output buffer starts with Report ID `0x00` followed by the 32-byte payload).
- **Subscription Handshake**: When entering Reference Mode, MameKeyNote sends a 32-byte query packet `[0x20, 0x00, ...]` to subscribe. **The firmware stays silent until subscribed**, so VIA and other tools continue working with zero interference.
- **Report Format** (identical for initial reply and subsequent pushes, big-endian to match VIA):

| Byte Offset | Field | Description |
| --- | --- | --- |
| `[0]` | `0x20` | Layer-state command ID |
| `[1]` | Active layer | `get_highest_layer(layer_state \| default_layer_state)`, e.g. `0`, `1`, `2` |
| `[2..5]` | `layer_state` | 32-bit big-endian unsigned integer |
| `[6..9]` | `default_layer_state` | 32-bit big-endian unsigned integer |
| `[10..31]` | Reserved | Zero-padded (`0x00`) |

### QMK Firmware Integration (Ny-43 Reference)

1. Enable VIA in your keyboard or keymap `rules.mk` (which automatically enables Raw HID on `0xFF60`):

```makefile
VIA_ENABLE = yes
```

2. Add the reporter to your keyboard source (e.g. `kb.c` with `SRC += kb.c` in `rules.mk`) or `keymap.c`:

```c
#include "raw_hid.h"
#if defined(VIA_ENABLE)
#    include "action_layer.h"
#    include "via.h"

#    define MKN_CMD_LAYER_STATE 0x20
#    define MKN_RAW_REPORT_LEN 32

static bool          layer_report_enabled = false;
static layer_state_t layer_report_sent_state;
static layer_state_t layer_report_sent_default_state;

static void mkn_fill_layer_report(uint8_t *report) {
    uint32_t active = (uint32_t)layer_state;
    uint32_t dflt   = (uint32_t)default_layer_state;

    for (uint8_t i = 0; i < MKN_RAW_REPORT_LEN; i++) {
        report[i] = 0;
    }
    report[0] = MKN_CMD_LAYER_STATE;
    report[1] = get_highest_layer(layer_state | default_layer_state);
    report[2] = (active >> 24) & 0xFF;
    report[3] = (active >> 16) & 0xFF;
    report[4] = (active >> 8) & 0xFF;
    report[5] = active & 0xFF;
    report[6] = (dflt >> 24) & 0xFF;
    report[7] = (dflt >> 16) & 0xFF;
    report[8] = (dflt >> 8) & 0xFF;
    report[9] = dflt & 0xFF;
}

// Handle only 0x20 and return false for all other VIA commands
bool via_command_kb(uint8_t *data, uint8_t length) {
    if (data[0] != MKN_CMD_LAYER_STATE) {
        return false;
    }

    layer_report_enabled            = true;
    layer_report_sent_state         = layer_state;
    layer_report_sent_default_state = default_layer_state;
    mkn_fill_layer_report(data);
    raw_hid_send(data, length);
    return true;
}

// Poll in housekeeping rather than layer_state_set_kb to avoid transient partial updates
void housekeeping_task_kb(void) {
    if (!layer_report_enabled) {
        return;
    }
    if (layer_state == layer_report_sent_state &&
        default_layer_state == layer_report_sent_default_state) {
        return;
    }

    layer_report_sent_state         = layer_state;
    layer_report_sent_default_state = default_layer_state;
    uint8_t report[MKN_RAW_REPORT_LEN];
    mkn_fill_layer_report(report);
    raw_hid_send(report, MKN_RAW_REPORT_LEN);
}
#endif
```

> If you place this code in `keymap.c` instead of keyboard-level `kb.c`, rename `housekeeping_task_kb` to `housekeeping_task_user` and ensure `via_command_kb` is not duplicated.

### Desktop Support Note

- After flashing the firmware and reconnecting the keyboard, enter **Reference Mode** in MameKeyNote Desktop and press any hardware layer key to see the overlay switch layers automatically.
- The Windows Raw HID listener (`keyboard_hid.rs`) currently ships pre-verified for **Ny-43 (`VID 0xAAAA` / `PID 0xAADA`)**; other QMK boards can implement the same `0xFF60` / `0x20` protocol.
