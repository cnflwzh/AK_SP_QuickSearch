# 国服卫戍协议更新工作流

维护中，实装数据核对通过后自动发布。公告预览可以提前发布。后续赛季沿用下面的命令与发布流程，活动名、赛季号、源提交和维护安排写在各次更新的 JSON 记录中。

## 本机触发与状态查询

Windows 计划任务 `AK-SP-SeasonWatch` 每两小时在北京时间偶数整点启动一次普通 Node 检测脚本，维护期间沿用这一频率。每轮比较官网公告正文。维护开始后，同时检查上游国服资源涉及的提交。如果数据刚好在一轮检查结束后上传，下一轮会在约两小时后发现，核对和部署另需时间。

相同内容、HTTP 304 和已处理的提交都会跳过。只有相关公告或资源发生变化、官网历史需要补查、或未完成的事件需要续跑时，才会启动本机 `codex exec`。同一轮发现的待办会依次处理。一次处理失败后，留到下一轮重试。部分数据尚未到齐时，处理器退出，由脚本等待后续提交。正式数据发布后，最新修订的勘误继续监看到维护起点后 48 小时。

任务使用当前 Windows 用户的普通登录会话，锁屏期间可运行。关机、休眠或注销期间的检查在恢复登录后补做。首次接管核对最近一周的公告，后续按官网栏目翻页补到上次成功检查的位置。若官网的历史记录不足以覆盖离线时段，会保留缺失的日期和栏目供复核。

每次赛季的监看配置取自项目远端 `main` 的完整提交。在其他工作树发布的新赛季同样会被发现。安装目录须保留检测脚本和 Git 远端配置。来源游标、待办和退避状态保存在 Git 忽略的 `.codex-season-updates/watch/state.json`。每次先持久化待办，再启动 Codex。中断恢复优先核对两站实际部署和已发布的数据来源。维护改期时，同一份数据延后到新的维护时间复核。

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

1. 在最新的 `develop` 上运行 `npm run season:notice -- discover`。按官网详情和游戏内调整日志确认是否涉及卫戍协议。手动补录可用 `npm run season:notice -- read <官网公告链接>`。修改公告时更新原记录。
2. 在 `data/updates/<更新ID>.json` 登记本次更新，再运行 `npm run season:catalog`。取基线、上游活动和卡池的字段定义见下表。同一赛季可登记多个修订。没有公告就继续使用当前正式版。新增一般公告无需专门为该赛季编写 Vue 或修改监看脚本。信息较多时可以增补独立的富预览。
3. 在公告期发布这条记录，经现有检查和开发预览验收后快进正式站。流派页会提示受影响的主力、阶段和备选。速查和正在玩的阵容继续采用现行数据。

| 字段 | 如何填写 |
| --- | --- |
| `id`、`seasonId`、`activityId` | 本次更新的稳定 ID、目标赛季 ID、国服活动表里的 ID。更新 ID 与文件名一致。 |
| `fromSeasonId`、`fromRuleVersion`、`baselineSourceSha` | 上一正式赛季、正式修订和对应国服完整 Git 提交号。季中更新可省略 `fromSeasonId`。跨季可另给 `baselineActivityId`、`baselineVersion` 锁定旧上游版本。 |
| `announcementUrl`、`maintenanceStart` | 官方详情链接和带 UTC 偏移的维护起点。若另发更正公告，可保留原文并登记 `maintenanceNoticeUrl`。 |
| `additions`、`departures`、`expectedSections` | 已确认的固定池进出名单和预期实装变动的分区。如只有数值变化，可用 `covenants`、`equipment`、`strategies`、`rules` 等作为核对目标。记录未知值时保留出处。 |
| `announcedSourceSha` | 可选，确认仍使用旧游戏数据时的上游完整提交号。用于维护前已提前上传数据的情形；缺省从正式基线比较。 |
| `buildsUnderReview`、`publication` | 待重新校订的内置流派名；公告期写空数组和 `null`。正式候选填入 `publication.ruleVersion` 和 `publication.sourceSha`。公告名单有出入时附上 `publication.rosterCorrection` 的实际进出名单和证据。 |
| `maintenanceChecks` | 本次公告的专项复核项，例如特质文字、图解标签或旧档兼容。执行器处理事件时读取此清单。 |

## 维护中取数和准备

以本次记录路径代替下列 `<记录>`。将临时材料放在 Git 忽略的 `.codex-season-updates/` 下，按更新 ID 分目录。只在上游提交变化或需要重试时重新取数。

```sh
npm run season:source -- --update <记录> --sha <上游完整SHA> --out <候选报告.json>
npm run season:prepare -- --update <记录> --candidate <候选报告.json>
```

源报告包含各表来源与指纹、结构化数据、基线差异和公告核对结果。关卡和子地图从活动实际引用读取；`levels` 保存地图、路线、波次和关卡覆盖，`enemyStats` 保存对应敌人的各等级数值。加 `--cache-dir .codex-season-updates/cache` 可复用同一提交的下载。配套国服 excel 与 levels 可离线重放，参数见 `npm run season:source -- --help`。遇到网络失败、旧数据或分批提交，保存报告，在下一次变化时重试。进入正式候选需要 `status=changed`、`checks.baselineMatched=true`、`checks.updateMatched=true`，并核实公告涉及的逐项差异。核查本次明确变动的盟约、技能、敌人及关卡时，要能区分新版字段和上次遗留字段。

`season:prepare` 返回独立的候选包。按 `prepare.json` 取建议的干员数据、固定分享槽、历史身份、流派影响及待核项，结合 `candidate.json` 将有出处的正式字段写入站内赛季数据。保留站内自选/替补身份、攻略校订、特殊规则和原编号。运行任务负责完成此步骤。缺少证据的数值可以标记待确认；关键卡池或规则仍缺证据时继续等待。

Windows 上若项目盘在 `season:prepare` 的目录重命名步骤返回 `EPERM`，可在同一条命令末尾加 `--out-dir "$env:TEMP\aksp-season-prepared"`。使用命令返回的候选包路径继续归档。源报告里的完整提交号与校验要求保持一致。

- **季中修订**。将包内 `previous/` 的独立快照归档到 `data/comparison/archive/<更新ID>/`，在 `data/comparison/archives.ts` 登记其默认导出。这样旧链接还能打开原值。正式数据沿用赛季 ID；保留离池干员在 `historicalOperators` 的身份，分享编号只在末尾追加。
- **跨大赛季**。按[赛季数据维护约定](data-guide.md)建立目标赛季，在轻量目录和完整注册表登记，设置新的 `CURRENT_SEASON`。新赛季使用独立的流派、本局存档和分享编号。存档仍可在原赛季身份下解释。两季间的官方数据差异供对比与攻略校订使用。
- **内置攻略**。检查建议的主力、备选和文本引用，无法证实替换时标为待校订。玩家保存的槽位保留原装备与备选。

## 发布与续跑

1. 补齐来源、资源和正式修订。实体名称变化时运行 `npm run pinyin`，集中运行 `npm run check` 后签名提交，推送 `develop`。核对开发预览中受影响的干员、流派和对比页。
2. 为该次发布准备一个本地 JSON 计划，含 `baseSha`（准备发布时的正式提交）、`candidateSha`、`includedCommits`（逐项列出本次认可的提交）、`update`（仓库内的记录路径）及 `sourceReport`（相对计划文件的报告路径）。发现无关的未发布提交，先独立安排发布范围。
3. 执行下列命令。第一次只核验。第二次复核官网维护窗口、通过签名和 CI 检查后快进 `main`，再核对两个正式站的首页、对比页、提交和赛季版本。网络中断或一站部署较迟时，用同一份计划续跑。若同一修订随后有实装勘误，以上一次正式版为基线登记后续修订。

```sh
npm run season:release -- <发布计划.json>
npm run season:release -- --publish <发布计划.json>
```

发布期间以开发预览及两个正式站实际提供的页面和 `/season-version.json` 为准。维护日期到达、GitHub 出现新提交、某一站构建完成，均不能单独判断本次更新已经上线。
