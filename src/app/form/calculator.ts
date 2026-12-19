/**
 * Pure calorie and macro math, kept separate from the UI so it can be tested.
 */

export type Sex = 'female' | 'male';
export type Goal = 'lose' | 'maintain' | 'gain';
export type MacroKey = 'protein' | 'carbs' | 'fat';
export type Macros = Record<MacroKey, number>;

/** Calories per gram for each macro. */
export const KCAL: Readonly<Record<MacroKey, number>> = { protein: 4, carbs: 4, fat: 9 };

/** Harris–Benedict (imperial) BMR × activity multiplier = maintenance calories. */
export function tdee(sex: Sex, weightLb: number, heightIn: number, age: number, activity: number): number {
  const bmr = sex === 'male'
    ? 66 + 6.23 * weightLb + 12.7 * heightIn - 6.8 * age
    : 655 + 4.35 * weightLb + 4.7 * heightIn - 4.7 * age;
  return bmr * activity;
}

/** Daily target: maintenance lowered (lose) or raised (gain) by `fraction` (0.15 = 15%). */
export function targetCalories(maintenance: number, goal: Goal, fraction: number): number {
  const sign = goal === 'lose' ? -1 : goal === 'gain' ? 1 : 0;
  return Math.round(maintenance * (1 + sign * fraction));
}

export function macroCalories(m: Macros): number {
  return m.protein * KCAL.protein + m.carbs * KCAL.carbs + m.fat * KCAL.fat;
}

/** Fat grams that make the total land on the calorie target. */
function fillFat(target: number, protein: number, carbs: number): number {
  const left = target - protein * KCAL.protein - carbs * KCAL.carbs;
  return Math.max(0, Math.round(left / KCAL.fat));
}

/**
 * Recommended macros: protein = 1 g per lb of body weight, then the calories
 * left are split between carbs (`carbShare`) and fat (the rest).
 */
export function recommendedMacros(target: number, weightLb: number, carbShare: number): Macros {
  const protein = Math.min(Math.round(weightLb), Math.floor(target / KCAL.protein));
  const remaining = target - protein * KCAL.protein;
  const carbs = Math.round((remaining * carbShare) / KCAL.carbs);
  return { protein, carbs, fat: fillFat(target, protein, carbs) };
}

/** Largest value a macro can take before another macro would go below zero. */
export function maxGrams(target: number, macros: Macros, key: MacroKey): number {
  if (key === 'protein') {
    return Math.floor(target / KCAL.protein);
  }
  return Math.floor((target - macros.protein * KCAL.protein) / KCAL[key]);
}

/**
 * Set one macro and rebalance the others so total calories keep matching the
 * target (within rounding to whole grams):
 *  - protein → carbs and fat keep their current ratio
 *  - carbs   → fat absorbs the difference
 *  - fat     → carbs absorb the difference
 */
export function rebalance(target: number, macros: Macros, key: MacroKey, requested: number): Macros {
  let grams = Math.round(requested);
  if (!Number.isFinite(grams)) {
    grams = macros[key];
  }
  grams = Math.min(Math.max(0, grams), maxGrams(target, macros, key));

  let { protein, carbs, fat } = macros;

  if (key === 'protein') {
    const oldCarbCal = carbs * KCAL.carbs;
    const oldRest = oldCarbCal + fat * KCAL.fat;
    const carbShare = oldRest > 0 ? oldCarbCal / oldRest : 0.5;
    protein = grams;
    const rest = target - protein * KCAL.protein;
    carbs = Math.round((rest * carbShare) / KCAL.carbs);
    fat = fillFat(target, protein, carbs);
  } else if (key === 'carbs') {
    carbs = grams;
    fat = fillFat(target, protein, carbs);
  } else {
    fat = grams;
    const left = target - protein * KCAL.protein - fat * KCAL.fat;
    carbs = Math.max(0, Math.round(left / KCAL.carbs));
  }

  return { protein, carbs, fat };
}
