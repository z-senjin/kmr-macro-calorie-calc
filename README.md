# KM Training — Calorie & Macro Calculator

Calculator for daily calories and macros for weight loss, maintenance or gain.

## Requirements

- Node.js 26 LTS (see `.nvmrc`). Node 22.22.3+ and 24.15+ also work.
- npm 11

## Commands

| Command | What it does |
| --- | --- |
| `npm install` | Install dependencies |
| `npm start` | Run locally at http://localhost:4200 |
| `npm test` | Run the unit tests (Vitest) |
| `npm run build` | Production build into `dist/macroCalcApp` (what Firebase Hosting deploys) |

## How it calculates

- Maintenance calories: Harris–Benedict (imperial) BMR × activity (1.375 / 1.55 / 1.725).
- Target: maintenance − (lose) or + (gain) the chosen percentage (10 / 15 / 25 % or custom 1–50 %).
- Macros: protein starts at 1 g per lb of body weight; the remaining calories are split between
  carbs and fat. Editing any macro rebalances the others so the total stays on the target.

The math lives in `src/app/form/calculator.ts` and is covered by `calculator.spec.ts`.
