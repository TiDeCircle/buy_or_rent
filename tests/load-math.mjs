// Pulls the pure math out of index.html (the site stays one file) and runs it in a sandbox.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function slice(startMarker, endMarker) {
  const a = html.indexOf(startMarker);
  const b = html.indexOf(endMarker, a);
  if (a < 0 || b < 0) throw new Error(`marker not found in index.html: ${a < 0 ? startMarker : endMarker}`);
  return html.slice(a, b + endMarker.length);
}

const defs = slice('const DEF=', "'sell','stepUp']);");
const math = slice('const fmt=', 'return {maxPay,limit,need,cls,txt};\n}');

const ctx = vm.createContext({});
vm.runInContext(
  `${defs}\nlet state={...DEF};\n${math}\n` +
  'globalThis.M={DEF,PCT,pmt,calc,simulate,payoff,baseInterest,verdictOf,afford,stressPay,' +
  'inputs:(over={})=>{state={...DEF,...over};return inputs();}};',
  ctx,
);

export const M = ctx.M;
