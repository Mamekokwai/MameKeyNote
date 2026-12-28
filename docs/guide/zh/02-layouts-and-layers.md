# 自定义配列与 QMK / VIA 多层键盘

MameKeyNote 内置标准 ANSI-87（TKL）配列，同时完整支持 **KLE 自定义几何配列** 与 **QMK / VIA 多层小配列键盘**（如 40%、60%、分体键盘）。你可以在同一份软件快捷键文件上自由切换不同物理键盘配列，快捷键文件本身不会被修改或污染。

## 1. 导入单层 KLE 自定义配列

1. 打开工作台右上方的 **配列下拉菜单**，点击底部的 **导入 KLE**。
2. 选择从 [keyboard-layout-editor.com](https://www.keyboard-layout-editor.com/) 导出的 `.json` 文件，或直接粘贴 JSON 文本。
3. 解析器会自动识别键位几何坐标（`x/y/w/h`）、ISO 回车（`x2/y2/w2/h2`）、旋转键（`r/rx/ry`）与装饰键（`d`），并自动匹配标准 `KeyboardEvent.code`。
4. 若存在未识别键或重复键，点击预览图中的对应键帽后，可直接按下物理键盘对应按键录入，或手动修改显示名与键码。
5. 保存后配列写入 `<数据目录>/layouts/<id>.json`。若后续配列文件缺失或损坏，软件会自动安全回退至 ANSI-87 并给出明确提示。

## 2. 导入 QMK / VIA 多层键盘

在「导入 KLE」弹窗顶部切换到 **VIA / QMK 多层** 标签页，可一步构建带硬件矩阵坐标与完整多层键位数据的数组。

### VIA 导入（推荐）

新建 VIA 多层配列需要**成对提供**两份标准 JSON 文件（缺一不可，避免生成无键值的空矩阵）：

1. **VIA 键盘定义文件（`*.json`）**：包含 `matrix` 行列数与 `layouts.keymap` 物理坐标（支持含 `layouts.labels` 的可选物理配列，如分裂空格 / ISO 回车）。
2. **VIA 键位备份文件（`*.layout.json`）**：从 VIA 界面 `Save + Load → Save Current Layout` 导出的多层键位备份。

导入时会自动执行以下校验与处理：

- **VID / PID 一致性校验**：当定义文件与备份文件均携带设备标识时，自动核对 `vendorId / productId` 与 `vendorProductId`，不匹配时直接拦截提示，防止误导其他键盘的备份。
- **矩阵坐标精准查表**：按 `row * cols + col` 精准映射到物理键位，自动跳过未焊接空槽。
- **非标准固件键优雅降级**：标准键（含 `KC_F13`–`KC_F24`、左右修饰键、媒体/小键盘键）映射为标准键码；灯效（`RM_*` / `RGB_*`）、系统（`RESET` / `QK_BOOT` / `MAGIC_TOGGLE_NKRO`）与宏键（`MACRO(n)`）自动保留简短可读标签（如 `RGB Tog`、`Boot`、`NKRO`、`M0`），绝不中断导入。

### QMK 导入（`info.json` + `keymap.json`）

同样需要成对提供 QMK 键盘目录下的 `info.json` 与导出的 `keymap.json`：

- 自动按 `keymap.json` 中的 `layout` 名称匹配 `info.json` 里的对应物理布局（若含多个布局也可手动切换）。
- 严格按该物理布局的按键声明顺序一一对应；键数不符时直接拒绝导入。

### 已有配列重新导入备份（VIA 改键后刷新）

如果你在 VIA 中调整了键位，无需重新建配列：

1. 在配列下拉菜单中点击已有配列右侧的 **编辑** 图标。
2. 展开顶部的 **导入 VIA / QMK 键位备份**，选择新的 `.layout.json` 或 `keymap.json`。
3. 带硬件矩阵坐标的配列会在通过 VID/PID 校验后直接刷新第 0 层基础键帽与全部 `layers` 数据，同时**完整保留原稳定键位 ID、几何坐标与手动映射**。
4. 若目标配列是无矩阵坐标的纯 KLE 配列，系统绝不静默盲配：会先剔除全层 `KC_NO` 空槽并展示高亮的 **第 0 层对齐预览**，经你核对点击「确认对齐并导入」后才写入；若有效键数仍与物理键数不符则直接拒绝并提示补充定义文件。

## 3. 多层视图、路径标签与修饰键可用性校验

当软件快捷键中的某个逻辑键（如 `F1`）不在小配列的基础层，但可通过换层键（支持 `MO`、`TT`、`TG`、`TO`、`LT`）到达时：

- **配列层分段控件**：仅在当前修饰键层确有经由换层可达的绑定时，舞台工具条才会按需出现 `基础层 | L1 (n) | L2 (n)` 切换控件，不污染普通配列。
- **层视图视觉层次**：切换到功能层（如 `L1`）后，键盘会按该层有效输出重画键帽；激活的换层键高亮显示，透明穿透键（`KC_TRNS`）在全配列下淡显，空键（`KC_NO`）虚线弱化且防误点；在稀疏/紧凑模式下仅聚焦展示激活换层键与该层原生绑定键。
- **路径小标签**：列表条目保留在原分类中，并在末尾展示简洁路径标签（例如 `⟨TT(1)+T⟩`），点击即可自动切到对应配列层并定位键帽。
- **修饰键可用性区分**：若某组合键（如 `Alt + F1`）所需修饰键在目标换层路径上被覆盖或占用，系统会将其归入警告区并标注琥珀色 **「该路径下 Alt 不可用」**，与粉红色 **「当前配列无此键」** 明确区分；若目标层用同族右修饰键（如 `KC_LCTL → KC_RCTL`）替代，仍准确判定为可用。

## 4. 配列内手动映射

若你暂未导入固件层定义，或某个按键仅在单层 KLE 上显示为「当前配列无此键」：

1. 在工作台点击该警告条目，右侧编辑栏会出现 **添加到当前配列映射** 按钮。
2. 选择换层键、换层方式（`TT` / `MO` / `TG` / `LT` / `TO`）与目标物理键位并保存。
3. 该映射仅写入当前配列文件 `layouts/<id>.json` 的 `manualMappings` 字段，**不会改动软件快捷键 JSON**；随时可在右侧编辑栏点击 **移除该配列映射** 撤销。

## 5. 换层键适配自动换层（QMK / VIA Raw HID）

普通 USB 键盘的换层键（如 `MO(1)`、`TT(1)`、`TG(1)`、`TO(1)`、`LT(1, ...)`）完全在键盘固件内部结算，**不会向操作系统发送任何按键事件**，因此电脑端常规按键监听无法感知物理换层。

如果你的键盘使用 QMK / VIA 固件，可以通过 **Raw HID（Usage Page `0xFF60`）** 主动向宿主端上报当前生效层。适配后，进入桌面端 **查阅模式** 时，按住或切换物理换层键，悬浮键盘会实时自动切换到对应的配列层（如默认层 / L1 / L2）。

### 通信协议规范

- **传输通道**：QMK Raw HID（`Usage Page: 0xFF60`，32 字节报告；Windows 写报告时缓冲区首字节为 Report ID `0x00`，后接 32 字节负载）。
- **订阅握手**：进入查阅模式时，MameKeyNote 会向键盘发送一条 32 字节查询包 `[0x20, 0x00, ...]` 触发订阅。**无人订阅时固件不会主动推包**，完全不干扰 VIA 改键工具。
- **上报格式**（查询应答与后续主动推送格式一致，大端序，与 VIA 协议保持一致）：

| 字节位置 | 含义 | 说明 |
| --- | --- | --- |
| `[0]` | `0x20` | 换层状态命令号 |
| `[1]` | 当前生效层号 | `get_highest_layer(layer_state \| default_layer_state)`，如 `0`、`1`、`2` |
| `[2..5]` | `layer_state` | 32 位大端无符号整数 |
| `[6..9]` | `default_layer_state` | 32 位大端无符号整数 |
| `[10..31]` | 保留位 | 全部补 `0x00` |

### QMK 固件接入示例（以 Ny-43 为例）

1. 在键盘或 keymap 的 `rules.mk` 中确保启用 VIA（自动开启 `0xFF60` Raw HID）：

```makefile
VIA_ENABLE = yes
```

2. 在键盘源码（如 `kb.c`，并在 `rules.mk` 中添加 `SRC += kb.c`）或 `keymap.c` 中加入以下上报逻辑：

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

// 仅拦截 0x20 命令并立即回传当前层，其余命令返回 false 交回 VIA 处理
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

// 在 housekeeping 中比对状态而非挂在 layer_state_set_kb，避免换层瞬间拿到半更新值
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

> 若放在 `keymap.c` 而非键盘级 `kb.c` 中，请将 `housekeeping_task_kb` 改为 `housekeeping_task_user`，或确认键盘级未重复定义 `via_command_kb`。

### 当前桌面端适配说明

- 刷入上述固件并重新插拔键盘后，打开 MameKeyNote 桌面端并进入 **查阅模式**，按下物理换层键即可看到悬浮键盘同步切层。
- 桌面端 Windows Raw HID 监听模块（`keyboard_hid.rs`）当前已内置验证通过 **Ny-43（`VID 0xAAAA` / `PID 0xAADA`）**；其他 QMK 键盘可按上述 `0xFF60` / `0x20` 协议完成固件适配。
