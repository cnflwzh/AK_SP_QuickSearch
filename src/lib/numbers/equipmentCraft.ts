import {
  EQUIP,
  EQUIPMENT_COMBOS,
  type EquipmentCombo,
} from '../../../data/index.ts';

function materialNames(combos: readonly EquipmentCombo[]): string[] {
  return [...new Set(combos.flatMap(([first, second]) => [first, second]))];
}

/** 当前赛季可在选择器中展示的散件，按首次出现在配方中的顺序排列。 */
export const SEASON_CRAFT_MATERIALS: readonly string[] = materialNames(
  EQUIPMENT_COMBOS,
).filter((name) => Object.hasOwn(EQUIP, name));

/** 每条配方独立预览，允许同一个已选散件出现在多个结果里。 */
export interface CraftAnalysis {
  readonly selectedMaterials: ReadonlySet<string>;
  readonly ready: readonly {
    recipe: EquipmentCombo;
    result: string;
    missing: readonly [];
  }[];
  readonly oneMissing: readonly {
    recipe: EquipmentCombo;
    result: string;
    have: string;
    missing: string;
  }[];
}

/**
 * 按给定配方（默认当前赛季）筛出有效已选散件，返回可直接合成和差一件的配方。
 * 选择器记录散件种类；同名双料配方只需勾选该种类一次即可预览。
 */
export function analyzeCraftMaterials(
  selectedMaterials: Iterable<string>,
  combos: readonly EquipmentCombo[] = EQUIPMENT_COMBOS,
): CraftAnalysis {
  const input = new Set(selectedMaterials);
  const materials =
    combos === EQUIPMENT_COMBOS ? SEASON_CRAFT_MATERIALS : materialNames(combos);
  const selected = new Set(materials.filter((name) => input.has(name)));
  const ready: CraftAnalysis['ready'][number][] = [];
  const oneMissing: CraftAnalysis['oneMissing'][number][] = [];

  for (const recipe of combos) {
    const [first, second, result] = recipe;
    const hasFirst = selected.has(first);
    const hasSecond = selected.has(second);
    if (hasFirst && hasSecond) {
      ready.push({recipe, result, missing: []});
    } else if (hasFirst || hasSecond) {
      oneMissing.push({
        recipe,
        result,
        have: hasFirst ? first : second,
        missing: hasFirst ? second : first,
      });
    }
  }
  return {selectedMaterials: selected, ready, oneMissing};
}

export type CraftStatus =
  | {kind: 'ready'}
  | {kind: 'oneMissing'; missing: string}
  | {kind: 'material'};

/**
 * 将分析结果按装备名索引，未参与反查的装备没有条目。
 * 同一装备有多个用途时优先显示可直接合成，其次差一件，最后是已选散件。
 */
export function craftStatusByEquipment(
  analysis: CraftAnalysis,
): ReadonlyMap<string, CraftStatus> {
  const status = new Map<string, CraftStatus>();
  for (const {result} of analysis.ready) status.set(result, {kind: 'ready'});
  for (const {result, missing} of analysis.oneMissing) {
    if (!status.has(result)) status.set(result, {kind: 'oneMissing', missing});
  }
  for (const name of analysis.selectedMaterials) {
    if (!status.has(name)) status.set(name, {kind: 'material'});
  }
  return status;
}
