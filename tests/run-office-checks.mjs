// Run tests/office-checks.js in headless Chrome and print the results.
//   node tests/run-office-checks.mjs [prefix] [--reduced]
// Serves the project itself on a free port (python's http.server drops connections under headless Chrome's parallel
// model loads). Exits 1 if any check fails or the page logs an error.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, existsSync, createReadStream, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, normalize, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = {'.html':'text/html; charset=utf-8', '.js':'text/javascript', '.mjs':'text/javascript', '.json':'application/json',
  '.jsonl':'text/plain', '.glb':'model/gltf-binary', '.png':'image/png', '.css':'text/css'};
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\.])+/, '');
  const file = join(ROOT, path);
  if(!file.startsWith(ROOT) || !existsSync(file) || !statSync(file).isFile()){ res.writeHead(404); res.end(); return; }
  res.writeHead(200, {'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store'});
  createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const args = process.argv.slice(2), prefix = args.find(a => !a.startsWith('--')) || '';
const url = `http://127.0.0.1:${server.address().port}/agent-office-doraemon.html?test=1` + (args.includes('--reduced') ? '&reduced=1' : '');
const profile = mkdtempSync(join(tmpdir(), 'office-checks-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run', '--window-size=1280,800', 'about:blank'], {stdio: 'ignore'});
const sleep = ms => new Promise(r => setTimeout(r, ms));
const done = code => { chrome.kill(); server.close(); try{ rmSync(profile, {recursive: true, force: true}); }catch(e){} process.exit(code); };

let port = 0;
for(let i = 0; i < 100 && !port; i++){ await sleep(100);
  const f = join(profile, 'DevToolsActivePort'); if(existsSync(f)) port = +readFileSync(f, 'utf8').split('\n')[0]; }
if(!port){ console.error('chrome did not start'); done(2); }
const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const waiting = new Map(), errors = [];
ws.onmessage = m => { const d = JSON.parse(m.data);
  if(d.id && waiting.has(d.id)){ waiting.get(d.id)(d); waiting.delete(d.id); }
  if(d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
  if(d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map(a => a.value ?? a.description).join(' ')); };
const send = (method, params={}) => new Promise(r => { waiting.set(++id, r); ws.send(JSON.stringify({id, method, params})); });
const evaluate = async expr => { const r = await send('Runtime.evaluate', {expression: expr, awaitPromise: true, returnByValue: true});
  if(r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
  return r.result.result.value; };

await send('Runtime.enable'); await send('Page.navigate', {url});
let ready = false;
for(let i = 0; i < 300 && !ready; i++){ await sleep(200); try{ ready = await evaluate('!!window.OFFICE_READY'); }catch(e){} }
if(!ready){ console.error('page never became ready', errors.join('\n')); done(2); }
const out = await evaluate(`(async()=>{ (0,eval)(await (await fetch('tests/office-checks.js',{cache:'no-store'})).text()); return await OFFICE.run(${JSON.stringify(prefix)}); })()`);
console.log(out);
if(errors.length) console.log('console errors:\n' + errors.join('\n'));
const pass = (out.match(/^PASS /gm) || []).length, fail = (out.match(/^FAIL /gm) || []).length;
console.log(`${pass} passed, ${fail} failed${errors.length ? `, ${errors.length} console errors` : ''}`);
done(fail || errors.length || !pass ? 1 : 0);
