import { Component, OnInit } from '@angular/core';
import { AbstractControl, FormBuilder, FormGroup, ValidationErrors, Validators } from '@angular/forms';

type Sex = 'female' | 'male';
type Goal = 'lose' | 'maintain' | 'gain';
type Pace = 'light' | 'moderate' | 'aggressive' | 'custom';
type MacroKey = 'protein' | 'carbs' | 'fat';

interface Option<T> {
  value: T;
  label: string;
  detail: string;
}

interface MacroInfo {
  key: MacroKey;
  label: string;
  calPerGram: number;
}

/** Calories per gram for each macro. */
const KCAL: Record<MacroKey, number> = { protein: 4, carbs: 4, fat: 9 };

@Component({
  selector: 'app-form',
  templateUrl: './form.component.html',
  styleUrls: ['./form.component.css']
})
export class FormComponent implements OnInit {
  calorieForm!: FormGroup;
  readonly year = new Date().getFullYear();
  submitted = false;

  readonly sexes: Option<Sex>[] = [
    { value: 'female', label: 'Female', detail: '' },
    { value: 'male', label: 'Male', detail: '' }
  ];

  readonly activities: Option<number>[] = [
    { value: 1.375, label: 'Light', detail: 'Exercise 1–3 days a week' },
    { value: 1.55, label: 'Moderate', detail: 'Exercise 3–5 days a week' },
    { value: 1.725, label: 'Heavy', detail: 'Exercise 6–7 days a week' }
  ];

  readonly goals: Option<Goal>[] = [
    { value: 'lose', label: 'Lose weight', detail: 'Calorie deficit' },
    { value: 'maintain', label: 'Maintain', detail: 'Stay where you are' },
    { value: 'gain', label: 'Gain weight', detail: 'Calorie surplus' }
  ];

  readonly paces: Option<Pace>[] = [
    { value: 'light', label: 'Light', detail: '10%' },
    { value: 'moderate', label: 'Moderate', detail: '15%' },
    { value: 'aggressive', label: 'Aggressive', detail: '25%' }
  ];

  /** Allowed range for a custom deficit/surplus percentage. */
  readonly customMin = 1;
  readonly customMax = 50;

  private readonly paceFraction: Record<Exclude<Pace, 'custom'>, number> = {
    light: 0.10,
    moderate: 0.15,
    aggressive: 0.25
  };

  /** Carb share of the calories left after protein. Fat gets the rest. */
  readonly splits = [
    { id: 'balanced', label: 'Balanced', carbShare: 0.55 },
    { id: 'lower-carb', label: 'Lower carb', carbShare: 0.35 },
    { id: 'higher-carb', label: 'Higher carb', carbShare: 0.70 }
  ];
  splitId: string | null = 'balanced';

  readonly macroInfo: MacroInfo[] = [
    { key: 'protein', label: 'Protein', calPerGram: 4 },
    { key: 'carbs', label: 'Carbs', calPerGram: 4 },
    { key: 'fat', label: 'Fat', calPerGram: 9 }
  ];

  /** Results */
  maintenance = 0;
  target = 0;
  macros: Record<MacroKey, number> = { protein: 0, carbs: 0, fat: 0 };
  lastEdited: MacroKey | null = null;

  constructor(private fb: FormBuilder) {}

  ngOnInit(): void {
    this.calorieForm = this.fb.group({
      sex: ['female' as Sex, Validators.required],
      weight: [null, [Validators.required, Validators.min(50), Validators.max(800)]],
      feet: [null, [Validators.required, Validators.min(3), Validators.max(8)]],
      inches: [null, [Validators.min(0), Validators.max(11)]],
      age: [null, [Validators.required, Validators.min(13), Validators.max(100)]],
      activity: [null, Validators.required],
      goal: [null, Validators.required],
      pace: ['moderate' as Pace],
      customPct: [20]
    }, { validators: (g: AbstractControl) => this.customPctValidator(g) });

    // After the first calculation, keep results in sync with any change.
    this.calorieForm.valueChanges.subscribe(() => {
      if (this.submitted && this.calorieForm.valid) {
        this.calculate(false);
      }
    });
  }

  // ---- Form helpers -------------------------------------------------------

  get v() {
    return this.calorieForm.value;
  }

  select(control: string, value: unknown): void {
    this.calorieForm.get(control)!.setValue(value);
  }

  isSelected(control: string, value: unknown): boolean {
    return this.calorieForm.get(control)!.value === value;
  }

  showError(control: string): boolean {
    const c = this.calorieForm.get(control)!;
    return c.invalid && (c.touched || this.submitted);
  }

  /** Live maintenance calories, or 0 while the body stats are incomplete. */
  get liveMaintenance(): number {
    const { weight, feet, inches, age, activity, sex } = this.v;
    if (!weight || !feet || !age || !activity) {
      return 0;
    }
    const heightIn = Number(feet) * 12 + (Number(inches) || 0);
    return FormComponent.tdee(sex, Number(weight), heightIn, Number(age), Number(activity));
  }

  /** Deficit/surplus as a fraction of maintenance (0.15 = 15%). */
  fractionFor(pace: Pace): number {
    if (pace === 'custom') {
      const pct = Number(this.calorieForm.get('customPct')!.value);
      return isFinite(pct) ? Math.min(Math.max(pct, 0), this.customMax) / 100 : 0;
    }
    return this.paceFraction[pace];
  }

  paceCalories(pace: Pace): number {
    return Math.round(this.liveMaintenance * this.fractionFor(pace));
  }

  /** Custom % is only required when "Custom" pace is picked for lose/gain. */
  private customPctValidator(g: AbstractControl): ValidationErrors | null {
    const { goal, pace, customPct } = g.value;
    if ((goal !== 'lose' && goal !== 'gain') || pace !== 'custom') {
      return null;
    }
    const pct = Number(customPct);
    const ok = customPct !== null && customPct !== '' && isFinite(pct)
      && pct >= this.customMin && pct <= this.customMax;
    return ok ? null : { customPct: true };
  }

  get showCustomError(): boolean {
    const c = this.calorieForm.get('customPct')!;
    return !!this.calorieForm.errors?.customPct && (c.touched || this.submitted);
  }

  selectCustomPace(input: HTMLInputElement): void {
    this.select('pace', 'custom');
    setTimeout(() => input.focus());
  }

  // ---- Calculation --------------------------------------------------------

  /** Harris–Benedict (imperial) BMR × activity multiplier. */
  static tdee(sex: Sex, weightLb: number, heightIn: number, age: number, activity: number): number {
    const bmr = sex === 'male'
      ? 66 + 6.23 * weightLb + 12.7 * heightIn - 6.8 * age
      : 655 + 4.35 * weightLb + 4.7 * heightIn - 4.7 * age;
    return bmr * activity;
  }

  onSubmit(): void {
    this.submitted = true;
    this.calorieForm.markAllAsTouched();
    if (this.calorieForm.invalid) {
      const firstInvalid = document.querySelector('.field.invalid, .choice-group.invalid, .custom-pace.invalid');
      firstInvalid?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    this.calculate(true);
  }

  private calculate(scroll: boolean): void {
    const maintenance = this.liveMaintenance;
    const { goal, pace } = this.v as { goal: Goal; pace: Pace };
    const sign = goal === 'lose' ? -1 : goal === 'gain' ? 1 : 0;
    const change = sign * this.fractionFor(pace || 'moderate');

    this.maintenance = Math.round(maintenance);
    this.target = Math.round(maintenance * (1 + change));
    this.applySplit(this.splitId || 'balanced');

    if (scroll) {
      setTimeout(() =>
        document.getElementById('results')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  }

  get calorieChange(): number {
    return this.target - this.maintenance;
  }

  get goalLabel(): string {
    const goal = this.v.goal as Goal;
    if (goal === 'maintain') {
      return 'to maintain your weight';
    }
    const pace = this.v.pace === 'custom'
      ? `${Math.round(this.fractionFor('custom') * 1000) / 10}%`
      : (this.paces.find(p => p.value === this.v.pace)?.label || '').toLowerCase();
    return goal === 'lose' ? `for a ${pace} deficit` : `for a ${pace} surplus`;
  }

  // ---- Macros -------------------------------------------------------------

  /** Recommended: protein = 1 g per lb of body weight, rest split by preset. */
  applySplit(id: string): void {
    const split = this.splits.find(s => s.id === id) || this.splits[0];
    this.splitId = split.id;
    this.lastEdited = null;

    const protein = Math.min(Math.round(Number(this.v.weight)), Math.floor(this.target / KCAL.protein));
    const remaining = this.target - protein * KCAL.protein;
    const carbs = Math.round((remaining * split.carbShare) / KCAL.carbs);
    this.macros = { protein, carbs, fat: this.fillFat(protein, carbs) };
  }

  /** Fat grams that make the total land on the calorie target. */
  private fillFat(protein: number, carbs: number): number {
    const left = this.target - protein * KCAL.protein - carbs * KCAL.carbs;
    return Math.max(0, Math.round(left / KCAL.fat));
  }

  /** Largest value a macro can take with the other macros' rules applied. */
  maxGrams(key: MacroKey): number {
    const { protein } = this.macros;
    if (key === 'protein') {
      return Math.floor(this.target / KCAL.protein);
    }
    return Math.floor((this.target - protein * KCAL.protein) / KCAL[key]);
  }

  /**
   * Change one macro and rebalance the others so total calories always
   * match the target:
   *  - protein → carbs and fat keep their current ratio
   *  - carbs   → fat absorbs the difference
   *  - fat     → carbs absorb the difference
   */
  setMacro(key: MacroKey, raw: string | number): void {
    let grams = Math.round(Number(raw));
    if (!isFinite(grams)) {
      grams = this.macros[key];
    }
    grams = Math.min(Math.max(0, grams), this.maxGrams(key));

    let { protein, carbs, fat } = this.macros;

    if (key === 'protein') {
      const oldCarbCal = carbs * KCAL.carbs;
      const oldRest = oldCarbCal + fat * KCAL.fat;
      const carbShare = oldRest > 0 ? oldCarbCal / oldRest : 0.5;
      protein = grams;
      const rest = this.target - protein * KCAL.protein;
      carbs = Math.round((rest * carbShare) / KCAL.carbs);
      fat = this.fillFat(protein, carbs);
    } else if (key === 'carbs') {
      carbs = grams;
      fat = this.fillFat(protein, carbs);
    } else {
      fat = grams;
      const left = this.target - protein * KCAL.protein - fat * KCAL.fat;
      carbs = Math.max(0, Math.round(left / KCAL.carbs));
    }

    this.macros = { protein, carbs, fat };
    this.splitId = null;
    this.lastEdited = key;
  }

  /** Fixed slider scale: the whole target in this macro. */
  sliderMax(m: MacroInfo): number {
    return Math.floor(this.target / m.calPerGram);
  }

  nudge(key: MacroKey, delta: number): void {
    this.setMacro(key, this.macros[key] + delta);
  }

  /** Re-sync a number box after a value was clamped. */
  commitInput(key: MacroKey, input: HTMLInputElement): void {
    this.setMacro(key, input.value);
    input.value = String(this.macros[key]);
  }

  macroCalories(key: MacroKey): number {
    return this.macros[key] * KCAL[key];
  }

  macroPercent(key: MacroKey): number {
    return this.target ? Math.round((this.macroCalories(key) / this.target) * 100) : 0;
  }

  get macroTotal(): number {
    return this.macroCalories('protein') + this.macroCalories('carbs') + this.macroCalories('fat');
  }

  get atMax(): MacroKey | null {
    const k = this.lastEdited;
    return k && k !== 'protein' && this.macros[k] >= this.maxGrams(k) ? k : null;
  }

  trackByValue(_: number, item: { value: unknown }): unknown {
    return item.value;
  }
}
