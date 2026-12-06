/** 离线对照实验：相同的后续牌面、按流派成型进度比较，不改变线上推荐。 */
import {covenantStats} from '../../plans/covenants.ts';
import {MAX_LAYERS, type Layers, type Plan} from '../../plans/model.ts';
import {createRunPreference, createValueContext} from './advisorEvaluation.ts';
import {advisorRoundLimit} from './advisorRules.ts';
import {
  changeAdvisorDeployment,
  deployedLineup,
  effectiveBans,
  eliteCopyCount,
  MAX_SHOP_CANDIDATES,
  reserveLineup,
} from './advisorState.ts';
import type {AdvisorRun, RecruitAdvice} from './advisorTypes.ts';
import {acquisitionValue} from './advisorValue.ts';
import {recommendRecruits} from './runAdvisor.ts';

/** 显式输入两回合的免费商店牌面和可确认的净入账；不估计爆率或战斗奖励。 */
export interface LookaheadFrame {
  readonly shop: readonly string[];
  readonly income: number;
}
export interface LookaheadScenario {
  readonly name: string;
  readonly next: readonly [LookaheadFrame, LookaheadFrame];
}

type Choice = RecruitAdvice | null;
interface Formation {
  readonly roster: number;
  readonly layers: number;
  readonly plans: string[];
}
interface ScenarioResult extends Formation {
  readonly scenario: string;
  readonly future: readonly (string | null)[];
  readonly remainingFunds: number;
}
interface Comparison {
  readonly first: string | null;
  readonly outcomes: readonly ScenarioResult[];
}
const MAX_SCENARIOS = 4;

function projectPurchase(run: AdvisorRun, choice: Choice): AdvisorRun | null {
  if (!choice) return run;
  if (
    choice.kind === 'skip' ||
    choice.affordable !== true ||
    choice.estimatedPrice === null ||
    run.funds === null
  )
    return null;

  const name = choice.operator.name;
  const draft: AdvisorRun = {
    ...run,
    funds: run.funds - choice.estimatedPrice,
    acquisitionsThisRound: null,
    layers: {...run.layers},
    operators: run.operators.map((op) => ({...op})),
  };
  let op = draft.operators.find((item) => item.name === name);
  if (op) {
    op.copies++;
    if (op.copies >= eliteCopyCount(name)) {
      op.elite = true;
      op.copies = 1;
    }
  } else {
    op = {name, copies: 1, elite: false, deployed: false};
    draft.operators.push(op);
  }

  if (
    !op.deployed &&
    (choice.kind === 'deploy' ||
      choice.kind === 'replace' ||
      (choice.kind === 'elite' && choice.label === '晋升后上场'))
  ) {
    if (changeAdvisorDeployment(draft, name, true, choice.replace)) return null;
  }

  const stats = covenantStats(
    deployedLineup(run),
    run.layers,
    reserveLineup(run),
    effectiveBans(run),
  );
  const acquisition = acquisitionValue(
    choice.operator,
    op.elite,
    stats,
    createValueContext(run),
  );
  for (const {covenant, amount} of acquisition.acquisitionGains ?? []) {
    // 没录起点就保留未知，不把未录层数初始化成 0。
    if (Object.hasOwn(draft.layers, covenant)) {
      draft.layers[covenant] = Math.min(
        MAX_LAYERS,
        draft.layers[covenant] + amount,
      );
    }
  }
  return draft;
}

function createFormationMeasure(
  run: AdvisorRun,
  plans: readonly Plan[],
  end: number,
) {
  const context = {...run, round: end};
  const bans = effectiveBans(run);
  const routes = plans.map((plan) => {
    const stage = plan.stages?.find(({from, to}) => from <= end && end <= to);
    return {
      name: plan.name,
      goals: (stage ?? plan).layers,
      measure: createRunPreference(
        context,
        [plan],
        deployedLineup(run),
        reserveLineup(run),
      ),
    };
  });
  const knownGoals = (before: Layers, after: Layers, goals: Layers) => {
    const fractions = Object.entries(goals).flatMap(([name, goal]) =>
      !bans.has(name) && goal > 0 && Object.hasOwn(before, name)
        ? [(Math.min(goal, after[name]) - Math.min(goal, before[name])) / goal]
        : [],
    );
    return fractions.length
      ? fractions.reduce((sum, value) => sum + value, 0) / fractions.length
      : 0;
  };
  return (candidate: AdvisorRun): Formation => {
    const field = deployedLineup(candidate),
      reserve = reserveLineup(candidate);
    const results = routes
      .map(({name, goals, measure}) => {
        const {preference, matchedPlans} = measure(field, reserve);
        return {
          roster: preference,
          layers: matchedPlans.length
            ? knownGoals(run.layers, candidate.layers, goals)
            : 0,
          plans: matchedPlans.length ? [name] : [],
        };
      })
      .filter((result) => result.plans.length);
    results.sort(compareFormation);
    const best = results[0];
    if (!best) return {roster: 0, layers: 0, plans: []};
    return {
      ...best,
      plans: [
        ...new Set(
          results
            .filter((result) => compareFormation(best, result) === 0)
            .flatMap((result) => result.plans),
        ),
      ].sort(),
    };
  };
}
function compareFormation(left: Formation, right: Formation): number {
  return right.roster - left.roster || right.layers - left.layers;
}
function replay(
  start: AdvisorRun,
  scenario: LookaheadScenario,
  plans: readonly Plan[],
  measure: (candidate: AdvisorRun) => Formation,
): ScenarioResult {
  let run = start;
  const future: (string | null)[] = [];
  for (const frame of scenario.next) {
    run = {
      ...run,
      round: run.round! + 1,
      funds: run.funds! + frame.income,
      shop: [...frame.shop],
      acquisitionsThisRound: null,
      commandAvailable: null,
    };
    let best = measure(run);
    let bestState = run;
    let picked: string | null = null;
    // 每回合只看这一回合的牌面。遇到无进展则跳过；不偷看后面一手。
    for (const choice of frame.shop.length
      ? recommendRecruits(run, frame.shop.length, plans)
      : []) {
      const next = projectPurchase(run, choice);
      if (!next) continue;
      const formation = measure(next);
      if (compareFormation(formation, best) < 0) {
        best = formation;
        bestState = next;
        picked = choice.operator.name;
      }
    }
    run = bestState;
    future.push(picked);
  }
  return {
    ...measure(run),
    scenario: scenario.name,
    future,
    remainingFunds: run.funds!,
  };
}
function compareAcrossScenarios(left: Comparison, right: Comparison): number {
  const worst = (item: Comparison) =>
    item.outcomes.reduce((worst, value) =>
      compareFormation(value, worst) > 0 ? value : worst,
    );
  const total = (item: Comparison, key: 'roster' | 'layers') =>
    item.outcomes.reduce((sum, outcome) => sum + outcome[key], 0);
  // 先兜底，再比较同一组牌面下的平均进展；等权不是实际抽牌概率。
  return (
    compareFormation(worst(left), worst(right)) ||
    total(right, 'roster') - total(left, 'roster') ||
    total(right, 'layers') - total(left, 'layers')
  );
}

/** 比较买一张与跳过；仅在成型进度确有提升时改选，未知条件返回 null。 */
export function compareFormationLookahead(
  run: AdvisorRun,
  plans: readonly Plan[],
  scenarios: readonly LookaheadScenario[],
): {
  baseline: Comparison;
  preferred: Comparison;
  options: readonly Comparison[];
} | null {
  const end = advisorRoundLimit(run.format);
  if (
    run.round === null ||
    end === null ||
    run.round + 2 > end ||
    run.funds === null ||
    !run.shop.length ||
    run.candidateSource !== 'shop' ||
    run.shop.length > MAX_SHOP_CANDIDATES ||
    !plans.length ||
    !scenarios.length ||
    scenarios.length > MAX_SCENARIOS ||
    scenarios.some(
      ({next}) =>
        next.length !== 2 ||
        next.some(
          ({shop, income}) =>
            !Number.isSafeInteger(income) ||
            income < 0 ||
            shop.length > MAX_SHOP_CANDIDATES ||
            !Number.isSafeInteger(run.funds! + next[0].income + next[1].income),
        ),
    )
  ) {
    return null;
  }

  const measure = createFormationMeasure(run, plans, run.round + 2);
  if (!measure(run).plans.length) return null;
  const ranked = recommendRecruits(run, run.shop.length, plans);
  // 保留原第一建议的含义；若它可买但价格不确定，就无法公平对照。
  const first = ranked.find(
    (choice) => choice.kind !== 'skip' && choice.affordable !== false,
  );
  if (first && !projectPurchase(run, first)) return null;
  const options: Comparison[] = [];
  for (const choice of [...ranked, null]) {
    const start = projectPurchase(run, choice);
    if (start) {
      options.push({
        first: choice?.operator.name ?? null,
        outcomes: scenarios.map((scenario) =>
          replay(start, scenario, plans, measure),
        ),
      });
    }
  }
  const baseline = options.find(
    ({first: name}) => name === (first?.operator.name ?? null),
  )!;
  const preferred = options.reduce(
    (best, option) =>
      compareAcrossScenarios(option, best) < 0 ? option : best,
    baseline,
  );
  return {baseline, preferred, options};
}
