# 国服卫戍协议更新工作流

维护中，实装数据核对通过后自动发布。公告预览可以提前发布。后续赛季沿用下面的命令与发布流程，活动名、赛季号、源提交和维护安排写在各次更新的 JSON 记录中。

## 本机触发与状态查询

Windows 计划任务 `AK-SP-SeasonWatch` 每两小时在北京时间偶数整点启动一次普通 Node 检测脚本，维护期间沿用这一频率。每轮比较官网公告正文。维护开始后，同时检查上游国服资源涉及的提交。如果数据刚好在一轮检查结束后上传，下一轮会在约两小时后发现，核对和部署另需时间。

相同内容、HTTP 304 和已处理的提交都会跳过。只有相关公告或资源发生变化、官网历史需要补查、或未完成的事件需要续跑时，才会启动本机 `codex exec`。同一轮发现的待办会依次处理。一次处理失败后，留到下一轮重试。部分数据尚未到齐时，处理器退出，由脚本等待后续提交。正式数据发布后，最新修订的勘误继续监看到维护起点后 48 小时。

任务使用当前 Windows 用户的普通登录会话，锁屏期间可运行。关机、休眠或注销期间的检查在恢复登录后补做。首次接管核对最近一周的公告，后续按官网栏目翻页补到上次成功检查的位置。若官网的历史记录不足以覆盖离线时段，会保留缺失的日期和栏目供复核。

每次赛季的监看配置取自项目远端 `main` 的完整提交。在其他工作树发布的新赛季同样会被发现。安装目录须保留检测脚本和 Git 远端配置。来源游标、待办和退避状态保存在 Git 忽略的 `.codex-season-updates/watch/state.json`。每次先持久化待办，再启动 Codex。中断恢复优先核对两站实际部署和已发布的数据来源。维护改期时，同一份数据延后到新的维护时间复核。

监看器和交给 Codex 的任务正文从计划任务登记的本机目录加载，可用下方 `Status` 查看 `WorkingDir`。监看代码升级后，确认这个目录已包含发布版本。迁移到专用工作树时，等当前轮次完成，再从新目录执行 `.\scripts\season-watch-task.ps1 Install -StateDir <原状态目录的绝对路径>`。沿用原状态目录即可续接已登记事件和监看进度。

```powershell
npm run season:watch -- --status
.\scripts\season-watch-task.ps1 Status
```

首次安装或迁移到另一台 Windows 机器时，先准备 Node、Codex CLI、Git、GitHub CLI 和该用户的发布签名环境。按以下顺序切换。

1. 运行 `npm run season:watch -- --init`，只建立基线并留存发现的待办。重复初始化会保留已有状态。
2. 运行 `.\scripts\season-watch-task.ps1 Install`，然后用 `npm run season:watch -- --request-probe` 和 `.\scripts\season-watch-task.ps1 Run` 验证这台机器的实际调度会话。探针读取 Git 与 GitHub 并进行一次显式的只读模型往返。用 `--status` 确认 `lastProbe.outcome` 为 `done`。
3. 停用原先负责同批更新的 Codex 定时任务，执行 `npm run season:watch -- --arm`。手动请求 `.\scripts\season-watch-task.ps1 Run` 后检查 `ticks`、`dispatches` 和来源错误。没有变更时检查次数递增，模型派发数不变。
4. 需要暂停发布时执行 `npm run season:watch -- --disarm`，仍可收集事件。卸载计划任务使用 `.\scripts\season-watch-task.ps1 Uninstall`，保留状态供恢复。恢复老监看前先停用轻量检测器的派发。

## 发现和登记

1. 在最新的 `develop` 上运行 `npm run season:notice -- discover`。按官网详情和游戏内调整日志确认是否涉及卫戍协议。对主公告和每份相关更正运行 `npm run season:notice -- coverage <官网公告链接>`。逐段核读全文和图片，特别留意散落在「战斗」「其他」等章节中的卫戍修复。登记提取的公告条目、需补充的原文和图片核读结果。公式、装备和召唤物等同名对象需结合上下文确认是否影响本玩法。
2. 在 `data/updates/<更新ID>.json` 登记本次更新，再运行 `npm run season:catalog`。取基线、上游活动和卡池的字段定义见下表。同一赛季可登记多个修订。没有公告就继续使用当前正式版。新增一般公告无需专门为该赛季编写 Vue 或修改监看脚本。信息较多时可以增补独立的富预览。
3. 在公告期发布这条记录，经现有检查和开发预览验收后快进正式站。流派页会提示受影响的主力、阶段和备选。速查和正在玩的阵容继续采用现行数据。

| 字段 | 如何填写 |
| --- | --- |
| `id`、`seasonId`、`activityId` | 本次更新的稳定 ID、目标赛季 ID、国服活动表里的 ID。更新 ID 与文件名一致。 |
| `fromSeasonId`、`fromRuleVersion`、`baselineSourceSha` | 上一正式赛季、正式修订和对应国服完整 Git 提交号。季中更新可省略 `fromSeasonId`。跨季可另给 `baselineActivityId`、`baselineVersion` 锁定旧上游版本。 |
| `announcementUrl`、`maintenanceStart` | 官方详情链接和带 UTC 偏移的维护起点。若另发更正公告，可保留原文并登记 `maintenanceNoticeUrl`。 |
| `noticeReviews` | 每篇核读过的官网公告登记 `url` 和正文 `digest`。用 `include` 纳入上下文涉及卫戍、但未被自动提取的整段原文。公告内图片按 `src` 登记核实过的调整条文 `lines` 或与玩法无关的具体理由 `reason`。正文变动后复核并更新对应记录。 |
| `additions`、`departures`、`expectedSections` | 已确认的固定池进出名单和预期实装变动的分区。如只有数值变化，可用 `covenants`、`equipment`、`strategies`、`rules` 等作为核对目标。记录未知值时保留出处。 |
| `announcedSourceSha` | 可选，确认仍使用旧游戏数据时的上游完整提交号。用于维护前已提前上传数据的情形；缺省从正式基线比较。 |
| `buildsUnderReview`、`publication` | 待重新校订的内置流派名；公告期写空数组和 `null`。正式候选填入 `publication.ruleVersion` 和 `publication.sourceSha`。公告名单有出入时附上 `publication.rosterCorrection` 的实际进出名单和证据。 |
| `publication.coverageSourceDigest`、`publication.coverageIndexDigest` | 前者取自 `season:source` 报告，绑定基线与候选的上游 SHA、快照指纹和分区差异；后者按首次完整逐项核对输出的值登记，供 CI 在离线检查时复核覆盖清单。重新取数或修改清单后，以重新核对的结果为准。 |
| `maintenanceChecks` | 本次公告的专项复核项，例如特质文字、图解标签或旧档兼容。执行器处理事件时读取此清单。 |
| `battleTemplateKeys` | 自选干员或召唤物涉及公共模板时，先以活动表和技能、天赋核实关联，再逐个填写确切模板键。取数器按同一组键读取新旧版本。使用历史报告时可用 `--baseline-battle-dir` 指向已核实的旧模板表。 |
| `previousNoticeUpdate` | 两个实际游戏版本共用一篇主公告时，可填上一正式修订的更新 ID，并保留逐篇 `noticeReviews`。同版本勘误直接更新原记录的清单。 |
| `publication.mergedComparisonIds` | 站内曾把同版本勘误单列时，登记已分享的旧版本 ID，以便旧链接继续打开所属补丁。 |

## 维护中取数和准备

以本次记录路径代替下列 `<记录>`。将临时材料放在 Git 忽略的 `.codex-season-updates/` 下，按更新 ID 分目录。只在上游提交变化或需要重试时重新取数。

```sh
npm run season:source -- --update <记录> --sha <上游完整SHA> --out <候选报告.json>
npm run season:prepare -- --update <记录> --candidate <候选报告.json>
```

源报告包含各表来源与指纹、结构化数据、基线差异和公告核对结果。关卡和子地图从活动实际引用读取；`levels` 保存地图、路线、波次和关卡覆盖，`enemyStats` 保存对应敌人的各等级数值。加 `--cache-dir .codex-season-updates/cache` 可复用同一提交的下载。配套国服 excel 与 levels 可离线重放，参数见 `npm run season:source -- --help`。遇到网络失败、旧数据或分批提交，保存报告，在下一次变化时重试。进入正式候选需要 `status=changed`、`checks.baselineMatched=true`、`checks.updateMatched=true`，并核实公告涉及的逐项差异。核查本次明确变动的盟约、技能、敌人及关卡时，要能区分新版字段和上次遗留字段。

源报告还会把当前活动与公共卫戍配置中未建模的字段分别列入 `activityConfig` 和 `activityCommon`，字典行按「字段/原始行 ID」登记。以后出现新的玩法分区时同样参与逐项审核。使用旧 `--baseline` 报告时，取数器按原 SHA 重读活动表、验证原始哈希并补齐这些字段；离线时可以提供缓存或原始 `--baseline-source-dir`。

`season:prepare` 返回独立的候选包。按 `prepare.json` 取建议的干员数据、固定分享槽、历史身份、流派影响及待核项，结合 `candidate.json` 将有出处的正式字段写入站内赛季数据。保留站内自选/替补身份、攻略校订、特殊规则和原编号。运行任务负责完成此步骤。缺少证据的数值可以标记待确认；关键卡池或规则仍缺证据时继续等待。

Windows 上若项目盘在 `season:prepare` 的目录重命名步骤返回 `EPERM`，可在同一条命令末尾加 `--out-dir "$env:TEMP\aksp-season-prepared"`。使用命令返回的候选包路径继续归档。源报告里的完整提交号与校验要求保持一致。

- **季中修订**。将包内 `previous/` 的独立快照归档到 `data/comparison/archive/<更新ID>/`，在 `data/comparison/archives.ts` 登记其默认导出。这样旧链接还能打开原值。正式数据沿用赛季 ID；保留离池干员在 `historicalOperators` 的身份，分享编号只在末尾追加。
- **跨大赛季**。按[赛季数据维护约定](data-guide.md)建立目标赛季，在轻量目录和完整注册表登记，设置新的 `CURRENT_SEASON`。新赛季使用独立的流派、本局存档和分享编号。存档仍可在原赛季身份下解释。两季间的官方数据差异供对比与攻略校订使用。
- **内置攻略**。检查建议的主力、备选和文本引用，无法证实替换时标为待校订。玩家保存的槽位保留原装备与备选。

候选包中的 `leader-health.json` 由 `season:prepare` 从实装领袖、模式与关卡数据生成。把这份表登记为对应正式修订的 `leaderHealth`，保留上一版的表。发布检查会逐维核对领袖、形态、模拟模式与难度的生命值。

实装报告的 `battleTemplates` 包括本活动的战斗模板、配置实际引用的模板及固定池默认技能对应的模板族。核对通用技能时注明其与卫戍配装的关系。离线重放需要提供与上游 SHA 对应的 `battle/buff_template_data.json`，可用 `--battle-dir` 和 `--baseline-battle-dir` 指定目录。

## 逐项核对差异页

每个实际游戏补丁保留两份清单，以更新 ID 命名，随候选提交入库。同一游戏版本的后续实装勘误并入原清单。对照本次实际比较的一对正式版本，逐项核实以下两种来源。

| 清单 | 每项如何核对 |
| --- | --- |
| `data/coverage/<更新ID>-notice.json` | 以官网提取的完整条文为 `line`，把调整对应到 `targets`。同一条调整列出多名干员或多个机制时，分别核实每个对象的实际字段或具体说明。只有公告证据时，差异页写明官方确认的调整和仍待核实的细节。 |
| `data/coverage/<更新ID>-source.json` | 对照候选报告的 `diff.sectionChanges`，按 `section`、`change`（added、removed、changed）以及每个稳定 ID 分别核对。包括公告未点名的玩法调整，如普通敌人的随行组合、敌方配置系数和关卡路线。同一成因的内部改名、等义文案等可合并列出准确 ID 和 `reason`，记录在哪些字段核实了玩家可见行为相同。 |

每个影响玩家的项目用 `targets` 指向正式差异页。实体目标填写差异条目的稳定键 `entry` 和实际变化的 `field`（或 `fields`）。无法通过实体字段表达的调整先录成补充说明，再以 `note` 指向说明 ID，并给出玩家可查询的 `terms`。可用敌人名、技能名或「模拟强度」这样的游戏术语；逐项确认搜到的内容说清了改动。公告未公布且实装表无法确认的数值，保留定性说明即可。上游原始表之间的字段或条目数变化只作为排查起点。

```sh
npm run season:coverage -- --update data/updates/<更新ID>.json --report <候选报告.json>
```

在 Windows PowerShell 中也可以直接执行 `node scripts/season-update-coverage.mjs --update data/updates/<更新ID>.json --report <候选报告.json>`，避免 npm 包装脚本截取选项。

按诊断补齐缺少的原文、上游 ID 或差异页内容，再运行同一命令。公告更正时重新核读变化的段落及图片，刷新正文指纹和映射；新实装提交到达时重新生成源报告，保留已核实且仍成立的关联。集中检查通过后，在开发预览的 `/diff/latest` 用本次新增或改变的对象名称核对搜索结果。发布命令还会对正式候选执行逐项核对，未通过时保留本次待办，待补齐后继续。

## 发布与续跑

1. 补齐来源、资源、正式修订和两份覆盖清单。实体名称变化时运行 `npm run pinyin`，集中运行 `npm run check` 后签名提交，推送 `develop`。核对开发预览中受影响的干员、流派和对比页。
2. 为该次发布准备一个本地 JSON 计划，含 `baseSha`（准备发布时的正式提交）、`candidateSha`、`includedCommits`（逐项列出本次认可的提交）、`update`（仓库内的记录路径）及 `sourceReport`（相对计划文件的报告路径）。发现无关的未发布提交，先独立安排发布范围。
3. 执行下列命令。第一次只核验。第二次复核官网维护窗口、通过签名和 CI 检查后快进 `main`，再核对两个正式站的首页、对比页、提交和赛季版本。网络中断或一站部署较迟时，用同一份计划续跑。

后续资源提交到达时，先与线上来源比较，核对上游活动 ID、活动表版本和国服客户端版本。三者都相同时，按实际维护窗口区分两种情况。

- **同一次维护的勘误**沿用原更新 ID、维护前基线和原快照，跳过 `season:prepare` 的归档步骤。更新 `publication.sourceSha`，从原基线重新生成完整报告，把调整并入原差异页。
- **官网另行公告、维护时间更晚且有独立实装变化的 Patch** 以线上正式快照为基线，单独归档和对比。保留游戏 `ruleVersion`，将 `publication.patchId` 和赛季 `meta.patchId` 设为本次更新 ID。后续更新若以此为基线，须把该 ID 填入 `fromPatchId`。

两种情况都要完成覆盖检查和正式发布核验。预告、资源构建号和站点部署次数不单列 Patch。

```sh
npm run season:release -- <发布计划.json>
npm run season:release -- --publish <发布计划.json>
```

发布期间以开发预览及两个正式站实际提供的页面和 `/season-version.json` 为准。维护日期到达、GitHub 出现新提交、某一站构建完成，均不能单独判断本次更新已经上线。
