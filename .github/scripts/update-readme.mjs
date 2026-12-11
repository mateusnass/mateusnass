// Atualiza idade e estatísticas (incluindo repos privados) no README.
// Roda no GitHub Actions com STATS_TOKEN (PAT com leitura dos seus repos).
import { readFileSync, writeFileSync } from 'node:fs';

const USER = 'mateusnass';
const BIRTH = { y: 1999, m: 7, d: 10 };
const COLOR = '6495ED';
const token = process.env.STATS_TOKEN;
if (!token) throw new Error('STATS_TOKEN ausente');

export function age(now, b = BIRTH) {
  const [y, m, d] = now.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).split('-').map(Number);
  return y - b.y - (m < b.m || (m === b.m && d < b.d) ? 1 : 0);
}

async function gh(path) {
  const res = await fetch(`https://api.github.com/${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

// shields.io: "-" vira "--", "_" vira "__"
const esc = (s) => encodeURIComponent(String(s).replace(/-/g, '--').replace(/_/g, '__'));
const badge = (label, value, logo = '') =>
  `<img src="https://img.shields.io/badge/${esc(label)}-${esc(value)}-${COLOR}?style=for-the-badge&labelColor=0D1117${logo && `&logo=${encodeURIComponent(logo)}`}" />`;

async function stats() {
  const repos = [];
  for (let page = 1; ; page++) {
    const batch = await gh(`user/repos?affiliation=owner&per_page=100&page=${page}`);
    repos.push(...batch);
    if (batch.length < 100) break;
  }
  const own = repos.filter((r) => !r.fork);
  const langs = {};
  for (const r of own) {
    for (const [lang, bytes] of Object.entries(await gh(`repos/${r.full_name}/languages`))) {
      langs[lang] = (langs[lang] || 0) + bytes;
    }
  }
  const total = Object.values(langs).reduce((a, b) => a + b, 0) || 1;
  const top = Object.entries(langs).sort((a, b) => b[1] - a[1]).slice(0, 6)
    .map(([lang, bytes]) => [lang, `${((bytes / total) * 100).toFixed(1)}%`]);

  const commits = (await gh(`search/commits?q=author:${USER}&per_page=1`)).total_count;
  const prs = (await gh(`search/issues?q=author:${USER}+type:pr&per_page=1`)).total_count;
  const stars = own.reduce((a, r) => a + r.stargazers_count, 0);

  return [
    '<div align="center">',
    [badge('Commits', commits, 'git'), badge('Repositories', own.length, 'github'),
     badge('Pull Requests', prs, 'github'), badge('Stars', stars, 'github')].join('\n'),
    '<br/>',
    top.map(([lang, pct]) => badge(lang, pct)).join('\n'),
    '</div>',
  ].join('\n');
}

const readme = readFileSync('README.md', 'utf8');
const out = readme
  .replace(/I'm\+\d+\+years\+old/, `I'm+${age(new Date())}+years+old`)
  .replace(/(<!-- STATS:START -->)[\s\S]*?(<!-- STATS:END -->)/, `$1\n${await stats()}\n$2`);
writeFileSync('README.md', out);
console.log(out === readme ? 'sem mudanças' : 'README atualizado');
