/** 命中安装白名单后显示的设备名、标题和操作步骤。 */
export interface InstallGuide {
  title: string;
  summary: string;
  device: string;
  steps: string[];
}

type BrowserIdentity = Pick<Navigator, 'userAgent' | 'maxTouchPoints'> & {
  userAgentData?: {
    brands: readonly {brand: string}[];
    platform?: string;
  };
};

const homeTitle = '添加「卫戍速查」到桌面';
const homeSummary =
  '全屏无地址栏遮挡，开悬浮小窗或分屏对局查牌视野更大，已浏览资料离线秒开。';
const desktopTitle = '将「卫戍速查」安装为桌面小窗应用';
const desktopSummary =
  '独立窗口无浏览器顶栏干扰，紧贴模拟器或端游分屏查牌更清爽，本地缓存秒开。';
const androidSmallWindowStep =
  '安装后从桌面图标或系统「游戏工具箱 / 侧边栏」唤起小窗，即可彻底去掉浏览器地址栏，让顶底系统栏一体沉浸。';
const guides = {
  chrome: {
    title: desktopTitle,
    summary: desktopSummary,
    device: '桌面版 Chrome',
    steps: [
      '点击地址栏右侧的「安装」图标，或打开右上角「⋮ → 投放、保存和分享 → 将网页安装为应用」。',
      '在弹出窗口中点击「安装」，之后可固定到任务栏随时呼出。',
    ],
  },
  edge: {
    title: desktopTitle,
    summary: desktopSummary,
    device: '桌面版 Edge',
    steps: [
      '点击地址栏右侧的应用安装图标，或打开右上角「… → 应用 → 将此站点作为应用安装」。',
      '确认后点击「安装」，即可作为独立小窗运行或固定到任务栏。',
    ],
  },
  firefoxWindows: {
    title: '将「卫戍速查」固定到任务栏',
    summary:
      '独立窗口无多余标签栏干扰，对局时点任务栏图标即可一键呼出分屏速查。',
    device: 'Windows · Firefox',
    steps: [
      '点击地址栏右侧的「添加到任务栏」网页应用图标。',
      '在提示框中确认固定，之后可从任务栏直接启动独立窗口。',
    ],
  },
  chromeAndroid: {
    title: homeTitle,
    summary: homeSummary,
    device: 'Android · Chrome',
    steps: [
      '点右上角「⋮」菜单，选择「添加到主屏幕」或「安装应用」。',
      '按提示点「安装 / 添加」，即可在桌面生成独立图标。',
      androidSmallWindowStep,
    ],
  },
  edgeAndroid: {
    title: homeTitle,
    summary: homeSummary,
    device: 'Android · Edge',
    steps: [
      '打开浏览器菜单，选择「添加到手机」或「添加到主屏幕」。',
      '按系统提示确认，即可在桌面生成独立图标。',
      androidSmallWindowStep,
    ],
  },
  firefoxAndroid: {
    title: homeTitle,
    summary: homeSummary,
    device: 'Android · Firefox',
    steps: [
      '点右上角「⋮」菜单，选择「安装」或「添加到主屏幕」。',
      '在确认面板中点「添加」，或将图标拖放到桌面。',
      androidSmallWindowStep,
    ],
  },
  samsung: {
    title: homeTitle,
    summary: homeSummary,
    device: 'Android · 三星浏览器',
    steps: [
      '点地址栏安装图标，或打开菜单选择「添加页面至 → 主屏幕」。',
      '按提示确认即可生成桌面图标。',
      androidSmallWindowStep,
    ],
  },
  safariMac: {
    title: '将「卫戍速查」添加到程序坞',
    summary:
      '独立小窗贴边配合游戏分屏使用，省去浏览器工具栏遮挡，常用资料离线秒开。',
    device: 'Mac · Safari',
    steps: [
      '在顶部菜单栏点击「文件 → 添加到程序坞…」（也可从工具栏「共享」按钮进入）。',
      '确认名称后点击「添加」，即可从程序坞一键启动。',
    ],
  },
} satisfies Record<string, InstallGuide>;

function appleGuide(
  platform: string,
  product: string,
  touchPoints: number,
): InstallGuide | null {
  const mac = /^Macintosh; Intel Mac OS X (\d+)[._\d]*$/.exec(platform);
  const ios =
    /^(iPhone|iPod|iPad); CPU (?:iPhone )?OS (\d+)[._](\d+)(?:[._]\d+)* like Mac OS X$/.exec(
      platform,
    );
  // iPad 请求桌面网站时使用 Macintosh 标识。
  const ipad = ios?.[1] === 'iPad' || (!!mac && touchPoints > 1);
  const mobile = ipad || !!ios;
  const safari =
    /^Version\/(\d+)[.\d]* (?:Mobile\/[\w]+ )?Safari\/[\d.]+$/.exec(product);
  if (!mobile) {
    if (!mac || !safari || Number(safari[1]) < 17) return null;
    // 17/18 也可运行在旧 macOS 上。系统版本被冻结为 10_15_7 时，26 起才可直接确认支持 Sonoma。
    const frozenMac = platform === 'Macintosh; Intel Mac OS X 10_15_7';
    return Number(mac[1]) >= 14 || (frozenMac && Number(safari[1]) >= 26)
      ? guides.safariMac
      : null;
  }

  let browser = 'Safari';
  if (
    ios &&
    (Number(ios[2]) < 11 || (Number(ios[2]) === 11 && Number(ios[3]) < 3))
  )
    return null;
  if (!safari) {
    // 从 iOS/iPadOS 16.4 起，第三方浏览器才能使用系统分享菜单安装。
    if (
      !ios ||
      Number(ios[2]) < 16 ||
      (Number(ios[2]) === 16 && Number(ios[3]) < 4)
    )
      return null;
    const named =
      /^(?:Version\/[\d.]+ )?(CriOS|EdgiOS|FxiOS)\/(\d+)[.\d]* (?:Version\/[\d.]+ )?Mobile\/\w+ Safari\/[\d.]+$/.exec(
        product,
      );
    if (!named) return null;
    if (named[1] === 'CriOS' && Number(named[2]) < 115) return null;
    browser =
      named[1] === 'CriOS'
        ? 'Chrome'
        : named[1] === 'EdgiOS'
          ? 'Edge'
          : 'Firefox';
  }
  return {
    title: homeTitle,
    summary: homeSummary,
    device: (ipad ? 'iPad' : 'iPhone') + ' · ' + browser,
    steps: [
      safari
        ? '轻点底部或顶部工具栏的「共享」按钮（方框向上箭头；紧凑栏可先点「⋯」）。'
        : '轻点地址栏旁或菜单中的「共享」按钮，唤出系统分享面板。',
      '下滑选择「添加到主屏幕」（若未显示请先点「查看更多」），点右上角「添加」即可。',
    ],
  };
}

/** 按平台和浏览器的完整产品标识匹配安装入口。未知浏览器、内嵌壳或版本无法确认时返回 null。 */
export function getInstallGuide(nav: BrowserIdentity): InstallGuide | null {
  const firefox =
    /^Mozilla\/5\.0 \(([^()]+); rv:[\d.]+\) Gecko\/[\d.]+ Firefox\/(\d+)[.\d]*$/.exec(
      nav.userAgent,
    );
  if (firefox) {
    if (
      /^Android [\d.]+; (Mobile|Tablet)$/.test(firefox[1]) &&
      Number(firefox[2]) >= 58
    )
      return guides.firefoxAndroid;
    // 普通发行版从 143 起支持，Microsoft Store 版从 150 起支持。网页无法区分安装渠道。
    if (
      /^Windows NT 10\.0(?:; (?:Win64|x64|WOW64|ARM64))*$/i.test(firefox[1]) &&
      Number(firefox[2]) >= 150
    )
      return guides.firefoxWindows;
    return null;
  }

  const webkit =
    /^Mozilla\/5\.0 \(([^()]+)\) AppleWebKit\/[\d.]+ \(KHTML, like Gecko\) (.+)$/.exec(
      nav.userAgent,
    );
  if (!webkit) return null;
  const [, platform, product] = webkit;
  if (/^(?:iPhone;|iPad;|iPod;|Macintosh;)/.test(platform)) {
    const apple = appleGuide(platform, product, nav.maxTouchPoints);
    if (apple) return apple;
  }

  const android =
    platform.startsWith('Linux; Android ') ||
    nav.userAgentData?.platform === 'Android';
  const desktop =
    /^(?:Windows NT |Macintosh; Intel Mac OS X |X11; Linux )/.test(platform);
  if (!android && !desktop && !platform.startsWith('X11; CrOS ')) return null;
  const brands = nav.userAgentData?.brands.map(({brand}) => brand);
  // 仅匹配独立浏览器的标准产品串，避免把附带 Chrome/Safari 兼容标识的其他产品放行。
  const samsung =
    /^SamsungBrowser\/(\d+)\.(\d+)[.\d]* Chrome\/[\d.]+ (?:Mobile )?Safari\/[\d.]+$/.exec(
      product,
    );
  if (
    android &&
    samsung &&
    (!brands?.length ||
      brands.includes('Samsung Internet') ||
      brands.includes('Samsung Browser')) &&
    (Number(samsung[1]) > 5 ||
      (Number(samsung[1]) === 5 && Number(samsung[2]) >= 2))
  )
    return guides.samsung;
  const chromium =
    /^Chrome\/[\d.]+ (?:Mobile )?Safari\/[\d.]+(?: (EdgA|Edg)\/[\d.]+)?$/.exec(
      product,
    );
  if (!chromium) return null;
  if (chromium[1]) {
    if (brands?.length && !brands.includes('Microsoft Edge')) return null;
    if (android) return guides.edgeAndroid;
    return chromium[1] === 'Edg' && desktop ? guides.edge : null;
  }
  // 单凭 Chrome/… 也会匹配只报告 Chromium 内核的浏览器；需有明确的 Chrome 品牌。
  if (brands?.includes('Google Chrome'))
    return android ? guides.chromeAndroid : guides.chrome;
  return null;
}
