import {CURRENT_SEASON} from './season.ts';
import type {
  AboutUsageItem,
  LicenseEntry,
  UploaderSource,
  WikiSource,
} from './types.ts';

/**
 * 项目说明与数据来源，首次打开时的「关于」弹窗由此生成（src/lib/ui/about.ts）。
 *
 * 新增或更换数据来源时：
 *   1. 在对应赛季 credits 里补一条，写清楚用到了它的哪部分内容
 *   2. 把 aboutVersion 加 1，已看过弹窗的用户下次打开会再看到一次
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
    date: '2026-12-05',
    title: '顶栏与流派页视觉重做，「本局」状态常驻置顶',
    items: [
      '重做顶部导航与各栏目吸顶筛选栏：向下浏览时子栏目与筛选条件随手可切，手机竖屏与悬浮小窗进一步压缩顶栏高度；「本局」状态条改为常驻页面最上方。',
      '重做「流派」页视觉动线：将「导入攻略 / 分享码」与「新建流派」外置到一级顶栏，前置展示成型盟约、招募造价与战前 Box / Boss 核对，拆分核心阵容舞台与双栏策略配装看板。',
      '重组「设置」页分区与存档备份流程（新增圆角风格切换，支持从旧域名一键取回存档），并重做「添加到桌面」引导卡片与全站过渡动效。',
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
