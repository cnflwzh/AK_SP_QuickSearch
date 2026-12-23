import type {SeasonDefinition} from '../../types.ts';
import {S1_CORE_BUILDS, S1_MIXED_BUILDS} from './builds.ts';
import {S1_COVENANTS} from './covenants.ts';
import {S1_CREDITS} from './credits.ts';
import {S1_EQUIPMENT, S1_EQUIPMENT_COMBOS} from './equipment.ts';
import {
  S1_LEADER_BATTLEFIELDS,
  S1_LEADER_MOVEMENTS,
} from './leader-movement.ts';
import {S1_LEADERS, S1_LEADER_MAP} from './leaders.ts';
import leaderHealth from './leader-health.json' with {type: 'json'};
import {S1_ADDITIONAL_OPERATORS} from './additionalOperators.ts';
import {S1_META} from './meta.ts';
import {S1_OPERATORS} from './operators.ts';
import {S1_OPERATOR_SKILLS} from './operatorSkills.ts';
import {S1_HISTORICAL_OPERATORS} from './historicalOperators.ts';
import {S1_RULES} from './rules.ts';
import {S1_STRATEGIES, S1_STRATEGY_CATEGORIES} from './strategies.ts';

export const S1_SEASON: SeasonDefinition = {
  meta: S1_META,
  covenants: S1_COVENANTS,
  operators: S1_OPERATORS,
  historicalOperators: S1_HISTORICAL_OPERATORS,
  additionalOperators: S1_ADDITIONAL_OPERATORS,
  operatorSkills: S1_OPERATOR_SKILLS,
  // V3_1 的 diyChessDict 槽位数与 constData.diyCharLimitForLevels 的开局上限。
  selectionLimits: [
    {tier: 5, slots: 6, perRun: 2},
    {tier: 6, slots: 6, perRun: 2},
  ],
  equipment: S1_EQUIPMENT,
  equipmentCombos: S1_EQUIPMENT_COMBOS,
  strategies: S1_STRATEGIES,
  strategyCategories: S1_STRATEGY_CATEGORIES,
  coreBuilds: S1_CORE_BUILDS,
  mixedBuilds: S1_MIXED_BUILDS,
  leaders: S1_LEADERS,
  leaderHealth,
  leaderBattlefields: S1_LEADER_BATTLEFIELDS,
  leaderMovements: S1_LEADER_MOVEMENTS,
  leaderMap: S1_LEADER_MAP,
  rules: S1_RULES,
  credits: S1_CREDITS,
};
