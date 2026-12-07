import {
  ACTIVE_PLAN_OPERATOR,
  buildByName,
  isCoreCovenant,
} from '../../../data/index.ts';
import {isBuildUnderReview} from '../../../data/rosterUpdates.ts';

/** 按名称读取可用于推荐的内置流派。待校订或未知的流派返回 undefined。 */
export const recommendedBuild = (name: string) =>
  isBuildUnderReview(name) ? undefined : buildByName(name);

/** 根据干员名和本局禁池判断能否招募。核心缺席整组禁用，附加须所有原生附加都缺席才禁用。
 * 来源：ArknightsGameData 6f63c14 / story/activities/autochess/guide/mode_training_2/
 * guide_auto_chess_mode_training_2_stage_info.txt；装备赋予的盟约不改变招募资格。
 */
export const isBanned = (name: string, bans: ReadonlySet<string>): boolean => {
  const covenants = ACTIVE_PLAN_OPERATOR[name]?.covenants;
  if (!covenants) return false;
  if (covenants.some((c) => isCoreCovenant(c) && bans.has(c))) return true;
  const addons = covenants.filter((c) => !isCoreCovenant(c));
  return addons.length > 0 && addons.every((c) => bans.has(c));
};
