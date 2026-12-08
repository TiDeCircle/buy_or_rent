// The site must reproduce the source Excel workbook (THE MONEY GAME V7) for its default inputs.
// Golden numbers come from tests/extract_golden.py.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { M } from './load-math.mjs';

const X = JSON.parse(readFileSync(new URL('./excel-golden.json', import.meta.url), 'utf8'));
const near = (a, e, tol, msg) => assert.ok(Math.abs(a - e) <= tol, `${msg}: Excel ${e}, web ${a}`);
const I = M.inputs(), C = M.calc(I);

test('installments match the ค่างวด sheet', () => {
  near(C.pay, X.pay, 0.005, 'installment C4');
  near(C.payAfter, X.payAfterRefi, 0.005, 'after refinance F4');
  near(M.baseInterest({ ...I, r2: I.r1 }), X.interestAllPromoRate, 0.01, 'total interest D4');
});

test('monthly cost matches the เงินที่เสียจริง and กฎ 5% sheets', () => {
  C.parts.forEach((p, i) => near(p.v, X.parts[i], 0.005, `part ${i + 1} (${p.k})`));
  near(C.exact, X.exact, 0.005, 'total B9');
  near(C.exactPct, X.exactPct, 1e-9, 'exact % B8');
  near(C.rule5, X.rule5, 0.005, '5% rule B14');
  assert.equal(Math.round(C.noRefiPct * I.price / 12), X.noRefiBreakEven, 'no-refinance break-even C25');
});

test('30-year race matches the แข่ง 30 ปี sheet every year', () => {
  const Y = M.simulate(I, {});
  for (const [year, [renter, buyer]] of Object.entries(X.race)) {
    near(Y[year].renter, renter, 0.01, `renter year ${year}`);
    near(Y[year].buyer, buyer, 0.01, `buyer year ${year}`);
  }
});

test('step-up payoff matches the ผ่อนไว vs ลงทุน sheet', () => {
  const r = M.payoff(I, I.payX, 0.10);
  assert.equal(r.months, X.stepUp.months);
  near(r.interest, X.stepUp.interest, 0.01, 'total interest B26');
});
