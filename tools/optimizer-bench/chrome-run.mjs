// Drives a headless Chrome on the owner's local server (http://localhost:4200, started by the owner) through the DevTools
// protocol: opens the Builder with `?unit=<id>`, ticks the rules checkbox whose text matches <checkbox> ('overcap',
// 'double' for Doublehand...), clicks Build, prints the progress (builds tried, %) at every change and the final result.
// Needs Chrome in the default folder. Stops after 120 s. Remember: no local server left running by Claude.
//   node tools/optimizer-bench/chrome-run.mjs <unit id> [checkbox text]
import { spawn } from 'node:child_process';
const [unit, checkbox = 'overcap', off] = process.argv.slice(2);
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=9334', `--user-data-dir=${process.env.TEMP}/optimizer-chrome-profile`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target; for (let i = 0; i < 50 && !target; i++) { try { target = (await (await fetch('http://127.0.0.1:9334/json')).json()).find((t) => t.type === 'page'); } catch {} await sleep(300); }
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map(); const errs = [];
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) pend.get(m.id)?.(m); else if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); };
const send = (method, params = {}) => new Promise((r) => { pend.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value;
await send('Runtime.enable'); await send('Page.enable');
await send('Page.navigate', { url: `http://localhost:4200/builder?unit=${unit}` });
for (let i = 0; i < 60 && !(await ev(`!!document.querySelector('.build-button') && !document.querySelector('.build-button').disabled`)); i++) await sleep(1000);
console.log('checkbox', await ev(`(() => { const cb = [...document.querySelectorAll('app-checkbox')].find(c => new RegExp('${checkbox}', 'i').test(c.textContent)); if (!cb) return 'not found'; const i = cb.querySelector('input'); if (${off ? 'false' : 'true'}) i.click(); return i.checked; })()`));
const read = () => ev(`JSON.stringify({ btn: document.querySelector('.build-button')?.textContent.trim(), meta: (document.querySelector('.progress-meta')?.innerText ?? '').replace(/\s+/g,' '), res: (document.querySelector('app-build-result')?.innerText ?? '').replace(/\s+/g,' ').slice(0, 700) })`);
await ev(`document.querySelector('.build-button').click()`);
const t0 = Date.now(); let last = '';
while (Date.now() - t0 < 120000) {
  await sleep(150); const s = JSON.parse(await read());
  { const m = s.meta.match(/([\d,]+)\s*(\d+)%/); const sig = `${s.btn}|${m?.[1]}|${m?.[2]}`; if (sig !== last) { console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', JSON.stringify(s.meta), s.btn); last = sig; } }
  if (!/STOP/.test(s.btn) && Date.now() - t0 > 3000) { await sleep(1500); console.log('END', JSON.stringify(JSON.parse(await read()))); break; }
}
console.log('errors', JSON.stringify(errs));
ws.close(); chrome.kill();
