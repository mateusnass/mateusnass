// node .github/scripts/check.mjs — checagem rápida da idade e dos SVGs
import assert from 'node:assert';
import { age, statsSvg, langsSvg, activitySvg } from './update-readme.mjs';
assert.equal(age(new Date('2026-07-10T02:59:00Z')), 26);
assert.equal(age(new Date('2026-07-10T03:00:00Z')), 27);
assert.equal(age(new Date('2027-07-10T12:00:00Z')), 28);
assert.match(statsSvg({ stars: 1, commits: 2585, prs: 3, repos: 4 }), /2\.585/);
assert.match(langsSvg([['TypeScript', 80], ['C#', 20]]), /C# <tspan/);
assert.match(activitySvg([{ label: 'jan', n: 0 }, { label: 'fev', n: 0 }]), /<polyline/);
console.log('ok');
