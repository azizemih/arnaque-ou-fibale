// Checks index.html, generates supabase.sql from the page's own question JSON,
// and prepares the site/ folder for Netlify Drop.
// Usage: node tools/build.mjs [https://your-site.netlify.app]
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const fail = m => { console.error('✖ ' + m); process.exit(1); };

/* 1. question bank */
const m = html.match(/<script type="application\/json" id="banque">([\s\S]*?)<\/script>/);
if (!m) fail('question bank not found');
let bank;
try { bank = JSON.parse(m[1]); } catch (e) { fail('question JSON is invalid: ' + e.message); }
const LANGS = ['ar', 'en', 'fr'];
const errs = [];
function walk(v, path) {
  if (Array.isArray(v)) return v.forEach((x, i) => walk(x, `${path}[${i}]`));
  if (v && typeof v === 'object') {
    if ('ar' in v || 'en' in v || 'fr' in v) {
      for (const l of LANGS) if (typeof v[l] !== 'string' || !v[l].trim()) errs.push(`${path}: missing ${l}`);
      if (/\d \d{3}\b/.test(v.ar || '') && !/\+\d|MR\d\d/.test(v.ar)) errs.push(`${path}: Arabic number with space`);
      return;
    }
    for (const k in v) walk(v[k], `${path}.${k}`);
  }
}
const ids = new Set();
for (const q of bank) {
  if (ids.has(q.id)) errs.push('duplicate id ' + q.id); ids.add(q.id);
  for (const k of ['id', 'type', 'difficulty', 'answer', 'context', 'scene', 'explanation', 'indices']) if (q[k] == null) errs.push(`${q.id}: missing ${k}`);
  if (![1, 2, 3].includes(q.difficulty)) errs.push(`${q.id}: difficulty`);
  if (!['phish', 'legit'].includes(q.answer)) errs.push(`${q.id}: answer`);
  if (!Array.isArray(q.indices) || q.indices.length !== 3) errs.push(`${q.id}: needs 3 indices`);
  if (!q.scene?.inspect?.length) errs.push(`${q.id}: needs inspect buttons`);
  walk(q, q.id);
}
const nP = bank.filter(q => q.answer === 'phish').length, nL = bank.filter(q => q.answer === 'legit').length;
if (bank.length !== 30 || nP !== 18 || nL !== 12) errs.push(`expected 30 questions (18/12), got ${bank.length} (${nP}/${nL})`);
const types = new Set(bank.map(q => q.type));
for (const t of ['sms', 'email', 'link', 'web', 'qr', 'image', 'video', 'call', 'notif', 'chat', 'calendar']) if (!types.has(t)) errs.push('no question of type ' + t);
const json = JSON.stringify(bank);
if (json.includes('$json$')) errs.push('JSON contains $json$');
if (errs.length) fail('question bank:\n  ' + errs.join('\n  '));
console.log(`✔ ${bank.length} questions (${nP} phishing / ${nL} real), ${types.size} message types, 3 languages`);

/* 2. JavaScript syntax (node --check on every inline script) */
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x => x[1]);
const tmp = join(ROOT, 'tools', '.check.js');
scripts.forEach((s, i) => {
  writeFileSync(tmp, s);
  try { execFileSync(process.execPath, ['--check', tmp], { stdio: 'pipe' }); }
  catch (e) { fail(`script #${i + 1} syntax error:\n${e.stderr}`); }
});
console.log(`✔ node --check: ${scripts.length} script(s) OK`);

/* 3. supabase.sql */
const lines = bank.map(q => '  ' + JSON.stringify(q)).join(',\n');
const sql = readFileSync(join(ROOT, 'tools', 'supabase.template.sql'), 'utf8').replace('/*QUESTIONS*/', '[\n' + lines + '\n]');
writeFileSync(join(ROOT, 'supabase.sql'), sql);
console.log('✔ supabase.sql generated from the page JSON');

/* 4. site/ for Netlify Drop */
const site = join(ROOT, 'site');
mkdirSync(site, { recursive: true });
let out = html;
const remote = /SUPABASE_URL:\s*'https:\/\/[^']+'/.test(html);
if (remote) {
  // online mode: answers live only in the database, never in the public page
  out = out.replace(m[0], '<script type="application/json" id="banque">[]</script>');
  console.log('✔ Supabase configured: answers removed from site/index.html');
}
const base = (process.argv[2] || '').replace(/\/$/, '');
if (base) out = out.replaceAll('content="og-image.png"', `content="${base}/og-image.png"`).replace('<meta property="og:type"', `<meta property="og:url" content="${base}/">\n<meta property="og:type"`);
writeFileSync(join(site, 'index.html'), out);
if (existsSync(join(ROOT, 'og-image.png'))) copyFileSync(join(ROOT, 'og-image.png'), join(site, 'og-image.png'));
console.log('✔ site/ ready' + (base ? ' (og:image → ' + base + '/og-image.png)' : ''));
