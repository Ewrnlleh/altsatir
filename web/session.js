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

/** Hazır sahneyi İngilizce ya da Türkçe (.tr.srt) dosya adından bulur; kullanıcının kendi dosyasında null döner. */
function builtInScene(name) {
  const scenes = [...(globalThis.SAMPLE_SCENES || []), ...(globalThis.SCENE_PACKS || [])];
  return scenes.find(scene => scene.fileName === name || scene.fileName.replace(/\.srt$/, '.tr.srt') === name) || null;
}

function sceneTitle(name) {
  return builtInScene(name)?.title || name;
}

function showSceneStill(img, name) {
  const scene = builtInScene(name);
  if (scene) img.src = `./stills/${scene.id}.svg`;
  img.classList.toggle('hidden', !scene);
}

function showStudyScene() {
  $('study-filename').textContent = sceneTitle(fileName);
  showSceneStill($('study-still'), fileName);
}

function showUploadCharacter(state) {
  $('upload-character').classList.toggle('hidden', !state);
  $('upload-message').classList.toggle('is-error', state === 'error');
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
  cleanSdh: false,
  bookmarks: new Set(),
  onlyBookmarks: false,
  onlyIdioms: false,
  recallMode: false,
  blindListen: false,
  revealedIndices: new Set(),
  revealedEnIndices: new Set(),
  autoSpeak: false,
  current: 0,
  visited: new Set(),
  expandedIndex: null,
  selectedWord: null,
  phraseMode: false,
  translations: new Map(),
  inFlight: new Map(),
  errors: new Map(),
  mediaUrl: '',
  mediaName: '',
  pausedForWord: false,
  mediaIsAudio: false,
  mediaLoop: false,
  mediaAutoPause: false,
  mediaFollow: true,
  mediaCollapsed: false,
  mediaExpanded: false,
  mediaPseudoFullscreen: false,
  mediaOffset: 0,
  mediaAudioWarning: '',
  embeddedTracks: [],
  selectedEmbeddedEnId: null,
  selectedEmbeddedTrId: null,
  studying: false,
  mediaBoundSceneId: '',
  shadowBarOpen: false,
  shadowRecording: false,
  shadowRecognizing: false,
  shadowAudioUrl: '',
  shadowCueIndex: -1,
  youtubeVideoId: '',
  ytReady: false,
  ytPlaying: false,
  ytCurrentTime: 0
};

let wordTranslationTimer = null;
let saveTimer = null;
let prefetchTimer = null;
let sessionVersion = 0;
let prefetchBusy = false;
let loadVersion = 0;
let fileName = '';
let sceneShelf = [];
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
  blindListen: false,
  autoSpeak: false,
  cleanSdh: false,
  translationEmail: ''
};
let pendingTurkishRaw = null;
let pendingTurkishName = '';
let vocabFilter = 'all';
let vocabSourceFilter = '';
let vocabTab = 'list';
let editingVocabEntry = null;
let flashcardDeck = [];
let flashcardIndex = 0;
let flashcardFlipped = false;
let clozeDeck = [];
let clozeIndex = 0;
let clozeChecked = false;
let dictationDeck = [];
let dictationIndex = 0;
let dictationChecked = false;
let dictationSource = 'scene';
let dictationHintLevel = 0;
let dictationShowTr = false;
let quizDeck = [];
let quizIndex = 0;
let quizScore = 0;
let quizAnswered = false;
let quizSelectedOption = -1;
let episodeAnalysis = null;
let speechVersion = 0;
let isSpeaking = false;
let activeUtterance = null;
let mediaAutoAdvancing = false;
let programmaticMediaSeek = false;
let programmaticSeekTimer = null;
let renderedMediaCaptionKey = '';
let nativeVideoTextTrack = null;
let storageClearVersion = 0;
let vocabMutationVersion = 0;
let settingsMutationVersion = 0;
let knownWordsMutationVersion = 0;
let knownWords = new Set();
let selectedSampleId = 'coffee';
let deferredInstallPrompt = null;
let shadowMediaRecorder = null;
let shadowMediaStream = null;
let shadowAudioPlayer = null;
let shadowRecognizer = null;
let shadowCompareSession = 0;
let ytTickTimer = null;
let ytLastSyncAt = 0;
let ytHandshakeTimer = null;
let loadedYtEmbedId = '';
let scrambleDeck = [];
let scrambleIndex = 0;
let scramblePlaced = [];
let scrambleChecked = false;
let scrambleUsedHint = false;
let scrambleSource = 'scene';

const AltSatirDB = (() => {
  const DB_NAME = 'altsatir-db-v1';
  const STORE_NAME = 'kv';
  let dbPromise = null;

  function isAvailable() {
    return Boolean(globalThis.indexedDB && typeof globalThis.indexedDB.open === 'function');
  }

  function open() {
    if (!isAvailable()) return Promise.resolve(null);
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(resolve => {
      try {
        const req = globalThis.indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => { dbPromise = null; resolve(null); };
        req.onblocked = () => resolve(null);
      } catch {
        dbPromise = null;
        resolve(null);
      }
    });
    return dbPromise;
  }

  async function get(key) {
    const db = await open();
    if (!db) return null;
    return new Promise(resolve => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => resolve(null);
      } catch { resolve(null); }
    });
  }

  async function set(key, value) {
    const db = await open();
    if (!db) return false;
    return new Promise(resolve => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(value, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch { resolve(false); }
    });
  }

  async function del(key) {
    const db = await open();
    if (!db) return false;
    return new Promise(resolve => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch { resolve(false); }
    });
  }

  /** Okuyup değiştirip yazar. Tek işlemde olduğu için arada başka sekmenin yazdığı kaybolmaz. */
  async function update(key, change) {
    const db = await open();
    if (!db) return null;
    return new Promise(resolve => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(key);
        let value = null;
        req.onsuccess = () => {
          value = change(req.result);
          store.put(value, key);
        };
        tx.oncomplete = () => resolve(value);
        tx.onerror = () => resolve(null);
        tx.onabort = () => resolve(null);
      } catch { resolve(null); }
    });
  }

  return { isAvailable, get, set, del, update };
})();

/*
 * Açık sekmeler: her sekme kayıtların tamamını bellekte tutar ve tamamını yazar. Bir kaydı değiştiren sekme damgasını
 * yeniler. Damgası başka sekmede değişmiş bir kaydı yazacak sekme önce orada yazılanı alır; yoksa kendi eski kopyasını
 * üstüne yazar ve öbür sekmede kaydedilen kelime, ilerleme ya da sahne kaybolur.
 * Her damga ayrı anahtardadır. Bir arada dursalardı, aynı anda başka bir kaydı yazan sekme daha görmediği damgayı silerdi.
 */
const tabStampPrefix = 'altsatir-stamp-';
const removedScenesKey = 'altsatir-removed-scenes-v1';
const tabId = Math.random().toString(36).slice(2, 10);
let tabWrites = 0;
// Bu sekmenin son okuduğu ya da yazdığı hâller. Bellektekiyle farkı, bu sekmede yapılan değişikliktir.
const synced = { vocabulary: '[]', knownWords: [], settings: { ...readingSettings } };
const storeKeys = { vocabulary: StudyTools.vocabularyKey, knownWords: StudyTools.knownWordsKey, settings: StudyTools.settingsKey };
let seenStamps = null;
seenStamps = readTabStamps();

/** Bütün damgalar; hiç yoksa (tarayıcıdaki kayıtlar dışarıdan silindiyse de) null. */
function readTabStamps() {
  try {
    const stamps = ['cleared', 'shelf', 'translations', ...Object.keys(storeKeys)]
      .map(store => [store, localStorage.getItem(tabStampPrefix + store)]).filter(([, stamp]) => stamp !== null);
    return stamps.length ? Object.fromEntries(stamps) : null;
  } catch { return seenStamps; }
}

function changedElsewhere(store) {
  return readTabStamps()?.[store] !== seenStamps?.[store];
}

function announceChange(store) {
  const upToDate = !changedElsewhere(store);
  const stamp = `${tabId}${++tabWrites}`;
  try {
    localStorage.setItem(tabStampPrefix + store, stamp);
    if (upToDate) seenStamps = { ...seenStamps, [store]: stamp };
  } catch { /* Yer kalmadıysa öbür sekmeler değişikliği yenilenince görür. */ }
}

/** Yerel kopya; yoksa null (yer kalmadığında kayıt yalnız veritabanında durur). */
function readLocalCopy(key) {
  try { return JSON.parse(localStorage.getItem(key)); }
  catch { return null; }
}

const adoptStored = {
  vocabulary(stored) {
    const theirs = StudyTools.sanitizeVocabulary(stored);
    vocabulary = StudyTools.mergeVocabulary(JSON.parse(synced.vocabulary), vocabulary, theirs);
    synced.vocabulary = JSON.stringify(theirs);
  },
  knownWords(stored) {
    const theirs = StudyTools.sanitizeKnownWords(stored);
    knownWords = new Set(StudyTools.mergeLists(synced.knownWords, [...knownWords], theirs));
    synced.knownWords = theirs;
  },
  settings(stored) {
    // Çalışma kipleri (Kendini dene, Önce dinle…) sekmeye özeldir; buradaki açık sahne kendiliğinden kip değiştirmez.
    const { theme, fontSize, lineHeight, speechRate, voiceUri, translationEmail } = StudyTools.sanitizeSettingsObject(stored);
    readingSettings = { ...readingSettings, theme, fontSize, lineHeight, speechRate, voiceUri, translationEmail };
    synced.settings = { ...readingSettings };
  }
};

/** Yazmadan önce başka sekmenin yazdığını belleğe alır. Kayıt yalnız veritabanındaysa burada okunamaz, false döner. */
function takeStored(store) {
  if (!changedElsewhere(store)) return true;
  const stamps = readTabStamps();
  const stored = stamps ? readLocalCopy(storeKeys[store]) : [];
  if (!stored) return false;
  adoptStored[store](stored);
  seenStamps = { ...seenStamps, [store]: stamps?.[store] };
  return true;
}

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

let translationCacheChanged = false;

function cacheTranslation(text, result) {
  translationCache.delete(text);
  translationCache.set(text, result);
  while (translationCache.size > 2000) translationCache.delete(translationCache.keys().next().value);
  translationCacheChanged = true;
}

/** Başka sekmenin hazırladığı çevirileri belleğe katar. */
function takeStoredTranslations() {
  if (!changedElsewhere('translations')) return;
  const stamp = readTabStamps()?.translations;
  restoreTranslationCache();
  seenStamps = { ...seenStamps, translations: stamp };
}

function persistTranslationCache() {
  if (!translationCacheChanged) return;
  takeStoredTranslations();
  const allEntries = [...translationCache].slice(-2000);
  if (AltSatirDB.isAvailable()) {
    AltSatirDB.set(translationCacheKey, allEntries).catch(() => {});
  }
  let entries = [...allEntries];
  let raw = JSON.stringify(entries);
  while (raw.length > 500000 && entries.length) {
    translationCache.delete(entries.shift()[0]);
    raw = JSON.stringify(entries);
  }
  localStorage.setItem(translationCacheKey, raw);
  translationCacheChanged = false;
  announceChange('translations');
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

function buildCurrentSessionPayload() {
  const cues = state.english.map(({ start, end, text }) => ({ start, end, text }));
  const rawCues = state.rawCues || cues;
  return {
    id: StudyTools.sceneId(fileName, rawCues),
    fileName,
    updatedAt: Date.now(),
    current: state.current,
    currentSource: state.english[state.current]?.sourceIndices?.[0] ?? state.current,
    visited: [...state.visited],
    cues,
    rawCues,
    turkishRaw: state.turkishRaw || null,
    turkishFileName: state.turkishFileName || '',
    turkishOffset: state.turkishOffset || 0,
    mediaOffset: state.mediaOffset || 0,
    youtubeVideoId: state.syntheticTime ? '' : (state.youtubeVideoId || ''),
    syntheticTime: Boolean(state.syntheticTime),
    combined: state.combined,
    bookmarks: [...state.bookmarks],
    translations: [...state.translations].slice(-300)
  };
}

/** Kaldırılan sahneler. Yazılmazsa eski kopyayı belleğinde tutan öbür sekme onları kitaplığa geri koyar. */
function removedScenes() {
  return readLocalCopy(removedScenesKey) || [];
}

/** Kitaplığın saklanan kopyalarını belleğe katar. Yerel kopya, yer kalmadığında eksik olabilir. */
function takeStoredShelf(full = [], removed = removedScenes()) {
  const stamp = readTabStamps()?.shelf;
  let local = [];
  try { local = StudyTools.readShelf(localStorage); } catch { /* Kayıt alanı kapalı olabilir. */ }
  sceneShelf = StudyTools.mergeShelves(sceneShelf, [...local, ...full], removed);
  seenStamps = { ...seenStamps, shelf: stamp };
}

function validScenes(list) {
  return (Array.isArray(list) ? list : []).map(item => StudyTools.validateShelfEntry(item)).filter(Boolean);
}

let shelfMerges = 0;
let forgetCount = 0;

function persistShelf({ removed = [], restored = [] } = {}) {
  const gone = [...removedScenes().filter(id => !removed.includes(id) && !restored.includes(id)), ...removed].slice(-100);
  // Son yazan bu sekme değilse ya da veritabanındaki kopya daha okunmadıysa bellekteki liste eksiktir.
  const complete = !shelfMerges && Boolean(readTabStamps()?.shelf?.startsWith(tabId));
  if (!complete) takeStoredShelf([], gone);
  const fullCopy = sceneShelf.slice(0, StudyTools.maxShelfItems).map((item, idx) => ({
    ...item,
    translations: Array.isArray(item.translations) ? item.translations.slice(idx === 0 ? -200 : -120) : []
  }));
  const hasIdb = AltSatirDB.isAvailable();
  const forgets = forgetCount;
  let written = null;
  if (hasIdb) {
    sceneShelf = fullCopy;
    if (complete) {
      written = fullCopy.length ? AltSatirDB.set(StudyTools.shelfKey, fullCopy) : AltSatirDB.del(StudyTools.shelfKey);
    } else {
      shelfMerges++;
      written = AltSatirDB.update(StudyTools.shelfKey, stored => StudyTools.mergeShelves(fullCopy, validScenes(stored), gone)).then(full => {
        shelfMerges--;
        if (!full || forgets !== forgetCount) return;
        sceneShelf = StudyTools.mergeShelves(sceneShelf, full, removedScenes());
        renderSceneShelf();
      });
    }
  }
  const localCopy = fullCopy.map((item, idx) => ({
    ...item,
    translations: Array.isArray(item.translations) ? item.translations.slice(idx === 0 ? -150 : -80) : []
  }));
  let saved = false;
  while (!saved) {
    try {
      if (!localCopy.length) localStorage.removeItem(StudyTools.shelfKey);
      else localStorage.setItem(StudyTools.shelfKey, JSON.stringify(localCopy));
      if (!hasIdb) sceneShelf = localCopy;
      saved = true;
    } catch {
      if (localCopy.length <= 1) break;
      localCopy.pop();
    }
  }
  try { localStorage.setItem(removedScenesKey, JSON.stringify(gone)); } catch { /* Yer kalmadıysa kaldırılanlar yalnız bu sekmede unutulur. */ }
  announceChange('shelf');
  if (localCopy.length < fullCopy.length) written?.then(() => announceChange('shelf'));
  return saved || hasIdb;
}

function upsertShelfSession(payload) {
  if (!payload?.id) return;
  sceneShelf = [payload, ...sceneShelf.filter(item => item.id !== payload.id)].slice(0, StudyTools.maxShelfItems);
  persistShelf({ restored: [payload.id] });
  if (typeof renderSceneShelf === 'function') renderSceneShelf();
}

/*
 * Bu sekmenin son kaydettiği ya da açtığı çalışma. Burada değişmemiş bir çalışma yeniden yazılmaz: arkada açık kalan
 * eski sekme kapanırken öbür sekmedeki ilerlemeyi geri alırdı.
 */
let savedStudy = null;

/** Kendiliğinden gelen çeviri değişiklik sayılmaz, yoksa arkadaki sekme kendi sahnesini son çalışılan yapar. Çeviriler ayrıca önbellektedir. */
function studyBody(payload) {
  return JSON.stringify({ ...payload, updatedAt: 0, translations: [] });
}

function rememberStudy(updatedAt) {
  const payload = buildCurrentSessionPayload();
  savedStudy = { id: payload.id, body: studyBody(payload), updatedAt, shared: false };
}

function saveSession({ force = false } = {}) {
  forgetIfCleared();
  if (!state.english) return;
  try { persistTranslationCache(); }
  catch {
    if (!AltSatirDB.isAvailable()) $('save-status').textContent = 'Çeviri önbelleği saklanamadı. Çeviriler bu oturumda kullanılabilir.';
  }
  const mine = buildCurrentSessionPayload();
  const body = studyBody(mine);
  const before = savedStudy?.id === mine.id ? savedStudy : null;
  if (!force && before?.body === body) return;

  if (changedElsewhere('shelf')) takeStoredShelf();
  const theirs = before && sceneShelf.find(item => item.id === mine.id);
  const shared = Boolean(theirs) && (before.shared || theirs.updatedAt !== before.updatedAt);
  const payload = shared ? StudyTools.mergeStudies(JSON.parse(before.body), mine, theirs) : mine;
  const hasIdb = AltSatirDB.isAvailable();
  let saved = hasIdb;
  if (hasIdb) {
    AltSatirDB.set(StudyTools.sessionKey, payload).catch(() => {});
    $('forget-session').classList.remove('hidden');
  }
  try {
    localStorage.setItem(StudyTools.sessionKey, JSON.stringify(payload));
    $('forget-session').classList.remove('hidden');
    saved = true;
  } catch {
    if (!hasIdb) $('save-status').textContent = 'Tarayıcı kaydı kullanılamıyor. Bu oturumdaki ilerlemen sayfa kapandığında kaybolabilir.';
  }
  if (saved) savedStudy = { id: mine.id, body, updatedAt: mine.updatedAt, shared };
  upsertShelfSession(payload);
}

async function hydrateFromIndexedDb() {
  if (!AltSatirDB.isAvailable()) return;
  const startLoad = loadVersion;
  const startClear = storageClearVersion;
  const startVocab = vocabMutationVersion;
  const startSettings = settingsMutationVersion;
  const startKnown = knownWordsMutationVersion;
  const [idbTranslations, idbShelf, idbSession, idbVocabulary, idbSettings, idbKnown] = await Promise.all([
    AltSatirDB.get(translationCacheKey),
    AltSatirDB.get(StudyTools.shelfKey),
    AltSatirDB.get(StudyTools.sessionKey),
    AltSatirDB.get(StudyTools.vocabularyKey),
    AltSatirDB.get(StudyTools.settingsKey),
    AltSatirDB.get(StudyTools.knownWordsKey)
  ]);

  if (startLoad === loadVersion && startClear === storageClearVersion) {
    if (Array.isArray(idbTranslations)) {
      for (const entry of idbTranslations.slice(-2000)) {
        if (Array.isArray(entry) && typeof entry[0] === 'string' && entry[0].length > 0 && entry[0].length <= 1000 &&
            typeof entry[1]?.text === 'string' && entry[1].text.length > 0 && entry[1].text.length <= 10000 &&
            !translationCache.has(entry[0])) {
          cacheTranslation(entry[0], { text: entry[1].text, source: entry[1].source === 'device' ? 'device' : 'online' });
        }
      }
    }

    const storedScenes = validScenes(idbShelf);
    if (storedScenes.length) {
      sceneShelf = StudyTools.mergeShelves(sceneShelf, storedScenes, removedScenes());
      renderSceneShelf();
    }

    if (!state.english?.length && idbSession && typeof finishRestoreSession === 'function') {
      const valid = StudyTools.validateShelfEntry(idbSession);
      if (valid && startLoad === loadVersion && startClear === storageClearVersion) {
        finishRestoreSession(valid, null);
      }
    }
  }

  let hadLocalVocab = false;
  try { hadLocalVocab = localStorage.getItem(StudyTools.vocabularyKey) !== null; } catch { /* Ignore */ }
  if (!vocabularyStorageProblem && startVocab === vocabMutationVersion && !hadLocalVocab && Array.isArray(idbVocabulary) && idbVocabulary.length) {
    const clean = StudyTools.sanitizeVocabulary(idbVocabulary);
    if (clean.length) {
      vocabulary = clean;
      synced.vocabulary = JSON.stringify(clean);
      if (typeof renderVocabulary === 'function') renderVocabulary();
      if (state.english && typeof renderWordSelection === 'function') renderWordSelection();
    }
  }

  let hadLocalSettings = false;
  try { hadLocalSettings = localStorage.getItem(StudyTools.settingsKey) !== null; } catch { /* Ignore */ }
  if (startSettings === settingsMutationVersion && !hadLocalSettings && idbSettings && typeof idbSettings === 'object') {
    readingSettings = StudyTools.sanitizeSettingsObject(idbSettings);
    synced.settings = { ...readingSettings };
    if (typeof applyReadingSettings === 'function') applyReadingSettings();
  }

  let hadLocalKnown = false;
  try { hadLocalKnown = localStorage.getItem(StudyTools.knownWordsKey) !== null; } catch { /* Ignore */ }
  if (startKnown === knownWordsMutationVersion && !hadLocalKnown && Array.isArray(idbKnown) && idbKnown.length) {
    const cleanKnown = StudyTools.sanitizeKnownWords(idbKnown);
    if (cleanKnown.length) {
      knownWords = new Set(cleanKnown);
      synced.knownWords = cleanKnown;
      if (activeOverlay === 'insights-drawer' && typeof renderInsightsDrawer === 'function') renderInsightsDrawer();
    }
  }
}

/** Başka sekmede değişen kayıtları bu sekmenin belleğine ve ekranına alır. */
async function refreshFromOtherTabs() {
  forgetIfCleared();
  const stamps = readTabStamps();
  const startClear = storageClearVersion;
  const changed = [];
  for (const store of Object.keys(storeKeys)) {
    if (stamps?.[store] === seenStamps?.[store] || (store === 'vocabulary' && vocabularyStorageProblem)) continue;
    const stored = readLocalCopy(storeKeys[store]) ?? await AltSatirDB.get(storeKeys[store]);
    if (startClear !== storageClearVersion) return;
    if (stored) adoptStored[store](stored);
    seenStamps = { ...seenStamps, [store]: stamps?.[store] };
    changed.push(store);
  }
  if (changed.includes('settings')) {
    applyReadingSettings();
    populateVoices();
  }
  if (changed.includes('vocabulary')) {
    if (editingVocabEntry) updateVocabBadges();
    else renderVocabulary();
    if (state.english) renderWordSelection();
  }
  if (changed.includes('knownWords') && activeOverlay === 'insights-drawer') renderInsightsDrawer();
  takeStoredTranslations();
  if (changedElsewhere('shelf')) {
    const full = validScenes(await AltSatirDB.get(StudyTools.shelfKey));
    if (startClear !== storageClearVersion) return;
    takeStoredShelf(full);
    showLatestStudy();
    renderSceneShelf();
  }
}

/** Giriş sayfasında bekleyen sekme, başka sekmede kalınan yeri gösterir. Açık ya da burada değişmiş çalışmaya dokunmaz. */
function showLatestStudy() {
  if (state.studying || state.mediaUrl || pendingTurkishRaw) return;
  if (state.english && studyBody(buildCurrentSessionPayload()) !== savedStudy?.body) return;
  let saved = null;
  try { saved = StudyTools.readSession(localStorage); } catch { /* Kayıt alanı kapalı olabilir. */ }
  if (saved?.updatedAt > (savedStudy?.updatedAt ?? 0)) finishRestoreSession(saved, null);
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
