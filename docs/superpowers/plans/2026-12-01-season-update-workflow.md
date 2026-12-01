# 赛季数据更新实施计划

[已确认的发布与玩家体验设计](../specs/2026-12-01-season-update-workflow.md)

| 交付项 | 实现入口 | 验收 |
| --- | --- | --- |
| 记录官方公告、维护窗口与源提交 | `data/updates/`、`scripts/season-update-notice.mjs` | 更新预览期间现役卡池可用；更正或延期可重新核对 |
| 保留旧槽与既有分享编号 | `data/index.ts`、`src/lib/plans/` | 主力、备选、装备和图标可往返；回池恢复 |
| 告知受影响的玩家 | `BuildsView.vue`、`PlannerView.vue`、`planStore.ts` | 原位置标记，可手动更换或移除；已离池槽退出局内计算 |
| 从固定版本生成候选 | `scripts/season-update-source.mjs`、`scripts/season-update-prepare.mjs` | 输出来源、缺项、归档、稳定槽位及流派影响；分批提交可重试 |
| 发布和双站验收 | `scripts/season-update-release.mjs`、既有监看任务 | 核对维护窗口、完整差异、开发预览、正式站提交；12 月 2 日只有一个发布者 |

所有实现完成后集中检查和验收，不为 UI 编写单元测试。
