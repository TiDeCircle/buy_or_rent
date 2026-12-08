// Fetch the latest announced loan rates (MOR / MLR / MRR) of Thai commercial banks from the
// Bank of Thailand API and write rates.json for the page. Needs BOT_KEY_RATES in the environment.
import { writeFileSync } from 'node:fs';

const key = process.env.BOT_KEY_RATES;
if (!key) { console.error('BOT_KEY_RATES is not set'); process.exit(1); }

const day = d => d.toISOString().slice(0, 10);
const end = new Date(), start = new Date(end - 21 * 864e5); // 3 weeks covers holidays
const url = `https://gateway.api.bot.or.th/LoanRate/v2/loan_rate/?start_period=${day(start)}&end_period=${day(end)}`;

const res = await fetch(url, { headers: { Authorization: key, Accept: 'application/json' } });
if (!res.ok) { console.error(`BOT API ${res.status}: ${(await res.text()).slice(0, 300)}`); process.exit(1); }
const rows = (await res.json())?.result?.data?.data_detail ?? [];
if (!rows.length) { console.error('BOT API returned no rows'); process.exit(1); }

const latest = rows.reduce((p, r) => (r.period > p ? r.period : p), '');
const num = s => (s === '' || s == null ? null : Number(s));
// Short codes used for logos in assets/banks/ (match on the English name BOT returns).
const CODES = [[/bangkok bank/i,'BBL'],[/siam commercial/i,'SCB'],[/kasikorn/i,'KBANK'],[/ayudhya|krungsri/i,'BAY'],[/krung thai/i,'KTB'],
  [/tmb|thanachart/i,'TTB'],[/industrial and commercial/i,'ICBC'],[/tisco/i,'TISCO'],[/kiatnakin/i,'KKP'],[/united overseas/i,'UOB'],
  [/land and houses/i,'LHB'],[/cimb/i,'CIMB'],[/thai credit/i,'TCRB'],[/mega international/i,'MEGA'],[/bank of china/i,'BOC']];
const codeOf = en => (CODES.find(([re]) => re.test(en)) || [, null])[1];
const banks = rows
  .filter(r => r.period === latest && r.bank_type_name_eng === 'Commercial Banks registered in Thailand')
  .map(r => ({ code: codeOf(r.bank_name_eng), th: r.bank_name_th, en: r.bank_name_eng, mrr: num(r.mrr), mlr: num(r.mlr), mor: num(r.mor) }))
  .filter(b => b.mrr != null)
  .sort((a, b) => a.mrr - b.mrr);
if (!banks.length) { console.error(`no domestic bank MRR on ${latest}`); process.exit(1); }

const mrrs = banks.map(b => b.mrr);
const out = {
  source: 'Bank of Thailand API · Loan Interest Rates of Commercial Banks',
  period: latest,
  fetched: new Date().toISOString(),
  mrr: { min: Math.min(...mrrs), max: Math.max(...mrrs), avg: Math.round(mrrs.reduce((a, b) => a + b, 0) / mrrs.length * 1e4) / 1e4 },
  banks,
};
writeFileSync('rates.json', JSON.stringify(out, null, 1) + '\n');
console.log(`rates.json: ${banks.length} banks, period ${latest}, MRR ${out.mrr.min}–${out.mrr.max} (avg ${out.mrr.avg})`);
