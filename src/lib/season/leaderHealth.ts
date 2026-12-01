import type {Leader, SeasonDefinition} from '../../../data/types.ts';

export interface LeaderHealthDelta {
  readonly modeId: string;
  readonly modeLabel: string;
  readonly group: 'multi' | 'single';
  readonly form: 'normal' | 'hidden';
  readonly before: number | null;
  readonly after: number | null;
}

type HealthPoint = Omit<LeaderHealthDelta, 'before' | 'after'> & {hp: number};

function points(
  season: SeasonDefinition,
  other: SeasonDefinition,
  leader?: Leader,
): HealthPoint[] {
  if (!leader) return [];
  const result: HealthPoint[] = [];
  const table = season.leaderHealth;
  if (table) {
    const values = table.leaders[leader.id];
    if (!values) return [];
    let index = 0;
    for (const group of ['multi', 'single'] as const) {
      for (const {id, label} of table.modes[group]) {
        for (const form of ['normal', 'hidden'] as const) {
          const hp = values[form]?.[index];
          if (hp != null)
            result.push({modeId: id, modeLabel: label, group, form, hp});
        }
        index++;
      }
    }
    return result;
  }
  // 历史快照只有具名的四个联合档。只和对端同名模式匹配，不能按下标借用另一赛季的难度。
  season.rules.modes.forEach((label, index) => {
    const mode = other.leaderHealth?.modes.multi.find(
      (item) => item.label === label || item.label === label + '模拟',
    );
    const base = {
      modeId: mode?.id ?? 'legacy:' + label,
      modeLabel: mode?.label ?? label,
      group: 'multi',
    } as const;
    const normal = leader.hp[index];
    const hidden = index > 0 ? leader.hiddenCore?.[index - 1] : undefined;
    if (normal != null) result.push({...base, form: 'normal', hp: normal});
    if (hidden != null) result.push({...base, form: 'hidden', hp: hidden});
  });
  return result;
}

/** Match playable HP by mode ID and boss form. An unavailable or unrecorded side is null, never zero. */
export function compareLeaderHealth(
  from: SeasonDefinition,
  to: SeasonDefinition,
  before?: Leader,
  after?: Leader,
): LeaderHealthDelta[] {
  const index = (rows: HealthPoint[]) =>
    new Map(
      rows.map(
        (point) =>
          [
            JSON.stringify([point.group, point.modeId, point.form]),
            point,
          ] as const,
      ),
    );
  const old = index(points(from, to, before));
  const current = index(points(to, from, after));
  return [...new Set([...current.keys(), ...old.keys()])].map((key) => {
    const previous = old.get(key);
    const next = current.get(key);
    const {modeId, modeLabel, group, form} = (next ?? previous)!;
    return {
      modeId,
      modeLabel,
      group,
      form,
      before: previous?.hp ?? null,
      after: next?.hp ?? null,
    };
  });
}
