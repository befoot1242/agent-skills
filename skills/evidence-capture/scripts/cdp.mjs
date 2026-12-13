// Minimal Chrome DevTools Protocol driver for a headless Edge / Chrome. No npm dependencies (Node 22+).
// Browser: $EVIDENCE_BROWSER, else the first Edge / Chrome / Chromium found in the usual install locations.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CANDIDATES = [
  process.env.EVIDENCE_BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA && `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/microsoft-edge', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].filter(Boolean);

export function findBrowser() {
  const hit = CANDIDATES.find(p => existsSync(p));
  if (!hit) throw new Error(`No Edge/Chrome found. Set EVIDENCE_BROWSER to the browser executable.\nTried:\n  ${CANDIDATES.join('\n  ')}`);
  return hit;
}

/**
 * opts.width        viewport width (default 1280)
 * opts.scale        deviceScaleFactor for zoomed shots (default 2)
 * opts.theme        'light' | 'dark' | null (prefers-color-scheme)
 * opts.localStorage { key: value } set before every page load (e.g. pin a site's theme switch)
 * opts.waitMs       extra wait after load (default 1500)
 */
export async function launch(opts = {}) {
  const { width = 1280, scale = 2, theme = 'light', localStorage: ls = {}, waitMs = 1500 } = opts;
  const profile = mkdtempSync(join(tmpdir(), 'evidence-capture-'));
  const proc = spawn(findBrowser(), [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars', 'about:blank',
  ], { stdio: 'ignore' });
  // With port 0 the browser picks a free port and writes it to DevToolsActivePort in the profile.
  let port;
  for (let i = 0; i < 100 && !port; i++) {
    await new Promise(r => setTimeout(r, 100));
    try { port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); } catch {}
  }
  if (!port) { proc.kill(); throw new Error('browser did not start (no DevToolsActivePort)'); }
  let targets;
  for (let i = 0; i < 50 && !targets?.length; i++) {
    try { targets = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).filter(t => t.type === 'page'); } catch {}
    if (!targets?.length) await new Promise(r => setTimeout(r, 100));
  }
  const ws = new WebSocket(targets[0].webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  const listeners = [];
  ws.onmessage = ev => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
    } else if (msg.method) listeners.forEach(l => l(msg));
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    pending.set(++id, { res, rej });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const waitFor = method => new Promise(res => {
    const l = msg => { if (msg.method === method) { listeners.splice(listeners.indexOf(l), 1); res(msg); } };
    listeners.push(l);
  });
  const setScale = s => send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: s, mobile: false });
  await send('Page.enable');
  await setScale(scale);
  if (theme) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }] });
  const entries = Object.entries(ls);
  if (entries.length) {
    await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `try { ${entries.map(([k, v]) => `localStorage.setItem(${JSON.stringify(k)}, ${JSON.stringify(String(v))});`).join(' ')} } catch {}`,
    });
  }

  return {
    send,
    setScale,
    async goto(url) {
      const loaded = waitFor('Page.loadEventFired');
      await send('Page.navigate', { url });
      await loaded;
      await new Promise(r => setTimeout(r, waitMs));
    },
    async evaluate(fn, arg) {
      const r = await send('Runtime.evaluate', {
        expression: `(${fn})(${JSON.stringify(arg)})`, returnByValue: true, awaitPromise: true,
      });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    },
    async close() {
      ws.close();
      proc.kill();
      await new Promise(r => setTimeout(r, 500));
      try { rmSync(profile, { recursive: true, force: true }); } catch {}
    },
  };
}
