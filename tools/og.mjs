// Renders og-image.png (1200x630) from the game's own sea with headless Edge.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const EDGE = process.env.EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const proc = spawn(EDGE, ['--headless=new', '--remote-debugging-port=9336', `--user-data-dir=${join(ROOT, 'tools', '.og-profile')}`, '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
let t; for (let i = 0; i < 80 && !t; i++) { try { t = (await (await fetch('http://127.0.0.1:9336/json/list')).json()).find(x => x.type === 'page'); } catch {} if (!t) await sleep(250); }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r));
let n = 0; const P = new Map(); ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (P.has(m.id)) { P.get(m.id)(m.result); P.delete(m.id); } });
const send = (method, params = {}) => new Promise(r => { const i = ++n; P.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: pathToFileURL(join(ROOT, 'index.html')).href });
await sleep(5000);
await send('Runtime.evaluate', { awaitPromise: true, expression: `(async () => {
  document.querySelector('main').remove(); document.querySelector('.top').remove();
  const st = document.createElement('style');
  st.textContent = '.og{position:fixed;inset:0;z-index:30;display:grid;place-items:center}.og-card{background:#fff;border-radius:40px;padding:34px 64px 38px;text-align:center;box-shadow:0 30px 60px rgba(2,25,48,.45);width:1040px}.og-art{position:relative;height:170px;margin:0 auto 6px;width:420px;border-radius:28px;background:linear-gradient(180deg,#d9f6f6,#9fdcea 70%,#e9dcb0 71%,#dccb98);overflow:hidden}.og-art .fish{position:absolute;left:110px;top:58px;width:190px}.og-art .rig{position:absolute;left:300px;top:-4px;transform:none;width:30px}.og-art .rig .ln{height:96px;margin-left:14px}.og-art .rig svg{width:30px}.og h1{white-space:nowrap;font-size:100px;margin:4px 0 6px;color:#0b4f7e;line-height:1.05}.og p{margin:0;font-size:34px;font-weight:700;color:#456}.og small{display:block;margin-top:10px;font-size:26px;color:#1677b6;font-weight:700}';
  document.head.append(st);
  const og = document.createElement('div'); og.className = 'og'; og.dir = 'rtl';
  const card = document.createElement('div'); card.className = 'og-card';
  const art = document.createElement('div'); art.className = 'og-art';
  const f = document.getElementById('tplFish').content.firstElementChild.cloneNode(true); f.querySelectorAll('.fin').forEach(x => x.setAttribute('fill', '#ff8a3d')); art.append(f);
  art.append(document.getElementById('tplRig').content.firstElementChild.cloneNode(true));
  const h = document.createElement('h1'); h.textContent = 'احتيال أم حقيقية؟';
  const p = document.createElement('p'); p.textContent = 'لعبة التوعية بالاحتيال الإلكتروني 🎣';
  const s = document.createElement('small'); s.dir = 'ltr'; s.textContent = 'Phishing or real? · Arnaque ou vrai ?';
  card.append(art, h, p, s); og.append(card); document.body.append(og);
  await document.fonts.ready; return true; })()` });
await sleep(800);
const shot = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync(join(ROOT, 'og-image.png'), Buffer.from(shot.data, 'base64'));
console.log('✔ og-image.png'); ws.close(); proc.kill(); process.exit(0);
