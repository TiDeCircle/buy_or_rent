import { test } from 'node:test';
import assert from 'node:assert/strict';
import { M } from './load-math.mjs';

const near = (actual, expected, tol, msg) =>
  assert.ok(Math.abs(actual - expected) <= tol, `${msg ?? ''} expected ${expected} ±${tol}, got ${actual}`);

// Independent reference: month-by-month amortization written separately from the page's code.
function amortize(loan, years, rateOfYear) {
  const n = years * 12; let bal = loan, pay = 0, prev = null, interest = 0, paid = 0;
  for (let m = 1; m <= n; m++) {
    const r = rateOfYear(Math.ceil(m / 12)) / 12;
    if (r !== prev) { const left = n - m + 1; pay = r === 0 ? bal / left : bal * r / (1 - (1 + r) ** -left); prev = r; }
    const i = bal * r; interest += i; paid += pay; bal -= pay - i;
  }
  return { bal, interest, paid };
}

test('pmt matches Excel PMT', () => {
  // Excel: =-PMT(3%/12, 360, 1090000) → 4,595.48
  near(M.pmt(0.03 / 12, 360, 1090000), 4595.48, 0.01, 'PMT 3% 30y');
  // Excel: =-PMT(6%/12, 240, 1000000) → 7,164.31
  near(M.pmt(0.06 / 12, 240, 1000000), 7164.31, 0.01, 'PMT 6% 20y');
  assert.equal(M.pmt(0, 120, 120000), 1000, 'zero rate = straight division');
  assert.equal(M.pmt(0.01, 0, 1000), 0, 'no periods = no payment');
});

test('inputs() turns percent fields into fractions only', () => {
  const I = M.inputs();
  assert.equal(I.avgRate, 0.035); assert.equal(I.ret, 0.10); assert.equal(I.sell, 0.03);
  assert.equal(I.price, 1090000); assert.equal(I.size, 33);
});

test('5% rule and monthly unrecoverable cost', () => {
  const I = M.inputs(), C = M.calc(I);
  near(C.rule5, 1090000 * 0.05 / 12, 1e-9, 'rule5');
  const [intr, fee, repair, tax, opp] = C.parts.map(p => p.v);
  near(intr, 1090000 * 0.035 / 12, 1e-9, 'interest');
  near(fee, 33 * 35, 1e-9, 'common fee');
  near(repair, 1090000 * 0.005 / 12, 1e-9, 'repair');
  assert.equal(tax, 0);
  near(opp, (0 + 35000) * 0.10 / 12, 1e-9, 'opportunity cost of down + day-one cash');
  near(C.exact, intr + fee + repair + tax + opp, 1e-9, 'total = sum of parts');
  near(C.yieldR, 6000 * 12 / 1090000, 1e-12, 'rental yield');
});

test('down payment moves money from loan to opportunity cost', () => {
  const C = M.calc(M.inputs({ down: 20 }));
  near(C.loan, 872000, 1e-6); near(C.downAmt, 218000, 1e-6);
  near(C.parts[4].v, (218000 + 35000) * 0.10 / 12, 1e-9);
});

test('installment after promo matches an independent amortization', () => {
  const I = M.inputs(), C = M.calc(I);
  near(C.pay, M.pmt(0.03 / 12, 360, 1090000), 1e-9, 'promo installment');
  // balance after 3 promo years, re-amortized at 3.5% over the remaining 27 years
  let bal = 1090000; for (let m = 0; m < 36; m++) bal -= C.pay - bal * 0.03 / 12;
  near(C.payAfter, M.pmt(0.035 / 12, 324, bal), 1e-6, 'installment after refinance');
  assert.equal(M.calc(M.inputs({ promoY: 30 })).payAfter, null, 'no refinance when promo covers the whole term');
});

test('total interest = total paid − principal, and the loan ends at zero', () => {
  const I = M.inputs(), ref = amortize(1090000, 30, y => (y <= 3 ? 0.03 : 0.035));
  near(ref.bal, 0, 1e-4, 'reference ends at zero');
  near(M.baseInterest(I), ref.interest, 0.01, 'baseInterest');
  near(ref.paid - 1090000, ref.interest, 0.01, 'identity');
});

test('paying exactly the scheduled installment takes exactly the term', () => {
  const I = M.inputs({ r1: 3.5, r2: 3.5 });
  const P = M.pmt(0.035 / 12, 360, 1090000);
  const r = M.payoff(I, P + 0.01, 0);
  assert.ok(r.months === 360 || r.months === 359, `months ${r.months}`);
  assert.equal(M.payoff(I, 100, 0).months, Infinity, 'payment below interest never ends');
  assert.ok(M.payoff(I, P * 1.5, 0).months < 360, 'paying more finishes sooner');
});

test('30-year race: start values, length, and paid-off loan at the end', () => {
  const I = M.inputs(), Y = M.simulate(I, {});
  assert.equal(Y.length, 31);
  assert.equal(Y[0].renter, 0, 'renter starts with the (zero) down payment');
  near(Y[0].buyer, 1090000 * 0.97 - 1090000, 1e-6, 'buyer starts underwater by the selling cost');
  // priceG 0 and loan fully paid → buyer's home equity at year 30 is price × (1 − sell)
  const equity30 = 1090000 * 0.97;
  assert.ok(Y[30].buyer >= equity30 - 1, 'buyer keeps at least the net home value');
});

test('30-year race responds in the right direction', () => {
  const base = M.simulate(M.inputs(), {})[30];
  const hiRent = M.simulate(M.inputs(), { rent: 12000 })[30];
  assert.ok(hiRent.renter < base.renter, 'higher rent → renter ends with less');
  const hiRet = M.simulate(M.inputs({ ret: 12 }), {})[30];
  assert.ok(hiRet.renter > base.renter, 'higher return → renter ends with more');
  const up = M.simulate(M.inputs(), { priceG: 0.03 })[30];
  assert.ok(up.buyer > base.buyer, 'rising prices → buyer ends with more');
});

test('verdict bands sit at 4.5% and 5.5% of price per year', () => {
  const I = M.inputs(), C = M.calc(I);
  const at = rent => M.verdictOf({ ...I, rent }, C).cls;
  assert.equal(at(1090000 * 0.056 / 12), 'buy');
  assert.equal(at(1090000 * 0.050 / 12), 'mid');
  assert.equal(at(1090000 * 0.044 / 12), 'rent');
});

test('affordability: 40% of income minus debt, limit = 150 × installment', () => {
  const I = M.inputs(), C = M.calc(I), A = M.afford(I, C);
  near(A.maxPay, 18500 * 0.4, 1e-9); near(A.limit, 18500 * 0.4 * 150, 1e-9);
  // need = income at which the loan just fits = loan / 150 / 0.4 + debt
  near(A.need, 1090000 / 150 / 0.4, 1e-9);
  const cls = income => M.afford({ ...I, income }, C).cls;
  assert.equal(cls(A.need * 1.35), 'ok', 'fits with room to spare');
  assert.equal(cls(A.need * 1.1), 'mid', 'fits but tight');
  assert.equal(cls(A.need * 0.9), 'bad', 'limit below the loan');
  assert.equal(A.cls, 'mid', 'defaults: 1.11M limit covers the 1.09M loan, but tight');
});

test('known gap: day-one cash counts in the monthly cost but not in the 30-year race',
  { todo: 'the Excel race (O46) also leaves it out: decide, then change both' }, () => {
    const a = M.simulate(M.inputs({ cash: 0 }), {})[0].renter;
    const b = M.simulate(M.inputs({ cash: 500000 }), {})[0].renter;
    assert.notEqual(a, b);
  });

test('MRR stress installment re-amortizes the post-promo balance', () => {
  const I = M.inputs(), C = M.calc(I);
  near(M.stressPay(I, I.r2), C.payAfter, 1e-6, 'same as refinance installment at r2');
  assert.ok(M.stressPay(I, 0.0738) > C.payAfter, 'higher floating rate → higher installment');
  near(M.stressPay(M.inputs({ promoY: 30 }), 0.09), C.pay, 1e-9, 'no float when promo covers the term');
});
