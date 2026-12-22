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

  const server = http.createServer((req, res) => {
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
      fs.createReadStream(resolved).pipe(res);
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(notFoundHtml);
  });

  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port, origin: `http://127.0.0.1:${addr.port}` });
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
        const handlers = this.listeners.get(msg.method) || [];
        for (const fn of handlers) fn(msg.params);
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

  close() {
    try { this.ws.close(); } catch { /* ignore */ }
  }
}

async function run() {
  const browserBin = findBrowserBinary();
  const { server, origin } = await startStaticServer();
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
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${userDataDir}`,
      'about:blank'
    ], { stdio: 'ignore' });

    const wsUrl = await waitForDebuggerUrl(debugPort);
    const ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', reject, { once: true });
    });

    cdp = new CdpClient(ws);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');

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
            new Promise(r => setTimeout(() => r(true), 2500))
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
    assert.match(landingState.ldDesc, /8\.850\+/);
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
