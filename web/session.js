const $ = id => document.getElementById(id);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function character(state) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', `character character-${state}`);
  svg.setAttribute('viewBox', '0 0 96 76');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#satir-${state}`);
  svg.append(use);
  return svg;
}

function showUploadCharacter(state) {
  $('upload-character').classList.toggle('hidden', !state);
  if (state) $('upload-character-use').setAttribute('href', `#satir-${state}`);
}

function showLoading(message) {
  $('loading-label').textContent = message;
  $('loading-notice').classList.remove('hidden');
}

function hideLoading() {
  $('loading-notice').classList.add('hidden');
}

function yieldToBrowser() {
  if (globalThis.scheduler?.yield) return globalThis.scheduler.yield();
  return new Promise(resolve => setTimeout(resolve, 0));
}

const state = {
  english: null,
  rawCues: null,
  turkishRaw: null,
  turkishFileName: '',
  turkishOffset: 0,
  turkishMatches: null,
  syntheticTime: false,
  combined: true,
  bookmarks: new Set(),
  onlyBookmarks: false,
  onlyIdioms: false,
  recallMode: false,
  revealedIndices: new Set(),
  autoSpeak: false,
  current: 0,
  visited: new Set(),
  expandedIndex: null,
  selectedWord: null,
  phraseMode: false,
  translations: new Map(),
  inFlight: new Map(),
  errors: new Map()
};

let wordTranslationTimer = null;
let saveTimer = null;
let prefetchTimer = null;
let sessionVersion = 0;
let prefetchBusy = false;
let loadVersion = 0;
let fileName = '';
let vocabulary = [];
let vocabularyStorageProblem = false;
let drawerOpener = null;
let activeOverlay = null;
let readingSettings = {
  theme: 'light',
  fontSize: 17,
  lineHeight: 1.8,
  speechRate: 0.85,
  voiceUri: '',
  recallMode: false,
  autoSpeak: false
};
let pendingTurkishRaw = null;
let pendingTurkishName = '';
let vocabFilter = 'all';
let vocabTab = 'list';
let editingVocabEntry = null;
let flashcardDeck = [];
let flashcardIndex = 0;
let flashcardFlipped = false;
let clozeDeck = [];
let clozeIndex = 0;
let clozeChecked = false;
let episodeAnalysis = null;
let speechVersion = 0;
let isSpeaking = false;
let activeUtterance = null;

const translationCacheKey = 'altsatir-translations-v1';
const translationCache = new Map();

function restoreTranslationCache() {
  try {
    const raw = localStorage.getItem(translationCacheKey);
    if (!raw || raw.length > 1000000) return;
    const entries = JSON.parse(raw);
    if (!Array.isArray(entries)) return;
    for (const entry of entries.slice(-2000)) {
      if (Array.isArray(entry) && typeof entry[0] === 'string' && entry[0].length > 0 && entry[0].length <= 1000 &&
          typeof entry[1]?.text === 'string' && entry[1].text.length > 0 && entry[1].text.length <= 10000) {
        translationCache.set(entry[0], { text: entry[1].text, source: entry[1].source === 'device' ? 'device' : 'online' });
      }
    }
  } catch { /* A malformed cache never blocks studying. */ }
}

function cacheTranslation(text, result) {
  translationCache.delete(text);
  translationCache.set(text, result);
  while (translationCache.size > 2000) translationCache.delete(translationCache.keys().next().value);
}

function persistTranslationCache() {
  let entries = [...translationCache];
  let raw = JSON.stringify(entries);
  while (raw.length > 500000 && entries.length) {
    translationCache.delete(entries.shift()[0]);
    raw = JSON.stringify(entries);
  }
  localStorage.setItem(translationCacheKey, raw);
}

const networkControllers = new Set();
const translationQueue = [];
let activeTranslations = 0;

function invalidateSession() {
  sessionVersion++;
  for (const controller of networkControllers) controller.abort();
  for (const job of translationQueue.splice(0)) job.reject(new Error('Çalışma değişti.'));
}

function drainTranslations() {
  while (activeTranslations < 2 && translationQueue.length) {
    const job = translationQueue.shift();
    if (job.version !== sessionVersion) { job.reject(new Error('Çalışma değişti.')); continue; }
    activeTranslations++;
    let pending;
    try { pending = job.task(); } catch (error) { pending = Promise.reject(error); }
    Promise.resolve(pending).then(job.resolve, job.reject).finally(() => { activeTranslations--; drainTranslations(); });
  }
}

function queueTranslation(task, version) {
  return new Promise((resolve, reject) => {
    if (translationQueue.length >= 20) { reject(new Error('Çeviri istekleri yoğun. Biraz bekleyip yeniden seç.')); return; }
    translationQueue.push({ task, version, resolve, reject });
    drainTranslations();
  });
}

function saveSession() {
  if (!state.english) return;
  try { persistTranslationCache(); }
  catch { $('save-status').textContent = 'Çeviri önbelleği saklanamadı. Çeviriler bu oturumda kullanılabilir.'; }
  try {
    localStorage.setItem(StudyTools.sessionKey, JSON.stringify({
      fileName,
      current: state.current,
      visited: [...state.visited],
      cues: state.english.map(({ start, end, text }) => ({ start, end, text })),
      rawCues: state.rawCues || state.english.map(({ start, end, text }) => ({ start, end, text })),
      turkishRaw: state.turkishRaw || null,
      turkishFileName: state.turkishFileName || '',
      turkishOffset: state.turkishOffset || 0,
      syntheticTime: Boolean(state.syntheticTime),
      combined: state.combined,
      bookmarks: [...state.bookmarks],
      translations: [...state.translations].slice(-300)
    }));
    $('forget-session').classList.remove('hidden');
  } catch {
    $('save-status').textContent = 'Tarayıcı kaydı kullanılamıyor. Bu oturumdaki ilerlemen sayfa kapandığında kaybolabilir.';
  }
}

function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(saveSession, 300); }

function schedulePrefetch() {
  clearTimeout(prefetchTimer);
  prefetchTimer = setTimeout(async () => {
    if (prefetchBusy || !state.english || $('study').classList.contains('hidden')) return;
    prefetchBusy = true;
    const version = sessionVersion;
    const current = state.current;
    const cues = state.english;
    try {
      for (let i = current + 1; i <= Math.min(current + 2, cues.length - 1); i++) {
        if (version !== sessionVersion || current !== state.current) break;
        if (state.turkishMatches?.[i]) continue;
        const text = cues[i].text;
        if (!state.translations.has(text) && !state.errors.has(text)) await ensureTranslation(text).catch(() => {});
      }
    } finally {
      prefetchBusy = false;
      if (version !== sessionVersion || current !== state.current) schedulePrefetch();
    }
  }, 700);
}
