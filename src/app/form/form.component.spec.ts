import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormComponent } from './form.component';

describe('FormComponent', () => {
  let fixture: ComponentFixture<FormComponent>;
  let c: FormComponent;
  let el: HTMLElement;

  const fillExample = () => c.calorieForm.patchValue({
    weight: 150, feet: 5, inches: 6, age: 30, activity: 1.55, goal: 'lose', pace: 'moderate'
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [FormComponent] }).compileComponents();
    fixture = TestBed.createComponent(FormComponent);
    c = fixture.componentInstance;
    el = fixture.nativeElement;
    await fixture.whenStable();
  });

  it('shows the KM Training brand and defaults to Female first', () => {
    expect(el.querySelector('.company-name')?.textContent).toContain('KM Training');
    const sexButtons = el.querySelectorAll('.segmented button');
    expect(sexButtons[0].textContent?.trim()).toBe('Female');
    expect(sexButtons[0].classList).toContain('active');
    expect(c.calorieForm.value.sex).toBe('female');
  });

  it('uses number keypads on mobile for body stats', () => {
    const inputs = el.querySelectorAll<HTMLInputElement>('.grid input');
    expect(inputs.length).toBe(4);
    inputs.forEach(i => {
      expect(i.type).toBe('number');
      expect(['numeric', 'decimal']).toContain(i.inputMode);
    });
  });

  it('does not calculate until required answers are given', async () => {
    c.onSubmit();
    await fixture.whenStable();
    expect(c.target).toBe(0);
    expect(el.querySelectorAll('.field-error').length).toBeGreaterThan(0);
  });

  it('calculates a moderate deficit and matching macros', async () => {
    fillExample();
    c.onSubmit();
    await fixture.whenStable();

    expect(c.maintenance).toBe(2289);
    expect(c.target).toBe(1946);
    expect(c.macros).toEqual({ protein: 150, carbs: 185, fat: 67 });
    expect(el.querySelector('.target-number')?.textContent).toContain('1,946');
  });

  it('shows calories and percentage on each pace button', async () => {
    fillExample();
    await fixture.whenStable();
    const text = Array.from(el.querySelectorAll('.pace-option')).map(b => b.textContent?.replace(/\s+/g, ' '));
    expect(text[0]).toContain('−229 cal');
    expect(text[0]).toContain('−10%');
    expect(text[1]).toContain('−343 cal');
    expect(text[2]).toContain('−25%');
  });

  it('supports a custom percentage and rejects out-of-range values', async () => {
    fillExample();
    c.calorieForm.patchValue({ pace: 'custom', customPct: 18 });
    c.onSubmit();
    await fixture.whenStable();
    expect(c.target).toBe(Math.round(2288.885 * 0.82));
    expect(c.goalLabel).toBe('for a 18% deficit');

    c.calorieForm.patchValue({ customPct: 70 });
    expect(c.calorieForm.valid).toBe(false);

    // Switching back to a preset clears the custom error and recalculates.
    c.calorieForm.patchValue({ pace: 'moderate' });
    expect(c.calorieForm.valid).toBe(true);
    expect(c.target).toBe(1946);
  });

  it('keeps macros on target after a manual edit', async () => {
    fillExample();
    c.onSubmit();
    c.setMacro('carbs', 250);
    await fixture.whenStable();
    expect(Math.abs(c.macroTotal - c.target)).toBeLessThanOrEqual(4.5);
    expect(c.splitId).toBeNull();
    expect(el.querySelector('.custom-note')).not.toBeNull();
  });

  it('maintain uses maintenance calories', async () => {
    fillExample();
    c.calorieForm.patchValue({ goal: 'maintain' });
    c.onSubmit();
    await fixture.whenStable();
    expect(c.target).toBe(2289);
    expect(el.querySelector('.pace')).toBeNull();
  });
});
