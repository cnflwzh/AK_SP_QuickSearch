# 公共 UI 组件与交互设计规范

本文档详细介绍速查页（`src/quickref/components/`）已沉淀的公共基础组件库、四级导航视觉体系、响应式（含安卓横屏小窗）策略、克制动效规范以及 Vue / CSS 常见避坑点。

---

## 1. 公共基础组件总览

新增页面、工具或改造旧界面时，**优先复用以下组件**，避免重复手写样式与交互逻辑：

| 组件 / Composable | 路径 | 职责 |
|---|---|---|
| `StickyToolbar.vue` | `src/quickref/components/StickyToolbar.vue` | 页内吸顶子工具栏（哨兵感知吸顶态、毛玻璃顶靠、与顶栏同步位移、筛选后平滑回滚起点） |
| `SubTabs.vue` | `src/quickref/components/SubTabs.vue` | 二级 / 三级视图与分类 Tab 栏（支持默认底槽与 `variant="ghost"` 轻量无框胶囊、滑动滑块、数量角标、防孤项换行、矮窗横滚） |
| `Segmented.vue` | `src/quickref/components/Segmented.vue` | 行内轻量二三选一分段控件（设置项、初始/精锐、标注画笔） |
| `SearchInput.vue` | `src/quickref/components/SearchInput.vue` | 页内可清空搜索框（左侧图标、渐显 `✕` 清空按钮、iOS 16px 防放大、矮窗高度适配） |
| `SelectInput.vue` | `src/quickref/components/SelectInput.vue` | 下拉选择框（支持 `idleLabel` 简短未激活标签、PC 定制悬浮菜单、移动端原生选择器） |
| `SectionHeading.vue` | `src/quickref/components/SectionHeading.vue` | 分组标题与延伸分割线（色条 / 圆点 / 极简风格、角标、副标题、`#extra` 插槽） |
| `EmptyState.vue` | `src/quickref/components/EmptyState.vue` | 空列表 / 无筛选结果提示块（卡片/平铺、紧凑模式、重置操作按钮与自定义操作插槽） |
| `CopyButton.vue` | `src/quickref/components/CopyButton.vue` | 一键复制按钮（已复制态勾选图标与配色切换、权限受限降级） |
| `ConfirmButton.vue` | `src/quickref/components/ConfirmButton.vue` | 危险操作内联二次确认按钮（替代 `window.confirm()`，外部点击 / `Esc` 自动取消） |
| `StatusNotice.vue` | `src/quickref/components/StatusNotice.vue` | 内联状态 / 成功 / 警告 / 错误提示条（自动绑定 `role="status"` / `role="alert"`） |
| `useSlidingPill.ts` | `src/quickref/components/useSlidingPill.ts` | GPU 加速滑动滑块测量、字体就绪重测、`KeepAlive` 重测与横向居中滚动 |
| `useScrollDock.ts` | `src/quickref/components/useScrollDock.ts` | 协调单行吸顶主导航与页内 `StickyToolbar` 的下滑自动让位、上滑即刻唤出 |
| `useClipboardCopy.ts` | `src/quickref/components/useClipboardCopy.ts` | 防竞态剪贴板写入、定时重置与自动降级 Composable |

---

## 2. 组件详细用法

### 2.0 `StickyToolbar.vue` & `useScrollDock.ts`（顶栏常驻与页内吸顶协同）

速查页顶部由三层协同构成，确保对局中随时可看「本局」状态、随时可切筛选条件且滚动时零断层：

1. **常驻「本局」顶坞（`RunBanner.vue` `#run-dock`）**：一旦设定本局流派、Boss 或禁池盟约，锁定在 `position: sticky; top: 0; z-index: 40`，由 `ResizeObserver` 实时写入 `--run-dock-height`，不随页面向下滚动隐藏。
2. **一级导航栏（`QuickrefApp.vue` `#qbar`）**：吸顶于 `top: var(--run-dock-height, 0px)`（`z-index: 35`），高度实时写入 `--qbar-height`；向下滚动超过阈值时通过 `--dock-shift` 向上收起至 `#run-dock` 后方让出列表视野，向上轻滑即刻唤出。
3. **页内吸顶工具栏（`StickyToolbar.vue`）**：
   - 固定绑定 `top: var(--top-chrome-height)`（即 `runDockHeight + qbarHeight`），并**与 `#qbar` 共享同一个 GPU 合成位移 `transform: translate3d(0, var(--dock-shift, 0px), 0)` 及过渡变量（`--dock-dur`、`--dock-ease`）**，杜绝主线程 `top` 动画与合成线程 `transform` 速率不一致导致的漏白缝隙。
   - 在 `<= 680px` 移动端窄屏下自动启用紧凑内边距与 `1–2` 行高密度筛选排布。
   - 页面内执行 `scrollIntoView` 或锚点定位时，统一读取 `useScrollDock.ts` 导出的 `visibleChromeHeight` 计算可见顶栏底边。

### 2.1 `SubTabs.vue`（二 / 三级 Tab 切换栏）

泛型组件（`generic="T extends string | number = string"`），支持 `v-model` 与方向事件 `@change(id, direction)`：

```vue
<SubTabs
  v-model="activeTab"
  :items="[
    {id: 'fixed', label: '固定干员', count: 142},
    {id: 'selectable', label: '自选干员', count: 75},
    {id: 'substitute', label: '替补干员', count: 13},
  ]"
  :level="2"
  panel-id="roster-panel"
  aria-label="干员来源"
  attr="roster-source"
  @change="(_, dir) => (panelDir = dir)" />
<div v-bind="subTabPanelAttrs('roster-panel', activeTab)">
  <!-- 当前来源的内容 -->
</div>
```

- **Props**：
  - `items: readonly SubTabItem<T>[]`：`{ id, label, count?, title?, disabled? }`
  - `level?: 2 | 3`（默认 `2`）：控制体量与视觉重量（见第 3 节）
  - `inline?: boolean`（默认 `false`）：独立成行时保持 `false`（启用 `@container subtabs`）；与 `<select>` / 按钮共处 `.bar` 工具栏时传 `inline`（避免独占一整行）
  - `overflow?: 'auto' | 'scroll' | 'wrap'`（默认 `'auto'`）：自动根据总宽估算值在窄屏启用均衡网格拆行，矮窗下强制单行滚动
  - `variant?: 'default' | 'ghost'`（默认 `'default'`）：`ghost` 省去外层底槽，配合圆角胶囊滑块用于二级栏下方的标签筛选条，避免多层底框叠压
  - `attr?: string`：为每个 Tab 按钮挂载 `data-${attr}` 属性（兼容样式或测试选择器）
  - `label?: string` 或原生 `aria-label`：为内部页签组或单选组命名。
  - 切换内容面板时传 `panelId`，并在内容容器绑定 `subTabPanelAttrs(panelId, activeTab)`。该函数从 `SubTabs.vue` 导出，生成面板的 ID、角色和指向当前页签的名称。若面板一开始就有可聚焦控件，可以传第三个参数 `false`，省去面板自身的 Tab 停靠点。
  - 筛选同一列表或选择参数值时省略 `panelId`，以单选组表达当前选项。使用 `#icon="{item}"` 在选项文字前展示图标。
- **配合内容区过渡**：
  - 静态/条件区块：给内容容器加 `:key="activeTab" :class="{'subtab-panel': !!panelDir}" :data-dir="panelDir || undefined"`（样式定义在 `public/assets/css/quickref.css`）
  - `KeepAlive` 动态组件（如 `ToolsView.vue`）：使用 `<Transition :name="dir === 'prev' ? 'subtab-prev' : 'subtab-next'" mode="out-in">`

### 2.2 `Segmented.vue`（行内分段选项）

适合卡片或表单行内的参数开关（如「初始 / 精锐」、主题模式、画笔选择），底层同样复用 `useSlidingPill.ts`：

```vue
<Segmented
  :labels="['初始', '精锐']"
  :active="state.opElite ? 1 : 0"
  attr="opel"
  @change="state.opElite = $event === 1" />
```

### 2.3 `SearchInput.vue`（可清空搜索框）

```vue
<SearchInput
  v-model="search"
  placeholder="搜干员名 / 拼音 / 盟约…"
  aria-label="搜索干员"
  @clear="onClear" />
```

- 通过 `defineOptions({inheritAttrs: false})` 将 `class` / `style` 绑在外层容器，将 `aria-label`（或 `label` prop）精准绑在内部 `<input>` 上。
- 可选 `initial-focus` 属性会在内部 `<input>` 上添加 `data-initial-focus`（供弹层自动聚焦使用）。

### 2.4 `SelectInput.vue`（下拉选择框）

泛型组件（`generic="T extends string | number = string"`），同时支持扁平选项与 `<optgroup>` 分组选项：

```vue
<SelectInput
  v-model="state.opCovenant"
  :options="[
    {value: '', label: '全部盟约'},
    ...ALL_COVENANTS.map((name) => ({value: name, label: name})),
  ]"
  highlight-active
  aria-label="盟约" />
```

- **双端交互策略**：
  - **PC 端（非 `pointer: coarse`）**：点击触发框后通过 `Teleport` + Top Layer `popover="manual"`（不支持时自动降级为 `position: fixed`）弹出主题定制悬浮菜单，自动避让视口上下边缘并翻转，完整支持 `ArrowUp` / `ArrowDown` / `Home` / `End` / `Enter` / `Esc` 键盘导航、分组标题、禁用项与当前选中勾选标记，且不会被 `<dialog>` 或 `overflow: hidden` 容器裁切。
  - **移动端 / 触屏（`pointer: coarse`）**：保持与 PC 一致的美化触发框外观，上层覆盖透明原生 `<select>`（`font-size: 16px` 防 iOS 自动缩放），点击直接调用系统原生选择器。
- **Props**：
  - `options: readonly SelectEntry<T>[]`：支持 `{ value, label, disabled? }` 或分组 `{ label, options }`
  - `highlightActive?: boolean`（默认 `false`）：当前值非默认值（空串或 `0`，亦可通过 `defaultValue` 指定）时，以主色边框与浅底提示筛选已激活
  - `compact?: boolean`（默认 `false`）：紧凑内边距版本，适用于局内本数、地图场地等窄栏位
  - `disabled?: boolean`、`id?: string`、`placeholder?: string`、`label?: string`（或透传 `aria-label`）
  - `triggerLabel?: string` 可单独指定收起时显示的短标签。展开后的选项仍显示完整文字。
  - `idleLabel?: string` 在未激活筛选（处于默认空值或 `defaultValue`）时显示简短标签（如 `盟约`、`实战职能`），选中具体筛选项后自动显示该项名称。
- **动作型下拉**：传入固定 `:model-value="''"` 并监听 `@update:model-value` 或 `@change` 即可，移动端会在下一帧自动将原生 `<select>` 复位到绑定值。

### 2.5 `SectionHeading.vue`（分组标题栏）

```vue
<SectionHeading
  title="精二 60 · 满加成"
  count="42 名"
  desc="自持满档加成（攻+10% 防+10% 血+10%）"
  accent="var(--bx-r3)"
  variant="dot"
  :level="3">
  <template #extra>
    <!-- 可选右侧控件 -->
  </template>
</SectionHeading>
```

- `variant`：`'bar'`（左侧竖色条，适合主体内容大分组）、`'dot'`（圆点，适合状态桶分组）、`'plain'`（极简低权重小标题，适合详情弹窗内部区块）。
- `countTone`：`'default' | 'danger'`（如助战超限时切为红色警示角标）。
- 矮窗口（`max-height: 600px`）自动隐藏次要 `desc` 节省空间。

### 2.6 `EmptyState.vue`（空态提示）

```vue
<EmptyState
  v-if="!items.length"
  card
  message="当前筛选下没有匹配的干员"
  action-label="清空筛选"
  :show-action="hasActiveFilter"
  @action="resetFilters" />
```

- 支持 `card`（复用 `.nc` 卡片背景边框）、`compact`（弹窗/小区块紧凑内边距）以及默认插槽（追加次要链接或操作按钮）。

### 2.7 `CopyButton.vue` & `useClipboardCopy.ts`（一键复制）

```vue
<!-- 按钮直接复制，失败时用 prompt 降级 -->
<CopyButton
  :text="leaderBriefText"
  label="复制要点"
  copied-label="已复制"
  variant="compact"
  prompt-title="复制发给好友的领袖要点" />

<!-- 失败时由父组件展示内联只读文本框 -->
<CopyButton
  :text="wishlistText"
  label="复制给队友"
  fallback-mode="emit"
  @copied="copyFallback = ''"
  @fallback="copyFallback = $event" />
```

- `text` 支持传入字符串或函数 `() => string`（仅在点击时延迟拼接文本）。
- 若一个页面有多处自定义复制入口（如 `ExcuseTools.vue` 同时有随机抽取与正文点击复制），可直接调用 `useClipboardCopy(resetMs)`。

### 2.8 `ConfirmButton.vue`（危险操作二次确认）

```vue
<ConfirmButton
  v-if="hasAnyMarked"
  label="清空全部"
  confirm-label="确认清空"
  :reset-key="`${rosterSource}:${editMode}`"
  @confirm="confirmClearAll" />
```

- `tone`: `'danger'`（默认，红色警示）或 `'neutral'`（中性操作如「恢复默认」）。
- 内置外部点击与 `Esc` 键自动取消；传入 `reset-key` 可在切换上下文时自动复位。

### 2.9 `StatusNotice.vue`（内联提示条）

```vue
<StatusNotice
  v-if="notice"
  tone="info"
  :message="notice"
  dismissible
  @dismiss="notice = ''" />
```

- `tone` 支持 `'info' | 'accent' | 'success' | 'warning' | 'danger'`。`accent` 用站点强调色呈现普通提示。`warning` 和 `danger` 使用 `role="alert"`，其余使用 `role="status"`。

---

## 3. 四级导航层级体系

为了防止多层切换栏视觉打架，全站严格区分四级切换样式：

1. **一级主导航**（`QuickrefApp.vue` `.tabs`）：顶栏吸顶、开放式底边下划线，无外框。
2. **二级切换栏**（`<SubTabs :level="2" />`）：紧贴一级导航之下的页面主子视图切换，较高高度（`36px`）、`13.5px` 粗体、**实心主色（`--accent`）滑块**与柔和阴影。
   - 例如：`干员` 与 `我的 Box` 顶部的固定/自选/替补、`敌人` 顶部的 Boss/悬赏敌人/普通敌人、`小工具` 顶部的子工具切换栏、`速览` 全部/核心/附加、`装备` 等阶、`策略` 分类。
3. **三级切换栏**（`<SubTabs :level="3" />`）：嵌套在二级页或卡片内的子视图切换，更紧凑高度（桌面 `30px` / 触屏与小窗 `34px`）、`12.5px` 字号、**浅底描边浮卡滑块**与主色文字，视觉重量明确弱于二级。
   - 例如：`干员 → 固定干员` 下的等阶栏、`敌人 → Boss` 的难度与特性筛选、`敌人 → 悬赏敌人` 的出现场次、`Boss 详情` 站位图视图、`流派` 终盘阵容/按等阶抓牌、`对局速查` 分区、`局内抓取` 整备区/装备、`痛扁发牌` 模式、导入指南弹窗来源页签。
4. **行内表单开关**（`<Segmented />`）：最小占比的表单参数选择（如「初始 / 精锐」、设置项、标注画笔）。

### 多尺寸换行与溢出策略

- **防孤项均衡拆行**：`SubTabs.vue` 按内容长度估算单行宽度，正常高度（`min-height: 601px`）窄屏下：
  - 2–4 项独立栏（如固定/自选/替补）在手机端收紧边距并等宽铺满单行，杜绝 `2+1` 孤项。
  - 5–8 项宽栏（如小工具、策略分类）在容器低于阈值时切为均衡网格（`3+2`、`3+3`、`4+3`、`4+4`），杜绝 `7+1` 孤立尾项。
- **矮窗强制单行横滚**：在 `@media (max-height: 600px)`（安卓横屏悬浮小窗 640×400 / 860×380）下**永不折成多行**，保持紧凑单行，溢出时自动横向滚动并显示左右渐变遮罩与 `‹` / `›` 边缘提示，同时自动将当前激活 Tab 滚入居中视野。

---

## 4. 响应式与安卓横屏小窗适配

速查顶栏按开发者模式显示的 **CSS 视口宽高** 分档。下表是同一台手机的实测值，横向持机的小窗也可能高于宽。

| 顶栏布局 | Chrome 视口 | PWA 视口 | 页面表现 |
| --- | --- | --- | --- |
| 常规竖屏 | 384×732 | 384×788 | 按用户设置显示标题和图解教程入口，搜索框和栏目各占一行。 |
| 紧凑小窗（竖放 / 横放） | 384×498 / 384×460 | 384×554 / 384×516 | 隐藏标题，搜索入口和栏目共用一行，输入时搜索框占满该行。 |
| 宽横屏全屏 | 808×263 | 808×319 | 隐藏标题，展开搜索时仍可看到并切换栏目。 |

顶栏的项目默认值与判定函数统一在 [viewportLayout.ts](../src/lib/ui/viewportLayout.ts)。宽度 ≤480px 且高度 ≤600px，或任意宽度且高度 ≤520px 时，导航进入单行布局。单行布局在宽度 ≤960px 时收起标题，≤639px 时为展开的搜索框让出整行。系统报告的浮窗、≤360px 的极窄视口和近方形分屏也会收起标题。设置页和 Box 的访问仍由独立的浮窗检测决定。

在「设置 → 赛季与诊断 → 开启开发者模式 → 调整尺寸断点」可选择上表中的任一尺寸预览草稿，应用后整站顶栏立即使用本机配置。关闭开发者模式会使用项目默认值，再次开启可继续调试。选择「恢复默认断点」会清除本机调整。

「浏览器诊断」可单独复制 UA，也可复制包含视口、PWA 安装清单、窗口控件覆盖区域、离线缓存和页面加载耗时的完整报告。复现窗口问题后点「刷新诊断」采集当前状态。「网络、离线缓存与存储」可手动请求本站安装清单或检查本地存储读写，结果会附在报告里。

排查偶发错误时，先开启开发者模式，再到出问题的页面复现并返回设置。「最近错误」保留本标签页最近 20 条记录，关闭开发者模式时清空。浏览器限制会话存储时，只能查看当前页面加载以来的记录。

- **双维度断点**：竖屏手机按宽度（`max-width` / `@container`），横屏小窗按高度（`@media (max-height: 600px)`）。
- **容器查询优先**：速查主内容区 `#view` 已声明 `container: quickref-view / inline-size`，小工具区 `.numbers-tools` 声明了 `number-tools`，独立 `SubTabs` 声明了 `subtabs`，Wiki 分屏列声明了 `quickref-column`。组件样式优先使用 `@container`，避免 PRTS Wiki 半栏或折叠屏下误判为宽桌面。
- **触控底线**：任何可点击按钮与 Tab 在触屏与小窗下高度不得低于 `34px`（常规移动 `38–42px`，矮窗可压到 `34–36px`）。
- **抽屉双端形态（`BuildPicker.vue`）**：桌面端与矮横屏小窗从视口左侧滑入（`-100% → 0`）；移动端竖屏（`<= 640px` 且 `min-height: 500px`）采用底部半屏抽屉，初始停靠在约 `62%` 高度，支持手指在列表或顶栏上滑实时跟手扩展至 `90%` 并在到达顶点后无缝续滚列表，列表到顶下拉可回缩至 `62%` 或顺势关闭。
- **必测视口**：`390×844`、`640×400`、`860×380`、`625×670`、`1280×900` 及 PRTS Wiki 分屏窄栏态。

---

## 5. 同心圆角规范（Apple HIG）与动效节奏

### 5.1 同心圆角变量与公共设置

全站卡片、浮层、输入控件、内部滑块与头像徽章统一复用 `public/assets/css/base.css` 中的同心圆角语义变量（满足外层容器与内嵌控件 $R_{\text{outer}} = R_{\text{inner}} + d$ 的同心几何关系），严禁在业务样式中随意硬编码零散像素值：

| CSS 变量 | 默认（`apple` 圆润同心） | `balanced`（均衡适中） | `sharp`（硬朗利落） | 典型场景 |
|---|---|---|---|---|
| `--r-2xl` | `20px` | `16px` | `10px` | 模态弹窗、底部抽屉面板（`DetailSheet`、`PlannerSheet`、引导弹窗） |
| `--r-xl` | `16px` | `12px` | `8px` | 大型工作台壳体、悬浮下拉菜单 |
| `--r-lg` | `14px` | `10px` | `6px` | 一级分组大卡片（`.nc`、`.panel`、`.pl-card`、`.recent-tray`、`.tr-nav`） |
| `--r-md` | `12px` | `9px` | `5px` | 列表标准卡片与二级切换底槽（`.oc`、`.fxc`、`.lwr`、`.runb`、`SubTabs(level=2)` 外框） |
| `--r-sm` | `10px` | `7px` | `4px` | 独立输入/按钮与三级底槽（`SearchInput`、`SelectInput`、`.btn`、`SubTabs(level=3)`、`Segmented` 外框） |
| `--r-inner` | `7px` | `5px` | `2.5px` | 槽内滑块、列表菜单项与内嵌大头像（`SubTabs(level=3)` / `Segmented` 滑块、`.op-av`、`.sp`） |
| `--r-xs` | `5px` | `4px` | `2px` | 行内小标签、紧凑头像与小徽章（`.tag`、`.cv`、小尺寸图标） |
| `--r-2xs` | `3px` | `2px` | `2px` | 极小角标与微缩装备贴图 |
| `--r-pill` | `999px` | `999px` | `999px` | 全胶囊形态（顶栏搜索框、数量角标、筛选胶囊） |

用户可在「设置 → 外观与显示 → 圆角风格」切换 `cornerRadius`（`'apple'` 圆润 / `'balanced'` 适中 / `'sharp'` 利落），由 `src/lib/settings/store.ts` 同步到 `:root[data-radius]`。

### 5.2 克制而有顿挫感的动效节奏

- **按压起跳与顺流落定**：
  - **触觉顿点（`:active`）**：Tab、分段项与工具栏按钮按下时在 `55–60ms` 内微缩至 `0.955–0.97`，松手瞬间回弹，提供干脆的物理起跳反馈。
  - **非对称滑块滑行**：`useSlidingPill` 驱动的一/二/三级滑块采用位移弹簧减速（`transform 0.23–0.25s var(--ease-spring)`，`cubic-bezier(0.16, 1, 0.3, 1)`）配合宽度快收（`width 0.16–0.18s var(--ease-snappy)`，`cubic-bezier(0.25, 1, 0.5, 1)`），既有初速冲力又有柔和落定，无弹簧过冲。
  - **斜向顺流衔接**：一级 `.pane[data-slide]` 与二/三级 `.subtab-panel` / `.subtab-next` / `.subtab-prev` 沿按钮水平移动方向叠加 `4px` 向下微落差（`translate3d(±14px, 4px, 0)`），配合 `15ms` 滑块微领跑，让视线从按钮顺势滑入下方内容。
  - **折叠抽屉顺推**：筛选抽屉、散件合成反查、本局禁池与练度画笔条统一通过 `.q-drawer` 或 `<Transition name="q-expand">`（`grid-template-rows: 0fr → 1fr` + `translateY(-6px → 0)`）从触发按钮向下平滑推开，杜绝硬切跳变。
- **双通道减弱动效**：所有动画和过渡必须同时响应：
  1. 系统级 `@media (prefers-reduced-motion: reduce)`
  2. 站点设置项 `:root[data-motion="reduce"]`
  3. JS 逻辑统一调用 `src/lib/ui/dom.ts` 中的 `prefersReducedMotion()`

---

## 6. Vue / CSS / TypeScript 易踩坑点

1. **Scoped CSS 中的 `:global(...)` 截断陷阱**：
   - 错误：`:global(:root[data-theme='dark']) .my-box { ... }` —— `@vue/compiler-sfc` 会丢弃 `:global(...)` 后半段，编译成 `:root[data-theme=dark] { ... }`，导致样式错挂到 `<html>` 上！
   - 正确：将整条选择器包裹在 `:global(...)` 内：
     ```css
     :global(:root[data-theme='dark'] .my-box) { ... }
     @media (prefers-color-scheme: dark) {
       :global(:root:not([data-theme='light']) .my-box) { ... }
     }
     ```
2. **原生 ARIA 属性透传**：
   - 模板中的 `aria-label="..."` 不会被 `vue-tsc` 自动映射为 `ariaLabel` prop。包装 `<input>` 或 `role="tablist"` 时，应采用 `defineOptions({inheritAttrs: false})` + `useAttrs()` 读取 `attrs['aria-label']`，并同时支持可选 `label` prop。
3. **ESLint 模板闭合规则**：
   - 本项目启用 `vue/html-closing-bracket-newline: never`（与 Prettier `bracketSameLine` 一致），多行标签的 `>` 与 `/>` 必须跟在最后一个属性同行。
