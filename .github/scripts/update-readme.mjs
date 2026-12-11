// Gera os cards SVG (stats, linguagens, atividade) com dados reais, inclusive repos privados,
// e mantém a idade do README em dia. Roda no GitHub Actions com STATS_TOKEN (PAT classic: repo, read:org).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const USER = 'mateusnass';
const BIRTH = { y: 1999, m: 7, d: 10 };
const C = { bg: '#0d1117', title: '#6495ED', text: '#c9d1d9', muted: '#8b949e', line: '#4169E1' };
const LANG_COLORS = { TypeScript: '#3178c6', JavaScript: '#f1e05a', HTML: '#e34c26', CSS: '#663399', PLpgSQL: '#336790',
  Java: '#b07219', Python: '#3572A5', Shell: '#89e051', SCSS: '#c6538c', Vue: '#41b883', 'C#': '#178600', PHP: '#4F5D95' };

export function age(now, b = BIRTH) {
  const [y, m, d] = now.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).split('-').map(Number);
  return y - b.y - (m < b.m || (m === b.m && d < b.d) ? 1 : 0);
}

async function gh(path, tries = 4) {
  const res = await fetch(`https://api.github.com/${path}`, {
    headers: { Authorization: `Bearer ${process.env.STATS_TOKEN}`, Accept: 'application/vnd.github+json' },
  });
  if ((res.status === 403 || res.status === 429) && tries > 1) { // limite de busca: espera e tenta de novo
    await new Promise((r) => setTimeout(r, (Number(res.headers.get('retry-after')) || 60) * 1000));
    return gh(path, tries - 1);
  }
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return res.json();
}
const count = async (type, q) => (await gh(`search/${type}?q=${q}&per_page=1`)).total_count;
const fmt = (n) => n.toLocaleString('pt-BR');
const card = (w, h, title, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<style>text{font-family:'Segoe UI',Ubuntu,Helvetica,Arial,sans-serif}.t{font-size:18px;font-weight:600;fill:${C.title}}.l{font-size:14px;fill:${C.text}}.v{font-size:14px;font-weight:700;fill:${C.text}}.m{font-size:11px;fill:${C.muted}}</style>
<rect width="${w}" height="${h}" rx="6" fill="${C.bg}"/>
<text x="25" y="35" class="t">${title}</text>
${body}
</svg>`;

export function statsSvg(s) {
  const rows = [['⭐', 'Total Stars', s.stars], ['📝', 'Total Commits', s.commits], ['🔀', 'Pull Requests', s.prs],
    ['📦', 'Repositories', s.repos]];
  return card(495, 195, 'Mateus Nass\' GitHub Stats', rows.map(([icon, label, v], i) => {
    const y = 75 + i * 28;
    return `<text x="25" y="${y}" class="l">${icon}  ${label}:</text><text x="230" y="${y}" class="v">${fmt(v)}</text>`;
  }).join('\n'));
}

export function langsSvg(top) {
  let x = 25;
  const bar = top.map(([lang, pct]) => {
    const w = Math.max((pct / 100) * 445, 2);
    const r = `<rect x="${x}" y="55" width="${w}" height="8" fill="${LANG_COLORS[lang] || C.muted}"/>`;
    x += w;
    return r;
  }).join('');
  const legend = top.map(([lang, pct], i) => {
    const lx = 25 + (i % 2) * 220, ly = 95 + Math.floor(i / 2) * 28;
    return `<circle cx="${lx + 5}" cy="${ly - 5}" r="5" fill="${LANG_COLORS[lang] || C.muted}"/><text x="${lx + 16}" y="${ly}" class="l">${lang} <tspan class="m">${pct.toFixed(1)}%</tspan></text>`;
  }).join('\n');
  return card(495, 195, 'Most Used Languages', `<clipPath id="c"><rect x="25" y="55" width="445" height="8" rx="4"/></clipPath><g clip-path="url(#c)">${bar}</g>\n${legend}`);
}

export function activitySvg(months) {
  const W = 1000, H = 300, L = 50, R = 25, T = 75, B = 45;
  const max = Math.max(...months.map((m) => m.n), 1);
  const px = (i) => L + (i * (W - L - R)) / (months.length - 1);
  const py = (n) => H - B - (n / max) * (H - T - B);
  const pts = months.map((m, i) => `${px(i)},${py(m.n)}`).join(' ');
  const grid = [0, 0.5, 1].map((f) => `<line x1="${L}" x2="${W - R}" y1="${py(max * f)}" y2="${py(max * f)}" stroke="#21262d"/><text x="${L - 8}" y="${py(max * f) + 4}" class="m" text-anchor="end">${Math.round(max * f)}</text>`).join('');
  const dots = months.map((m, i) => `<circle cx="${px(i)}" cy="${py(m.n)}" r="4" fill="${C.line}"/><text x="${px(i)}" y="${py(m.n) - 10}" class="v" text-anchor="middle">${m.n}</text><text x="${px(i)}" y="${H - B + 22}" class="m" text-anchor="middle">${m.label}</text>`).join('');
  return card(W, H, 'Commits nos últimos 12 meses', `${grid}
<polygon points="${px(0)},${H - B} ${pts} ${px(months.length - 1)},${H - B}" fill="${C.title}" fill-opacity="0.25"/>
<polyline points="${pts}" fill="none" stroke="${C.title}" stroke-width="3"/>${dots}`);
}

async function collect() {
  const repos = [];
  for (let page = 1; ; page++) {
    const batch = await gh(`user/repos?affiliation=owner&per_page=100&page=${page}`);
    repos.push(...batch);
    if (batch.length < 100) break;
  }
  const own = repos.filter((r) => !r.fork);
  const langs = {};
  for (const r of own) for (const [l, b] of Object.entries(await gh(`repos/${r.full_name}/languages`))) langs[l] = (langs[l] || 0) + b;
  const total = Object.values(langs).reduce((a, b) => a + b, 0) || 1;
  const top = Object.entries(langs).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([l, b]) => [l, (b / total) * 100]);

  // search API: 30 req/min — aqui são 15
  const now = new Date(), months = [];
  for (let i = 11; i >= 0; i--) {
    const s = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const e = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + 1, 0));
    const iso = (d) => d.toISOString().slice(0, 10);
    months.push({ label: s.toLocaleDateString('pt-BR', { month: 'short', timeZone: 'UTC' }).replace('.', ''),
      n: await count('commits', `author:${USER}+author-date:${iso(s)}..${iso(e)}`) });
  }
  return {
    stats: { stars: own.reduce((a, r) => a + r.stargazers_count, 0), commits: await count('commits', `author:${USER}`),
      prs: await count('issues', `author:${USER}+type:pr`), repos: own.length },
    top, months,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!process.env.STATS_TOKEN) throw new Error('STATS_TOKEN ausente');
  const d = await collect();
  mkdirSync('assets', { recursive: true });
  writeFileSync('assets/stats.svg', statsSvg(d.stats));
  writeFileSync('assets/langs.svg', langsSvg(d.top));
  writeFileSync('assets/activity.svg', activitySvg(d.months));
  const readme = readFileSync('README.md', 'utf8');
  writeFileSync('README.md', readme.replace(/I'm\+\d+\+years\+old/, `I'm+${age(new Date())}+years+old`));
  console.log('ok', JSON.stringify(d.stats));
}
