import type { Keymap } from "./types.js";

/**
 * 内置常用软件默认进程名映射表（仅存可执行文件 basename，小写）。
 * 用于在用户未手动配置 Keymap.matchProcesses 时开箱即用地自动匹配前台软件。
 */
export interface BuiltinProcessRule {
  /** 匹配软件名/文件名的关键词（小写子串或别名） */
  readonly appPatterns: readonly string[];
  /** 可选排除词：命中任意一项时跳过本规则，避免衍生工具或同名子串撞车 */
  readonly excludePatterns?: readonly string[];
  /** 对应的 Windows 可执行文件名列表（小写） */
  readonly executables: readonly string[];
}

export const BUILTIN_PROCESS_RULES: readonly BuiltinProcessRule[] = [
  // 视频剪辑 & 后期
  { appPatterns: ["premiere", "pr"], executables: ["adobe premiere pro.exe", "premiere pro.exe"] },
  { appPatterns: ["after effects", "ae"], executables: ["afterfx.exe"] },
  { appPatterns: ["davinci", "resolve"], executables: ["resolve.exe"] },
  { appPatterns: ["capcut", "剪映", "jianying"], executables: ["jianyingpro.exe", "capcut.exe"] },
  { appPatterns: ["final cut"], executables: ["final cut pro.exe"] },
  { appPatterns: ["vegas"], executables: ["vegas190.exe", "vegas200.exe", "vegas210.exe", "vegas220.exe"] },
  { appPatterns: ["obs"], executables: ["obs64.exe", "obs32.exe"] },
  { appPatterns: ["nuke"], executables: ["nuke14.0.exe", "nuke15.0.exe", "nuke.exe"] },
  { appPatterns: ["shotcut"], executables: ["shotcut.exe"] },
  { appPatterns: ["kdenlive"], executables: ["kdenlive.exe"] },

  // 平面设计 & 绘画
  { appPatterns: ["photoshop", "ps"], excludePatterns: ["photopea"], executables: ["photoshop.exe"] },
  { appPatterns: ["illustrator", "adobe ai"], executables: ["illustrator.exe"] },
  { appPatterns: ["indesign"], executables: ["indesign.exe"] },
  { appPatterns: ["lightroom"], executables: ["lightroom.exe", "lightroomcc.exe"] },
  { appPatterns: ["figma"], excludePatterns: ["figjam"], executables: ["figma.exe"] },
  {
    appPatterns: ["affinity", "affinity studio"],
    excludePatterns: ["affinity photo", "affinity designer", "affinity publisher"],
    executables: ["affinity.exe", "aflaunch.exe"],
  },
  { appPatterns: ["affinity photo"], executables: ["photo.exe", "affinityphoto2.exe"] },
  { appPatterns: ["affinity designer"], executables: ["designer.exe", "affinitydesigner2.exe"] },
  { appPatterns: ["affinity publisher"], executables: ["publisher.exe", "affinitypublisher2.exe"] },
  { appPatterns: ["gimp"], executables: ["gimp-2.10.exe", "gimp-3.0.exe", "gimp.exe"] },
  { appPatterns: ["inkscape"], executables: ["inkscape.exe"] },
  { appPatterns: ["krita"], executables: ["krita.exe"] },
  { appPatterns: ["clip studio", "csp"], executables: ["clipstudiopaint.exe"] },
  { appPatterns: ["sai"], executables: ["sai2.exe", "sai.exe"] },
  { appPatterns: ["aseprite"], executables: ["aseprite.exe"] },
  { appPatterns: ["coreldraw"], executables: ["coreldrw.exe"] },
  { appPatterns: ["xd"], executables: ["xd.exe"] },
  { appPatterns: ["canva"], executables: ["canva.exe"] },
  { appPatterns: ["eagle"], executables: ["eagle.exe"] },
  { appPatterns: ["pureref"], executables: ["pureref.exe"] },

  // 3D / CAD / 游戏引擎
  { appPatterns: ["blender"], executables: ["blender.exe"] },
  { appPatterns: ["cinema 4d", "c4d"], executables: ["cinema 4d.exe"] },
  { appPatterns: ["maya"], executables: ["maya.exe"] },
  { appPatterns: ["3ds max", "3dsmax"], executables: ["3dsmax.exe"] },
  { appPatterns: ["houdini"], executables: ["houdini.exe", "houdinifx.exe", "houdinicore.exe"] },
  { appPatterns: ["zbrush"], executables: ["zbrush.exe"] },
  { appPatterns: ["substance 3d painter", "substance painter"], executables: ["adobe substance 3d painter.exe", "substance painter.exe"] },
  { appPatterns: ["substance 3d designer"], executables: ["adobe substance 3d designer.exe"] },
  { appPatterns: ["marvelous designer"], executables: ["marvelousdesigner.exe"] },
  {
    appPatterns: ["solidworks", "solid-works", "solidwork"],
    executables: ["sldworks.exe", "solidworks.exe", "solidwork.exe"],
  },
  { appPatterns: ["autocad"], executables: ["acad.exe"] },
  { appPatterns: ["fusion 360", "autodesk fusion"], executables: ["fusion360.exe"] },
  { appPatterns: ["revit"], executables: ["revit.exe"] },
  { appPatterns: ["rhino", "rhinoceros"], executables: ["rhino.exe"] },
  { appPatterns: ["sketchup"], executables: ["sketchup.exe"] },
  { appPatterns: ["freecad"], executables: ["freecad.exe"] },
  { appPatterns: ["kicad"], executables: ["kicad.exe", "pcbnew.exe", "eeschema.exe"] },
  { appPatterns: ["unity"], executables: ["unity.exe"] },
  { appPatterns: ["unreal"], executables: ["unrealeditor.exe", "ue4editor.exe"] },
  { appPatterns: ["godot"], executables: ["godot.exe", "godot_v4.exe"] },
  { appPatterns: ["plasticity"], executables: ["plasticity.exe"] },

  // 开发工具 & 终端
  { appPatterns: ["vs code", "vscode", "visual studio code"], executables: ["code.exe", "code - insiders.exe"] },
  { appPatterns: ["cursor"], executables: ["cursor.exe"] },
  { appPatterns: ["windsurf"], executables: ["windsurf.exe"] },
  { appPatterns: ["visual studio"], excludePatterns: ["visual studio code", "vscode", "vs code"], executables: ["devenv.exe"] },
  { appPatterns: ["intellij", "idea"], executables: ["idea64.exe"] },
  { appPatterns: ["pycharm"], executables: ["pycharm64.exe"] },
  { appPatterns: ["webstorm"], executables: ["webstorm64.exe"] },
  { appPatterns: ["clion"], executables: ["clion64.exe"] },
  { appPatterns: ["goland"], executables: ["goland64.exe"] },
  { appPatterns: ["rider"], executables: ["rider64.exe"] },
  { appPatterns: ["android studio"], executables: ["studio64.exe"] },
  { appPatterns: ["sublime"], executables: ["sublime_text.exe"] },
  { appPatterns: ["neovim", "nvim"], executables: ["nvim.exe", "nvim-qt.exe", "neovide.exe"] },
  { appPatterns: ["vim"], excludePatterns: ["neovim", "nvim"], executables: ["gvim.exe", "vim.exe"] },
  { appPatterns: ["notepad++"], executables: ["notepad++.exe"] },
  { appPatterns: ["windows terminal"], executables: ["windowsterminal.exe"] },
  { appPatterns: ["wezterm"], executables: ["wezterm-gui.exe"] },
  { appPatterns: ["alacritty"], executables: ["alacritty.exe"] },
  { appPatterns: ["postman"], executables: ["postman.exe"] },
  { appPatterns: ["dbeaver"], executables: ["dbeaver.exe"] },
  { appPatterns: ["gitkraken"], executables: ["gitkraken.exe"] },
  { appPatterns: ["sourcetree"], executables: ["sourcetree.exe"] },

  // 笔记效率 & 浏览器
  { appPatterns: ["obsidian"], excludePatterns: ["obsidian canvas"], executables: ["obsidian.exe"] },
  { appPatterns: ["notion"], excludePatterns: ["notion calendar"], executables: ["notion.exe"] },
  { appPatterns: ["logseq"], executables: ["logseq.exe"] },
  { appPatterns: ["typora"], executables: ["typora.exe"] },
  { appPatterns: ["onenote"], executables: ["onenote.exe"] },
  { appPatterns: ["xmind"], executables: ["xmind.exe"] },
  { appPatterns: ["anki"], executables: ["anki.exe"] },
  { appPatterns: ["chrome"], executables: ["chrome.exe"] },
  { appPatterns: ["edge"], executables: ["msedge.exe"] },
  { appPatterns: ["firefox"], executables: ["firefox.exe"] },
  { appPatterns: ["arc"], executables: ["arc.exe"] },
  { appPatterns: ["brave"], executables: ["brave.exe"] },
  { appPatterns: ["vivaldi"], executables: ["vivaldi.exe"] },
  { appPatterns: ["everything"], executables: ["everything.exe"] },
  { appPatterns: ["total commander"], executables: ["totalcmd64.exe", "totalcmd.exe"] },
  { appPatterns: ["directory opus"], executables: ["dopus.exe"] },

  // 办公套件
  { appPatterns: ["excel"], executables: ["excel.exe"] },
  { appPatterns: ["word"], executables: ["winword.exe"] },
  { appPatterns: ["powerpoint", "ppt"], executables: ["powerpnt.exe"] },
  { appPatterns: ["outlook"], executables: ["outlook.exe", "olk.exe"] },
  { appPatterns: ["wps"], excludePatterns: ["excel"], executables: ["wps.exe", "et.exe", "wpp.exe"] },
  { appPatterns: ["libreoffice"], executables: ["soffice.bin", "scalc.exe", "swriter.exe"] },
  { appPatterns: ["slack"], executables: ["slack.exe"] },
  { appPatterns: ["discord"], executables: ["discord.exe"] },
  { appPatterns: ["teams"], executables: ["ms-teams.exe", "teams.exe"] },
  { appPatterns: ["feishu", "飞书", "lark"], excludePatterns: ["飞书文档", "feishu docs", "lark docs"], executables: ["feishu.exe", "lark.exe"] },
  { appPatterns: ["wechat", "微信", "weixin"], excludePatterns: ["企业微信", "wecom", "wxwork"], executables: ["weixin.exe", "wechat.exe"] },
  { appPatterns: ["qq", "tim"], executables: ["qq.exe", "tim.exe"] },
  { appPatterns: ["dingtalk", "钉钉"], executables: ["dingtalk.exe"] },
  { appPatterns: ["wecom", "企业微信", "wxwork"], executables: ["wxwork.exe"] },
  { appPatterns: ["telegram"], executables: ["telegram.exe"] },
  { appPatterns: ["potplayer"], executables: ["potplayermini64.exe", "potplayermini.exe"] },
  { appPatterns: ["vlc"], executables: ["vlc.exe"] },
  { appPatterns: ["snipaste"], executables: ["snipaste.exe"] },
  { appPatterns: ["pixpin"], executables: ["pixpin.exe"] },
  { appPatterns: ["listary"], executables: ["listary.exe"] },
  { appPatterns: ["bilibili", "哔哩哔哩"], excludePatterns: ["直播姬", "live studio"], executables: ["bilibili.exe"] },
  { appPatterns: ["zed"], executables: ["zed.exe"] },
  { appPatterns: ["trae"], executables: ["trae.exe"] },
  { appPatterns: ["antigravity"], executables: ["antigravity.exe"] },

  // 音频宿主
  { appPatterns: ["ableton", "ableton live"], executables: ["ableton live 11 suite.exe", "ableton live 12 suite.exe", "ableton live.exe"] },
  { appPatterns: ["fl studio"], executables: ["fl64.exe", "fl.exe"] },
  { appPatterns: ["cubase"], executables: ["cubase12.exe", "cubase13.exe", "cubase14.exe", "cubase.exe"] },
  { appPatterns: ["reaper"], executables: ["reaper.exe"] },
  { appPatterns: ["studio one"], executables: ["studio one.exe"] },
  { appPatterns: ["audacity"], executables: ["audacity.exe"] },
  { appPatterns: ["audition"], executables: ["adobe audition.exe", "audition.exe"] },
  { appPatterns: ["pro tools"], executables: ["protools.exe"] },
  { appPatterns: ["bitwig"], executables: ["bitwig studio.exe"] },
  { appPatterns: ["musescore"], executables: ["musescore4.exe", "musescore3.exe"] },
];

/** 归一化进程可执行文件名（去路径、小写）。 */
export function normalizeProcessExeName(raw: string): string {
  const trimmed = raw.trim().replace(/^["']|["']$/g, "");
  if (!trimmed) return "";
  const parts = trimmed.split(/[\\/]/);
  return (parts[parts.length - 1] ?? "").trim().toLowerCase();
}

export interface ProcessMatchCandidate {
  readonly fileName: string;
  readonly app: string;
  readonly matchProcesses?: readonly string[];
  /** 可选最近使用时间戳（毫秒），用于多候选冲突时的确定性排序 */
  readonly lastUsedAt?: number;
}

export type ProcessMatchReason =
  | "locked"
  | "custom"
  | "builtin"
  | "unmatched";

export interface ProcessMatchResult {
  readonly matched: boolean;
  readonly reason: ProcessMatchReason;
  readonly fileName: string | null;
  readonly exeName: string;
}

function matchesPattern(nameLower: string, pat: string): boolean {
  const normalizedPat = pat.trim().toLowerCase();
  if (!normalizedPat) return false;
  if (/[^\u0020-\u007e]/.test(normalizedPat)) {
    return nameLower.includes(normalizedPat);
  }
  const escaped = normalizedPat.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i");
  return re.test(nameLower);
}

function matchesBuiltinRule(candidate: ProcessMatchCandidate, exeLower: string): boolean {
  const nameLower = `${candidate.app} ${candidate.fileName}`.toLowerCase();
  for (const rule of BUILTIN_PROCESS_RULES) {
    if (!rule.executables.includes(exeLower)) continue;
    if (rule.excludePatterns?.some((ex) => matchesPattern(nameLower, ex))) {
      continue;
    }
    if (rule.appPatterns.some((pat) => matchesPattern(nameLower, pat))) {
      return true;
    }
  }
  return false;
}

function sortCandidatesDeterministic(
  list: readonly ProcessMatchCandidate[],
): ProcessMatchCandidate[] {
  return [...list].sort((a, b) => {
    const timeDiff = (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0);
    if (timeDiff !== 0) return timeDiff;
    return a.fileName.localeCompare(b.fileName, "zh-Hans-CN");
  });
}

/**
 * 查阅状态前台进程确定性匹配（4 级优先级）：
 * 1. 手动锁定软件（lockedAppFile）
 * 2. 用户自定义 Keymap.matchProcesses 精确匹配（多命中按 lastUsedAt 降序 -> 文件名字母序）
 * 3. 内置常用软件默认 exe 映射表兜底匹配（同上排序）
 * 4. 未匹配：保留上一套已匹配软件并标记 matched=false
 */
export function matchKeymapByProcess(
  rawExeName: string,
  candidates: readonly ProcessMatchCandidate[],
  options: {
    readonly lockedAppFile?: string | null;
    readonly previousAppFile?: string | null;
  } = {},
): ProcessMatchResult {
  const exeName = normalizeProcessExeName(rawExeName);

  if (options.lockedAppFile) {
    return {
      matched: true,
      reason: "locked",
      fileName: options.lockedAppFile,
      exeName,
    };
  }

  if (!exeName || candidates.length === 0) {
    return {
      matched: false,
      reason: "unmatched",
      fileName: options.previousAppFile ?? null,
      exeName,
    };
  }

  // Tier 2: 用户自定义 matchProcesses 精确匹配
  const customHits = candidates.filter((c) =>
    (c.matchProcesses ?? []).some(
      (p) => normalizeProcessExeName(p) === exeName,
    ),
  );
  if (customHits.length > 0) {
    const winner = sortCandidatesDeterministic(customHits)[0]!;
    return {
      matched: true,
      reason: "custom",
      fileName: winner.fileName,
      exeName,
    };
  }

  // Tier 3: 内置默认映射表兜底匹配
  const builtinHits = candidates.filter((c) => matchesBuiltinRule(c, exeName));
  if (builtinHits.length > 0) {
    const winner = sortCandidatesDeterministic(builtinHits)[0]!;
    return {
      matched: true,
      reason: "builtin",
      fileName: winner.fileName,
      exeName,
    };
  }

  // Tier 4: 未匹配时保留上一套键位表
  return {
    matched: false,
    reason: "unmatched",
    fileName: options.previousAppFile ?? null,
    exeName,
  };
}

/** 从 Keymap 列表构造进程匹配候选（便捷辅助函数）。 */
export function toProcessMatchCandidate(
  fileName: string,
  keymap: Keymap,
  lastUsedAt?: number,
): ProcessMatchCandidate {
  return {
    fileName,
    app: keymap.app,
    matchProcesses: keymap.matchProcesses,
    lastUsedAt,
  };
}
