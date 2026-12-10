// Headless Edge test: screenshots of every message type (AR + FR, 500px wide)
// and a full automatic round. Fails if any JavaScript error appears.
// Usage: node tools/test.mjs <output-folder>
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.argv[2] || join(ROOT, 'tools', 'shots');
const PAGE = process.argv[3] || join(ROOT, 'index.html');
const EDGE = process.env.EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9333, W = 500;
mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const proc = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(OUT, '.profile')}`,
  '--no-first-run', '--hide-scrollbars', `--window-size=${W},900`, 'about:blank'], { stdio: 'ignore' });
let target;
for (let i = 0; i < 80 && !target; i++) {
  try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find(t => t.type === 'page'); } catch {}
  if (!target) await sleep(250);
}
if (!target) { proc.kill(); throw new Error('Edge DevTools not reachable'); }

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r));
let n = 0; const pend = new Map(); const errors = [];
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); return; }
  if (m.method === 'Runtime.exceptionThrown') errors.push('exception: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('console.error: ' + m.params.args.map(a => a.value ?? a.description).join(' '));
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push('log: ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
});
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++n; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async expr => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(expr.slice(0, 80) + ' → ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
};
async function shot(name, sel, maxH = 3000) {
  const r = await ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});const b=e.getBoundingClientRect();return {x:b.left+scrollX,y:b.top+scrollY,w:b.width,h:b.height}})()`);
  const s = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true,
    clip: { x: Math.max(0, r.x - 8), y: Math.max(0, r.y - 8), width: Math.min(W, r.w + 16), height: Math.min(maxH, r.h + 16), scale: 1 } });
  writeFileSync(join(OUT, name + '.png'), Buffer.from(s.data, 'base64'));
}

await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: pathToFileURL(PAGE).href });
for (let i = 0; i < 40 && !(await ev('!!window.__jeu')); i++) await sleep(250);
await sleep(1200);
if (!(await ev(`!!window.__jeu`))) { console.log(errors.join('\n')); proc.kill(); process.exit(1); }
await ev(`localStorage.clear(); window.__jeu.setLang('ar'); true`);
await shot('00-start-ar', 'body', 2600);

const scenes = { p01: 'sms', p02: 'email-homograph', p03: 'link-at', p04: 'chat-friend', p05: 'qr-meter', p06: 'qr-email',
  p07: 'image-receipt', p08: 'video-deepfake', p09: 'call-video', p10: 'call-voice', p11: 'lock-mfa', p12: 'web-clickfix',
  p13: 'email-bec', p14: 'email-exe', p16: 'chat-otp', p17: 'web-oauth', r04: 'calendar', r05: 'qr-menu', r08: 'image-table', r09: 'chat-video' };
for (const lang of ['ar', 'fr']) {
  await ev(`window.__jeu.setLang('${lang}'); true`);
  for (const [id, name] of Object.entries(scenes)) {
    if (lang === 'fr' && !['p01', 'p02', 'p05', 'p07', 'p08', 'p09', 'p11', 'p12', 'p17', 'r04', 'r09'].includes(id)) continue;
    await ev(`window.__jeu.start(['${id}'])`);
    await sleep(250);
    await ev(`document.querySelectorAll('.ins-btn').forEach(b=>b.click()); true`); await sleep(450);
    await shot(`${lang}-${id}-${name}`, '#scrGame article');
  }
}
// feedback states
await ev(`window.__jeu.setLang('ar'); true`);
// the fishing scene, frame by frame (ms after answering)
const scenesPlan = [
  ['caught', 'p01', 'legit', [700, 1500, 2300, 2850, 3500, 4900, 5300, 6300]],
  ['escape', 'p03', 'phish', [2900, 3300, 3550, 4600, 5600]],
  ['happy', 'r01', 'legit', [500, 1000, 1350, 2800]],
  ['sad', 'r02', 'phish', [900, 2300]]
];
const captions = {};
for (const [name, id, choice, times] of scenesPlan) {
  await ev(`window.__jeu.start(['${id}'])`); await sleep(300);
  const t0 = Date.now(); await ev(`window.__jeu.answer('${choice}')`);
  for (const ms of times) { const w = ms - (Date.now() - t0); if (w > 0) await sleep(w); await shot(`pond-${name}-${String(ms).padStart(4, '0')}`, '#pond'); }
  captions[name] = await ev(`document.getElementById('pondTxt').textContent + ' | done=' + window.__jeu.Pond.done`);
}
console.log('pond captions:', JSON.stringify(captions));
await shot('fb-ar-caught', '#scrGame article');

// full round through the real form
await ev(`localStorage.removeItem('phish.scores'); window.__jeu.S.screen='start'; document.getElementById('scrStart').hidden=false; document.getElementById('scrGame').hidden=true; true`);
await ev(`document.getElementById('pseudo').value='سارة'; document.getElementById('bStart').click(); true`);
await sleep(400);
const order = [];
for (let i = 0; i < 20; i++) {
  const q = await ev(`(()=>{const S=window.__jeu.S;const q=S.qs[S.i];return {id:q.id,d:q.difficulty,a:window.__jeu.BANK.find(b=>b.id===q.id).answer}})()`);
  order.push(q);
  const wrong = i === 4 || i === 11 || i === 17;
  const choice = wrong ? (q.a === 'phish' ? 'legit' : 'phish') : q.a;
  await ev(`window.__jeu.answer('${choice}')`);
  await sleep(60);
  await ev(`window.__jeu.next(); true`);
  await sleep(40);
}
await sleep(2600);
const res = await ev(`({final: window.__jeu.S.final, screen: window.__jeu.S.screen, board: [...document.querySelectorAll('#boardEnd li')].map(l=>l.textContent), stars: document.querySelectorAll('#stars .on').length, confetti: !!document.querySelector('.confetti')})`);
await shot('end-ar', '#scrEnd', 3000);
await ev(`window.__jeu.setLang('fr'); true`);
await shot('end-fr', '#scrEnd', 3000);
// second round with a lower score: leaderboard must keep one line per player with the best score
await ev(`window.__jeu.start()`);
for (let i = 0; i < 20; i++) { await ev(`window.__jeu.answer('phish')`); await ev(`window.__jeu.next(); true`); }
await sleep(300);
const board2 = await ev(`[...document.querySelectorAll('#boardEnd li')].map(l=>l.textContent)`);
const stored = await ev(`JSON.parse(localStorage.getItem('phish.scores')).length`);

const diffs = order.map(o => o.d);
const sorted = diffs.every((d, i) => !i || d >= diffs[i - 1]);
console.log('round order (difficulty):', diffs.join(''), sorted ? '✔ sorted' : '✖ NOT sorted');
console.log('phish/legit in round:', order.filter(o => o.a === 'phish').length, '/', order.filter(o => o.a === 'legit').length);
console.log('final:', JSON.stringify(res.final), 'screen:', res.screen, 'stars:', res.stars, 'confetti:', res.confetti);
console.log('board after round 1:', res.board.join(' | '));
console.log('board after round 2:', board2.join(' | '), '(stored scores:', stored + ')');
const realErrors = errors.filter(e => !/fonts\.(googleapis|gstatic)/.test(e));
console.log(realErrors.length ? '✖ errors:\n  ' + realErrors.join('\n  ') : '✔ no JavaScript errors');
ws.close(); proc.kill();
process.exit(realErrors.length || !sorted || res.screen !== 'end' ? 1 : 0);
