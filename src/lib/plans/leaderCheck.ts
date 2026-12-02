import type {CombatRole, Leader} from '../../../data/index.ts';
import type {LineupDiagnostics} from './diagnostics.ts';

export interface LeaderCheck {
  readonly covered: number;
  readonly total: number;
  readonly missing: readonly CombatRole[];
}

/**
 * 对照 Boss 常规回合的对策与当前阵容诊断，返回去重后已覆盖的职能数和缺口。
 * 使用数据标注的 roles，同一个展示标签可能对应不同职能或只提示走位、转火。
 */
export function checkLeaderCounters(
  leader: Leader,
  diagnostics: Pick<LineupDiagnostics, 'entries'>,
): LeaderCheck {
  const roles = new Set(
    leader.counters
      .filter((counter) => !counter.hidden)
      .flatMap((counter) => counter.roles ?? []),
  );
  const available = new Set(
    diagnostics.entries
      .filter((entry) => entry.providers.length > 0)
      .map((entry) => entry.role),
  );
  const missing = [...roles].filter((role) => !available.has(role));
  return {covered: roles.size - missing.length, total: roles.size, missing};
}
