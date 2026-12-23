import {CURRENT_SEASON} from './season.ts';
import type {
  AboutUsageItem,
  LicenseEntry,
  UploaderSource,
  WikiSource,
} from './types.ts';

/**
 * 项目说明与数据来源，「关于」弹窗由此生成（src/lib/ui/about.ts）。
 *
 * 新增或更换数据来源时：
 *   1. 在对应赛季 credits 里补一条，写清楚用到了它的哪部分内容
 *   2. 把 aboutVersion 加 1，已看过说明的用户下次打开速查页会看到未读标记
 */

export const ABOUT_VERSION = CURRENT_SEASON.credits.aboutVersion;

/** 开源仓库地址，填写后弹窗里会出现「反馈 / 源码」链接 */
export const REPO_URL = 'https://github.com/cnflwzh/AK_SP_QuickSearch';

export const PURPOSE: readonly string[] = CURRENT_SEASON.credits.purpose;

export const USAGE: readonly AboutUsageItem[] = CURRENT_SEASON.credits.usage;

export const ABOUT_TIP: string | undefined = CURRENT_SEASON.credits.tip;

export interface SiteUpdate {
  readonly date: string;
  readonly title: string;
  readonly items: readonly string[];
}

/** 关于页按开发日期从新到旧展示面向玩家的主要更新。 */
export const SITE_UPDATES: readonly SiteUpdate[] = [
  {
    date: '2026-12-23',
    title: '12 月 23 日闪断 Patch',
    items: [
      '点「领袖生命对比」可按模拟模式、形态和难度查看闪断前后数值。10 名领袖共 16 种形态，可出战档位的基础生命均持平。',
      '「最近一次更新」单列绝境、终极模拟的分回合涨跌和「远见」资金修复。「敌人」页也能查新增 12 档攻坚装备的生命、攻击、攻速、移速加成及不受加成的敌人。',
    ],
  },
  {
    date: '2026-12-23',
    title: '补充 12 月 2 日敌人强度对比',
    items: [
      '在「赛季更新对比」选择「S1 · 12 月 2 日」，搜索「联合终极」可查 16 种领袖形态的生命涨幅。个人模拟和联合前三档另列。',
      '「敌人 → 普通敌人」按特训组展示战斗力系数的调整前后值和涨跌幅。15 种敌人中有 4 种上调、11 种下调。',
    ],
  },
  {
    date: '2026-12-22',
    title: '预告 · 规程序列Ⅰ预计于 1 月下旬更新',
    items: [
      '据制作组通讯第 72 期，届时将新增盟约、策略和装备，并轮换、调整部分内容。具体名单尚未公布，速查沿用当前卡池。',
    ],
  },
  {
    date: '2026-12-05',
    title: '顶栏与流派页重做、干员技能携带推荐及小窗沉浸优化',
    items: [
      '补齐全部可用干员的技能携带推荐与理由：干员卡片、悬停速览与详情页同步标出首选/备选技能（点技能直达 PRTS 对应章节），流派规划与森空岛导入支持记录干员技能。「我的 Box」可筛选通用改技建议，按阵容选技的干员可查看详情或流派。',
      '重做顶部导航与各栏目吸顶筛选栏：「本局」状态条常驻置顶，向下浏览时子栏目、装备「散件合成」反查面板与精简后的 Box 画笔栏随顶栏同步吸顶，小窗与手机桌面图标启动实现顶底同色安全区衔接。',
      '重做「流派」页视觉动线与战术海报：外置「导入攻略 / 分享码」与「新建流派」，前置展示成型盟约、招募造价与 Box / Boss 战前核对，收拢森空岛「原文快照」折叠条；「我的 Box」顶部练度条支持悬停查看各档人数占比并点击筛选。',
      '重组「设置」页分区与存档备份流程（新增圆角风格与技能推荐开关，支持从旧域名一键取回存档），优化展示字体动态分片加载、窄屏干员名完整折行与弹窗防穿透滚动。',
    ],
  },
  {
    date: '2026-12-03',
    title: '同步国服 2.8.01 季中流派预设与入门推荐',
    items: [
      '按国服 2.8.01 季中调整校订全部 10 套核心盟约与 4 套补充预设（含新版乌萨斯、莱塔尼亚、炎、谢拉格与卡西米尔路线），更新抓牌顺序、替补与站位；个人规程 1～4 级新增「伊比利亚 · 精简池入门」。',
    ],
  },
  {
    date: '2026-12-02',
    title: '速览支持层数数值预览，装备支持多选散件反查',
    items: [
      '「速览」可按实战定位筛选盟约，切换预览层数即可对比各档效果数值。',
      '「装备 → 散件合成」支持多选散件，分别列出可直接合成与仅差一件的装备；「流派」页新增本局 Boss 机制应对提示，全局搜索支持隐藏禁池干员。',
    ],
  },
  {
    date: '2026-11-25',
    title: '支持主站与镜像站存档互通',
    items: [
      '同一浏览器切换主站与大陆镜像站时，可在「设置」页直接传递或合并界面设置、个人 Box 与自建流派。',
    ],
  },
  {
    date: '2026-11-24',
    title: '赛季更新对比、森空岛阵容导入与术语词典',
    items: [
      '上线「赛季更新对比」页，提供跨版本改动一图流及盟约、干员、装备、策略与规则的逐项对比。',
      '支持粘贴森空岛攻略链接导入阵容（可分阶段记录阵容配装、同步作者更新），微调后可生成短链或一图流扫码分享。',
      '新增「术语词典」与页内用语悬停释义，并重做交互式六章「图解教程」。',
    ],
  },
  {
    date: '2026-11-23',
    title: '小工具新增「漏怪文书」，支持搜索切换流派',
    items: [
      '「小工具 → 漏怪文书」可将本局流派、盟约与 Boss 一键带入《漏怪道歉书》或《流派使用申请书》并生成公文长图；流派页支持直接搜索切换预设与自建方案。',
    ],
  },
  {
    date: '2026-11-21',
    title: 'Boss 机制与召唤单位支持点词速查',
    items: [
      'Boss 详情页支持点击技能说明中的虚线词条，原位查看异常状态、特殊地块与召唤单位解析。',
    ],
  },
  {
    date: '2026-11-20',
    title: '敌人页补齐悬赏与普通敌人，流派联动个人 Box',
    items: [
      '「敌人」页补齐 Boss、悬赏敌人与特训普通敌人，点对策标签即可展开推荐干员与装备；「干员」页补齐自选与替补名单及实战职能筛选。',
      '流派页联动「我的 Box」提示缺卡替补与助战 6★ 借用建议，支持通过短码或二维码跨设备同步 Box。',
    ],
  },
  {
    date: '2026-11-19',
    title: '上线「我的 Box」个人练度档案',
    items: [
      '支持导入 MAA 识别结果、一图流练度表或粘贴干员名单，也可手动批量标记自持练度与助战借用状态，自动核对局内属性加成。',
    ],
  },
  {
    date: '2026-11-17',
    title: '新增个性化「设置」页',
    items: [
      '支持自定义顶部栏目与小工具的顺序和显隐、指定默认首页，以及切换深浅色主题、紧凑卡片与大字号。',
    ],
  },
  {
    date: '2026-11-16',
    title: '「本局」全站联动与「痛扁发牌」',
    items: [
      '设定本局流派、Boss 与禁池盟约后，全站干员、装备、策略与敌人对策同步高亮推荐并过滤禁池；支持一键复制联机求牌短语。',
      '小工具新增「痛扁发牌」（每日同题抓牌挑战与错题本）及联机「抽象文案」。',
    ],
  },
  {
    date: '2026-11-13',
    title: '支持 PRTS Wiki 页内分屏阅读',
    items: [
      '干员卡片与详情支持一键开启右侧 PRTS Wiki 分屏查阅，各栏目筛选状态与详情卡片支持链接直达分享。',
    ],
  },
  {
    date: '2026-11-11',
    title: '卫戍速查与图解教程上线',
    items: [
      '收录《卫戍协议·规程》干员、盟约、装备、策略速查卡片与交互式图解教程，提供阵容规划器与 Boss 站位路线图，支持离线访问。',
    ],
  },
];

export const WIKIS: readonly WikiSource[] = CURRENT_SEASON.credits.wikis;

/** 当前版本的流派参考。阵容与运营结合攻略正文、实战讨论及 Wiki 的干员特质整理。 */
export const UPLOADERS: readonly UploaderSource[] =
  CURRENT_SEASON.credits.uploaders;

export const FURTHER_READING: readonly UploaderSource[] =
  CURRENT_SEASON.credits.furtherReading;

export const LICENSES: readonly LicenseEntry[] = [
  ['代码', 'GNU AGPL-3.0'],
  ['整理后的数据（data/）', 'CC BY-NC-SA 3.0，沿用 PRTS 的协议'],
  ['游戏图片、名称与文本', '© 上海鹰角网络科技有限公司'],
  ['视频攻略', '版权归各 UP 主'],
];

export const spaceUrl = (uid: number): string =>
  `https://space.bilibili.com/${uid}`;
export const videoUrl = (bv: string): string =>
  `https://www.bilibili.com/video/${bv}/`;
