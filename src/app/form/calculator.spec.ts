import {
  KCAL, MacroKey, Macros, macroCalories, maxGrams, rebalance, recommendedMacros, targetCalories, tdee
} from './calculator';

describe('tdee (Harris–Benedict, imperial)', () => {
  it('matches a hand-worked female example', () => {
    // BMR = 655 + 4.35×150 + 4.7×66 − 4.7×30 = 1476.7; × 1.55 = 2288.885
    expect(tdee('female', 150, 66, 30, 1.55)).toBeCloseTo(2288.885, 6);
  });

  it('matches a hand-worked male example', () => {
    // BMR = 66 + 6.23×180 + 12.7×70 − 6.8×25 = 1906.4; × 1.725 = 3288.54
    expect(tdee('male', 180, 70, 25, 1.725)).toBeCloseTo(3288.54, 6);
  });
});

describe('targetCalories', () => {
  it('subtracts the percentage to lose weight', () => {
    expect(targetCalories(2288.885, 'lose', 0.15)).toBe(1946);
  });

  it('adds the percentage to gain weight', () => {
    expect(targetCalories(3288.54, 'gain', 0.10)).toBe(3617);
  });

  it('ignores the percentage when maintaining', () => {
    expect(targetCalories(2288.885, 'maintain', 0.25)).toBe(2289);
  });
});

describe('recommendedMacros', () => {
  it('sets protein to body weight and splits the rest', () => {
    // 1946 − 150×4 = 1346 left; carbs 55% → 185 g; fat fills the rest → 67 g
    expect(recommendedMacros(1946, 150, 0.55)).toEqual({ protein: 150, carbs: 185, fat: 67 });
  });

  it('caps protein when it would exceed the whole target', () => {
    const m = recommendedMacros(600, 200, 0.55);
    expect(m.protein).toBe(150);
    expect(m.carbs).toBe(0);
    expect(m.fat).toBe(0);
  });
});

describe('rebalance keeps the calorie target', () => {
  // Rounding to whole grams can leave at most half a gram of fat (4.5 cal).
  const TOLERANCE = 4.5;
  const keys: MacroKey[] = ['protein', 'carbs', 'fat'];

  // Small deterministic random generator so failures are reproducible.
  let seed = 42;
  const rand = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;

  it('stays within rounding of the target for thousands of random edits', () => {
    for (let i = 0; i < 5000; i++) {
      const target = 1200 + Math.round(rand() * 3000);
      const weight = 100 + Math.round(rand() * 200);
      let macros: Macros = recommendedMacros(target, weight, 0.35 + rand() * 0.35);

      for (let step = 0; step < 5; step++) {
        const key = keys[Math.floor(rand() * 3)];
        const requested = Math.round(rand() * (target / KCAL[key]) * 1.2);
        macros = rebalance(target, macros, key, requested);

        expect(Math.abs(macroCalories(macros) - target)).toBeLessThanOrEqual(TOLERANCE);
        expect(macros.protein).toBeGreaterThanOrEqual(0);
        expect(macros.carbs).toBeGreaterThanOrEqual(0);
        expect(macros.fat).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('lets fat absorb a carb change', () => {
    const m = rebalance(1946, { protein: 150, carbs: 185, fat: 67 }, 'carbs', 250);
    expect(m).toEqual({ protein: 150, carbs: 250, fat: 38 });
  });

  it('lets carbs absorb a fat change', () => {
    const m = rebalance(1946, { protein: 150, carbs: 185, fat: 67 }, 'fat', 40);
    expect(m).toEqual({ protein: 150, carbs: 247, fat: 40 });
  });

  it('keeps the carb/fat ratio when protein changes', () => {
    const before = { protein: 150, carbs: 185, fat: 67 };
    const after = rebalance(1946, before, 'protein', 120);
    expect(after.protein).toBe(120);
    const ratio = (m: Macros) => (m.carbs * 4) / (m.carbs * 4 + m.fat * 9);
    expect(ratio(after)).toBeCloseTo(ratio(before), 2);
  });

  it('clamps a value that would push another macro below zero', () => {
    const start = { protein: 120, carbs: 273, fat: 42 };
    const m = rebalance(1946, start, 'carbs', 9999);
    expect(m.carbs).toBe(maxGrams(1946, start, 'carbs'));
    expect(m.fat).toBe(0);
  });

  it('ignores a value that is not a number', () => {
    const start = { protein: 150, carbs: 185, fat: 67 };
    expect(rebalance(1946, start, 'carbs', NaN)).toEqual(start);
  });
});
