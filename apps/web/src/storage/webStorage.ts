import {
  importViaLayoutPair,
  parseCustomLayoutJson,
  parseKeymapJson,
  serializeCustomLayout,
  serializeKeymap,
  validateKeymap,
  type KeyboardLayout,
  type Keymap,
  type ResolvedLocale,
  type Storage,
} from "@mamekeynote/core";

export type DemoAppId =
  | "premiere"
  | "photoshop"
  | "blender"
  | "vscode"
  | "figma"
  | "ny43";

export interface DemoAppMeta {
  readonly id: DemoAppId;
  readonly label: string;
  readonly labelEn?: string;
}

export const DEMO_APPS: readonly DemoAppMeta[] = [
  { id: "premiere", label: "Premiere Pro" },
  { id: "photoshop", label: "Photoshop" },
  { id: "blender", label: "Blender" },
  { id: "vscode", label: "VS Code" },
  { id: "figma", label: "Figma" },
  { id: "ny43", label: "NY43 (40% 多层)", labelEn: "NY43 (40% Layered)" },
];

const DEMO_NY43_VIA_DEF = {
  name: "Ny-43",
  vendorId: "0xAAAA",
  productId: "0xAADA",
  menus: ["qmk_rgb_matrix"],
  keycodes: ["qmk_lighting"],
  matrix: { rows: 4, cols: 12 },
  layouts: {
    keymap: [
      ["0,0", "0,1", "0,2", "0,3", "0,4", "0,5", "0,6", "0,7", "0,8", "0,9", "0,10", "0,11"],
      [{ w: 1.25 }, "1,0", "1,1", "1,2", "1,3", "1,4", "1,5", "1,6", "1,7", "1,8", "1,9", { w: 1.75 }, "1,10"],
      [{ w: 1.75 }, "2,0", "2,1", "2,2", "2,3", "2,4", "2,5", "2,6", "2,7", { w: 1.25 }, "2,8", "2,9", "2,10"],
      ["3,0", "3,1", "3,2", { w: 2.75 }, "3,3", { w: 2.25 }, "3,5", "3,6", "3,7", "3,8", "3,9"],
    ],
  },
};

const DEMO_NY43_VIA_BACKUP = {
  name: "Ny-43",
  vendorProductId: 2863311578,
  macros: ["{KC_F24}", "{KC_F13}"],
  layers: [
    [
      "KC_ESC", "KC_Q", "KC_W", "KC_E", "KC_R", "KC_T", "KC_Y", "KC_U", "KC_I", "KC_O", "KC_P", "KC_BSPC",
      "KC_TAB", "KC_A", "KC_S", "KC_D", "KC_F", "KC_G", "KC_H", "KC_J", "KC_K", "KC_L", "KC_ENT", "KC_NO",
      "KC_LSFT", "KC_Z", "KC_X", "KC_C", "KC_V", "KC_B", "KC_N", "KC_M", "KC_COMM", "KC_UP", "KC_DOT", "KC_NO",
      "KC_LCTL", "KC_LGUI", "KC_LALT", "KC_SPC", "KC_NO", "TT(1)", "TT(2)", "KC_LEFT", "KC_DOWN", "KC_RGHT", "KC_NO", "KC_NO",
    ],
    [
      "KC_GRV", "KC_7", "KC_8", "KC_9", "KC_MINS", "KC_F1", "KC_F2", "KC_F3", "KC_F4", "KC_LBRC", "KC_RBRC", "KC_BSPC",
      "KC_CAPS", "KC_4", "KC_5", "KC_6", "KC_EQL", "KC_F5", "KC_F6", "KC_F7", "KC_SCLN", "KC_QUOT", "KC_ENT", "KC_NO",
      "KC_RSFT", "KC_1", "KC_2", "KC_3", "KC_PDOT", "KC_F8", "KC_F9", "KC_F10", "KC_SLSH", "KC_PGUP", "KC_BSLS", "KC_NO",
      "KC_RCTL", "KC_ENT", "KC_0", "KC_SPC", "KC_NO", "TT(1)", "KC_F11", "KC_F12", "KC_PGDN", "KC_DEL", "KC_NO", "KC_NO",
    ],
    [
      "TO(0)", "RM_SPDU", "RM_SPDD", "KC_BRIU", "KC_BRID", "KC_F13", "KC_F14", "KC_F15", "KC_F16", "KC_F17", "KC_F18", "KC_F19",
      "KC_NLCK", "RM_TOGG", "RM_PREV", "RM_NEXT", "RM_HUEU", "RM_HUED", "RM_SATU", "RM_SATD", "RM_VALU", "RM_VALD", "RESET", "KC_NO",
      "KC_TRNS", "KC_PSCR", "KC_CUT", "KC_COPY", "KC_PASTE", "MAGIC_TOGGLE_NKRO", "MACRO(0)", "MACRO(1)", "KC_MPLY", "KC_VOLU", "KC_MUTE", "KC_NO",
      "KC_F20", "KC_F21", "KC_F22", "KC_F23", "KC_NO", "KC_F24", "TT(2)", "KC_MPRV", "KC_VOLD", "KC_MNXT", "KC_NO", "KC_NO",
    ],
  ],
  encoders: [],
};

export const DEMO_NY43_LAYOUT: KeyboardLayout = importViaLayoutPair(
  DEMO_NY43_VIA_DEF,
  DEMO_NY43_VIA_BACKUP,
).layout;

export const DEMO_CUSTOM_LAYOUTS: Readonly<Record<string, KeyboardLayout>> = {
  [DEMO_NY43_LAYOUT.id]: DEMO_NY43_LAYOUT,
};

const DEMO_PREMIERE_ZH: Keymap = {
  version: 1,
  app: "Premiere Pro",
  layout: "ansi-87",
  bindings: [
    { mods: [], code: "KeyV", action: "选择工具", note: "默认箭头选择工具", category: "工具" },
    { mods: [], code: "KeyC", action: "剃刀工具", note: "剪切时间轴素材", category: "工具" },
    { mods: [], code: "KeyA", action: "向前选择", note: "选择轨道前方全部素材", category: "工具" },
    { mods: [], code: "KeyB", action: "波纹编辑", note: "调整入出点并自动吸附", category: "工具" },
    { mods: [], code: "KeyR", action: "比率拉伸", note: "拖拽改变片段播放速度", category: "工具" },
    { mods: [], code: "KeyY", action: "外滑工具", note: "不改位置滑动源入出点", category: "工具" },
    { mods: [], code: "KeyP", action: "钢笔工具", note: "添加或调整关键帧曲线", category: "工具" },
    { mods: [], code: "KeyH", action: "抓手工具", note: "拖拽平移时间轴视图", category: "工具" },
    { mods: [], code: "KeyI", action: "标记入点", note: "设置序列或素材入点", category: "标记" },
    { mods: [], code: "KeyO", action: "标记出点", note: "设置序列或素材出点", category: "标记" },
    { mods: [], code: "KeyM", action: "添加标记", note: "在播放头处插入标记", category: "标记" },
    { mods: [], code: "KeyJ", action: "倒放加速", note: "连续按加速倒放预览", category: "播放" },
    { mods: [], code: "KeyK", action: "停止播放", note: "暂停当前时间轴播放", category: "播放" },
    { mods: [], code: "KeyL", action: "正放加速", note: "连续按加速正向预览", category: "播放" },
    { mods: [], code: "Space", action: "播放暂停", note: "切换时间轴播放与暂停", category: "播放" },
    { mods: ["Ctrl"], code: "KeyK", action: "添加编辑", note: "在播放头位置快速切开轨道", category: "剪辑" },
    { mods: ["Ctrl"], code: "KeyS", action: "保存项目", note: "保存当前 prproj 工程", category: "文件" },
    { mods: ["Ctrl"], code: "KeyM", action: "导出媒体", note: "打开视频渲染导出面板", category: "文件" },
    { mods: ["Ctrl"], code: "KeyZ", action: "撤销操作", note: "", category: "编辑" },
    { mods: ["Ctrl"], code: "KeyD", action: "视频过渡", note: "应用默认视频转场效果", category: "效果" },
    { mods: ["Ctrl", "Shift"], code: "KeyZ", action: "重做操作", note: "", category: "编辑" },
    { mods: ["Ctrl", "Shift"], code: "KeyD", action: "音频过渡", note: "应用默认恒定功率过渡", category: "效果" },
    { mods: ["Alt"], code: "ArrowUp", action: "上移轨道", note: "将选中片段上移一层轨道", category: "剪辑" },
    { mods: ["Alt"], code: "ArrowDown", action: "下移轨道", note: "将选中片段下移一层轨道", category: "剪辑" },
  ],
};

const DEMO_PREMIERE_EN: Keymap = {
  version: 1,
  app: "Premiere Pro",
  layout: "ansi-87",
  bindings: [
    { mods: [], code: "KeyV", action: "Select", note: "Selection Tool", category: "Tools" },
    { mods: [], code: "KeyC", action: "Razor", note: "Razor Tool for cutting clips", category: "Tools" },
    { mods: [], code: "KeyA", action: "Track Fwd", note: "Track Select Forward Tool", category: "Tools" },
    { mods: [], code: "KeyB", action: "Ripple", note: "Ripple Edit Tool", category: "Tools" },
    { mods: [], code: "KeyR", action: "Rate Str", note: "Rate Stretch Tool", category: "Tools" },
    { mods: [], code: "KeyY", action: "Slip", note: "Slip Tool", category: "Tools" },
    { mods: [], code: "KeyP", action: "Pen", note: "Pen Tool for keyframes", category: "Tools" },
    { mods: [], code: "KeyH", action: "Hand", note: "Hand Tool for timeline pan", category: "Tools" },
    { mods: [], code: "KeyI", action: "Mark In", note: "Set In point at playhead", category: "Markers" },
    { mods: [], code: "KeyO", action: "Mark Out", note: "Set Out point at playhead", category: "Markers" },
    { mods: [], code: "KeyM", action: "Marker", note: "Add marker at playhead", category: "Markers" },
    { mods: [], code: "KeyJ", action: "Shuttle L", note: "Shuttle Left (reverse)", category: "Playback" },
    { mods: [], code: "KeyK", action: "Stop", note: "Shuttle Stop", category: "Playback" },
    { mods: [], code: "KeyL", action: "Shuttle R", note: "Shuttle Right (forward)", category: "Playback" },
    { mods: [], code: "Space", action: "Play/Stop", note: "Toggle timeline playback", category: "Playback" },
    { mods: ["Ctrl"], code: "KeyK", action: "Add Edit", note: "Cut selected tracks at playhead", category: "Edit" },
    { mods: ["Ctrl"], code: "KeyS", action: "Save", note: "Save project", category: "File" },
    { mods: ["Ctrl"], code: "KeyM", action: "Export", note: "Export Media dialog", category: "File" },
    { mods: ["Ctrl"], code: "KeyZ", action: "Undo", note: "", category: "Edit" },
    { mods: ["Ctrl"], code: "KeyD", action: "Vid Trans", note: "Apply default video transition", category: "Effects" },
    { mods: ["Ctrl", "Shift"], code: "KeyZ", action: "Redo", note: "", category: "Edit" },
    { mods: ["Ctrl", "Shift"], code: "KeyD", action: "Aud Trans", note: "Apply default audio transition", category: "Effects" },
    { mods: ["Alt"], code: "ArrowUp", action: "Nudge Up", note: "Move clip up one track", category: "Edit" },
    { mods: ["Alt"], code: "ArrowDown", action: "Nudge Dn", note: "Move clip down one track", category: "Edit" },
  ],
};

const DEMO_PHOTOSHOP_ZH: Keymap = {
  version: 1,
  app: "Photoshop",
  layout: "ansi-87",
  bindings: [
    { mods: [], code: "KeyV", action: "移动工具", note: "移动图层或选区内容", category: "工具" },
    { mods: [], code: "KeyM", action: "选框工具", note: "矩形 / 椭圆选框", category: "选区" },
    { mods: [], code: "KeyL", action: "套索工具", note: "自由 / 多边形 / 磁性套索", category: "选区" },
    { mods: [], code: "KeyW", action: "快速选择", note: "对象选择 / 魔棒工具", category: "选区" },
    { mods: [], code: "KeyC", action: "裁剪工具", note: "裁切画布尺寸", category: "工具" },
    { mods: [], code: "KeyI", action: "吸管工具", note: "拾取画面前景色", category: "工具" },
    { mods: [], code: "KeyJ", action: "修复画笔", note: "污点修复 / 修补工具", category: "修饰" },
    { mods: [], code: "KeyB", action: "画笔工具", note: "绘制笔触或蒙版", category: "绘制" },
    { mods: [], code: "KeyS", action: "仿制图章", note: "按住 Alt 取样仿制", category: "修饰" },
    { mods: [], code: "KeyE", action: "橡皮擦", note: "擦除当前图层像素", category: "绘制" },
    { mods: [], code: "KeyG", action: "渐变填充", note: "渐变 / 油漆桶工具", category: "绘制" },
    { mods: [], code: "KeyP", action: "钢笔工具", note: "绘制矢量路径与锚点", category: "矢量" },
    { mods: [], code: "KeyT", action: "文字工具", note: "输入横排或直排文字", category: "矢量" },
    { mods: [], code: "KeyU", action: "形状工具", note: "矩形 / 圆角 / 椭圆矢量形状", category: "矢量" },
    { mods: [], code: "KeyH", action: "抓手工具", note: "拖动画布平移视图", category: "视图" },
    { mods: [], code: "KeyZ", action: "缩放工具", note: "放大或缩小画布", category: "视图" },
    { mods: ["Ctrl"], code: "KeyT", action: "自由变换", note: "缩放、旋转、斜切图层", category: "变换" },
    { mods: ["Ctrl"], code: "KeyJ", action: "复制图层", note: "通过拷贝新建图层", category: "图层" },
    { mods: ["Ctrl"], code: "KeyD", action: "取消选区", note: "清除当前蚂蚁线选区", category: "选区" },
    { mods: ["Ctrl"], code: "KeyL", action: "色阶调整", note: "打开色阶对话框", category: "调色" },
    { mods: ["Ctrl"], code: "KeyM", action: "曲线调整", note: "打开曲线对话框", category: "调色" },
    { mods: ["Ctrl"], code: "KeyS", action: "保存文件", note: "", category: "文件" },
    { mods: ["Ctrl", "Shift"], code: "KeyN", action: "新建图层", note: "弹出新建图层设置", category: "图层" },
    { mods: ["Ctrl", "Shift"], code: "KeyI", action: "反选选区", note: "反转当前选区范围", category: "选区" },
    { mods: ["Ctrl", "Shift"], code: "KeyS", action: "另存为", note: "另存为 PSD / PNG / JPG", category: "文件" },
  ],
};

const DEMO_PHOTOSHOP_EN: Keymap = {
  version: 1,
  app: "Photoshop",
  layout: "ansi-87",
  bindings: [
    { mods: [], code: "KeyV", action: "Move", note: "Move Tool", category: "Tools" },
    { mods: [], code: "KeyM", action: "Marquee", note: "Rectangular / Elliptical Marquee", category: "Select" },
    { mods: [], code: "KeyL", action: "Lasso", note: "Lasso / Polygonal / Magnetic", category: "Select" },
    { mods: [], code: "KeyW", action: "Quick Sel", note: "Object / Quick Select / Magic Wand", category: "Select" },
    { mods: [], code: "KeyC", action: "Crop", note: "Crop Tool", category: "Tools" },
    { mods: [], code: "KeyI", action: "Eyedrop", note: "Eyedropper Tool", category: "Tools" },
    { mods: [], code: "KeyJ", action: "Spot Heal", note: "Spot Healing Brush", category: "Retouch" },
    { mods: [], code: "KeyB", action: "Brush", note: "Brush Tool", category: "Paint" },
    { mods: [], code: "KeyS", action: "Clone", note: "Clone Stamp Tool", category: "Retouch" },
    { mods: [], code: "KeyE", action: "Eraser", note: "Eraser Tool", category: "Paint" },
    { mods: [], code: "KeyG", action: "Gradient", note: "Gradient / Paint Bucket", category: "Paint" },
    { mods: [], code: "KeyP", action: "Pen", note: "Pen Tool", category: "Vector" },
    { mods: [], code: "KeyT", action: "Type", note: "Horizontal Type Tool", category: "Vector" },
    { mods: [], code: "KeyU", action: "Shape", note: "Rectangle / Ellipse Shape", category: "Vector" },
    { mods: [], code: "KeyH", action: "Hand", note: "Hand Tool", category: "View" },
    { mods: [], code: "KeyZ", action: "Zoom", note: "Zoom Tool", category: "View" },
    { mods: ["Ctrl"], code: "KeyT", action: "Transform", note: "Free Transform", category: "Edit" },
    { mods: ["Ctrl"], code: "KeyJ", action: "Dup Layer", note: "Layer via Copy", category: "Layer" },
    { mods: ["Ctrl"], code: "KeyD", action: "Deselect", note: "Clear active selection", category: "Select" },
    { mods: ["Ctrl"], code: "KeyL", action: "Levels", note: "Levels adjustment", category: "Color" },
    { mods: ["Ctrl"], code: "KeyM", action: "Curves", note: "Curves adjustment", category: "Color" },
    { mods: ["Ctrl"], code: "KeyS", action: "Save", note: "Save document", category: "File" },
    { mods: ["Ctrl", "Shift"], code: "KeyN", action: "New Layer", note: "Create new layer", category: "Layer" },
    { mods: ["Ctrl", "Shift"], code: "KeyI", action: "Invert", note: "Invert selection", category: "Select" },
    { mods: ["Ctrl", "Shift"], code: "KeyS", action: "Save As", note: "Save copy / export", category: "File" },
  ],
};

const DEMO_BLENDER_ZH: Keymap = {
  version: 1,
  app: "Blender",
  layout: "ansi-87",
  bindings: [
    { mods: [], code: "KeyG", action: "移动物体", note: "Grab，可接 X/Y/Z 锁轴", category: "变换" },
    { mods: [], code: "KeyR", action: "旋转物体", note: "Rotate，双击 R 轨迹球旋转", category: "变换" },
    { mods: [], code: "KeyS", action: "缩放物体", note: "Scale，按 Shift+轴排除该轴", category: "变换" },
    { mods: [], code: "KeyE", action: "挤出网格", note: "编辑模式下沿法线挤出", category: "建模" },
    { mods: [], code: "KeyI", action: "内插面", note: "编辑模式下内插选定面", category: "建模" },
    { mods: [], code: "KeyF", action: "填充面", note: "连接选中顶点或边成面", category: "建模" },
    { mods: [], code: "KeyX", action: "删除菜单", note: "删除物体、顶点、边或面", category: "编辑" },
    { mods: [], code: "KeyH", action: "隐藏选中", note: "临时隐藏选中元素", category: "视图" },
    { mods: [], code: "KeyA", action: "全选", note: "选中当前视图全部元素", category: "选择" },
    { mods: [], code: "KeyZ", action: "着色饼图", note: "切换线框 / 实体 / 材质预览 / 渲染", category: "视图" },
    { mods: [], code: "Tab", action: "编辑模式", note: "在物体模式与编辑模式间切换", category: "模式" },
    { mods: [], code: "F12", action: "渲染图像", note: "按当前相机渲染静帧", category: "渲染" },
    { mods: ["Ctrl"], code: "KeyB", action: "倒角工具", note: "对选中边倒角（滚轮增减段数）", category: "建模" },
    { mods: ["Ctrl"], code: "KeyR", action: "循环切割", note: "添加环形循环边", category: "建模" },
    { mods: ["Ctrl"], code: "KeyJ", action: "合并物体", note: "将多个选中网格合并为一个", category: "物体" },
    { mods: ["Ctrl"], code: "KeyP", action: "设父级", note: "建立物体父子层级关系", category: "物体" },
    { mods: ["Ctrl"], code: "KeyS", action: "保存工程", note: "保存 .blend 文件", category: "文件" },
    { mods: ["Shift"], code: "KeyA", action: "添加菜单", note: "添加网格、灯光、相机等", category: "创建" },
    { mods: ["Shift"], code: "KeyD", action: "复制物体", note: "复制选中元素并进入移动", category: "编辑" },
    { mods: ["Alt"], code: "KeyH", action: "取消隐藏", note: "恢复显示所有已隐藏元素", category: "视图" },
    { mods: ["Alt"], code: "KeyG", action: "重置位置", note: "清除物体位移归零", category: "变换" },
    { mods: ["Alt"], code: "KeyR", action: "重置旋转", note: "清除物体旋转归零", category: "变换" },
  ],
};

const DEMO_BLENDER_EN: Keymap = {
  version: 1,
  app: "Blender",
  layout: "ansi-87",
  bindings: [
    { mods: [], code: "KeyG", action: "Grab", note: "Move selection (press X/Y/Z to lock axis)", category: "Transform" },
    { mods: [], code: "KeyR", action: "Rotate", note: "Rotate selection (double-tap R for trackball)", category: "Transform" },
    { mods: [], code: "KeyS", action: "Scale", note: "Scale selection", category: "Transform" },
    { mods: [], code: "KeyE", action: "Extrude", note: "Extrude faces or edges in Edit Mode", category: "Model" },
    { mods: [], code: "KeyI", action: "Inset", note: "Inset selected faces", category: "Model" },
    { mods: [], code: "KeyF", action: "Fill Face", note: "Create edge or face from vertices", category: "Model" },
    { mods: [], code: "KeyX", action: "Delete", note: "Open delete menu", category: "Edit" },
    { mods: [], code: "KeyH", action: "Hide", note: "Hide selected objects or geometry", category: "View" },
    { mods: [], code: "KeyA", action: "Select All", note: "Select all items in viewport", category: "Select" },
    { mods: [], code: "KeyZ", action: "Shading", note: "Viewport shading pie menu", category: "View" },
    { mods: [], code: "Tab", action: "Edit Mode", note: "Toggle Object / Edit Mode", category: "Mode" },
    { mods: [], code: "F12", action: "Render", note: "Render active camera image", category: "Render" },
    { mods: ["Ctrl"], code: "KeyB", action: "Bevel", note: "Bevel selected edges (scroll for segments)", category: "Model" },
    { mods: ["Ctrl"], code: "KeyR", action: "Loop Cut", note: "Loop Cut and Slide", category: "Model" },
    { mods: ["Ctrl"], code: "KeyJ", action: "Join", note: "Join selected objects into active", category: "Object" },
    { mods: ["Ctrl"], code: "KeyP", action: "Parent", note: "Set parent object", category: "Object" },
    { mods: ["Ctrl"], code: "KeyS", action: "Save", note: "Save .blend file", category: "File" },
    { mods: ["Shift"], code: "KeyA", action: "Add Menu", note: "Add mesh, light, or camera", category: "Create" },
    { mods: ["Shift"], code: "KeyD", action: "Duplicate", note: "Duplicate selection", category: "Edit" },
    { mods: ["Alt"], code: "KeyH", action: "Unhide", note: "Reveal all hidden items", category: "View" },
    { mods: ["Alt"], code: "KeyG", action: "Clear Loc", note: "Reset object location", category: "Transform" },
    { mods: ["Alt"], code: "KeyR", action: "Clear Rot", note: "Reset object rotation", category: "Transform" },
  ],
};

const DEMO_VSCODE_ZH: Keymap = {
  version: 1,
  app: "VS Code",
  layout: "ansi-87",
  bindings: [
    { mods: [], code: "F2", action: "重命名符号", note: "跨文件重构重命名", category: "重构" },
    { mods: [], code: "F12", action: "转到定义", note: "跳转到符号定义处", category: "导航" },
    { mods: ["Ctrl"], code: "KeyP", action: "快速打开", note: "按文件名快速跳转", category: "导航" },
    { mods: ["Ctrl"], code: "KeyS", action: "保存文件", note: "", category: "文件" },
    { mods: ["Ctrl"], code: "KeyF", action: "查找", note: "当前文件内查找", category: "搜索" },
    { mods: ["Ctrl"], code: "KeyH", action: "替换", note: "当前文件内替换", category: "搜索" },
    { mods: ["Ctrl"], code: "KeyD", action: "选中下个", note: "多光标选中下一个匹配", category: "编辑" },
    { mods: ["Ctrl"], code: "KeyB", action: "侧边栏", note: "切换主侧边栏显隐", category: "视图" },
    { mods: ["Ctrl"], code: "Slash", action: "行注释", note: "切换当前行注释", category: "编辑" },
    { mods: ["Ctrl"], code: "Backquote", action: "开关终端", note: "切换集成终端面板", category: "视图" },
    { mods: ["Ctrl", "Shift"], code: "KeyP", action: "命令面板", note: "执行全部编辑器命令", category: "导航" },
    { mods: ["Ctrl", "Shift"], code: "KeyF", action: "全局搜索", note: "跨工作区搜索文本", category: "搜索" },
    { mods: ["Ctrl", "Shift"], code: "KeyL", action: "全选匹配", note: "选中所有相同词", category: "编辑" },
    { mods: ["Ctrl", "Shift"], code: "KeyK", action: "删除整行", note: "", category: "编辑" },
    { mods: ["Ctrl", "Shift"], code: "KeyE", action: "资源管理", note: "聚焦文件树面板", category: "视图" },
    { mods: ["Alt"], code: "ArrowUp", action: "上移行", note: "将当前行向上移动", category: "编辑" },
    { mods: ["Alt"], code: "ArrowDown", action: "下移行", note: "将当前行向下移动", category: "编辑" },
    { mods: ["Alt"], code: "KeyZ", action: "自动换行", note: "切换编辑器折行", category: "视图" },
  ],
};

const DEMO_VSCODE_EN: Keymap = {
  version: 1,
  app: "VS Code",
  layout: "ansi-87",
  bindings: [
    { mods: [], code: "F2", action: "Rename", note: "Rename symbol across workspace", category: "Refactor" },
    { mods: [], code: "F12", action: "Go Def", note: "Go to definition", category: "Navigate" },
    { mods: ["Ctrl"], code: "KeyP", action: "Quick Open", note: "Go to file by name", category: "Navigate" },
    { mods: ["Ctrl"], code: "KeyS", action: "Save", note: "Save active file", category: "File" },
    { mods: ["Ctrl"], code: "KeyF", action: "Find", note: "Find in active file", category: "Search" },
    { mods: ["Ctrl"], code: "KeyH", action: "Replace", note: "Find & replace in file", category: "Search" },
    { mods: ["Ctrl"], code: "KeyD", action: "Next Match", note: "Add selection to next match", category: "Edit" },
    { mods: ["Ctrl"], code: "KeyB", action: "Sidebar", note: "Toggle primary sidebar", category: "View" },
    { mods: ["Ctrl"], code: "Slash", action: "Comment", note: "Toggle line comment", category: "Edit" },
    { mods: ["Ctrl"], code: "Backquote", action: "Terminal", note: "Toggle integrated terminal", category: "View" },
    { mods: ["Ctrl", "Shift"], code: "KeyP", action: "Palette", note: "Show all commands", category: "Navigate" },
    { mods: ["Ctrl", "Shift"], code: "KeyF", action: "Search All", note: "Search across workspace", category: "Search" },
    { mods: ["Ctrl", "Shift"], code: "KeyL", action: "Select All", note: "Select all occurrences", category: "Edit" },
    { mods: ["Ctrl", "Shift"], code: "KeyK", action: "Del Line", note: "Delete current line", category: "Edit" },
    { mods: ["Ctrl", "Shift"], code: "KeyE", action: "Explorer", note: "Focus file explorer", category: "View" },
    { mods: ["Alt"], code: "ArrowUp", action: "Move Up", note: "Move line up", category: "Edit" },
    { mods: ["Alt"], code: "ArrowDown", action: "Move Down", note: "Move line down", category: "Edit" },
    { mods: ["Alt"], code: "KeyZ", action: "Word Wrap", note: "Toggle word wrap", category: "View" },
  ],
};

const DEMO_FIGMA_ZH: Keymap = {
  version: 1,
  app: "Figma",
  layout: "ansi-87",
  bindings: [
    { mods: [], code: "KeyV", action: "移动工具", note: "默认选择与移动元素", category: "工具" },
    { mods: [], code: "KeyF", action: "画框工具", note: "创建 Frame 容器", category: "形状" },
    { mods: [], code: "KeyR", action: "矩形工具", note: "绘制矩形图层", category: "形状" },
    { mods: [], code: "KeyO", action: "椭圆工具", note: "按住 Shift 绘制正圆", category: "形状" },
    { mods: [], code: "KeyL", action: "直线工具", note: "绘制矢量直线", category: "形状" },
    { mods: [], code: "KeyP", action: "钢笔工具", note: "绘制矢量路径", category: "矢量" },
    { mods: [], code: "KeyT", action: "文字工具", note: "添加文本图层", category: "文本" },
    { mods: [], code: "KeyK", action: "等比缩放", note: "按比例缩放字号与描边", category: "变换" },
    { mods: [], code: "KeyI", action: "取色吸管", note: "快速吸取填充颜色", category: "颜色" },
    { mods: [], code: "KeyC", action: "评论模式", note: "在画布上添加批注", category: "协作" },
    { mods: ["Shift"], code: "KeyA", action: "自动布局", note: "为选中元素添加 Auto Layout", category: "布局" },
    { mods: ["Shift"], code: "KeyR", action: "显示标尺", note: "切换画布标尺与参考线", category: "视图" },
    { mods: ["Ctrl"], code: "KeyG", action: "编组", note: "将选中图层合并为 Group", category: "图层" },
    { mods: ["Ctrl"], code: "KeyD", action: "原位复制", note: "复制选中元素并保持偏移", category: "编辑" },
    { mods: ["Ctrl"], code: "KeyK", action: "快捷命令", note: "打开 Quick Actions 面板", category: "导航" },
    { mods: ["Ctrl"], code: "Slash", action: "搜索菜单", note: "搜索插件与全部命令", category: "导航" },
    { mods: ["Ctrl", "Shift"], code: "KeyG", action: "取消编组", note: "解散当前 Group", category: "图层" },
    { mods: ["Ctrl", "Alt"], code: "KeyK", action: "创建组件", note: "将选中元素转为 Component", category: "组件" },
  ],
};

const DEMO_FIGMA_EN: Keymap = {
  version: 1,
  app: "Figma",
  layout: "ansi-87",
  bindings: [
    { mods: [], code: "KeyV", action: "Move", note: "Move Tool", category: "Tools" },
    { mods: [], code: "KeyF", action: "Frame", note: "Create Frame container", category: "Shape" },
    { mods: [], code: "KeyR", action: "Rectangle", note: "Draw rectangle", category: "Shape" },
    { mods: [], code: "KeyO", action: "Ellipse", note: "Draw ellipse or circle", category: "Shape" },
    { mods: [], code: "KeyL", action: "Line", note: "Draw line", category: "Shape" },
    { mods: [], code: "KeyP", action: "Pen", note: "Pen Tool", category: "Vector" },
    { mods: [], code: "KeyT", action: "Text", note: "Text Tool", category: "Text" },
    { mods: [], code: "KeyK", action: "Scale", note: "Proportional scale tool", category: "Transform" },
    { mods: [], code: "KeyI", action: "Pick Color", note: "Eyedropper tool", category: "Color" },
    { mods: [], code: "KeyC", action: "Comment", note: "Add comment pin", category: "Collab" },
    { mods: ["Shift"], code: "KeyA", action: "Auto Lay", note: "Add Auto Layout", category: "Layout" },
    { mods: ["Shift"], code: "KeyR", action: "Rulers", note: "Toggle canvas rulers", category: "View" },
    { mods: ["Ctrl"], code: "KeyG", action: "Group", note: "Group selection", category: "Layer" },
    { mods: ["Ctrl"], code: "KeyD", action: "Duplicate", note: "Duplicate selection", category: "Edit" },
    { mods: ["Ctrl"], code: "KeyK", action: "Actions", note: "Open Quick Actions", category: "Navigate" },
    { mods: ["Ctrl"], code: "Slash", action: "Search", note: "Search menu & plugins", category: "Navigate" },
    { mods: ["Ctrl", "Shift"], code: "KeyG", action: "Ungroup", note: "Ungroup selection", category: "Layer" },
    { mods: ["Ctrl", "Alt"], code: "KeyK", action: "Component", note: "Create Component", category: "Asset" },
  ],
};

const DEMO_NY43_ZH: Keymap = {
  version: 1,
  app: "NY43 多层示例",
  layout: DEMO_NY43_LAYOUT.id,
  defaultLocale: "zh",
  bindings: [
    { mods: [], code: "KeyQ", action: "圆心直径", note: "基础层直达按键", category: "草图" },
    { mods: [], code: "KeyW", action: "中心矩形", note: "基础层直达按键", category: "草图" },
    { mods: [], code: "KeyS", action: "快速测量", note: "基础层直达按键", category: "工具" },
    { mods: [], code: "Space", action: "完成草图", note: "基础层直达按键", category: "草图" },
    { mods: [], code: "F1", action: "帮助文档", note: "经由 L1 换层触发：TT(1)+T", category: "软件" },
    { mods: [], code: "F13", action: "灯效宏一", note: "经由 L2 换层触发：TT(2)+T", category: "宏" },
    { mods: ["Ctrl"], code: "KeyS", action: "保存工程", note: "基础层组合键", category: "文件" },
    { mods: ["Ctrl"], code: "F1", action: "快速帮助", note: "L1 同族 RCtrl 保持可用", category: "软件" },
    { mods: ["Alt"], code: "F1", action: "视图切换", note: "L1 覆盖了 Alt 物理位，自动提示不可用", category: "视图" },
  ],
};

const DEMO_NY43_EN: Keymap = {
  version: 1,
  app: "NY43 Multi-Layer Demo",
  layout: DEMO_NY43_LAYOUT.id,
  defaultLocale: "en",
  bindings: [
    { mods: [], code: "KeyQ", action: "Circle", note: "Direct base-layer key", category: "Sketch" },
    { mods: [], code: "KeyW", action: "Rect", note: "Direct base-layer key", category: "Sketch" },
    { mods: [], code: "KeyS", action: "Measure", note: "Direct base-layer key", category: "Tools" },
    { mods: [], code: "Space", action: "Confirm", note: "Direct base-layer key", category: "Sketch" },
    { mods: [], code: "F1", action: "Help Docs", note: "Reached on L1 via TT(1)+T", category: "App" },
    { mods: [], code: "F13", action: "Macro 1", note: "Reached on L2 via TT(2)+T", category: "Macro" },
    { mods: ["Ctrl"], code: "KeyS", action: "Save", note: "Base-layer combo", category: "File" },
    { mods: ["Ctrl"], code: "F1", action: "Quick Help", note: "L1 keeps RCtrl available", category: "App" },
    { mods: ["Alt"], code: "F1", action: "Switch View", note: "L1 overwrites Alt — flagged amber", category: "View" },
  ],
};

export function getDemoKeymap(appId: DemoAppId, locale: ResolvedLocale): Keymap {
  switch (appId) {
    case "premiere":
      return structuredClone(locale === "en" ? DEMO_PREMIERE_EN : DEMO_PREMIERE_ZH);
    case "photoshop":
      return structuredClone(locale === "en" ? DEMO_PHOTOSHOP_EN : DEMO_PHOTOSHOP_ZH);
    case "blender":
      return structuredClone(locale === "en" ? DEMO_BLENDER_EN : DEMO_BLENDER_ZH);
    case "figma":
      return structuredClone(locale === "en" ? DEMO_FIGMA_EN : DEMO_FIGMA_ZH);
    case "ny43":
      return structuredClone(locale === "en" ? DEMO_NY43_EN : DEMO_NY43_ZH);
    default:
      return structuredClone(locale === "en" ? DEMO_VSCODE_EN : DEMO_VSCODE_ZH);
  }
}

/**
 * 纯内存 Web 存储：不向 localStorage 记忆用户改过的快捷键，
 * 每次打开或刷新网站都加载完整干净的行业默认示例（支持随时导入/导出 JSON）。
 */
export class WebMemoryStorage implements Storage {
  private readonly store = new Map<string, string>();

  constructor(locale: ResolvedLocale = "zh") {
    for (const meta of DEMO_APPS) {
      this.store.set(meta.label, serializeKeymap(getDemoKeymap(meta.id, locale)));
    }
  }

  async list(): Promise<string[]> {
    return Array.from(this.store.keys());
  }

  async load(name: string): Promise<Keymap> {
    const raw = this.store.get(name);
    if (raw === undefined) {
      throw new Error(`Keymap "${name}" not found`);
    }
    return parseKeymapJson(raw);
  }

  async save(name: string, data: Keymap): Promise<void> {
    const validated = validateKeymap(data);
    this.store.set(name, serializeKeymap(validated));
  }

  async forceSave(name: string, data: Keymap): Promise<void> {
    await this.save(name, data);
  }

  async rename(oldName: string, newName: string, data: Keymap): Promise<void> {
    const validated = validateKeymap(data);
    this.store.delete(oldName);
    this.store.set(newName, serializeKeymap(validated));
  }

  async remove(name: string): Promise<void> {
    this.store.delete(name);
  }
}

const memoryCustomLayouts = new Map<string, string>([
  [DEMO_NY43_LAYOUT.id, serializeCustomLayout(DEMO_NY43_LAYOUT)],
]);

export async function loadWebCustomLayouts(): Promise<{
  readonly layouts: Record<string, KeyboardLayout>;
  readonly errors: Record<string, string>;
}> {
  const layouts: Record<string, KeyboardLayout> = {};
  const errors: Record<string, string> = {};
  for (const [id, json] of memoryCustomLayouts.entries()) {
    try {
      const parsed = parseCustomLayoutJson(json);
      layouts[parsed.id] = parsed;
    } catch (err) {
      errors[id] = err instanceof Error ? err.message : String(err);
    }
  }
  return { layouts, errors };
}

export async function saveWebCustomLayout(layout: KeyboardLayout): Promise<void> {
  memoryCustomLayouts.set(layout.id, serializeCustomLayout(layout));
}

export async function deleteWebCustomLayout(id: string): Promise<void> {
  memoryCustomLayouts.delete(id);
}

export function triggerBrowserDownload(
  fileName: string,
  content: BlobPart,
  mimeType: string,
): string {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  // 延迟释放对象 URL，避免部分浏览器尚未开始读取 Blob 时即被回收导致下载中断
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return fileName;
}
