/**
 * 零依赖中文拼音全拼 / 声母 / 混合前缀匹配引擎。
 * 基于标准 ICU `zh-Hans-CN-u-co-pinyin` 音节边界锚点表做二分查找（约 9 次比较 + 字符级缓存），
 * 支持：
 * - 首字母简拼：如「比率拉伸」匹配 `bl` / `blls`
 * - 全拼：如「比率拉伸」匹配 `bilv` / `bilu` / `bilvlashen`
 * - 混合前缀：如「比率」匹配 `b` / `bl` / `bi` / `bil` / `bilv` / `bilu`，「比例」匹配 `bili`
 */

const CJK_CHAR_RE = /[\u3400-\u9fff]/;
const ASCII_ALPHA_NUM_RE = /^[a-z0-9]+$/;

/**
 * 标准普通话约 400 个拼音音节在 `zh-Hans-CN-u-co-pinyin` 排序下的起始代表汉字。
 * 运行时首次初始化会自动过滤并按当前 ICU Collator 校序，确保严格单调。
 */
const RAW_SYLLABLE_ANCHORS: readonly (readonly [string, string])[] = [
  ["a", "阿"], ["ai", "哎"], ["an", "安"], ["ang", "肮"], ["ao", "凹"],
  ["ba", "八"], ["bai", "掰"], ["ban", "扳"], ["bang", "邦"], ["bao", "包"],
  ["bei", "杯"], ["ben", "奔"], ["beng", "崩"], ["bi", "逼"], ["bian", "边"],
  ["biao", "标"], ["bie", "憋"], ["bin", "宾"], ["bing", "冰"], ["bo", "拨"],
  ["bu", "逋"],
  ["ca", "擦"], ["cai", "猜"], ["can", "餐"], ["cang", "仓"], ["cao", "操"],
  ["ce", "册"], ["cen", "参"], ["ceng", "蹭"], ["cha", "叉"], ["chai", "拆"],
  ["chan", "搀"], ["chang", "昌"], ["chao", "抄"], ["che", "车"], ["chen", "抻"],
  ["cheng", "称"], ["chi", "吃"], ["chong", "充"], ["chou", "抽"], ["chu", "出"],
  ["chuai", "揣"], ["chuan", "川"], ["chuang", "窗"], ["chui", "吹"], ["chun", "春"],
  ["chuo", "戳"], ["ci", "疵"], ["cong", "聪"], ["cou", "凑"], ["cu", "粗"],
  ["cuan", "蹿"], ["cui", "催"], ["cun", "村"], ["cuo", "搓"],
  ["da", "搭"], ["dai", "呆"], ["dan", "单"], ["dang", "当"], ["dao", "刀"],
  ["de", "得"], ["dei", "得"], ["deng", "灯"], ["di", "低"], ["dian", "掂"],
  ["diao", "刁"], ["die", "爹"], ["ding", "丁"], ["diu", "丢"], ["dong", "东"],
  ["dou", "兜"], ["du", "都"], ["duan", "端"], ["dui", "堆"], ["dun", "吨"],
  ["duo", "多"],
  ["e", "阿"], ["ei", "诶"], ["en", "恩"], ["er", "儿"],
  ["fa", "发"], ["fan", "帆"], ["fang", "方"], ["fei", "飞"], ["fen", "分"],
  ["feng", "风"], ["fo", "佛"], ["fou", "否"], ["fu", "夫"],
  ["ga", "嘎"], ["gai", "该"], ["gan", "干"], ["gang", "刚"], ["gao", "高"],
  ["ge", "哥"], ["gei", "给"], ["gen", "根"], ["geng", "更"], ["gong", "工"],
  ["gou", "勾"], ["gu", "姑"], ["gua", "瓜"], ["guai", "乖"], ["guan", "关"],
  ["guang", "光"], ["gui", "归"], ["gun", "滚"], ["guo", "锅"],
  ["ha", "哈"], ["hai", "嗨"], ["han", "憨"], ["hang", "夯"], ["hao", "蒿"],
  ["he", "喝"], ["hei", "黑"], ["hen", "痕"], ["heng", "哼"], ["hong", "轰"],
  ["hou", "齁"], ["hu", "呼"], ["hua", "花"], ["huai", "怀"], ["huan", "欢"],
  ["huang", "荒"], ["hui", "灰"], ["hun", "昏"], ["huo", "豁"],
  ["ji", "鸡"], ["jia", "加"], ["jian", "尖"], ["jiang", "江"], ["jiao", "交"],
  ["jie", "阶"], ["jin", "斤"], ["jing", "京"], ["jiong", "窘"], ["jiu", "究"],
  ["ju", "居"], ["juan", "捐"], ["jue", "撅"], ["jun", "军"],
  ["ka", "咖"], ["kai", "开"], ["kan", "刊"], ["kang", "康"], ["kao", "考"],
  ["ke", "科"], ["ken", "肯"], ["keng", "坑"], ["kong", "空"], ["kou", "抠"],
  ["ku", "枯"], ["kua", "夸"], ["kuai", "块"], ["kuan", "宽"], ["kuang", "筐"],
  ["kui", "亏"], ["kun", "昆"], ["kuo", "扩"],
  ["la", "拉"], ["lai", "来"], ["lan", "兰"], ["lang", "郎"], ["lao", "捞"],
  ["le", "乐"], ["lei", "勒"], ["leng", "棱"], ["li", "哩"], ["lia", "俩"],
  ["lian", "联"], ["liang", "良"], ["liao", "撩"], ["lie", "咧"], ["lin", "拎"],
  ["ling", "伶"], ["liu", "溜"], ["long", "龙"], ["lou", "搂"], ["lu", "撸"],
  ["lv", "驴"], ["luan", "孪"], ["lue", "略"], ["lun", "抡"], ["luo", "罗"],
  ["ma", "妈"], ["mai", "埋"], ["man", "蛮"], ["mang", "忙"], ["mao", "猫"],
  ["me", "么"], ["mei", "没"], ["men", "闷"], ["meng", "蒙"], ["mi", "咪"],
  ["mian", "棉"], ["miao", "喵"], ["mie", "咩"], ["min", "民"], ["ming", "名"],
  ["miu", "谬"], ["mo", "摸"], ["mou", "谋"], ["mu", "模"],
  ["na", "拿"], ["nai", "乃"], ["nan", "男"], ["nang", "囊"], ["nao", "挠"],
  ["ne", "呢"], ["nei", "内"], ["nen", "嫩"], ["neng", "能"], ["ni", "妮"],
  ["nian", "年"], ["niang", "娘"], ["niao", "鸟"], ["nie", "捏"], ["nin", "您"],
  ["ning", "宁"], ["niu", "牛"], ["nong", "农"], ["nu", "奴"], ["nv", "女"],
  ["nuan", "暖"], ["nue", "虐"], ["nuo", "挪"],
  ["o", "哦"], ["ou", "欧"],
  ["pa", "啪"], ["pai", "拍"], ["pan", "潘"], ["pang", "乓"], ["pao", "抛"],
  ["pei", "胚"], ["pen", "喷"], ["peng", "烹"], ["pi", "批"], ["pian", "偏"],
  ["piao", "飘"], ["pie", "撇"], ["pin", "拼"], ["ping", "乒"], ["po", "坡"],
  ["pou", "剖"], ["pu", "扑"],
  ["qi", "七"], ["qia", "掐"], ["qian", "千"], ["qiang", "枪"], ["qiao", "敲"],
  ["qie", "切"], ["qin", "亲"], ["qing", "青"], ["qiong", "穷"], ["qiu", "丘"],
  ["qu", "区"], ["quan", "圈"], ["que", "缺"], ["qun", "群"],
  ["ran", "然"], ["rang", "嚷"], ["rao", "饶"], ["re", "热"], ["ren", "人"],
  ["reng", "扔"], ["ri", "日"], ["rong", "荣"], ["rou", "柔"], ["ru", "如"],
  ["ruan", "软"], ["rui", "瑞"], ["run", "润"], ["ruo", "若"],
  ["sa", "撒"], ["sai", "腮"], ["san", "三"], ["sang", "桑"], ["sao", "骚"],
  ["se", "色"], ["sen", "森"], ["seng", "僧"], ["sha", "杀"], ["shai", "筛"],
  ["shan", "山"], ["shang", "商"], ["shao", "烧"], ["she", "奢"], ["shen", "申"],
  ["sheng", "升"], ["shi", "尸"], ["shou", "收"], ["shu", "书"], ["shua", "刷"],
  ["shuai", "衰"], ["shuan", "拴"], ["shuang", "双"], ["shui", "水"], ["shun", "顺"],
  ["shuo", "说"], ["si", "丝"], ["song", "松"], ["sou", "搜"], ["su", "苏"],
  ["suan", "酸"], ["sui", "虽"], ["sun", "孙"], ["suo", "缩"],
  ["ta", "他"], ["tai", "胎"], ["tan", "坍"], ["tang", "汤"], ["tao", "涛"],
  ["te", "特"], ["teng", "疼"], ["ti", "梯"], ["tian", "天"], ["tiao", "挑"],
  ["tie", "贴"], ["ting", "厅"], ["tong", "通"], ["tou", "偷"], ["tu", "凸"],
  ["tuan", "湍"], ["tui", "推"], ["tun", "吞"], ["tuo", "托"],
  ["wa", "挖"], ["wai", "歪"], ["wan", "弯"], ["wang", "汪"], ["wei", "威"],
  ["wen", "温"], ["weng", "翁"], ["wo", "窝"], ["wu", "乌"],
  ["xi", "西"], ["xia", "瞎"], ["xian", "先"], ["xiang", "乡"], ["xiao", "消"],
  ["xie", "歇"], ["xin", "心"], ["xing", "星"], ["xiong", "兄"], ["xiu", "休"],
  ["xu", "虚"], ["xuan", "宣"], ["xue", "靴"], ["xun", "勋"],
  ["ya", "压"], ["yan", "烟"], ["yang", "央"], ["yao", "腰"], ["ye", "耶"],
  ["yi", "一"], ["yin", "音"], ["ying", "应"], ["yo", "哟"], ["yong", "拥"],
  ["you", "优"], ["yu", "迂"], ["yuan", "冤"], ["yue", "约"], ["yun", "晕"],
  ["za", "匝"], ["zai", "栽"], ["zan", "簪"], ["zang", "脏"], ["zao", "遭"],
  ["ze", "则"], ["zei", "贼"], ["zen", "怎"], ["zeng", "增"], ["zha", "扎"],
  ["zhai", "斋"], ["zhan", "占"], ["zhang", "张"], ["zhao", "招"], ["zhe", "遮"],
  ["zhen", "珍"], ["zheng", "争"], ["zhi", "之"], ["zhong", "中"], ["zhou", "周"],
  ["zhu", "猪"], ["zhua", "抓"], ["zhuai", "拽"], ["zhuan", "专"], ["zhuang", "装"],
  ["zhui", "追"], ["zhun", "准"], ["zhuo", "桌"], ["zi", "资"], ["zong", "宗"],
  ["zou", "走"], ["zu", "租"], ["zuan", "钻"], ["zui", "嘴"], ["zun", "尊"],
  ["zuo", "作"],
];

interface SyllableIndex {
  readonly compare: (a: string, b: string) => number;
  readonly entries: readonly (readonly [string, string])[];
}

let cachedIndex: SyllableIndex | null | undefined;
const charSyllablesCache = new Map<string, readonly string[]>();

/** 常见多音字补充（保证软件快捷键高频词如「比率」「缩放」「重命名」「切换」「对齐」「显示」「剪切」准确命中） */
const POLYPHONE_EXTRAS: Readonly<Record<string, readonly string[]>> = {
  率: ["lv", "lu", "shuai"],
  重: ["chong", "zhong"],
  行: ["hang", "xing"],
  调: ["tiao", "diao"],
  长: ["chang", "zhang"],
  切: ["qie"],
  缩: ["suo"],
  选: ["xuan"],
  旋: ["xuan"],
  显: ["xian"],
  隐: ["yin"],
  藏: ["cang", "zang"],
  弹: ["tan", "dan"],
  数: ["shu"],
  模: ["mo", "mu"],
  差: ["cha", "chai"],
  角: ["jiao", "jue"],
  传: ["chuan", "zhuan"],
  转: ["zhuan"],
  折: ["zhe", "she"],
  单: ["dan", "shan"],
  校: ["jiao", "xiao"],
  度: ["du", "duo"],
  参: ["can", "shen"],
  量: ["liang"],
  间: ["jian"],
  空: ["kong"],
  中: ["zhong"],
  正: ["zheng"],
  倒: ["dao"],
  着: ["zhao", "zhe", "zhuo"],
  落: ["luo", "lao"],
  刷: ["shua"],
  绿: ["lv", "lu"],
  滤: ["lv", "lu"],
  略: ["lue", "lve"],
  女: ["nv", "nu"],
};

function getSyllableIndex(): SyllableIndex | null {
  if (cachedIndex !== undefined) return cachedIndex;
  try {
    if (typeof Intl === "undefined" || typeof Intl.Collator !== "function") {
      cachedIndex = null;
      return null;
    }
    const collator = new Intl.Collator("zh-Hans-CN-u-co-pinyin", {
      sensitivity: "base",
    });
    const compare = collator.compare.bind(collator);
    // 校验当前运行环境是否支持中文拼音排序
    if (compare("阿", "八") >= 0 || compare("八", "擦") >= 0 || compare("西", "压") >= 0) {
      cachedIndex = null;
      return null;
    }
    // 严格按 ICU 实际顺序过滤单调上升的锚点，避免个别声调/异体锚点破坏二分查找
    const sorted = [...RAW_SYLLABLE_ANCHORS].sort((a, b) => compare(a[1], b[1]));
    const monotonic: Array<readonly [string, string]> = [];
    for (const entry of sorted) {
      if (monotonic.length === 0 || compare(monotonic[monotonic.length - 1]![1], entry[1]) < 0) {
        monotonic.push(entry);
      }
    }
    cachedIndex = { compare, entries: monotonic };
    return cachedIndex;
  } catch {
    cachedIndex = null;
    return null;
  }
}

/** 获取单个汉字的候选拼音音节列表（含 lv/lu 等常见输入变体与高频多音字）。 */
export function getChineseCharPinyins(char: string): readonly string[] {
  const cached = charSyllablesCache.get(char);
  if (cached) return cached;

  const set = new Set<string>();
  const extras = POLYPHONE_EXTRAS[char];
  if (extras) {
    for (const s of extras) set.add(s);
  }

  const index = getSyllableIndex();
  if (index) {
    const { compare, entries } = index;
    let lo = 0;
    let hi = entries.length - 1;
    let best = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      const cmp = compare(entries[mid]![1], char);
      if (cmp <= 0) {
        best = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    if (best >= 0) {
      const syl = entries[best]![0];
      set.add(syl);
      if (syl.includes("v")) {
        set.add(syl.replace(/v/g, "u"));
      }
      if (syl === "lue") set.add("lve");
      if (syl === "nue") set.add("nve");
    }
  }

  const result = Array.from(set);
  charSyllablesCache.set(char, result);
  return result;
}

/**
 * 判断英文/拼音查询串 `rawQuery` 是否按中文拼音规则命中 `text`。
 * 支持：
 * - 首字母简拼：`比率` ← `b`、`bl`；`比率拉伸` ← `blls`
 * - 全拼：`比率` ← `bilv`、`bilu`；`波纹前剪` ← `bowenqianjian`
 * - 任意音节前缀混合：`比率` ← `bi`、`bil`；`波纹前剪` ← `bowq`、`bwqj`、`bowenq`
 */
export function matchesChinesePinyin(text: string, rawQuery: string): boolean {
  const q = rawQuery.trim().toLocaleLowerCase().replace(/\s+/g, "");
  if (!q || !ASCII_ALPHA_NUM_RE.test(q)) return false;
  if (!CJK_CHAR_RE.test(text)) return false;

  // 将文本拆分为「每个字符的候选音节列表」（非汉字保留原小写字符，空白跳过）
  const tokens: Array<readonly string[]> = [];
  for (const ch of text) {
    if (/\s/.test(ch)) continue;
    if (CJK_CHAR_RE.test(ch)) {
      const pys = getChineseCharPinyins(ch);
      tokens.push(pys.length > 0 ? pys : [ch]);
    } else {
      tokens.push([ch.toLocaleLowerCase()]);
    }
  }

  if (tokens.length === 0) return false;
  const qLen = q.length;

  // DP/记忆化：从任意 token 起点开始，连续向后匹配每个 token 的任意非空前缀（1..syl.length）
  for (let start = 0; start < tokens.length; start += 1) {
    // 当前这一步能到达的 query 偏移集合
    let offsets = new Set<number>([0]);
    for (let ti = start; ti < tokens.length && offsets.size > 0; ti += 1) {
      const nextOffsets = new Set<number>();
      const candidates = tokens[ti]!;
      for (const off of offsets) {
        for (const syl of candidates) {
          const maxStep = Math.min(syl.length, qLen - off);
          for (let step = 1; step <= maxStep; step += 1) {
            if (q[off + step - 1] !== syl[step - 1]) break;
            const nextOff = off + step;
            if (nextOff === qLen) return true;
            nextOffsets.add(nextOff);
          }
        }
      }
      offsets = nextOffsets;
    }
  }

  return false;
}
