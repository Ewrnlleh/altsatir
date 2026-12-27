import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const WEB_DIR = path.join(ROOT_DIR, 'web');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8'
};

function findBrowserBinary() {
  const candidates = [];
  if (process.env.CHROME_BIN) candidates.push(process.env.CHROME_BIN);
  if (process.platform === 'win32') {
    const pf = process.env.ProgramFiles || 'C:\\Program Files';
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const local = process.env.LOCALAPPDATA || '';
    candidates.push(
      path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(local, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe')
    );
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium'
    );
  } else {
    const pathDirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
    const names = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge'];
    for (const dir of pathDirs) {
      for (const name of names) candidates.push(path.join(dir, name));
    }
    candidates.push('/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser');
  }
  for (const bin of candidates) {
    if (bin && fs.existsSync(bin)) return bin;
  }
  throw new Error('Headless Chrome/Chromium/Edge binary not found. Set CHROME_BIN to override.');
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

function startStaticServer() {
  const vercelCfg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'vercel.json'), 'utf8'));
  const globalHeaders = vercelCfg.headers.find(h => h.source === '/(.*)')?.headers || [];
  const swHeaders = vercelCfg.headers.find(h => h.source === '/sw.js')?.headers || [];
  const notFoundHtml = fs.readFileSync(path.join(WEB_DIR, '404.html'));
  const overrides = new Map();

  const server = http.createServer((req, res) => {
    if (overrides.get('bağlantı yok')) { req.socket.destroy(); return; }
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    let relPath = decodeURIComponent(url.pathname);
    if (relPath === '/') relPath = '/index.html';
    const resolved = path.resolve(WEB_DIR, `.${relPath}`);
    const insideWeb = resolved === WEB_DIR || resolved.startsWith(WEB_DIR + path.sep);

    for (const { key, value } of globalHeaders) res.setHeader(key, value);
    if (url.pathname === '/sw.js') {
      for (const { key, value } of swHeaders) res.setHeader(key, value);
    }

    if (insideWeb && fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
      const ext = path.extname(resolved).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      const rewrite = overrides.get(url.pathname);
      if (rewrite) Promise.resolve(rewrite(fs.readFileSync(resolved, 'utf8'))).then(body => res.end(body));
      else fs.createReadStream(resolved).pipe(res);
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(notFoundHtml);
  });

  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port, origin: `http://127.0.0.1:${addr.port}`, overrides });
    });
  });
}

async function waitForDebuggerUrl(debugPort, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      if (res.ok) {
        const targets = await res.json();
        const page = targets.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch {
      // retry until browser binds CDP port
    }
    await new Promise(r => setTimeout(r, 120));
  }
  throw new Error(`Timed out waiting for headless browser CDP on port ${debugPort}`);
}

class CdpClient {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();

    ws.addEventListener('message', event => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`${msg.error.message} (${msg.error.code})`));
        else resolve(msg.result);
      } else if (msg.method) {
        // Dinleyici kendini listeden çıkarabilir; kopya üzerinde dönülmezse sıradaki atlanır.
        for (const fn of [...this.listeners.get(msg.method) || []]) fn(msg.params);
      }
    });
  }

  on(method, fn) {
    const list = this.listeners.get(method) || [];
    list.push(fn);
    this.listeners.set(method, list);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (res.exceptionDetails) {
      throw new Error(`Page evaluation failed: ${res.exceptionDetails.text} ${res.exceptionDetails.exception?.description || ''}`);
    }
    return res.result?.value;
  }

  async waitForLoad(action, timeoutMs = 15000) {
    let settled = false;
    const waiter = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (!settled) { settled = true; reject(new Error('Timed out waiting for Page.loadEventFired')); }
      }, timeoutMs);
      const handler = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        const list = this.listeners.get('Page.loadEventFired') || [];
        const idx = list.indexOf(handler);
        if (idx >= 0) list.splice(idx, 1);
        resolve();
      };
      this.on('Page.loadEventFired', handler);
    });
    await action();
    await waiter;
  }

  /** Bu adreslere giden istekler ağa çıkmaz, 'Fetch.requestPaused' ile bekler. Çeviri servisi her zaman aralarındadır. */
  holdRequests(...urlPatterns) {
    return this.send('Fetch.enable', { patterns: [`${TRANSLATION_SERVICE}*`, ...urlPatterns].map(urlPattern => ({ urlPattern })) });
  }

  close() {
    try { this.ws.close(); } catch { /* ignore */ }
  }
}

/** Çeviri servisinin günlük ücretsiz hakkı sınırlıdır; test onu harcamaz ve dolduğunda da çalışır. */
const TRANSLATION_SERVICE = 'https://api.mymemory.translated.net/';

const KEY_CODES = { Tab: 9, Enter: 13, Escape: 27, ' ': 32 };

/** v22 ve öncesinin yaptığı gibi dosyaları tek tek yeniler. Tarayıcı yeni açıldığında olduğu gibi sayfanın kendisi eski kalır. */
const MIXING_WORKER = `
  const shell = () => caches.open('altsatir-shell-v21');
  self.addEventListener('install', event => event.waitUntil(shell().then(cache => cache.addAll(['./', './app.js'])).then(() => self.skipWaiting())));
  self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
  self.addEventListener('fetch', event => {
    const { request } = event;
    if (request.method !== 'GET') return;
    event.respondWith(caches.match(request).then(cached => {
      if (cached && request.mode === 'navigate') return cached;
      const fresh = fetch(request).then(response => {
        const copy = response.clone();
        shell().then(cache => cache.put(request, copy));
        return response;
      });
      return cached || fresh;
    }));
  });`;

/** YouTube'un izleme sayfasından eklentinin okuduğu parçalar: oynatıcı düğmeleri ve açık transkript paneli. */
const youTubePage = line => `<!doctype html><meta charset="utf-8"><title>(3) Kahve molası - YouTube</title><link rel="icon" href="data:,">
  <video></video><div class="ytp-right-controls"></div>
  <transcript-segment-view-model>
    <div aria-hidden="true" class="ytwTranscriptSegmentViewModelTimestamp ytwTranscriptSegmentViewModelTimestampActive">0:05</div>
    <div class="ytwTranscriptSegmentViewModelTimestampA11yLabel">5 seconds</div>
    <span class="ytAttributedStringHost" role="text">${line}</span>
  </transcript-segment-view-model>
  <ytd-transcript-segment-renderer>
    <div class="segment-timestamp"> 0:09 </div><yt-formatted-string class="segment-text"> Old layout: ${line} </yt-formatted-string>
  </ytd-transcript-segment-renderer>`;

/** YouTube'un transkript panelini dolduran cevap: [saniye, metin] satırları. */
const youTubePanel = rows => ({ contents: rows.map(([startTimeSeconds, simpleText]) => ({ macroMarkersPanelItemViewModel: {
  item: { timelineItemViewModel: { contentItems: [{ transcriptSegmentViewModel: { simpleText } }] } },
  onTap: { innertubeCommand: { watchEndpoint: { startTimeSeconds } } }
} })) });

/** Gerçek klavye, fare ve ekran ölçümüyle, daha önce yaşanmış hataları arar. Tüm bulguları birlikte bildirir. */
async function checkRegressions({ cdp, origin, overrides, openTab }) {
  const failures = [];
  const check = async (name, fn) => {
    try { await fn(); } catch (err) {
      const detail = err.generatedMessage ? `beklenen ${JSON.stringify(err.expected)}, bulunan ${JSON.stringify(err.actual)}` : err.message.split('\n')[0];
      failures.push(`${name} → ${detail}`);
    }
  };
  const pause = ms => new Promise(r => setTimeout(r, ms));
  const waitFor = async (expression, what, timeoutMs = 4000, tab = cdp) => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      // Sayfa yenilenirken değerlendirme düşebilir; bir sonraki turda yeniden denenir.
      if (await tab.eval(expression).catch(() => false)) return;
      await pause(40);
    }
    throw new Error(`${what} beklendi ama olmadı`);
  };
  const setWidth = (width, height = 800) => cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const pressKey = async key => {
    const base = { key, code: key === ' ' ? 'Space' : key, windowsVirtualKeyCode: KEY_CODES[key] };
    const text = { ' ': ' ', Enter: '\r' }[key];
    await cdp.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', text, ...base });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
    await pause(30);
  };
  const clickOn = async selector => {
    const point = await cdp.eval(`(() => {
      const node = document.querySelector(${JSON.stringify(selector)});
      node?.scrollIntoView({ block: 'center' });
      const r = node?.getBoundingClientRect();
      if (!r?.width || !r.height) return null;
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const hit = document.elementFromPoint(x, y);
      return hit && node.contains(hit) ? { x, y } : null;
    })()`);
    assert.ok(point, `${selector} görünür ve tıklanabilir olmalı`);
    for (const type of ['mousePressed', 'mouseReleased']) {
      await cdp.send('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
    }
    await pause(60);
  };
  const focusedName = () => cdp.eval(`(() => { const n = document.activeElement; return n.id || (n.tagName === 'SUMMARY' ? 'summary:' + n.textContent.trim() : n.tagName); })()`);
  const visibleText = text => `[...document.querySelectorAll('body *')].some(node => {
    if (node.childElementCount || !node.textContent.includes(${JSON.stringify(text)}) || !node.checkVisibility()) return false;
    const r = node.getBoundingClientRect();
    return r.width > 20 && r.height > 8 && r.top >= 0 && r.bottom <= innerHeight;
  })`;
  const freshVisit = async (storageTypes = 'local_storage,indexeddb') => {
    await cdp.waitForLoad(() => cdp.send('Page.navigate', { url: 'about:blank' }));
    await cdp.send('Storage.clearDataForOrigin', { origin, storageTypes });
    await cdp.waitForLoad(() => cdp.send('Page.navigate', { url: `${origin}/` }));
  };
  /** Sürüm testleri birbirinin Service Worker'ını ve önbelleğini devralmasın. */
  const freshWorker = async (served = {}) => {
    overrides.clear();
    for (const [address, rewrite] of Object.entries(served)) overrides.set(address, rewrite);
    await freshVisit('local_storage,indexeddb,service_workers,cache_storage');
    await waitFor('navigator.serviceWorker.controller !== null', 'çalışan Service Worker');
  };
  const openSampleScene = async () => {
    await freshVisit();
    await cdp.eval(`document.getElementById('quick-sample').click()`);
    await waitFor(`document.querySelector('#transcript .is-current .subtitle-word')?.checkVisibility()`, 'örnek sahne');
  };
  /** Kısa bir videoyu tarayıcıda üretip çalışmaya bağlar; test dosyası gerekmez. */
  const attachVideo = () => cdp.eval(`(async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 160, height: 90 });
    const paint = canvas.getContext('2d');
    const recorder = new MediaRecorder(canvas.captureStream(20), { mimeType: 'video/webm' });
    const parts = [];
    recorder.ondataavailable = event => parts.push(event.data);
    const timer = setInterval(() => paint.fillRect(Math.random() * 120, 0, 40, 90), 40);
    recorder.start();
    await new Promise(resolve => setTimeout(resolve, 400));
    await new Promise(resolve => { recorder.onstop = resolve; recorder.stop(); });
    clearInterval(timer);
    attachMediaFile(new File(parts, 'film.webm', { type: 'video/webm' }));
  })()`);
  const openToolsMenu = async () => {
    await clickOn('#study-menu > summary');
    await waitFor(`document.getElementById('study-menu').open`, 'Araçlar menüsü');
  };

  await setWidth(1280);

  await openSampleScene();
  await check('Sahneyi paylaş sonucu ekranda bildirir', async () => {
    await cdp.eval(`Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => {} } })`);
    await openToolsMenu();
    await clickOn('#share-scene-btn');
    await waitFor(visibleText('kopyalandı'), 'görünür "kopyalandı" bildirimi', 1500);
  });
  await check('Pano kapalıysa paylaşım bağlantısı ekrandan kopyalanabilir', async () => {
    await cdp.eval(`Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('izin yok')) } })`);
    await openToolsMenu();
    await clickOn('#share-scene-btn');
    await waitFor(`[...document.querySelectorAll('input, textarea')].some(field => {
      const r = field.getBoundingClientRect();
      return field.value.includes('#s=') && field.checkVisibility() && r.width > 120 && r.top >= 0 && r.bottom <= innerHeight;
    })`, 'bağlantıyı gösteren alan', 1500);
    await pressKey('Escape');
    assert.equal(await cdp.eval(`document.getElementById('undo-banner').checkVisibility()`), false, 'Escape bildirimi kapatmalı');
    assert.equal(await focusedName(), 'summary:Araçlar');
  });

  await openSampleScene();
  await check('"Kaydı sil" klavyeyle de geri alınır: aynı sahne aynı satırda döner', async () => {
    await cdp.eval(`selectLine(3, false); saveSession(); document.getElementById('new-files').click()`);
    await waitFor(`document.getElementById('forget-session').checkVisibility()`, '"Kaydı sil" düğmesi');
    const before = await cdp.eval(`document.getElementById('resume-position').textContent`);
    await cdp.eval(`document.getElementById('forget-session').focus()`);
    await pressKey('Enter');
    assert.equal(await cdp.eval(`document.getElementById('resume-card').checkVisibility()`), false);
    assert.equal(await cdp.eval(`localStorage.getItem('altsatir-session-v1')`), null, 'silme hemen kalıcı olmalı');
    assert.equal(await focusedName(), 'undo-action');
    await pressKey('Enter');
    await waitFor(`document.getElementById('resume-card').checkVisibility()`, 'geri gelen sahne', 1500);
    assert.equal(await cdp.eval(`document.getElementById('resume-position').textContent`), before);
    assert.equal(await focusedName(), 'main-content', 'odak sayfada kalmalı');
    await cdp.waitForLoad(() => cdp.send('Page.reload'));
    assert.equal(await cdp.eval(`document.getElementById('resume-position').textContent`), before, 'geri alınan kayıt yenileyince de durmalı');
  });
  await check('Çok uzun dosya adı bildirimden taşmaz, "Geri al" kutunun içinde kalır', async () => {
    const bad = [];
    for (const name of ['The.Extremely.Long.Series.Name.S03E12.The.One.With.The.Longest.Title.1080p.WEB-DL.x264-GRUP.srt', 'CokUzun'.repeat(14) + '.srt']) {
      for (const [width, height] of [[1280, 800], [768, 800], [320, 640]]) {
        await setWidth(width, height);
        await cdp.eval(`showUndoToast('“${name}” silindi.', () => {})`);
        await pause(60);
        bad.push(...await cdp.eval(`(() => {
          const notice = document.getElementById('undo-banner'), box = notice.getBoundingClientRect(), text = document.createRange();
          text.selectNodeContents(document.getElementById('undo-label'));
          const parts = [['yazı', text.getBoundingClientRect()], ...[...notice.querySelectorAll('button')].filter(node => node.checkVisibility()).map(node => [node.id, node.getBoundingClientRect()])];
          const out = parts.filter(([, r]) => r.left < box.left || r.right > box.right || r.top < box.top || r.bottom > box.bottom).map(([part]) => part + ' kutunun dışında');
          if (box.left < 0 || box.right > innerWidth) out.push('kutu ekranın dışında');
          return out;
        })()`).then(list => list.map(text => `${width}px: ${text}`)));
        await cdp.eval('hideUndoToast()');
      }
    }
    await setWidth(1280);
    assert.equal(bad.join(', '), '');
  });
  await check('Eksik kopyalanan paylaşım bağlantısı açıklanır, son çalışma yerinde kalır', async () => {
    await cdp.waitForLoad(() => cdp.send('Page.navigate', { url: 'about:blank' }));
    await cdp.waitForLoad(() => cdp.send('Page.navigate', { url: `${origin}/#s=eksik` }));
    await waitFor(visibleText('Paylaşılan sahne açılamadı'), 'görünür açıklama', 1500);
    assert.equal(await cdp.eval('location.hash'), '');
    assert.equal(await cdp.eval(`document.getElementById('resume-card').checkVisibility()`), true);
  });
  await check('Yapıştırılan Türkçe metin İngilizce diye açılmaz, aksanlı kelime bölünmez', async () => {
    await freshVisit();
    await clickOn('#tab-paste');
    await cdp.eval(`document.getElementById('paste-input').value = 'Merhaba, nasılsın?\\nBugün hava çok güzel.'`);
    await clickOn('#paste-start');
    await waitFor(visibleText('Bu metin Türkçe görünüyor'), 'görünür uyarı', 1500);
    assert.equal(await cdp.eval(`document.getElementById('study').checkVisibility()`), false);
    await cdp.eval(`document.getElementById('paste-input').value = 'My fiancé loves small cafés.'`);
    await clickOn('#paste-start');
    await waitFor(`document.querySelector('#transcript .is-current .subtitle-word')?.checkVisibility()`, 'açılan metin');
    const words = await cdp.eval(`[...document.querySelectorAll('#transcript .is-current .subtitle-word')].map(node => node.textContent)`);
    assert.deepEqual(words, ['My', 'fiancé', 'loves', 'small', 'cafés']);
    await cdp.eval(`document.querySelectorAll('#transcript .is-current .subtitle-word')[1].click()`);
    await waitFor(`document.getElementById('popover-meaning').textContent.includes('nişanlı')`, 'çevrimdışı anlam', 1500);
  });

  await openSampleScene();
  await check('Geçersiz dakika alanın yanında uyarılır, doğru giriş uyarıyı kaldırır', async () => {
    const warning = 'satırı #15 biçiminde';
    const submitJump = async value => {
      await cdp.eval(`(() => {
        const input = document.getElementById('jump-time');
        document.getElementById('study-controls').classList.remove('hidden');
        for (let box = input.closest('details'); box; box = box.parentElement.closest('details')) box.open = true;
        input.value = ${JSON.stringify(value)};
        input.focus();
      })()`);
      await pressKey('Enter');
    };
    await submitJump('abc');
    await waitFor(visibleText(warning), 'görünür uyarı', 1500);
    assert.equal(await cdp.eval(`document.getElementById('jump-time').getAttribute('aria-invalid')`), 'true');
    await submitJump('#2');
    assert.equal(await cdp.eval(visibleText(warning)), false, 'uyarı kalkmalı');
    assert.notEqual(await cdp.eval(`document.getElementById('jump-time').getAttribute('aria-invalid')`), 'true');
  });

  await openSampleScene();
  await check('Boşluk tuşu "Araçlar" menüsünü açar', async () => {
    await cdp.eval(`document.querySelector('#study-menu > summary').focus()`);
    await pressKey(' ');
    assert.equal(await cdp.eval(`document.getElementById('study-menu').open`), true);
  });
  for (const id of ['open-vocab', 'open-practice', 'open-dictation', 'open-scramble', 'open-shortcuts', 'toggle-settings']) {
    await check(`"Araçlar" içinden açılan panel (${id}) kapanınca odak menü düğmesine döner`, async () => {
      await cdp.eval(`document.getElementById('study-menu').open = true; document.getElementById('${id}').focus()`);
      await pressKey('Enter');
      assert.notEqual(await focusedName(), 'BODY', 'panel açılınca odak kaybolmamalı');
      await pressKey('Escape');
      assert.equal(await focusedName(), 'summary:Araçlar');
    });
  }
  await check('"Telaffuz" ekranda görünen yerde açılır, "Gizle" odağı menü düğmesine döndürür', async () => {
    for (const [width, height] of [[1280, 800], [360, 640]]) {
      await setWidth(width, height);
      await cdp.eval('scrollTo(0, 0)');
      await openToolsMenu();
      await clickOn('#open-shadow-recorder');
      const bar = await cdp.eval(`(() => {
        const node = document.getElementById('shadow-bar');
        const nav = document.querySelector('.study-nav');
        const floor = getComputedStyle(nav).position === 'fixed' ? nav.getBoundingClientRect().top : innerHeight;
        const r = node.getBoundingClientRect();
        return { inView: r.height > 0 && r.top >= 0 && r.bottom <= floor, focused: node.contains(document.activeElement), at: Math.round(r.top) + '–' + Math.round(r.bottom) + ' / ' + Math.round(floor) };
      })()`);
      assert.ok(bar.inView, `${width}px: çubuk ekranın dışında (${bar.at})`);
      assert.ok(bar.focused, `${width}px: odak çubuğa geçmeli`);
      await clickOn('#shadow-close-btn');
      assert.equal(await focusedName(), 'summary:Araçlar');
    }
  });
  await check('Dar telefonda çalışma başlığı ve "Araçlar" menüsü taşmaz, düğmeler parmakla vurulabilir', async () => {
    const bad = [];
    for (const width of [320, 360, 390]) {
      await setWidth(width, 640);
      await cdp.eval(`scrollTo(0, 0); document.getElementById('study-menu').open = true; document.getElementById('study').classList.add('show-lines')`);
      await cdp.eval(`(() => { if (!document.getElementById('reading-size').checkVisibility()) document.getElementById('toggle-settings').click(); document.querySelectorAll('#study-controls details').forEach(node => { node.open = true; }); document.getElementById('study-menu').open = true; })()`);
      await pause(60);
      bad.push(...await cdp.eval(`(() => {
        const name = node => node.id || node.className;
        const seen = selector => [...document.querySelectorAll(selector)].filter(node => node.checkVisibility());
        const out = [];
        for (const node of seen('.study-top-actions > *, .study-menu > summary')) {
          const r = node.getBoundingClientRect();
          if (r.right > innerWidth - 8 || r.left < 8) out.push(name(node) + ' kenara taşıyor (' + Math.round(r.left) + '–' + Math.round(r.right) + ')');
        }
        for (const node of seen('.study-top-actions .tool-chip, #study-menu button')) {
          const box = node.getBoundingClientRect(), text = document.createRange();
          text.selectNodeContents(node);
          const t = text.getBoundingClientRect();
          if (t.right > box.right - 4 || t.left < box.left + 4) out.push(name(node) + ' yazısı düğmeye sığmıyor');
        }
        for (const node of [...seen('.transcript-time').slice(0, 1), ...seen('#reading-size')]) {
          const height = Math.round(node.getBoundingClientRect().height);
          if (height < 24) out.push(name(node) + ' ' + height + 'px yüksek');
        }
        const page = document.documentElement.scrollWidth;
        if (page > ${width}) out.push('sayfa ' + page + 'px genişliğinde');
        return out;
      })()`).then(list => list.map(text => `${width}px: ${text}`)));
    }
    for (const [width, height] of [[320, 480], [667, 375], [844, 390]]) {
      await setWidth(width, height);
      await pause(60);
      const bottom = await cdp.eval(`(() => { scrollTo(0, 0); return Math.round(document.querySelector('.study-header-actions').getBoundingClientRect().bottom); })()`);
      if (bottom > height) bad.push(`${width}×${height}: menünün altı ${bottom}px`);
    }
    await cdp.eval(`document.getElementById('study-menu').open = false; document.getElementById('study').classList.remove('show-lines'); document.getElementById('toggle-settings').click()`);
    assert.equal(await cdp.eval(`document.getElementById('reading-size').checkVisibility()`), false, 'ayarlar kapanmalı');
    assert.equal(bad.join(', '), '');
  });
  await setWidth(1280);
  await check('Boş kelime panelinde Tab panelin içinde kalır', async () => {
    await cdp.eval(`document.getElementById('open-vocab').click()`);
    for (const tab of ['list', 'cards', 'cloze', 'dictation', 'quiz', 'scramble']) {
      await cdp.eval(`document.getElementById('vocab-tab-${tab}').click(); document.getElementById('close-vocab-drawer').focus()`);
      for (let i = 0; i < 25; i++) {
        await pressKey('Tab');
        assert.ok(await cdp.eval(`document.getElementById('vocabulary-panel').contains(document.activeElement)`), `${tab} sekmesinde ${i + 1}. Tab dışarı çıktı`);
      }
    }
    await cdp.eval(`document.getElementById('close-vocab-drawer').click()`);
  });

  // Kayıtlı çalışma varken giriş sayfası
  await cdp.eval(`document.getElementById('new-files').click()`);
  await check('"Uygulamayı kur" düğmesi ve sayaç görünürken telefonda üst çubuk taşmaz', async () => {
    const bad = [];
    await cdp.eval(`document.getElementById('install-pwa-button').classList.remove('hidden'); document.getElementById('topbar-vocab-count').textContent = '128'`);
    for (const width of [320, 360, 390]) {
      await setWidth(width, 640);
      await pause(60);
      const edge = await cdp.eval(`Math.max(...[...document.querySelectorAll('.topbar .icon-pill, .topbar .badge')].filter(node => node.checkVisibility()).map(node => Math.round(node.getBoundingClientRect().right)))`);
      const page = await cdp.eval('document.documentElement.scrollWidth');
      if (edge > width - 8 || page > width) bad.push(`${width}px: düğme ${edge}, sayfa ${page}`);
    }
    await cdp.eval(`document.getElementById('install-pwa-button').classList.add('hidden')`);
    assert.equal(bad.join(', '), '');
  });
  await setWidth(1280);
  await check('Kayıtlı çalışma varken girişte büyük boşluk kalmaz', async () => {
    const gaps = [];
    for (const width of [768, 1024, 1280, 1920]) {
      await setWidth(width, 900);
      for (const tab of ['upload', 'sample']) {
        await cdp.eval(`document.getElementById('tab-${tab}').click()`);
        await pause(60);
        const gap = await cdp.eval(`(() => {
          const landing = document.querySelector('.landing');
          const box = landing.getBoundingClientRect();
          const leaves = [...landing.querySelectorAll('*')]
            .filter(node => !node.childElementCount && node.checkVisibility())
            .map(node => node.getBoundingClientRect())
            .filter(r => r.width > 1 && r.height > 1)
            .sort((a, b) => a.top - b.top);
          let worst = 0;
          // Sayfa eninin dörtte biri kadar şeritler: sütunlar arasındaki dar aralık boşluk sayılmaz.
          for (const share of [0, 0.25, 0.5, 0.75]) {
            const from = box.left + box.width * share;
            const to = from + box.width / 4;
            let end = box.top;
            for (const r of leaves.filter(leaf => leaf.left < to && leaf.right > from)) {
              worst = Math.max(worst, r.top - end);
              end = Math.max(end, r.bottom);
            }
          }
          return Math.round(worst);
        })()`);
        if (gap > 260) gaps.push(`${width}px/${tab}: ${gap}px`);
      }
    }
    assert.equal(gaps.join(', '), '');
  });
  await check('Sahne kartlarının yazısı karttan taşmaz', async () => {
    const bad = [];
    await cdp.eval(`document.getElementById('tab-sample').click()`);
    for (const width of [360, 480, 761, 844, 900, 960, 1000, 1060, 1280]) {
      await setWidth(width, 900);
      await pause(60);
      const count = await cdp.eval(`[...document.querySelectorAll('#sample-scene-grid > *, #scene-pack-grid > *')].filter(card => {
        const edge = card.getBoundingClientRect().right;
        return [...card.querySelectorAll('*')].some(node => node.getBoundingClientRect().right > edge + 1);
      }).length`);
      if (count) bad.push(`${width}px: ${count} kart`);
    }
    assert.equal(bad.join(', '), '');
  });
  await setWidth(1280);
  await check('Örnek sahne seçilince klavye odağı seçilen kartta kalır', async () => {
    await cdp.eval(`document.querySelectorAll('#sample-scene-grid > *')[1].focus()`);
    await pressKey('Enter');
    assert.equal(await cdp.eval(`[...document.querySelectorAll('#sample-scene-grid > *')].indexOf(document.activeElement)`), 1);
  });

  await openSampleScene();
  await check('Tam ekran özelliği olmayan telefonda (iPhone) kelime kutusu ve paneller videonun üstünde açılır', async () => {
    await setWidth(390, 780);
    await cdp.eval('delete Element.prototype.requestFullscreen; delete Element.prototype.webkitRequestFullscreen');
    await attachVideo();
    await clickOn('#media-fullscreen-corner');
    await waitFor(`document.getElementById('media-stage').classList.contains('is-pseudo-fullscreen')`, 'tam ekran video');
    await clickOn('#media-caption-en .subtitle-word');
    await clickOn('#popover-listen');
    await clickOn('#popover-close');
    await cdp.eval('openShortcutsModal()');
    await clickOn('#close-shortcuts-modal');
  });
  await setWidth(1280);

  await check('Koyu temada sayfa, betiklerin inmesi sürerken de koyudur', async () => {
    await freshVisit();
    await cdp.send('Network.enable');
    await cdp.send('Network.setBypassServiceWorker', { bypass: true });
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
    let deliver;
    try {
      const looks = {};
      for (const theme of ['dark', 'system', 'light']) {
        await cdp.eval(`localStorage.setItem('altsatir-reading-v1', JSON.stringify({ theme: '${theme}' }))`);
        const requested = new Promise(resolve => {
          overrides.set('/app.js', source => new Promise(done => { deliver = () => done(source); resolve(); }));
        });
        await cdp.waitForLoad(async () => {
          await cdp.send('Page.navigate', { url: `${origin}/` });
          await requested;
          await waitFor(`document.readyState === 'interactive'`, 'sayfanın okunması');
          looks[theme] = await cdp.eval(`getComputedStyle(document.body).backgroundColor + ' ' + document.querySelector('meta[name="theme-color"]').content`);
          deliver();
        });
      }
      const dark = 'rgb(11, 26, 20) #0b1a14';
      assert.deepEqual(looks, { dark, system: dark, light: 'rgb(242, 246, 241) #f2f6f1' });
    } finally {
      deliver?.();
      overrides.delete('/app.js');
      await cdp.send('Emulation.setEmulatedMedia', { features: [] });
      await cdp.send('Network.setBypassServiceWorker', { bypass: false });
    }
  });

  const historySteps = () => cdp.send('Page.getNavigationHistory');
  const pressBack = async (direction = -1) => {
    const { currentIndex, entries } = await historySteps();
    await cdp.send('Page.navigateToHistoryEntry', { entryId: entries[currentIndex + direction].id });
    await pause(250);
  };
  /** Bulunulan adres ve ekranda açık duran pencereler. */
  const openWindows = () => cdp.eval(`[location.pathname + location.hash, ...['shortcuts-modal', 'vocabulary-panel', 'word-popover', 'study-menu'].filter(id => {
    const node = document.getElementById(id);
    return node && (node.tagName === 'DETAILS' ? node.open : !node.classList.contains('hidden'));
  }), document.querySelector('.is-pseudo-fullscreen') ? 'video' : ''].filter(Boolean).join(' ')`);
  /** Siteye başka bir sayfadan gelir; geri tuşunun siteden çıkıp çıkmadığı böyle anlaşılır. */
  const arriveFromAnotherPage = async () => {
    await freshVisit();
    await cdp.waitForLoad(() => cdp.send('Page.navigate', { url: `${origin}/404.html` }));
    await cdp.waitForLoad(() => cdp.send('Page.navigate', { url: `${origin}/` }));
  };
  const openSceneHere = async () => {
    await cdp.eval(`document.getElementById('quick-sample').click()`);
    await waitFor(`document.querySelector('#transcript .is-current .subtitle-word')?.checkVisibility()`, 'örnek sahne');
  };

  await check('Geri tuşu açık pencereyi kapatır, siteden çıkmaz', async () => {
    await arriveFromAnotherPage();
    await clickOn('#topbar-vocab-button');
    assert.equal(await openWindows(), '/ vocabulary-panel');
    await pressBack();
    assert.equal(await openWindows(), '/', 'kelime paneli');

    await setWidth(390, 640);
    await openSceneHere();
    await openToolsMenu();
    await pressBack();
    assert.equal(await openWindows(), '/', 'Araçlar menüsü');
    await clickOn('#transcript .is-current .subtitle-word');
    await cdp.eval('openShortcutsModal()');
    assert.equal(await openWindows(), '/ shortcuts-modal word-popover');
    await pressBack();
    assert.equal(await openWindows(), '/ word-popover', 'üst üste iki pencere birer birer kapanır');
    await pressBack();
    assert.equal(await openWindows(), '/', 'kelime kartı');
    await pressBack();
    assert.equal(await openWindows(), '/404.html');
  });
  await setWidth(1280);

  await check('Pencere geri tuşu dışında bir yolla kapanınca geri tuşu yine tek basışta önceki sayfaya döner', async () => {
    await arriveFromAnotherPage();
    await clickOn('#topbar-vocab-button');
    await clickOn('#close-vocab-drawer');
    await pressBack();
    assert.equal(await openWindows(), '/404.html');

    // Pencereler arasında geçmek, ileri tuşu, sayfayı yenilemek ve sayfa içi bağlantı da fazladan adım bırakmaz.
    await arriveFromAnotherPage();
    await openSceneHere();
    await clickOn('#transcript .is-current .subtitle-word');
    await clickOn('#quick-review');
    assert.equal(await openWindows(), '/ vocabulary-panel');
    await pressKey('Escape');
    await pause(150);
    await pressBack(1);
    assert.equal(await openWindows(), '/', 'ileri tuşu kapanmış pencerenin adımında durmaz');
    await clickOn('#quick-review');
    await cdp.waitForLoad(() => cdp.send('Page.reload'));
    await waitFor('history.state === null', 'yenilenen sayfada kapanmış pencerenin adımının geri alınması');
    await cdp.eval(`document.querySelector('.skip-link').click()`);
    await pause(150);
    assert.equal(await openWindows(), '/#main-content');
    await pressBack();
    assert.equal(await openWindows(), '/');
    await pressBack();
    assert.equal(await openWindows(), '/404.html');
  });

  await check('Pencere açıkken kaydırılan sayfa, pencere kapanınca yerinde kalır', async () => {
    await setWidth(390, 640);
    await openSampleScene();
    for (const close of [() => pressKey('Escape'), pressBack]) {
      await cdp.eval('scrollTo(0, 0)');
      await clickOn('#transcript .is-current .subtitle-word');
      const place = await cdp.eval('scrollTo(0, 260), scrollY');
      assert.ok(place > 100, 'sayfa kaydırılabilmeli');
      await close();
      await pause(250);
      assert.deepEqual([await openWindows(), await cdp.eval('scrollY')], ['/', place]);
    }
  });
  await setWidth(1280);

  await check('YouTube videosu değişince geçmişe adım eklenmez, geri tuşu eski videoya uğramaz', async () => {
    await openSampleScene();
    const videos = [];
    // Gerçek YouTube'a gidilmez; çerçevenin istekleri burada yanıtlanır. Boş çerçeveye oynatıcı mesajı gönderilmez.
    await cdp.eval('sendYouTubeListeningHandshake = () => {}');
    cdp.on('Fetch.requestPaused', ({ requestId, request }) => {
      const video = request.url.match(/youtube-nocookie\.com\/embed\/([^?]*)/)?.[1];
      if (!video) return;
      videos.push(video);
      cdp.send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'text/html' }], body: '' }).catch(() => {});
    });
    await cdp.holdRequests('https://www.youtube-nocookie.com/*');
    try {
      await cdp.send('Page.resetNavigationHistory');
      for (const id of ['aaaaaaaaaaa', 'bbbbbbbbbbb', 'ccccccccccc']) {
        await cdp.eval(`attachYouTubeVideo('${id}')`);
        await pause(250);
      }
      await cdp.eval('detachYouTubeVideo()');
      await pause(250);
      assert.deepEqual([videos, (await historySteps()).entries.length], [['aaaaaaaaaaa', 'bbbbbbbbbbb', 'ccccccccccc'], 1]);
    } finally {
      await cdp.holdRequests();
    }
  });

  await check('İki sekmede kaydedilenler birbirini silmez, boşta duran sekme ilerlemeyi geri almaz', async () => {
    await openSampleScene();
    await waitFor(`localStorage.getItem('altsatir-session-v1')`, 'sahnenin kaydedilmesi');
    const other = await openTab(`${origin}/`);
    try {
      await waitFor('state.english?.length', 'sahnenin öbür sekmede de yüklenmesi', 4000, other);
      const save = (tab, term) => tab.eval(`insertVocabularyEntry({ term: '${term}', meaning: 'anlam', sentence: 'The ${term} one.' }).status`);
      const stored = key => cdp.eval(`JSON.parse(localStorage.getItem('${key}'))`);
      // Yazılan, öbür sekmeye birkaç milisaniye sonra ulaşır. İnsan sekme değiştirirken bu süre çoktan geçmiş olur.
      const seesWords = (tab, words) => waitFor(
        `JSON.parse(localStorage.getItem('altsatir-vocabulary-v1')).map(entry => entry.term).sort().join() === '${words}'`,
        `kayıtlı kelimelerin "${words}" olması`, 4000, tab
      );
      await save(cdp, 'first');
      await seesWords(other, 'first');
      await save(other, 'second');
      await seesWords(cdp, 'first,second');

      const before = await stored('altsatir-session-v1');
      await other.eval('startStudy(); selectLine(4, false); saveSession()');
      await cdp.waitForLoad(() => cdp.send('Page.navigate', { url: 'about:blank' }));
      await cdp.waitForLoad(() => cdp.send('Page.navigate', { url: `${origin}/` }));
      const after = await stored('altsatir-session-v1');
      assert.deepEqual([after.fileName, before.current, after.current], [before.fileName, 0, 4]);
    } finally {
      await other.closeTab();
    }
  });

  await check('Tüm veriler silinince açık öbür sekme de unutur, site internetsiz açılmaya devam eder', async () => {
    await freshWorker();
    const other = await openTab(`${origin}/`);
    await other.eval(`document.getElementById('quick-sample').click()`);
    await other.eval('saveSession()');
    await cdp.send('Page.bringToFront');
    await cdp.eval(`document.querySelector('.privacy-note').open = true`);
    await clickOn('#clear-all-data');
    await clickOn('#clear-all-data');
    await waitFor(`document.getElementById('clear-data-status').textContent !== ''`, 'silme sonucu');
    await pause(200);
    await other.closeTab();
    assert.deepEqual(await cdp.eval(`Object.keys(localStorage).filter(key => key !== 'altsatir-stamp-cleared')`), []);
    overrides.set('bağlantı yok', true);
    try {
      await cdp.waitForLoad(() => cdp.send('Page.reload'), 6000);
      assert.equal(await cdp.eval(`typeof startStudy + ' ' + (document.getElementById('study-still') !== null)`), 'function true');
    } finally {
      overrides.delete('bağlantı yok');
    }
  });

  await check('Yeni sürüm devreye girene kadar sayfa ve betikler aynı sürümden açılır', async () => {
    await freshWorker();
    overrides.set('/', source => source.replace('<title>', '<title>Yeni sürüm '));
    overrides.set('/app.js', source => `globalThis.__yeniBetik = true;\n${source}`);
    const opened = [];
    for (const address of ['/', '/', '/?ext=import']) {
      await cdp.waitForLoad(() => cdp.send('Page.navigate', { url: origin + address }));
      await pause(250);
      opened.push(await cdp.eval(`(document.title.startsWith('Yeni sürüm') ? 'yeni' : 'eski') + ' sayfa, ' + (globalThis.__yeniBetik ? 'yeni' : 'eski') + ' betik'`));
    }
    assert.deepEqual(opened, Array(3).fill('eski sayfa, eski betik'));
  });

  await check('Önceki sürümün sayfası yeni betiklerle açılırsa bir kez yenilenip düzelir', async () => {
    // Yenilenen sayfa resimleri inmeden gittiyse "yüklendi" olayı hiç gelmez; bu yüzden sayfa geçişleri sayılır.
    const visits = [];
    cdp.on('Page.frameNavigated', ({ frame }) => { if (!frame.parentId) visits.push(frame.url); });
    const oldPage = source => source.replace('<script src="./theme.js"></script>', '');
    await freshWorker({ '/': oldPage, '/sw.js': () => MIXING_WORKER });

    // Sunucu hâlâ eski sayfayı verse bile sayfa sürekli yenilenmez.
    visits.length = 0;
    await cdp.send('Page.navigate', { url: `${origin}/` });
    for (let i = 0; i < 100 && visits.length < 2; i++) await pause(40);
    await pause(600);
    assert.equal(visits.length, 2, 'eski sayfa en çok bir kez yenilenmeli');

    await freshWorker({ '/': oldPage, '/sw.js': () => MIXING_WORKER });
    await cdp.eval('sessionStorage.clear()');
    overrides.delete('/');
    await cdp.waitForLoad(() => cdp.send('Page.navigate', { url: `${origin}/` }));
    await waitFor(`document.readyState === 'complete' && typeof applyTheme === 'function'`, 'yeni sayfa');
  });

  await check('"Yenile" düğmesi yeni sürümü yükler', async () => {
    await freshWorker();
    overrides.set('/sw.js', source => source.replace(/altsatir-shell-v\d+/, 'altsatir-shell-yeni'));
    await cdp.eval(`globalThis.__eskiSayfa = true; navigator.serviceWorker.getRegistration().then(reg => reg.update()).then(() => true)`);
    await waitFor(`!document.getElementById('sw-update-banner').classList.contains('hidden')`, 'güncelleme bildirimi');
    await clickOn('#sw-reload-button');
    await waitFor(`!globalThis.__eskiSayfa && document.readyState === 'complete'`, 'sayfanın yenilenmesi');
    assert.deepEqual(await cdp.eval('caches.keys()'), ['altsatir-shell-yeni']);
  });

  // Adres gerçek YouTube adresidir ama bütün cevaplar buradan verilir; ağa çıkılmaz.
  let youTubeAnswers = {};
  let youTubeLine = '';
  cdp.on('Fetch.requestPaused', ({ requestId, request }) => {
    if (!request.url.startsWith('https://www.youtube.com/')) return;
    const panel = request.url.includes('/youtubei/v1/get_panel');
    const rows = panel ? youTubeAnswers[JSON.parse(request.postData).context.client.hl] || [] : [];
    cdp.send('Fetch.fulfillRequest', {
      requestId,
      responseCode: 200,
      responseHeaders: [{ name: 'Content-Type', value: panel ? 'application/json' : 'text/html; charset=utf-8' }],
      body: Buffer.from(panel ? JSON.stringify(youTubePanel(rows)) : youTubePage(youTubeLine)).toString('base64')
    });
  });
  const openYouTubePage = async (answers, line = 'A line from the open panel.') => {
    youTubeAnswers = answers;
    youTubeLine = line;
    await cdp.waitForLoad(() => cdp.send('Page.navigate', { url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw' }));
  };
  const runExtension = name => cdp.eval(`${fs.readFileSync(path.join(ROOT_DIR, 'extension', name), 'utf8')}\n;true`);
  const readPage = async () => {
    for (const name of ['capture-core.js', 'page-extractor.js']) await runExtension(name);
    return cdp.eval('__altsatirExtractSubtitles()');
  };
  const texts = cues => (cues || []).map(cue => cue.text);
  const english = [[1.2, 'Can I get a coffee?'], [4, 'Of course you can.']];
  const turkish = [[1.2, 'Bir kahve alabilir miyim?'], [4, 'Tabii alırsın.']];

  await cdp.holdRequests('https://www.youtube.com/*');
  await check('Eklenti YouTube sayfasından iki dilli altyazıyı panel ve altyazı kapalıyken alır', async () => {
    await openYouTubePage({ en: english, tr: turkish });
    const found = await readPage();
    assert.deepEqual([found.ok, found.title, found.youtubeVideoId, texts(found.enCues), texts(found.trCues)], [
      true, 'Kahve molası', 'jNQXAC9IVRw', english.map(row => row[1]), turkish.map(row => row[1])
    ]);
  });
  await check('Eklenti YouTube cevap vermezse ekranda açık olan transkript panelini okur', async () => {
    await openYouTubePage({});
    const found = await readPage();
    assert.deepEqual(found.enCues.map(cue => [cue.start, cue.text]), [[5, 'A line from the open panel.'], [9, 'Old layout: A line from the open panel.']]);
  });
  await check('Eklenti Türkçe altyazıyı İngilizce diye aktarmaz', async () => {
    await openYouTubePage({ en: turkish, tr: turkish });
    const found = await readPage();
    assert.deepEqual([found.ok, found.reason], [false, 'no-english']);

    await openYouTubePage({}, 'Açık olan panelde Türkçe bir satır.');
    assert.equal((await readPage()).ok, false, 'açık paneldeki Türkçe satır İngilizce sayılmamalı');
    await cdp.eval(`document.body.innerHTML = '<span class="ytp-caption-segment">Ekrandaki Türkçe altyazı.</span>'; true`);
    assert.equal((await readPage()).ok, false, 'ekrandaki Türkçe altyazı İngilizce sayılmamalı');
  });
  await check('YouTube oynatıcısındaki "+ AltSatır" düğmesi altyazı kapalıyken de o anki repliği sepete ekler', async () => {
    await openYouTubePage({ en: english, tr: turkish });
    await cdp.eval(`chrome.storage = { local: { basket: [], get: async key => ({ [key]: chrome.storage.local.basket }), set: async data => { [chrome.storage.local.basket] = Object.values(data); } } }; true`);
    for (const name of ['capture-core.js', 'quick-button.js']) await runExtension(name);
    await clickOn('#altsatir-yt-quick-add');
    await waitFor('chrome.storage.local.basket.length', 'sepete eklenen replik', 1500);
    assert.deepEqual(await cdp.eval('chrome.storage.local.basket.map(item => [item.title, item.text, item.trText])'), [['Kahve molası', english[0][1], turkish[0][1]]]);
  });
  await cdp.holdRequests();

  assert.equal(failures.length, 0, `${failures.length} hata geri geldi:\n  - ${failures.join('\n  - ')}`);
}

async function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  const client = new CdpClient(ws);
  for (const domain of ['Page', 'Runtime', 'Log']) await client.send(`${domain}.enable`);
  client.on('Fetch.requestPaused', ({ requestId, request }) => {
    if (!request.url.startsWith(TRANSLATION_SERVICE)) return;
    const translatedText = `Çeviri: ${new URL(request.url).searchParams.get('q')}`;
    client.send('Fetch.fulfillRequest', {
      requestId,
      responseCode: 200,
      responseHeaders: [{ name: 'Content-Type', value: 'application/json' }, { name: 'Access-Control-Allow-Origin', value: '*' }],
      body: Buffer.from(JSON.stringify({ responseStatus: 200, responseData: { translatedText } })).toString('base64')
    }).catch(() => { /* Sayfa yanıtı beklemeden değişti. */ });
  });
  await client.holdRequests();
  return client;
}

async function run() {
  const browserBin = findBrowserBinary();
  const { server, origin, overrides } = await startStaticServer();
  const debugPort = await getFreePort();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'altsatir-cdp-'));
  let browserProc = null;
  let cdp = null;

  const runtimeErrors = [];
  const cspViolations = [];
  const consoleErrors = [];
  let allowExpected404Url = '';

  try {
    browserProc = spawn(browserBin, [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-networking',
      '--disable-sync',
      '--mute-audio',
      // Testler YouTube'a ve çeviri servisine hiç bağlanmaz; yanıtlanmayan bir istek kalırsa adresi bulunamaz.
      '--host-resolver-rules=MAP *.youtube-nocookie.com ~NOTFOUND, MAP api.mymemory.translated.net ~NOTFOUND',
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${userDataDir}`,
      'about:blank'
    ], { stdio: 'ignore' });

    const wsUrl = await waitForDebuggerUrl(debugPort);
    cdp = await connect(wsUrl);
    const openTab = async url => {
      const target = await (await fetch(`http://127.0.0.1:${debugPort}/json/new?about:blank`, { method: 'PUT' })).json();
      const tab = await connect(target.webSocketDebuggerUrl);
      await tab.waitForLoad(() => tab.send('Page.navigate', { url }));
      tab.closeTab = async () => {
        await tab.send('Page.close').catch(() => {});
        tab.close();
      };
      return tab;
    };

    cdp.on('Runtime.exceptionThrown', params => {
      runtimeErrors.push(params.exceptionDetails?.exception?.description || params.exceptionDetails?.text || 'Uncaught exception');
    });
    cdp.on('Runtime.consoleAPICalled', params => {
      if (params.type === 'error') {
        const text = (params.args || []).map(a => a.value ?? a.description ?? '').join(' ');
        if (/content security policy|refused to/i.test(text)) cspViolations.push(text);
        else consoleErrors.push(text);
      }
    });
    cdp.on('Log.entryAdded', params => {
      const entry = params.entry || {};
      const msg = `${entry.source || ''}: ${entry.text || ''} (${entry.url || ''})`;
      if (entry.source === 'security' || /content security policy|refused to/i.test(entry.text || '')) {
        cspViolations.push(msg);
      } else if (entry.level === 'error') {
        if (allowExpected404Url && entry.url === allowExpected404Url && /404/.test(entry.text || '')) return;
        consoleErrors.push(msg);
      }
    });

    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false
    });

    // 1) Nested 404 page loads root-relative CSS and links back to /
    const nested404Url = `${origin}/bolum/deneme`;
    allowExpected404Url = nested404Url;
    await cdp.waitForLoad(() => cdp.send('Page.navigate', { url: nested404Url }));
    const notFoundCheck = await cdp.eval(`(() => {
      const title = document.getElementById('not-found-title')?.textContent?.trim() || '';
      const card = document.querySelector('.not-found-card');
      const border = card ? getComputedStyle(card).borderTopWidth : '';
      const homeHref = document.querySelector('a.primary-button')?.getAttribute('href') || '';
      return { title, border, homeHref };
    })()`);
    assert.equal(notFoundCheck.title, 'Bu sahne bulunamadı.');
    assert.equal(notFoundCheck.border, '3px', '404.html /styles.css alt dizinde de yüklenmeli');
    assert.equal(notFoundCheck.homeHref, '/');
    await cdp.eval(`localStorage.setItem('altsatir-reading-v1', JSON.stringify({ theme: 'dark' }))`);
    await cdp.waitForLoad(() => cdp.send('Page.reload'));
    assert.equal(await cdp.eval('document.documentElement.dataset.theme'), 'dark', '404 sayfası seçili temayla açılmalı');
    await cdp.eval(`localStorage.removeItem('altsatir-reading-v1')`);
    allowExpected404Url = '';

    // 2) Landing page under vercel.json CSP headers
    await cdp.waitForLoad(() => cdp.send('Page.navigate', { url: `${origin}/` }));
    await cdp.eval(`(() => {
      globalThis.__cspEvents = [];
      document.addEventListener('securitypolicyviolation', e => {
        globalThis.__cspEvents.push(e.violatedDirective + ' -> ' + e.blockedURI);
      });
    })()`);

    const landingState = await cdp.eval(`(async () => {
      const swReg = 'serviceWorker' in navigator
        ? await Promise.race([
            navigator.serviceWorker.ready.then(r => Boolean(r?.active || r?.installing || r?.waiting)),
            new Promise(r => setTimeout(() => r(false), 10000))
          ])
        : true;
      const manifestResp = await fetch('./manifest.webmanifest');
      const manifest = await manifestResp.json();
      const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;
      const ld = JSON.parse(document.querySelector('script[type="application/ld+json"]')?.textContent || '{}');
      document.getElementById('tab-sample')?.click();
      const packCards = document.querySelectorAll('#scene-pack-grid .pack-card').length;
      document.getElementById('tab-upload')?.click();
      const slot2 = document.getElementById('landing-tr-details');
      const slot3 = document.getElementById('landing-media-details');
      if (slot2 && slot3) {
        slot2.open = true;
        slot3.open = true;
      }
      const drop2Rect = document.getElementById('turkish-drop')?.getBoundingClientRect();
      const drop3Rect = document.getElementById('media-drop')?.getBoundingClientRect();
      const optionalSlotsAligned = Boolean(drop2Rect && drop3Rect && Math.abs(drop2Rect.top - drop3Rect.top) <= 1);
      if (slot2 && slot3) {
        slot2.open = false;
        slot3.open = false;
      }
      return {
        swReg,
        overflow,
        hasFileHandlers: Array.isArray(manifest.file_handlers) && manifest.file_handlers.length > 0,
        hasShareTarget: Boolean(manifest.share_target && manifest.share_target.method === 'POST'),
        ldDesc: ld.description || '',
        packCards,
        hasPackFilter: Boolean(document.getElementById('pack-level-filter')),
        hasOnboardingStrip: Boolean(document.getElementById('onboarding-strip') && !document.getElementById('onboarding-strip').classList.contains('hidden')),
        quickLevelPills: document.querySelectorAll('.quick-level-pills .level-pill').length,
        trSlotCollapsed: !document.getElementById('landing-tr-details')?.open,
        optionalSlotsAligned
      };
    })()`);
    assert.equal(landingState.swReg, true);
    assert.equal(landingState.overflow, false, 'masaüstü açılışta yatay taşma olmamalı');
    assert.equal(landingState.hasFileHandlers, true);
    assert.equal(landingState.hasShareTarget, true);
    assert.match(landingState.ldDesc, /\d+\.\d{3}\+ kelimelik/);
    assert.equal(landingState.packCards, 10, 'Örnek sekmesinde 10 uzun sahne paketi kartı görünmeli');
    assert.equal(landingState.hasPackFilter, true, 'paket seviye filtresi bulunmalı');
    assert.equal(landingState.hasOnboardingStrip, true, 'ilk açılışta 3 adımlı rehber şeridi görünmeli');
    assert.equal(landingState.quickLevelPills, 3, '3 hızlı seviye başlangıç hapı olmalı');
    assert.equal(landingState.trSlotCollapsed, true, 'isteğe bağlı TR slotu başlangıçta kapalı olmalı');
    assert.equal(landingState.optionalSlotsAligned, true, 'isteğe bağlı slot 2 ve 3 iç kutuları aynı dikey hizada olmalı');

    // 3) Start sample scene, test offline dictionary popover + save, insights drawer, and all 6 vocab tabs + Dizme solve
    const studyResult = await cdp.eval(`(async () => {
      document.getElementById('quick-sample').click();
      await new Promise(r => setTimeout(r, 80));
      const studyVisible = !document.getElementById('study').classList.contains('hidden');
      const words = [...document.querySelectorAll('#transcript .transcript-entry.is-current .subtitle-word')];
      const targetWord = words.find(w => w.classList.contains('idiom-candidate')) || words.find(w => (w.textContent || '').length >= 4) || words[0];
      targetWord?.click();
      await new Promise(r => setTimeout(r, 80));
      const popoverVisible = !document.getElementById('word-popover').classList.contains('hidden');
      const saveBtn = document.getElementById('popover-save');
      saveBtn?.click();
      await new Promise(r => setTimeout(r, 50));
      const savedCount = Number(document.getElementById('topbar-vocab-count')?.textContent || '0');

      document.getElementById('open-insights').click();
      await new Promise(r => setTimeout(r, 50));
      const insightsVisible = !document.getElementById('insights-drawer').classList.contains('hidden');
      const hasPrepBar = Boolean(document.getElementById('insights-prep-bar') && document.getElementById('start-episode-prep'));
      document.getElementById('close-insights-drawer').click();

      const quickBlindBtn = document.getElementById('quick-blind');
      quickBlindBtn?.click();
      const blindPressedOn = quickBlindBtn?.getAttribute('aria-pressed') === 'true';
      quickBlindBtn?.click();
      const blindPressedOff = quickBlindBtn?.getAttribute('aria-pressed') === 'false';

      document.getElementById('open-vocab').click();
      await new Promise(r => setTimeout(r, 50));
      const filterOpts = [...document.querySelectorAll('#vocabulary-source-filter option')].map(o => o.textContent || '');
      const noDuplicateSceneFilter = filterOpts.length === 2;

      // Manual vocab entry + Remove + Undo toast layering over open drawer
      const countBeforeManual = Number(document.getElementById('topbar-vocab-count')?.textContent || '0');
      document.getElementById('manual-vocab-term').value = 'tenacious';
      document.getElementById('manual-vocab-meaning').value = 'azimli';
      document.getElementById('manual-vocab-sentence').value = 'She is tenacious.';
      document.getElementById('vocab-add-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise(r => setTimeout(r, 40));
      const countAfterManual = Number(document.getElementById('topbar-vocab-count')?.textContent || '0');
      const removeTenaciousBtn = [...document.querySelectorAll('#vocabulary-list button')]
        .find(b => b.getAttribute('aria-label')?.startsWith('tenacious '));
      removeTenaciousBtn?.click();
      await new Promise(r => setTimeout(r, 40));
      const undoBtn = document.getElementById('undo-action');
      const undoVisible = !document.getElementById('undo-banner')?.classList.contains('hidden');
      const undoRect = undoBtn?.getBoundingClientRect();
      const topAtUndo = undoRect && undoRect.width > 0
        ? document.elementFromPoint(undoRect.left + undoRect.width / 2, undoRect.top + undoRect.height / 2)
        : null;
      const undoOnTop = Boolean(topAtUndo && (topAtUndo === undoBtn || undoBtn?.contains(topAtUndo)));
      undoBtn?.click();
      await new Promise(r => setTimeout(r, 40));
      const countAfterUndo = Number(document.getElementById('topbar-vocab-count')?.textContent || '0');

      const tabIds = ['vocab-tab-list', 'vocab-tab-cards', 'vocab-tab-cloze', 'vocab-tab-dictation', 'vocab-tab-quiz', 'vocab-tab-scramble'];
      for (const id of tabIds) {
        document.getElementById(id).click();
        await new Promise(r => setTimeout(r, 25));
      }

      // Solve the active Sentence Scramble ("Dizme") item by clicking its expected tokens in order
      const item = scrambleDeck[scrambleIndex];
      const norm = w => String(w || '').toLowerCase().replace(/[’‘\`]/g, "'");
      for (const expectedWord of item.tokens) {
        const expNorm = norm(expectedWord);
        const bankBtns = [...document.querySelectorAll('#scramble-view .scramble-bank .scramble-chip')];
        const matchBtn = bankBtns.find(btn => {
          const clone = btn.cloneNode(true);
          clone.querySelector('.quiz-key')?.remove();
          return norm(clone.textContent.trim()) === expNorm;
        });
        matchBtn?.click();
      }
      const checkBtn = [...document.querySelectorAll('#scramble-view .primary-button')].find(b => /Kontrol et/.test(b.textContent));
      checkBtn?.click();
      const scrambleFeedback = document.querySelector('#scramble-view .cloze-feedback')?.textContent || '';
      const desktopDrawerOverflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;

      return {
        studyVisible,
        popoverVisible,
        savedCount,
        insightsVisible,
        tabCount: document.querySelectorAll('#vocabulary-panel .drawer-tab').length,
        scrambleFeedback,
        desktopDrawerOverflow,
        hasShareBtn: Boolean(document.getElementById('share-scene-btn')),
        hasExportBtns: Boolean(document.getElementById('export-srt-btn') && document.getElementById('export-vtt-btn')),
        hasConnectedSection: Boolean(document.getElementById('insights-connected-section')),
        hasLearningSummary: !document.getElementById('learning-summary-box')?.classList.contains('hidden'),
        hasDailyGoalSelect: Boolean(document.getElementById('daily-goal-select')),
        hasPrepBar,
        blindToggleOk: Boolean(blindPressedOn && blindPressedOff),
        noDuplicateSceneFilter,
        manualAddOk: countAfterManual === countBeforeManual + 1,
        undoOk: Boolean(undoVisible && undoOnTop && countAfterUndo === countAfterManual)
      };
    })()`);

    assert.equal(studyResult.studyVisible, true);
    assert.equal(studyResult.popoverVisible, true);
    assert.ok(studyResult.savedCount >= 1, 'kelime kaydedilmeli');
    assert.equal(studyResult.insightsVisible, true);
    assert.equal(studyResult.tabCount, 6);
    assert.match(studyResult.scrambleFeedback, /Doğru dizilim/);
    assert.equal(studyResult.desktopDrawerOverflow, false);
    assert.equal(studyResult.hasShareBtn, true, 'çalışma menüsünde sahneyi paylaş düğmesi olmalı');
    assert.equal(studyResult.hasExportBtns, true, 'çalışma menüsünde SRT ve VTT indirme düğmeleri olmalı');
    assert.equal(studyResult.noDuplicateSceneFilter, true, 'bölüm filtresinde aktif sahne yinelenmemeli');
    assert.equal(studyResult.manualAddOk, true, 'manuel kelime ekleme çalışmalı');
    assert.equal(studyResult.undoOk, true, 'Geri al bildirimi açık çekmecenin üstünde görünmeli ve kaydı geri getirmeli');
    assert.equal(studyResult.hasConnectedSection, true, 'bölüm özetinde hızlı konuşma bölümü olmalı');
    assert.equal(studyResult.hasLearningSummary, true, 'kelime kaydedilince haftalık öğrenme özeti görünmeli');
    assert.equal(studyResult.hasDailyGoalSelect, true, 'günlük hedef seçici bulunmalı');
    assert.equal(studyResult.hasPrepBar, true, 'bölüm özetinde 3 dakikalık ön-hazırlık çubuğu olmalı');
    assert.equal(studyResult.blindToggleOk, true, 'Önce dinle hızlı düğmesi açılıp kapanmalı');

    // 4) Mobile 360x640 overflow check on 6-tab drawer and study view
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 360,
      height: 640,
      deviceScaleFactor: 2,
      mobile: true
    });
    await new Promise(r => setTimeout(r, 80));
      const mobileOverflow = await cdp.eval(`(() => {
        const drawerEl = document.getElementById('vocabulary-panel');
        const drawerOverflow = drawerEl.scrollWidth > drawerEl.clientWidth + 1;
        const tabsGridCols = getComputedStyle(drawerEl.querySelector('.drawer-tabs')).gridTemplateColumns.split(' ').length;

        // Check 4-button SRS 2x2 grid on mobile Kartlar tab
        document.getElementById('vocab-tab-cards').click();
        const flipBtn = [...document.querySelectorAll('#flashcard-view .primary-button')].find(b => /Anlamını göster/.test(b.textContent));
        flipBtn?.click();
        const srsWrap = document.querySelector('#flashcard-view .srs-buttons');
        const srsCols = srsWrap ? getComputedStyle(srsWrap).gridTemplateColumns.split(' ').length : 0;
        const srsBtns = [...document.querySelectorAll('#flashcard-view .srs-btn')];
        const srsHeights = srsBtns.map(b => Math.round(b.getBoundingClientRect().height));
        const srsEqualHeight = srsBtns.length === 4 && Math.max(...srsHeights) - Math.min(...srsHeights) <= 1 && Math.max(...srsHeights) <= 46;

        document.getElementById('close-vocab-drawer').click();
        const word = document.querySelector('#transcript .transcript-entry.is-current .subtitle-word');
        word?.click();
        const popStyle = getComputedStyle(document.getElementById('word-popover'));
        const bottomSheetDocked = popStyle.position === 'fixed' && parseFloat(popStyle.bottom) >= 50;
        document.getElementById('popover-close')?.click();

        // Check mobile Araçlar dropdown stays strictly inside 360px viewport
        const studyMenu = document.getElementById('study-menu');
        studyMenu.open = true;
        const menuRect = studyMenu.querySelector('.study-header-actions')?.getBoundingClientRect();
        const menuInBounds = Boolean(menuRect && menuRect.left >= -0.5 && menuRect.right <= 360.5);
        studyMenu.open = false;

        // Check mobile bottom dock buttons stay single-line and equal height
        const dockIds = ['dock-prev', 'dock-speak', 'dock-slow', 'next-button'];
        const dockHeights = dockIds.map(id => Math.round(document.getElementById(id)?.getBoundingClientRect().height || 0));
        const dockSingleLineAligned = dockHeights.every(h => h >= 40 && h <= 46) && (Math.max(...dockHeights) - Math.min(...dockHeights) <= 1);

        const studyOverflow = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
        return { drawerOverflow, tabsGridCols, srsCols, srsEqualHeight, menuInBounds, dockSingleLineAligned, studyOverflow, bottomSheetDocked };
      })()`);
      assert.equal(mobileOverflow.drawerOverflow, false, '360px mobilde 6 sekmeli çekmece taşmamalı');
      assert.equal(mobileOverflow.tabsGridCols, 3, '360px mobilde 6 sekme 3x2 ızgarada dizilmeli');
      assert.equal(mobileOverflow.srsCols, 2, '360px mobilde 4 SRS düğmesi 2x2 ızgarada dizilmeli');
      assert.equal(mobileOverflow.srsEqualHeight, true, '360px mobilde 4 SRS düğmesi eşit yükseklikte tek satır olmalı');
      assert.equal(mobileOverflow.menuInBounds, true, '360px mobilde Araçlar menüsü ekran dışına taşmamalı');
      assert.equal(mobileOverflow.dockSingleLineAligned, true, '360px mobilde alt gezinme çubuğu düğmeleri tek satır ve eşit hizada olmalı');
      assert.equal(mobileOverflow.bottomSheetDocked, true, '360px mobilde kelime kartı alt çekmece olarak yerleşmeli');
      assert.equal(mobileOverflow.studyOverflow, false, '360px mobilde çalışma ekranı taşmamalı');

      // 5) Reload persistence check (localStorage + IndexedDB + Daily Review card)
      await cdp.waitForLoad(() => cdp.send('Page.reload', { ignoreCache: false }));
      await new Promise(r => setTimeout(r, 150));
      const reloadCheck = await cdp.eval(`(() => {
        document.getElementById('tab-sample')?.click();
        const packFilterCols = getComputedStyle(document.getElementById('pack-level-filter')).gridTemplateColumns.split(' ').length;
        document.getElementById('tab-upload')?.click();
        return {
          vocabCount: Number(document.getElementById('topbar-vocab-count')?.textContent || '0'),
          resumeVisible: !document.getElementById('resume-card').classList.contains('hidden'),
          dailyCardVisible: !document.getElementById('daily-review-card').classList.contains('hidden'),
          menuSections: document.querySelectorAll('#study-menu .menu-section').length,
          packFilterCols,
          domCspEvents: globalThis.__cspEvents || []
        };
      })()`);
      assert.ok(reloadCheck.vocabCount >= 1, 'yenileme sonrası kayıtlı kelime korunmalı');
      assert.equal(reloadCheck.resumeVisible, true, 'yenileme sonrası kaldığın çalışma kartı görünmeli');
      assert.equal(reloadCheck.dailyCardVisible, true, 'kayıtlı kelime varken günlük tekrar kartı görünmeli');
      assert.equal(reloadCheck.menuSections, 3, 'Araçlar menüsü 3 kategoride gruplanmalı');
      assert.equal(reloadCheck.packFilterCols, 2, '360px mobilde paket seviye filtreleri 2x2 ızgara olmalı');
      assert.deepEqual(reloadCheck.domCspEvents, []);

    // 6) Yaşanmış hataların kontrolü
    await checkRegressions({ cdp, origin, overrides, openTab });

    assert.deepEqual(cspViolations, [], `CSP ihlali olmamalı: ${cspViolations.join('; ')}`);
    assert.deepEqual(runtimeErrors, [], `Çalışma zamanı hatası olmamalı: ${runtimeErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `Konsol hatası olmamalı: ${consoleErrors.join('; ')}`);

    console.log(`✔ Browser + CSP smoke test passed (${path.basename(browserBin)} @ 1280x800 & 360x640, 0 CSP/runtime errors)`);
  } finally {
    if (cdp) cdp.close();
    if (browserProc && !browserProc.killed) {
      try { browserProc.kill(); } catch { /* ignore */ }
    }
    await new Promise(resolve => server.close(() => resolve()));
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

run().catch(err => {
  console.error('✘ Browser + CSP smoke test failed:', err);
  process.exitCode = 1;
});
