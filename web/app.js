const $ = id => document.getElementById(id);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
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

const wordPattern = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g;
const normalizeWord = word => word.toLowerCase().replace(/’/g, "'");
const possessiveForms = new Set(['my', 'your', 'his', 'her', 'its', 'our', 'their']);
const verbForms = globalThis.VERB_FORMS || [];
const spokenForms = globalThis.SPOKEN_FORMS || {};

const idiomsByFirstWord = new Map();
for (const entry of globalThis.SUBTITLE_IDIOMS || []) {
  const [phrase, meaning, category = 'idiom'] = entry;
  const words = [...phrase.matchAll(wordPattern)].map(match => normalizeWord(match[0]));
  if (!words.length) continue;
  const forms = verbForms.find(list => list.includes(words[0])) || [words[0]];
  for (const form of forms) {
    const candidates = idiomsByFirstWord.get(form) || [];
    candidates.push({
      words: [form, ...words.slice(1)],
      canonical: phrase,
      meaning,
      category,
      allowComma: phrase.includes(',')
    });
    candidates.sort((a, b) => b.words.length - a.words.length);
    idiomsByFirstWord.set(form, candidates);
  }
}

function findIdiomMatches(text) {
  const words = [...text.matchAll(wordPattern)];
  const matches = [];
  for (let i = 0; i < words.length;) {
    const candidates = idiomsByFirstWord.get(normalizeWord(words[i][0])) || [];
    const found = candidates.find(candidate => candidate.words.every((word, j) => {
      const current = words[i + j];
      if (!current) return false;
      const token = normalizeWord(current[0]);
      const matched = word === 'your' ? possessiveForms.has(token) : token === word;
      if (!matched) return false;
      if (j === 0) return true;
      const previous = words[i + j - 1];
      const separator = text.slice(previous.index + previous[0].length, current.index);
      return (candidate.allowComma ? /^[\s,-]+$/ : /^[\s-]+$/).test(separator);
    }));
    if (!found) { i++; continue; }
    const last = words[i + found.words.length - 1];
    matches.push({
      startOffset: words[i].index,
      endOffset: last.index,
      end: last.index + last[0].length,
      meaning: found.meaning,
      category: found.category,
      canonical: found.canonical
    });
    i += found.words.length;
  }
  return matches;
}

const fmt = seconds => {
  const n = Math.max(0, Math.floor(seconds));
  const h = Math.floor(n / 3600);
  const m = Math.floor((n % 3600) / 60);
  const s = n % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

function parseTimestamp(value) {
  const match = value.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})$/);
  if (!match) return null;
  if (Number(match[2]) > 59 || Number(match[3]) > 59) return null;
  const seconds = Number(match[1] || 0) * 3600 + Number(match[2]) * 60 + Number(match[3]) + Number(match[4].padEnd(3, '0')) / 1000;
  return Number.isFinite(seconds) && seconds <= StudyTools.limits.maxTime ? seconds : null;
}

function parseSubtitles(content) {
  if (content.length > StudyTools.limits.fileBytes) throw new Error('Altyazı dosyası çok büyük. En fazla 2 MB destekleniyor.');
  const blocks = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim().split(/\n\s*\n/);
  const cues = [];
  for (const block of blocks) {
    const lines = block.split('\n').map(line => line.trim());
    const timingIndex = lines.findIndex(line => line.includes('-->'));
    if (timingIndex < 0) continue;
    const parts = lines[timingIndex].split(/\s*-->\s*/);
    if (parts.length !== 2) continue;
    const start = parseTimestamp(parts[0]);
    const end = parseTimestamp(parts[1].split(/\s+/)[0]);
    if (start === null || end === null || end <= start) continue;
    const rawText = lines.slice(timingIndex + 1).join(' ');
    if (rawText.length > StudyTools.limits.cueText * 4) throw new Error('Altyazı satırının ham metni çok uzun.');
    const text = StudyTools.decodeEntities(rawText
      .replace(/<[^<>]*>/g, '').replace(/\{\\[^{}]*\}/g, '')
    ).replace(/\s+/g, ' ').trim();
    if (text) cues.push({ start, end, text });
    if (text.length > StudyTools.limits.cueText || cues.length > StudyTools.limits.cues) {
      throw new Error('Altyazı sınırı aşıldı: en fazla 6000 satır ve satır başına 1000 karakter.');
    }
  }
  cues.sort((a, b) => a.start - b.start);
  if (cues.length && !StudyTools.validCues(cues)) throw new Error('Altyazı geçersiz veya toplam metin sınırı aşıldı.');
  return cues;
}

function rebuildEnglishCues(combine) {
  state.combined = combine;
  state.english = StudyTools.groupCues(state.rawCues, combine).map(cue => ({
    ...cue,
    idioms: findIdiomMatches(cue.text)
  }));
  syncTurkishMatches();
  episodeAnalysis = StudyTools.analyzeEpisode(state.english, findIdiomMatches);
  updateInsightsBadge();
}

function syncTurkishMatches() {
  if (state.english && state.turkishRaw?.length) {
    state.turkishMatches = StudyTools.matchTurkishCues(state.english, state.turkishRaw, state.turkishOffset);
  } else {
    state.turkishMatches = null;
  }
  updateTrSyncBar();
}

function updateTrSyncBar() {
  const active = Boolean(state.turkishRaw?.length);
  $('tr-sync-bar').classList.toggle('hidden', !active);
  if (active) {
    $('tr-sync-filename').textContent = state.turkishFileName || 'Türkçe altyazı';
    const sign = state.turkishOffset > 0 ? '+' : '';
    $('tr-offset-value').textContent = `${sign}${state.turkishOffset.toFixed(1)} sn`;
  }
}

function updateInsightsBadge() {
  const count = episodeAnalysis?.expressions?.length || 0;
  $('insights-count').textContent = count;
  const wordCount = episodeAnalysis?.wordCount || 0;
  const minCount = episodeAnalysis?.durationSeconds ? Math.max(1, Math.round(episodeAnalysis.durationSeconds / 60)) : 0;
  const parts = [`${state.english?.length || 0} cümle`];
  if (wordCount) parts.push(`${wordCount} kelime`);
  if (minCount && !state.syntheticTime) parts.push(`${minCount} dk`);
  if (state.turkishRaw?.length) parts.push('TR eşleşmeli');
  $('study-meta').textContent = parts.join(' · ');
}

function loadStudyDataset({ name, enCues, trCues = null, trName = '', syntheticTime = false }) {
  state.rawCues = enCues;
  state.turkishRaw = trCues;
  state.turkishFileName = trName;
  state.turkishOffset = 0;
  state.syntheticTime = syntheticTime;
  state.bookmarks.clear();
  state.onlyBookmarks = false;
  state.onlyIdioms = false;
  state.revealedIndices.clear();
  invalidateSession();
  state.inFlight.clear();
  fileName = name;
  document.body.classList.remove('studying');
  $('study-filename').textContent = name;
  state.current = 0;
  state.visited.clear();
  state.expandedIndex = null;
  state.selectedWord = null;
  state.phraseMode = false;
  clearTimeout(wordTranslationTimer);
  state.translations.clear();
  state.errors.clear();

  rebuildEnglishCues(state.combined);

  const saved = (() => { try { return StudyTools.readSession(localStorage); } catch { return null; } })();
  if (saved && JSON.stringify(saved.rawCues || saved.cues) === JSON.stringify(enCues)) {
    adoptSavedStudy(saved);
    restoreTranslations(saved);
  }
  syncStudyOptions();
  $('study').classList.add('hidden');
  $('english-name').textContent = `${name} · ${enCues.length} satır`;
  $('english-drop').classList.add('ready');
  $('upload-message').textContent = 'Hazır! İlk cümlene geçebilirsin.';
  $('start-button').disabled = false;
  $('start-button').textContent = 'Çalışmaya dön →';
  updateResumeCard();
  scheduleSave();
  startStudy();
}

async function handleFile(file) {
  if (!file) return;
  const loading = ++loadVersion;
  if (!/\.(srt|vtt)$/i.test(file.name)) {
    $('upload-message').textContent = 'Lütfen .srt veya .vtt uzantılı bir dosya seç.';
    return;
  }
  try {
    if (file.size > StudyTools.limits.fileBytes) throw new Error('Altyazı dosyası çok büyük. En fazla 2 MB destekleniyor.');
    const cues = parseSubtitles(await file.text());
    if (loading !== loadVersion) return;
    if (!cues.length) throw new Error('Dosyada okunabilir altyazı satırı bulunamadı.');
    loadStudyDataset({
      name: file.name,
      enCues: cues,
      trCues: pendingTurkishRaw,
      trName: pendingTurkishName,
      syntheticTime: false
    });
  } catch (error) {
    if (loading !== loadVersion) return;
    invalidateSession();
    clearTimeout(prefetchTimer);
    state.inFlight.clear();
    state.english = null;
    document.body.classList.remove('studying');
    $('study').classList.add('hidden');
    $('english-drop').classList.remove('ready');
    $('english-name').textContent = 'Dosya seç ya da buraya sürükle';
    $('upload-message').textContent = error.message || 'Dosya okunamadı.';
    $('start-button').disabled = true;
    updateResumeCard();
  }
}

async function handleTurkishFile(file, insideStudy = false) {
  if (!file) return;
  const statusEl = insideStudy ? $('study-tr-status') : $('upload-message');
  if (!/\.(srt|vtt)$/i.test(file.name)) {
    statusEl.textContent = 'Türkçe altyazı için .srt veya .vtt dosyası seç.';
    return;
  }
  try {
    if (file.size > StudyTools.limits.fileBytes) throw new Error('Türkçe altyazı çok büyük (en fazla 2 MB).');
    const cues = parseSubtitles(await file.text());
    if (!cues.length) throw new Error('Türkçe altyazı dosyasında satır bulunamadı.');
    pendingTurkishRaw = cues;
    pendingTurkishName = file.name;
    $('turkish-name').textContent = `${file.name} · ${cues.length} satır`;
    $('turkish-drop').classList.add('ready');
    $('clear-turkish').classList.remove('hidden');

    if (insideStudy && state.english) {
      state.turkishRaw = cues;
      state.turkishFileName = file.name;
      state.turkishOffset = 0;
      syncTurkishMatches();
      updateInsightsBadge();
      renderInlineTranslation(state.current);
      scheduleSave();
      statusEl.textContent = `${file.name} eşleştirildi.`;
    } else {
      statusEl.textContent = 'Türkçe altyazı hazır. İngilizce altyazı yüklediğinde otomatik eşleşir.';
    }
  } catch (error) {
    statusEl.textContent = error.message || 'Türkçe altyazı okunamadı.';
  }
}

function clearPendingTurkish() {
  pendingTurkishRaw = null;
  pendingTurkishName = '';
  $('turkish-file').value = '';
  $('turkish-name').textContent = 'Çevrimdışı çalışmak için eşleştir';
  $('turkish-drop').classList.remove('ready');
  $('clear-turkish').classList.add('hidden');
}

function handlePastedText(rawText, rawTitle = '') {
  const text = (rawText || '').trim();
  if (!text) {
    $('paste-message').textContent = 'Lütfen önce İngilizce altyazı veya metin yapıştır.';
    return;
  }
  try {
    const isSubtitle = text.includes('-->');
    const cues = isSubtitle ? parseSubtitles(text) : StudyTools.parsePlainText(text);
    if (!cues.length) throw new Error('Yapıştırılan metinde okunabilir cümle bulunamadı.');
    const title = rawTitle.trim() || (isSubtitle ? 'Yapıştırılan Altyazı' : 'Yapıştırılan Metin');
    loadStudyDataset({
      name: title,
      enCues: cues,
      trCues: null,
      trName: '',
      syntheticTime: !isSubtitle
    });
  } catch (error) {
    $('paste-message').textContent = error.message || 'Metin okunamadı.';
  }
}

function loadSampleSubtitle(withTurkish = true) {
  const sample = globalThis.SAMPLE_SUBTITLE;
  if (!sample) return;
  loadStudyDataset({
    name: sample.fileName,
    enCues: sample.enCues.map(c => ({ ...c })),
    trCues: withTurkish ? sample.trCues.map(c => ({ ...c })) : null,
    trName: withTurkish ? sample.trFileName : '',
    syntheticTime: false
  });
}

function splitForTranslation(text) {
  const words = text.split(/\s+/);
  const chunks = [];
  let chunk = '';
  const encoder = new TextEncoder();
  for (const word of words) {
    const next = chunk ? `${chunk} ${word}` : word;
    if (encoder.encode(next).length > 450 && chunk) {
      chunks.push(chunk);
      chunk = word;
    } else {
      chunk = next;
    }
    if (encoder.encode(chunk).length > 450) throw new Error('Bu satır çevrimiçi çeviri için çok uzun.');
  }
  if (chunk) chunks.push(chunk);
  return chunks;
}

async function translateOnline(text) {
  const results = [];
  for (const chunk of splitForTranslation(text)) {
    const url = new URL('https://api.mymemory.translated.net/get');
    url.searchParams.set('q', chunk);
    url.searchParams.set('langpair', 'en|tr');
    const controller = new AbortController();
    networkControllers.add(controller);
    const timeout = setTimeout(() => controller.abort(), 12000);
    let data;
    try {
      const response = await fetch(url, { signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
      if (!response.ok) throw new Error(`Çeviri servisi yanıt vermedi (${response.status}).`);
      const body = await readTranslationResponse(response);
      data = JSON.parse(body);
    } finally {
      clearTimeout(timeout);
      networkControllers.delete(controller);
    }
    if (Number(data?.responseStatus) !== 200 || typeof data.responseData?.translatedText !== 'string' || !data.responseData.translatedText.trim() || data.responseData.translatedText.length > 10000) {
      throw new Error('Çeviri servisi şu anda yanıt veremiyor.');
    }
    results.push(StudyTools.decodeEntities(data.responseData.translatedText).trim());
  }
  return results.join(' ');
}

async function readTranslationResponse(response) {
  const limit = 65536;
  if (Number(response.headers?.get('content-length')) > limit) throw new Error('Çeviri yanıtı beklenenden büyük.');
  if (!response.body?.getReader) {
    const text = await response.text();
    if (new TextEncoder().encode(text).length > limit) throw new Error('Çeviri yanıtı beklenenden büyük.');
    return text;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) { await reader.cancel(); throw new Error('Çeviri yanıtı beklenenden büyük.'); }
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } finally { reader.releaseLock(); }
}

async function translateSentence(text) {
  if (typeof globalThis.Translator === 'function') {
    try {
      const availability = await Translator.availability({ sourceLanguage: 'en', targetLanguage: 'tr' });
      if (availability === 'available') {
        const translator = await Translator.create({ sourceLanguage: 'en', targetLanguage: 'tr' });
        return { text: await translator.translate(text), source: 'device' };
      }
    } catch { /* Fall back to online translation. */ }
  }
  return { text: await translateOnline(text), source: 'online' };
}

function ensureTranslation(text) {
  if (state.translations.has(text)) return Promise.resolve(state.translations.get(text));
  if (translationCache.has(text)) {
    const result = translationCache.get(text);
    cacheTranslation(text, result);
    state.translations.set(text, result);
    return Promise.resolve(result);
  }
  if (state.inFlight.has(text)) return state.inFlight.get(text);
  state.errors.delete(text);
  const version = sessionVersion;
  const request = queueTranslation(() => translateSentence(text), version)
    .then(result => { if (version === sessionVersion) { state.translations.set(text, result); cacheTranslation(text, result); scheduleSave(); } return result; })
    .catch(error => { if (version === sessionVersion) state.errors.set(text, error); throw error; })
    .finally(() => {
      if (state.inFlight.get(text) === request) state.inFlight.delete(text);
      if (version === sessionVersion && state.english?.[state.current]?.text === text) renderInlineTranslation(state.current);
    });
  state.inFlight.set(text, request);
  return request;
}

function isBookmarked(cue) { return cue.sourceIndices?.some(index => state.bookmarks.has(index)); }

function hasPattern(cue) {
  if (cue.idioms?.length) return true;
  for (const match of cue.text.matchAll(wordPattern)) {
    if (spokenForms[normalizeWord(match[0])]?.slang) return true;
  }
  return false;
}

function visibleIndices() {
  const query = $('subtitle-search').value.trim().toLocaleLowerCase('en');
  return state.english.map((cue, index) => ({ cue, index }))
    .filter(({ cue }) => {
      if (state.onlyBookmarks && !isBookmarked(cue)) return false;
      if (state.onlyIdioms && !hasPattern(cue)) return false;
      return !query || cue.text.toLocaleLowerCase('en').includes(query);
    })
    .map(({ index }) => index);
}

function updateProgress() {
  $('current-position').textContent = `${state.current + 1} / ${state.english.length}`;
  $('progress-count').textContent = `${state.visited.size} cümle gezildi`;
  $('current-position').setAttribute('aria-label', `Bulunduğun cümle: ${state.current + 1} / ${state.english.length}`);
  $('progress-bar').style.width = `${state.visited.size / state.english.length * 100}%`;
  const progress = $('progress-bar').parentElement;
  progress.setAttribute('role', 'progressbar');
  progress.setAttribute('aria-label', 'Gezilen cümle sayısı');
  progress.setAttribute('aria-valuemin', '0');
  progress.setAttribute('aria-valuemax', String(state.english.length));
  progress.setAttribute('aria-valuenow', String(state.visited.size));
  const visible = visibleIndices();
  $('prev-button').disabled = !visible.some(index => index < state.current);
  $('next-button').disabled = !visible.some(index => index > state.current);
}

function moveLine(direction) {
  const visible = visibleIndices();
  const index = direction > 0 ? visible.find(i => i > state.current) : visible.filter(i => i < state.current).at(-1);
  if (index !== undefined) selectLine(index, true, true);
}

function syncStudyOptions() {
  $('combine-sentences').checked = state.combined;
  $('all-lines').setAttribute('aria-pressed', String(!state.onlyBookmarks && !state.onlyIdioms));
  $('marked-lines').setAttribute('aria-pressed', String(state.onlyBookmarks));
  $('idiom-lines').setAttribute('aria-pressed', String(state.onlyIdioms));
  $('marked-count').textContent = state.english ? state.english.filter(isBookmarked).length : 0;
  $('idiom-count').textContent = state.english ? state.english.filter(hasPattern).length : 0;
  $('recall-toggle').setAttribute('aria-pressed', String(state.recallMode));
  $('autospeak-toggle').setAttribute('aria-pressed', String(state.autoSpeak));
  const activeTools = [state.recallMode && 'Kendini dene', state.autoSpeak && 'Oto-oku'].filter(Boolean);
  $('extra-controls-summary').textContent = activeTools.length ? `Diğer araçlar · ${activeTools.join(', ')} açık` : 'Diğer araçlar';
}

function setFilter(mode) {
  state.onlyBookmarks = mode === 'bookmarks';
  state.onlyIdioms = mode === 'idioms';
  syncStudyOptions();
  renderTranscript();
  const visible = visibleIndices();
  if (visible.length && !visible.includes(state.current)) selectLine(visible[0], false);
  updateProgress();
}

function toggleBookmark(index) {
  const cue = state.english[index];
  if (!cue) return;
  const marked = isBookmarked(cue);
  for (const source of cue.sourceIndices || [index]) {
    if (marked) state.bookmarks.delete(source); else state.bookmarks.add(source);
  }
  syncStudyOptions();
  renderTranscript();
  const visible = visibleIndices();
  if (state.onlyBookmarks && !visible.includes(state.current)) {
    state.selectedWord = null;
    if (visible.length) selectLine(visible.find(i => i >= index) ?? visible.at(-1), false);
  }
  updateProgress();
  scheduleSave();
}

function changeGrouping(enabled) {
  if (!state.english) return;
  const currentSource = state.english[state.current].sourceIndices[0];
  const visitedSources = new Set([...state.visited].flatMap(i => state.english[i]?.sourceIndices || []));
  rebuildEnglishCues(enabled);
  state.current = Math.max(0, state.english.findIndex(cue => cue.sourceIndices.includes(currentSource)));
  state.visited = new Set(state.english.flatMap((cue, index) => cue.sourceIndices.every(i => visitedSources.has(i)) ? [index] : []));
  state.selectedWord = null;
  state.expandedIndex = state.current;
  state.phraseMode = false;
  invalidateSession();
  state.inFlight.clear();
  state.errors.clear();
  clearTimeout(wordTranslationTimer);
  syncStudyOptions();
  renderTranscript();
  const visible = visibleIndices();
  if (visible.length) selectLine(visible.includes(state.current) ? state.current : visible[0], false);
  updateProgress();
  scheduleSave();
}

function updateBrowseStatus() {
  const query = $('subtitle-search').value.trim().toLocaleLowerCase('en');
  $('clear-search').classList.toggle('hidden', !query);
  const matchCount = visibleIndices().length;
  const filterLabel = query
    ? ' sonuç'
    : state.onlyBookmarks
      ? ' işaretli cümle'
      : state.onlyIdioms
        ? ' kalıp içeren cümle'
        : ' cümle';
  $('browse-status').textContent = `${matchCount}${filterLabel}${state.combined ? ' · Bölünmüş cümleler birleştiriliyor' : ''}`;
}

function preserveSentencePosition(index, update) {
  const list = $('transcript');
  const anchor = list.querySelector(`[data-index="${index}"] .transcript-row`);
  const top = anchor?.getBoundingClientRect?.().top;
  try { return update(); }
  finally {
    const next = list.querySelector(`[data-index="${index}"] .transcript-row`);
    if (Number.isFinite(top) && next?.getBoundingClientRect) {
      list.scrollTop += next.getBoundingClientRect().top - top;
    }
  }
}

function renderInlineTranslation(index) {
  return preserveSentencePosition(state.current, () => updateInlineTranslation(index));
}

function updateInlineTranslation(index) {
  if (!state.english?.[index]) return;
  const row = $('transcript').querySelector(`[data-index="${index}"]`);
  if (!row) return;
  const expanded = state.expandedIndex === index;
  const text = state.english[index].text;
  const wrap = row.querySelector('.inline-translation-wrap');
  const answer = row.querySelector('.inline-translation');
  const revealBtn = row.querySelector('.reveal-translation');
  const fallback = row.querySelector('.inline-fallback');
  const patternsBox = row.querySelector('.row-patterns');

  if (wrap) {
    wrap.classList.toggle('hidden', !expanded);
    const masked = expanded && state.recallMode && !state.revealedIndices.has(index);
    wrap.classList.toggle('is-masked', masked);
    if (revealBtn) revealBtn.classList.toggle('hidden', !masked);
  } else {
    answer.classList.toggle('hidden', !expanded);
  }
  fallback.classList.add('hidden');
  if (patternsBox) patternsBox.classList.toggle('hidden', !expanded || !patternsBox.childNodes?.length);

  if (!expanded) return;

  const trSubtitle = state.turkishMatches?.[index];
  if (trSubtitle) {
    const pill = el('span', 'tr-source-pill', 'TR Altyazı');
    answer.replaceChildren(pill, document.createTextNode(trSubtitle));
    return;
  }

  const result = state.translations.get(text);
  if (result) {
    if (result.source === 'device') {
      const pill = el('span', 'tr-source-pill', 'Cihaz içi');
      answer.replaceChildren(pill, document.createTextNode(result.text));
    } else {
      answer.textContent = result.text;
    }
  } else if (state.errors.has(text)) {
    answer.textContent = navigatorIsOffline()
      ? 'İnternet bağlantısı yok. Bağlandıktan sonra tekrar deneyebilirsin.'
      : 'Çeviri hizmetinden yanıt alınamadı. Tekrar deneyebilirsin.';
    answer.append(createTranslationRetry(text, () => renderInlineTranslation(index)));
    fallback.href = `https://translate.google.com/?sl=en&tl=tr&text=${encodeURIComponent(text)}&op=translate`;
    fallback.classList.remove('hidden');
  } else {
    answer.textContent = 'Çevriliyor…';
  }
}

function navigatorIsOffline() { return typeof navigator !== 'undefined' && navigator.onLine === false; }

function createTranslationRetry(text, refresh) {
  const button = el('button', 'translation-retry', 'Tekrar dene');
  button.type = 'button';
  button.addEventListener('click', () => {
    if (!state.english) return;
    state.errors.delete(text);
    const pending = ensureTranslation(text);
    refresh();
    const version = sessionVersion;
    const finish = () => { if (version === sessionVersion) refresh(); };
    pending.then(finish).catch(finish);
  });
  return button;
}

function selectLine(index, scroll = true, fromUserNav = false) {
  if (scroll) return updateSelectedLine(index, true, fromUserNav);
  return preserveSentencePosition(index, () => updateSelectedLine(index, false, fromUserNav));
}

function updateSelectedLine(index, scroll = true, fromUserNav = false) {
  if (!state.english || index < 0 || index >= state.english.length) return;
  stopSpeech();
  const previous = state.current;
  if (previous !== index) {
    clearTimeout(wordTranslationTimer);
    state.selectedWord = null;
    state.phraseMode = false;
    renderWordSelection();
  }
  const previousExpanded = state.expandedIndex;
  state.current = index;
  state.expandedIndex = index;
  state.visited.add(index);

  let row = $('transcript').querySelector(`[data-index="${index}"]`);
  if (!row) {
    if (!visibleIndices().includes(index)) {
      $('subtitle-search').value = '';
      if (state.onlyBookmarks && !isBookmarked(state.english[index])) state.onlyBookmarks = false;
      if (state.onlyIdioms && !hasPattern(state.english[index])) state.onlyIdioms = false;
    }
    syncStudyOptions();
    renderTranscript();
    row = $('transcript').querySelector(`[data-index="${index}"]`);
  } else {
    $('transcript').querySelector(`[data-index="${previous}"] .transcript-row`)?.classList.remove('active');
    $('transcript').querySelector(`[data-index="${previous}"]`)?.classList.remove('is-current');
    if (previousExpanded !== null && previousExpanded !== index) renderInlineTranslation(previousExpanded);
    row.querySelector('.transcript-row').classList.add('active');
    row.classList.add('is-current', 'is-visited');
    row.querySelector('.transcript-mark').textContent = '✓';
    renderInlineTranslation(index);
    updateBrowseStatus();
  }

  updateProgress();
  const version = sessionVersion;
  const text = state.english[index].text;
  if (!state.turkishMatches?.[index]) {
    const refresh = () => { if (version === sessionVersion && state.english?.[index]?.text === text) renderInlineTranslation(index); };
    ensureTranslation(text).then(refresh).catch(refresh);
  }
  scheduleSave();
  schedulePrefetch();

  if (scroll && row?.getBoundingClientRect) {
    const list = $('transcript');
    const sentence = row.querySelector('.transcript-row');
    const sentenceRect = sentence.getBoundingClientRect();
    list.scrollTop += sentenceRect.top - list.getBoundingClientRect().top - list.clientTop - (list.clientHeight - sentenceRect.height) / 2;
  }

  if (fromUserNav && state.autoSpeak) speak();
}

function getLineWords(text) {
  return [...text.matchAll(wordPattern)];
}

function renderWordSelection() {
  return preserveSentencePosition(state.current, updateWordSelection);
}

function updateWordSelection() {
  $('transcript').querySelectorAll('.subtitle-word[aria-pressed="true"]').forEach(button => button.setAttribute('aria-pressed', 'false'));
  $('transcript').querySelectorAll('.phrase-select.is-active').forEach(button => {
    button.classList.remove('is-active');
    button.textContent = '✂ İfade seç';
  });
  if (state.phraseMode) {
    const phraseButton = $('transcript').querySelector(`[data-index="${state.current}"] .phrase-select`);
    if (phraseButton) {
      phraseButton.classList.add('is-active');
      phraseButton.textContent = '✂ Seçimi bitir';
    }
  }

  const popover = $('word-popover');
  const selected = state.selectedWord;
  if (!selected || !state.english?.[selected.index]) {
    popover.classList.add('hidden');
    return;
  }

  const row = $('transcript').querySelector(`[data-index="${selected.index}"]`);
  if (row) {
    row.querySelectorAll('.subtitle-word').forEach(button => {
      const offset = Number(button.dataset.offset);
      if (offset >= selected.startOffset && offset <= selected.endOffset) button.setAttribute('aria-pressed', 'true');
    });
  }

  const cueText = state.english[selected.index].text;
  const normalizedSelected = normalizeWord(selected.text);
  const spoken = !selected.idiom && spokenForms[normalizedSelected];
  const contextual = !selected.idiom && !spoken && StudyTools.contextMeaning(selected.text, cueText);
  const result = state.translations.get(selected.text);

  $('popover-term').textContent = selected.text;
  const badge = $('popover-badge');
  const expandedEl = $('popover-expanded');
  badge.className = 'popover-badge hidden';
  expandedEl.classList.add('hidden');

  let meaning = '';
  if (selected.idiom) {
    const labels = { idiom: 'Deyim adayı', phrasal: 'Fiil kalıbı', expression: 'Konuşma kalıbı' };
    badge.textContent = labels[selected.idiom.category] || 'Kalıp';
    badge.classList.remove('hidden');
    meaning = selected.idiom.meaning;
  } else if (spoken) {
    badge.textContent = spoken.slang ? 'Konuşma dili' : 'Kısaltma';
    badge.classList.add('is-slang');
    badge.classList.remove('hidden');
    expandedEl.textContent = `Açılımı: ${spoken.expanded} · ${spoken.note}`;
    expandedEl.classList.remove('hidden');
    meaning = spoken.meaning;
  } else if (contextual) {
    badge.textContent = 'Bağlam anlamı';
    badge.classList.add('is-context');
    badge.classList.remove('hidden');
    meaning = contextual;
  } else if (result) {
    meaning = result.text;
  }

  const meaningEl = $('popover-meaning');
  const retryEl = $('popover-retry');
  retryEl.replaceChildren();

  if (meaning) {
    meaningEl.textContent = meaning;
  } else if (state.errors.has(selected.text)) {
    meaningEl.textContent = navigatorIsOffline() ? 'İnternet bağlantısı yok.' : 'Çeviri alınamadı.';
    retryEl.append(createTranslationRetry(selected.text, () => { if (state.selectedWord === selected) renderWordSelection(); }));
  } else {
    meaningEl.textContent = 'Çevriliyor…';
  }

  const saveBtn = $('popover-save');
  const exists = vocabulary.some(entry => entry.term.toLowerCase() === selected.text.toLowerCase() && entry.sentence === cueText);
  saveBtn.textContent = exists ? '✓ Kaydedildi' : '+ Kaydet';
  saveBtn.disabled = exists || !meaning;
  saveBtn.dataset.meaning = meaning || '';
  saveBtn.dataset.category = selected.idiom?.category || (spoken ? 'slang' : '');

  const words = getLineWords(cueText);
  const firstIdx = words.findIndex(w => w.index === selected.startOffset);
  const lastIdx = words.findIndex(w => w.index === selected.endOffset);
  $('popover-expand-left').disabled = firstIdx <= 0;
  $('popover-expand-right').disabled = lastIdx < 0 || lastIdx >= words.length - 1;

  popover.classList.remove('hidden');
  positionWordMeaning();
}

function positionWordMeaning() {
  const selected = state.selectedWord;
  const popover = $('word-popover');
  if (!selected || popover.classList.contains('hidden')) return;
  const list = $('transcript');
  const row = list.querySelector(`[data-index="${selected.index}"]`);
  const word = row?.querySelector(`[data-offset="${selected.offset}"]`);
  if (!word?.getBoundingClientRect || !popover.getBoundingClientRect || !list.getBoundingClientRect) return;

  const bounds = list.getBoundingClientRect();
  const anchor = word.getBoundingClientRect();
  if (anchor.bottom < bounds.top || anchor.top > bounds.bottom) {
    popover.style.visibility = 'hidden';
    return;
  }
  popover.style.visibility = 'visible';

  const vw = document.documentElement?.clientWidth || window.innerWidth || 1024;
  const vh = document.documentElement?.clientHeight || window.innerHeight || 768;
  const box = popover.getBoundingClientRect();
  const width = box.width || 320;
  const height = box.height || 180;
  const left = Math.max(10, Math.min(anchor.left, vw - width - 10));
  const preferredTop = anchor.bottom + 8 + height <= vh - 10 ? anchor.bottom + 8 : anchor.top - height - 8;
  const top = Math.max(10, Math.min(preferredTop, vh - height - 10));
  popover.style.left = `${left}px`;
  popover.style.top = `${top}px`;
}

function selectIdiom(index, offset, idiom) {
  selectLine(index, false);
  clearTimeout(wordTranslationTimer);
  state.selectedWord = {
    index,
    offset,
    anchorOffset: idiom.startOffset,
    startOffset: idiom.startOffset,
    endOffset: idiom.endOffset,
    text: state.english[index].text.slice(idiom.startOffset, idiom.end),
    idiom
  };
  renderWordSelection();
}

function selectWord(index, offset, text, translationDelay = 0, extend = false) {
  selectLine(index, false);
  clearTimeout(wordTranslationTimer);
  const anchorOffset = extend && state.selectedWord?.index === index ? state.selectedWord.anchorOffset : offset;
  const startOffset = Math.min(anchorOffset, offset);
  const endOffset = Math.max(anchorOffset, offset);
  const cueText = state.english[index].text;
  const words = getLineWords(cueText);
  const lastWord = words.find(word => word.index === endOffset);
  const selectedText = cueText.slice(startOffset, endOffset + (lastWord?.[0].length || text.length)).replace(/’/g, "'");
  const selected = { index, offset, anchorOffset, startOffset, endOffset, text: selectedText };
  state.selectedWord = selected;

  const normalized = normalizeWord(selectedText);
  const hasOffline = Boolean(spokenForms[normalized] || StudyTools.contextMeaning(selectedText, cueText));
  const refresh = () => { if (state.selectedWord === selected) renderWordSelection(); };
  const translate = () => {
    if (state.selectedWord === selected && !hasOffline) ensureTranslation(selected.text).then(refresh).catch(refresh);
  };
  if (translationDelay) wordTranslationTimer = setTimeout(translate, translationDelay);
  else translate();
  renderWordSelection();
}

function extendWordSelection(direction) {
  const selected = state.selectedWord;
  if (!selected || !state.english?.[selected.index]) return;
  const cueText = state.english[selected.index].text;
  const words = getLineWords(cueText);
  const firstIdx = words.findIndex(w => w.index === selected.startOffset);
  const lastIdx = words.findIndex(w => w.index === selected.endOffset);
  if (firstIdx < 0 || lastIdx < 0) return;

  const newFirst = direction < 0 ? Math.max(0, firstIdx - 1) : firstIdx;
  const newLast = direction > 0 ? Math.min(words.length - 1, lastIdx + 1) : lastIdx;
  if (newFirst === firstIdx && newLast === lastIdx) return;

  const startOffset = words[newFirst].index;
  const endWord = words[newLast];
  const endOffset = endWord.index;
  const nextText = cueText.slice(startOffset, endOffset + endWord[0].length).replace(/’/g, "'");
  const nextSelected = {
    index: selected.index,
    offset: direction < 0 ? startOffset : endOffset,
    anchorOffset: startOffset,
    startOffset,
    endOffset,
    text: nextText
  };
  state.selectedWord = nextSelected;
  const refresh = () => { if (state.selectedWord === nextSelected) renderWordSelection(); };
  ensureTranslation(nextText).then(refresh).catch(refresh);
  renderWordSelection();
}

function appendSelectableWords(line, text, index) {
  let end = 0;
  const idioms = state.english[index].idioms || [];
  for (const match of text.matchAll(wordPattern)) {
    line.append(document.createTextNode(text.slice(end, match.index)));
    const word = document.createElement('button');
    word.type = 'button';
    word.className = 'subtitle-word';
    const idiom = idioms.find(item => match.index >= item.startOffset && match.index <= item.endOffset);
    const spoken = spokenForms[normalizeWord(match[0])];
    if (idiom) word.classList.add('idiom-candidate');
    else if (spoken?.slang) word.classList.add('spoken-slang');

    word.dataset.offset = match.index;
    word.textContent = match[0];
    word.setAttribute('aria-pressed', 'false');
    word.setAttribute('aria-label', idiom
      ? `${text.slice(idiom.startOffset, idiom.end)} deyim adayının Türkçe anlamı`
      : `${match[0]} kelimesinin Türkçe anlamı`);
    word.addEventListener('click', event => {
      event.stopPropagation();
      if (state.phraseMode && state.selectedWord?.index === index) {
        state.phraseMode = false;
        selectWord(index, match.index, match[0], 0, true);
      } else if (idiom && !event.shiftKey && !state.phraseMode) {
        selectIdiom(index, match.index, idiom);
      } else {
        selectWord(index, match.index, match[0], 0, event.shiftKey);
      }
    });
    line.append(word);
    end = match.index + match[0].length;
  }
  line.append(document.createTextNode(text.slice(end)));
}

function buildRowPatterns(cue, index) {
  const box = el('div', 'row-patterns hidden');
  const seen = new Set();
  for (const idiom of cue.idioms || []) {
    const label = cue.text.slice(idiom.startOffset, idiom.end);
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const chip = el('button', 'pattern-chip');
    chip.type = 'button';
    chip.append(el('strong', '', label), document.createTextNode(` — ${idiom.meaning}`));
    chip.addEventListener('click', event => {
      event.stopPropagation();
      selectIdiom(index, idiom.startOffset, idiom);
    });
    box.append(chip);
  }
  for (const match of cue.text.matchAll(wordPattern)) {
    const token = normalizeWord(match[0]);
    const spoken = spokenForms[token];
    if (spoken?.slang && !seen.has(token)) {
      seen.add(token);
      const chip = el('button', 'pattern-chip is-slang');
      chip.type = 'button';
      chip.append(el('strong', '', match[0]), document.createTextNode(` (${spoken.expanded}) — ${spoken.meaning}`));
      chip.addEventListener('click', event => {
        event.stopPropagation();
        selectWord(index, match.index, match[0], 0, false);
      });
      box.append(chip);
    }
  }
  return box;
}

function renderTranscript() {
  const list = $('transcript');
  const indices = visibleIndices();
  const pageSize = 200;
  const start = Math.floor(Math.max(0, indices.indexOf(state.current)) / pageSize) * pageSize;
  const matches = indices.slice(start, start + pageSize).map(index => ({ cue: state.english[index], index }));
  const fragment = document.createDocumentFragment();

  const pageButton = (text, index) => {
    const button = el('button', 'transcript-page', text);
    button.type = 'button';
    button.addEventListener('click', () => selectLine(index, false));
    fragment.append(button);
  };

  if (start > 0) pageButton('↑ Önceki cümleleri göster', indices[start - 1]);

  for (const { cue, index } of matches) {
    const row = document.createElement('div');
    row.className = 'transcript-entry';
    if (index === state.current) row.classList.add('is-current');
    if (state.visited.has(index)) row.classList.add('is-visited');
    row.dataset.index = index;
    row.setAttribute('role', 'listitem');

    const button = el('div', 'transcript-row');
    if (index === state.current) button.classList.add('active');

    const time = el('button', 'transcript-time', state.syntheticTime ? `#${index + 1}` : fmt(cue.start));
    time.type = 'button';
    time.setAttribute('aria-label', `${state.syntheticTime ? `${index + 1}.` : fmt(cue.start)} cümlesine git`);

    const line = el('span', 'transcript-text');
    appendSelectableWords(line, cue.text, index);

    const mark = el('span', 'transcript-mark', state.visited.has(index) ? '✓' : '↗');
    button.append(time, line, mark);
    button.addEventListener('click', () => selectLine(index, false));

    const actions = el('div', 'inline-actions');
    const listen = el('button', '', '▶ Dinle');
    listen.type = 'button';
    listen.setAttribute('aria-label', `${fmt(cue.start)} satırını dinle`);
    listen.addEventListener('click', event => { event.stopPropagation(); speakText(cue.text, listen); });

    const slowListen = el('button', '', '0,7× Yavaş');
    slowListen.type = 'button';
    slowListen.title = 'Yavaş hızda dinle (R)';
    slowListen.addEventListener('click', event => { event.stopPropagation(); speakText(cue.text, slowListen, 0.7); });

    const phrase = el('button', 'phrase-select', '✂ İfade seç');
    phrase.type = 'button';
    phrase.addEventListener('click', event => {
      event.stopPropagation();
      selectLine(index, false);
      state.phraseMode = !state.phraseMode;
      if (state.phraseMode) {
        clearTimeout(wordTranslationTimer);
        state.selectedWord = null;
      }
      renderWordSelection();
    });

    const bookmark = el('button', 'bookmark-button', isBookmarked(cue) ? '★ İşaretli' : '☆ Sonra bak');
    bookmark.type = 'button';
    bookmark.setAttribute('aria-pressed', String(Boolean(isBookmarked(cue))));
    bookmark.addEventListener('click', event => { event.stopPropagation(); toggleBookmark(index); });

    actions.append(listen, slowListen, bookmark, phrase);

    const translationWrap = el('div', 'inline-translation-wrap hidden');
    const answer = el('p', 'inline-translation');
    answer.setAttribute('role', 'status');
    const revealBtn = el('button', 'reveal-translation hidden', '👁 Çeviriyi gör (T)');
    revealBtn.type = 'button';
    revealBtn.addEventListener('click', event => {
      event.stopPropagation();
      state.revealedIndices.add(index);
      renderInlineTranslation(index);
    });
    translationWrap.append(answer, revealBtn);

    const fallback = el('a', 'inline-fallback hidden', 'Google Çeviri’de aç ↗');
    fallback.target = '_blank';
    fallback.rel = 'noopener noreferrer';

    const patternsBox = buildRowPatterns(cue, index);

    row.append(button, actions, translationWrap, fallback, patternsBox);
    fragment.append(row);
  }

  if (start + pageSize < indices.length) pageButton('↓ Sonraki cümleleri göster', indices[start + pageSize]);

  if (!matches.length) {
    const emptyText = state.onlyBookmarks
      ? 'İşaretli cümle yok. İstediğin satırda "Sonra bak" düğmesine basabilirsin.'
      : state.onlyIdioms
        ? 'Bu bölümde veya aramada eşleşen deyim/kalıp içeren satır bulunamadı.'
        : 'Bu aramayla eşleşen altyazı bulunamadı.';
    fragment.append(el('p', 'transcript-empty', emptyText));
  }

  list.replaceChildren(fragment);
  if (state.expandedIndex !== null) renderInlineTranslation(state.expandedIndex);
  renderWordSelection();
  updateBrowseStatus();
}

function parseJumpTime(value) {
  const parts = value.trim().split(':');
  if (parts.length < 2 || parts.length > 3 || !/^\d{1,3}$/.test(parts[0]) || parts.slice(1).some(part => !/^\d{1,2}$/.test(part))) return null;
  const numbers = parts.map(Number);
  if (numbers.at(-1) > 59 || (parts.length === 3 && numbers[1] > 59)) return null;
  return parts.length === 2 ? numbers[0] * 60 + numbers[1] : numbers[0] * 3600 + numbers[1] * 60 + numbers[2];
}

function jumpToTime(seconds) {
  const index = state.english.findIndex(cue => cue.end >= seconds);
  $('subtitle-search').value = '';
  renderTranscript();
  selectLine(index < 0 ? state.english.length - 1 : index);
  $('browse-status').textContent = `${fmt(seconds)} için en yakın satır: ${fmt(state.english[state.current].start)}`;
}

function startStudy() {
  if (!state.english?.length) return;
  state.expandedIndex = null;
  state.selectedWord = null;
  state.phraseMode = false;
  $('study').classList.remove('hidden');
  document.body.classList.add('studying');
  $('subtitle-search').value = '';
  $('jump-time').value = '';
  renderTranscript();
  selectLine(state.current);
  $('study').scrollIntoView?.({ block: 'start' });
}

function speak() {
  const row = $('transcript').querySelector(`[data-index="${state.current}"]`);
  speakText(state.english[state.current].text, row?.querySelector('.inline-actions button:first-child'));
}

function pickBestEnglishVoice() {
  if (!('speechSynthesis' in window)) return null;
  const voices = speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().startsWith('en'));
  if (!voices.length) return null;
  if (readingSettings.voiceUri) {
    const chosen = voices.find(v => v.voiceURI === readingSettings.voiceUri);
    if (chosen) return chosen;
  }
  const score = voice => {
    let s = 0;
    const name = voice.name.toLowerCase();
    if (name.includes('natural') || name.includes('neural') || name.includes('google')) s += 40;
    if (name.includes('samantha') || name.includes('aria') || name.includes('jenny') || name.includes('daniel')) s += 25;
    if (voice.lang.toLowerCase() === 'en-us') s += 10;
    if (voice.localService) s += 5;
    return s;
  };
  return [...voices].sort((a, b) => score(b) - score(a))[0];
}

function populateVoices() {
  if (!('speechSynthesis' in window)) return;
  const select = $('speech-voice');
  const voices = speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().startsWith('en'));
  const current = readingSettings.voiceUri || '';
  const options = [el('option', '', 'Otomatik en iyi ses')];
  options[0].value = '';
  for (const voice of voices) {
    const opt = el('option', '', `${voice.name} (${voice.lang})`);
    opt.value = voice.voiceURI;
    options.push(opt);
  }
  select.replaceChildren(...options);
  select.value = voices.some(v => v.voiceURI === current) ? current : '';
}

function speakText(text, button, customRate) {
  if (!('speechSynthesis' in window)) {
    $('speech-status').textContent = 'Bu tarayıcı seslendirmeyi desteklemiyor.';
    if (button) button.textContent = 'Seslendirme yok';
    return;
  }
  stopSpeech();
  const version = speechVersion;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  const rate = Number($('speech-rate').value);
  utterance.rate = Number.isFinite(customRate) ? customRate : ([0.65, 0.85, 1, 1.15].includes(rate) ? rate : 0.85);
  const voice = pickBestEnglishVoice();
  if (voice) utterance.voice = voice;
  isSpeaking = true;
  $('stop-speech').disabled = false;
  $('speech-status').textContent = 'Seslendiriliyor.';
  const finish = () => {
    if (version !== speechVersion) return;
    isSpeaking = false;
    $('stop-speech').disabled = true;
    $('speech-status').textContent = 'Seslendirme tamamlandı.';
  };
  utterance.onend = finish;
  utterance.onerror = () => {
    if (version !== speechVersion) return;
    isSpeaking = false;
    $('stop-speech').disabled = true;
    $('speech-status').textContent = 'Seslendirme başlatılamadı.';
  };
  speechSynthesis.speak(utterance);
}

function stopSpeech() {
  speechVersion++;
  isSpeaking = false;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  $('stop-speech').disabled = true;
  $('speech-status').textContent = 'Seslendirme durduruldu.';
}

function moveWord(direction, extend = false) {
  const cue = state.english?.[state.current];
  if (!cue) return;
  const words = getLineWords(cue.text);
  if (!words.length) return;
  const selected = state.selectedWord;
  const current = selected?.index === state.current ? words.findIndex(word => word.index === selected.offset) : -1;
  const next = current < 0 ? (direction > 0 ? 0 : words.length - 1) : current + direction;
  if (next < 0 || next >= words.length) return;
  const word = words[next];
  const idiom = !extend && (cue.idioms || []).find(item => word.index >= item.startOffset && word.index <= item.endOffset);
  if (idiom) selectIdiom(state.current, word.index, idiom);
  else selectWord(state.current, word.index, word[0], 180, extend);
  $('transcript').querySelector(`[data-index="${state.current}"] [data-offset="${word.index}"]`)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}

function restoreTranslations(saved) {
  for (const entry of Array.isArray(saved.translations) ? saved.translations.slice(-300) : []) {
    if (Array.isArray(entry) && typeof entry[0] === 'string' && entry[0].length <= 1000 &&
        typeof entry[1]?.text === 'string' && entry[1].text.length <= 10000) {
      const result = { text: entry[1].text, source: entry[1].source === 'device' ? 'device' : 'online' };
      state.translations.set(entry[0], result);
      cacheTranslation(entry[0], result);
    }
  }
}

function adoptSavedStudy(saved) {
  state.rawCues = saved.rawCues || saved.cues;
  state.combined = saved.rawCues ? saved.combined !== false : false;
  state.turkishRaw = Array.isArray(saved.turkishRaw) ? saved.turkishRaw : null;
  state.turkishFileName = typeof saved.turkishFileName === 'string' ? saved.turkishFileName : '';
  state.turkishOffset = Number.isFinite(saved.turkishOffset) ? saved.turkishOffset : 0;
  state.syntheticTime = Boolean(saved.syntheticTime);
  rebuildEnglishCues(state.combined);
  state.current = Math.min(saved.current, state.english.length - 1);
  state.visited = new Set(saved.visited.filter(i => i < state.english.length));
  state.bookmarks = new Set((Array.isArray(saved.bookmarks) ? saved.bookmarks : []).filter(i => Number.isInteger(i) && i >= 0 && i < state.rawCues.length));
}

function restoreSession() {
  let saved;
  try { saved = StudyTools.readSession(localStorage); } catch { return; }
  if (!saved) return;
  adoptSavedStudy(saved);
  fileName = typeof saved.fileName === 'string' ? saved.fileName : 'Son altyazı';
  restoreTranslations(saved);
  $('study-filename').textContent = fileName;
  $('english-name').textContent = `${fileName} · ${state.english.length} satır`;
  $('english-drop').classList.add('ready');
  $('start-button').disabled = false;
  $('start-button').textContent = 'Kaldığın yerden devam et →';
  $('upload-message').textContent = `Son çalışman hazır. ${state.current + 1}. satırdan devam edebilirsin.`;
  $('forget-session').classList.remove('hidden');
  syncStudyOptions();
  updateResumeCard();
}

function updateResumeCard() {
  const ready = Boolean(state.english?.length);
  $('resume-card').classList.toggle('hidden', !ready);
  document.body.classList.toggle('has-resume', ready);
  if (!ready) return;
  $('resume-filename').textContent = fileName;
  const pct = Math.round((state.visited.size / state.english.length) * 100);
  $('resume-position').textContent = `${state.current + 1} / ${state.english.length}. cümle · ${state.syntheticTime ? `#${state.current + 1}` : fmt(state.english[state.current].start)} · ${state.visited.size} cümle gezildi (%${pct})`;
  $('resume-progress-bar').style.width = `${pct}%`;
}

function persistVocabulary() {
  try {
    localStorage.setItem(StudyTools.vocabularyKey, JSON.stringify(vocabulary));
    $('vocabulary-status').textContent = 'Kelime listen bu tarayıcıda kaydedildi.';
  } catch {
    $('vocabulary-status').textContent = 'Kayıt kullanılamıyor. Kelime listendeki değişiklikler yalnızca bu oturumda tutuluyor.';
  }
}

function addVocabulary(selected, meaning, category = '') {
  const cue = state.english?.[selected.index];
  if (!cue || state.selectedWord !== selected) return;
  if (!meaning || vocabulary.some(entry => entry.term.toLowerCase() === selected.text.toLowerCase() && entry.sentence === cue.text)) return;
  if (vocabulary.length >= 2000) {
    $('vocabulary-status').textContent = 'Liste 2000 kayda ulaştı. Yeni kelime eklemek için bazı kayıtları kaldır.';
    openVocabularyDrawer('list');
    return;
  }
  vocabulary.push({
    term: selected.text,
    meaning,
    sentence: cue.text,
    start: cue.start,
    fileName,
    addedAt: Date.now(),
    reps: 0,
    interval: 0,
    ease: 2.5,
    nextReview: Date.now(),
    category
  });
  persistVocabulary();
  renderVocabulary();
  renderWordSelection();
}

function updateVocabBadges() {
  const total = vocabulary.length;
  const dueCount = vocabulary.filter(e => StudyTools.isDue(e)).length;
  $('vocabulary-count').textContent = total;
  $('topbar-vocab-count').textContent = total;
  $('study-vocab-count').textContent = total;
  $('due-count').textContent = dueCount;
  $('topbar-due-dot').classList.toggle('hidden', dueCount === 0);
}

function renderVocabulary() {
  updateVocabBadges();
  const query = $('vocabulary-search').value.trim().toLocaleLowerCase('tr');
  const matches = vocabulary.filter(entry => {
    const due = StudyTools.isDue(entry);
    if (vocabFilter === 'due' && !due) return false;
    if (vocabFilter === 'learned' && (due || !(entry.reps > 0))) return false;
    return `${entry.term} ${entry.meaning} ${entry.sentence}`.toLocaleLowerCase('tr').includes(query);
  });

  const children = [];
  for (const entry of [...matches].reverse()) {
    const item = document.createElement('article');
    item.className = 'vocabulary-entry';

    const head = el('div', 'vocab-entry-head');
    head.append(el('strong', '', entry.term));

    const controls = el('div', 'vocab-entry-controls');
    const listenTerm = el('button', '', '▶ Kelime');
    listenTerm.type = 'button';
    listenTerm.addEventListener('click', () => speakText(entry.term, listenTerm));

    const listenSentence = el('button', '', '▶ Cümle');
    listenSentence.type = 'button';
    listenSentence.addEventListener('click', () => speakText(entry.sentence, listenSentence));

    const editBtn = el('button', '', editingVocabEntry === entry ? 'Vazgeç' : '✎ Düzenle');
    editBtn.type = 'button';
    editBtn.addEventListener('click', () => {
      editingVocabEntry = editingVocabEntry === entry ? null : entry;
      renderVocabulary();
    });

    const removeBtn = el('button', '', 'Kaldır');
    removeBtn.type = 'button';
    removeBtn.setAttribute('aria-label', `${entry.term} kaydını kelime listesinden kaldır`);
    removeBtn.addEventListener('click', () => {
      vocabulary = vocabulary.filter(v => v !== entry);
      if (editingVocabEntry === entry) editingVocabEntry = null;
      persistVocabulary();
      renderVocabulary();
      if (state.english) renderWordSelection();
    });

    controls.append(listenTerm, listenSentence, editBtn, removeBtn);
    head.append(controls);
    item.append(head);

    if (editingVocabEntry === entry) {
      const editRow = el('div', 'vocab-edit-row');
      const input = document.createElement('input');
      input.type = 'text';
      input.value = entry.meaning;
      const saveBtn = el('button', 'mini-action', 'Kaydet');
      saveBtn.type = 'button';
      const commit = () => {
        const nextMeaning = input.value.trim();
        if (nextMeaning) {
          entry.meaning = nextMeaning;
          editingVocabEntry = null;
          persistVocabulary();
          renderVocabulary();
        }
      };
      saveBtn.addEventListener('click', commit);
      input.addEventListener('keydown', e => { if (e.key === 'Enter') commit(); });
      editRow.append(input, saveBtn);
      item.append(editRow);
    } else {
      item.append(el('p', 'vocabulary-meaning', entry.meaning));
    }

    const sentence = el('blockquote', '', entry.sentence);
    item.append(sentence);

    const meta = el('div', 'vocab-meta-line');
    const due = StudyTools.isDue(entry);
    const statusText = due ? 'Tekrar zamanı' : `${entry.interval || 1} gün sonra tekrar`;
    const pill = el('span', `srs-pill${due ? ' is-due' : ''}`, statusText);
    const source = el('span', 'vocabulary-source', `${entry.fileName} · ${fmt(entry.start)}`);
    meta.append(source, pill);
    if (state.english && entry.fileName === fileName) {
      const jumpBtn = el('button', 'text-link', 'Sahneye git ↗');
      jumpBtn.type = 'button';
      jumpBtn.addEventListener('click', () => {
        closeDrawers();
        jumpToTime(entry.start);
      });
      meta.append(jumpBtn);
    }
    item.append(meta);
    children.push(item);
  }

  if (!children.length) {
    const emptyText = query
      ? 'Bu aramayla eşleşen kayıt yok.'
      : vocabFilter === 'due'
        ? 'Şu an tekrar zamanı gelen kelime yok. Harikasın!'
        : 'Bir kelime veya ifade seçip "+ Kaydet" düğmesine bas. Anlamı ve sahne cümlesi burada saklanır.';
    children.push(el('p', 'vocabulary-empty', emptyText));
  }
  $('vocabulary-list').replaceChildren(...children);
}

function buildFlashcardDeck() {
  const due = vocabulary.filter(e => StudyTools.isDue(e));
  const rest = vocabulary.filter(e => !StudyTools.isDue(e));
  flashcardDeck = [...due, ...rest];
  flashcardIndex = 0;
  flashcardFlipped = false;
  renderFlashcardView();
}

function renderFlashcardView() {
  const container = $('flashcard-view');
  if (!vocabulary.length) {
    container.replaceChildren(el('p', 'vocabulary-empty', 'Kartlarla tekrar için önce çalışma ekranından kelime veya deyim kaydet.'));
    return;
  }
  if (flashcardIndex >= flashcardDeck.length) {
    const done = el('div', 'flashcard');
    done.append(
      el('h3', 'flashcard-term', 'Tur tamamlandı!'),
      el('p', 'flashcard-context', `${flashcardDeck.length} kartın tamamını gözden geçirdin.`)
    );
    const restart = el('button', 'primary-button', 'Yeniden başlat');
    restart.type = 'button';
    restart.addEventListener('click', buildFlashcardDeck);
    done.append(restart);
    container.replaceChildren(done);
    return;
  }

  const cardData = flashcardDeck[flashcardIndex];
  const progress = el('div', 'practice-progress');
  progress.append(
    el('span', '', `Kart ${flashcardIndex + 1} / ${flashcardDeck.length}`),
    el('span', '', StudyTools.isDue(cardData) ? 'Tekrar zamanı' : 'Pekiştirme')
  );

  const card = el('div', 'flashcard');
  card.append(el('p', 'flashcard-term', cardData.term));

  const audioRow = el('div', 'vocab-entry-controls');
  const listenBtn = el('button', '', '▶ Kelimeyi dinle');
  listenBtn.type = 'button';
  listenBtn.addEventListener('click', () => speakText(cardData.term, listenBtn));
  const sentenceBtn = el('button', '', '▶ Cümleyi dinle');
  sentenceBtn.type = 'button';
  sentenceBtn.addEventListener('click', () => speakText(cardData.sentence, sentenceBtn));
  audioRow.append(listenBtn, sentenceBtn);
  card.append(audioRow);

  card.append(el('p', 'flashcard-context', cardData.sentence));

  if (!flashcardFlipped) {
    const flip = el('button', 'primary-button', 'Anlamını göster');
    flip.type = 'button';
    flip.addEventListener('click', () => { flashcardFlipped = true; renderFlashcardView(); });
    card.append(flip);
  } else {
    card.append(el('div', 'flashcard-answer', cardData.meaning));
    const ratings = el('div', 'srs-buttons');
    const rateBtn = (label, rating, cls) => {
      const btn = el('button', `srs-btn ${cls}`, label);
      btn.type = 'button';
      btn.addEventListener('click', () => {
        const updated = StudyTools.reviewVocabularyItem(cardData, rating);
        const idx = vocabulary.indexOf(cardData);
        if (idx >= 0) vocabulary[idx] = updated;
        persistVocabulary();
        updateVocabBadges();
        flashcardIndex++;
        flashcardFlipped = false;
        renderFlashcardView();
      });
      return btn;
    };
    ratings.append(rateBtn('Tekrar sor (5 dk)', 'again', 'again'), rateBtn('İyi', 'good', 'good'), rateBtn('Kolay', 'easy', 'easy'));
    card.append(ratings);
  }
  container.replaceChildren(progress, card);
}

function buildClozeDeck() {
  clozeDeck = vocabulary
    .map(entry => ({ entry, cloze: StudyTools.buildClozeSentence(entry.term, entry.sentence) }))
    .filter(item => item.cloze);
  clozeIndex = 0;
  clozeChecked = false;
  renderClozeView();
}

function renderClozeView() {
  const container = $('cloze-view');
  if (!clozeDeck.length) {
    container.replaceChildren(el('p', 'vocabulary-empty', 'Boşluk doldurma için kayıtlı kelimenin kendi cümlesinde geçtiği en az bir kart gerekir.'));
    return;
  }
  if (clozeIndex >= clozeDeck.length) {
    const done = el('div', 'cloze-card');
    done.append(el('h3', 'flashcard-term', 'Alıştırma bitti!'), el('p', 'flashcard-context', `${clozeDeck.length} cümlenin tamamını tamamladın.`));
    const restart = el('button', 'primary-button', 'Tekrar çöz');
    restart.type = 'button';
    restart.addEventListener('click', buildClozeDeck);
    done.append(restart);
    container.replaceChildren(done);
    return;
  }

  const { entry, cloze } = clozeDeck[clozeIndex];
  const progress = el('div', 'practice-progress');
  progress.append(el('span', '', `Soru ${clozeIndex + 1} / ${clozeDeck.length}`), el('span', '', entry.fileName));

  const card = el('div', 'cloze-card');
  card.append(el('p', 'flashcard-context', cloze.masked));
  card.append(el('p', 'vocabulary-meaning', `İpucu (Türkçe anlamı): ${entry.meaning}`));

  const inputRow = el('form', 'cloze-input-row');
  const input = document.createElement('input');
  input.type = 'text';
  input.placeholder = 'Eksik kelime veya ifadeyi yaz...';
  input.autocomplete = 'off';
  const checkBtn = el('button', 'primary-button', 'Kontrol et');
  checkBtn.type = 'submit';
  inputRow.append(input, checkBtn);

  const feedback = el('p', 'cloze-feedback hidden');
  const controls = el('div', 'vocab-entry-controls');
  const showAnswerBtn = el('button', '', 'Cevabı göster');
  showAnswerBtn.type = 'button';
  const listenSentenceBtn = el('button', '', '▶ Cümleyi dinle');
  listenSentenceBtn.type = 'button';
  listenSentenceBtn.addEventListener('click', () => speakText(entry.sentence, listenSentenceBtn));
  const nextBtn = el('button', '', 'Sonraki →');
  nextBtn.type = 'button';
  nextBtn.addEventListener('click', () => { clozeIndex++; clozeChecked = false; renderClozeView(); });
  controls.append(showAnswerBtn, listenSentenceBtn, nextBtn);

  const evaluate = revealOnly => {
    clozeChecked = true;
    feedback.classList.remove('hidden', 'is-ok', 'is-miss');
    const guess = input.value.trim().toLowerCase();
    const expected = cloze.answer.trim().toLowerCase();
    if (!revealOnly && guess === expected) {
      feedback.textContent = `✓ Doğru! "${cloze.answer}"`;
      feedback.classList.add('is-ok');
      const idx = vocabulary.indexOf(entry);
      if (idx >= 0) {
        vocabulary[idx] = StudyTools.reviewVocabularyItem(entry, 'good');
        persistVocabulary();
        updateVocabBadges();
      }
    } else {
      feedback.textContent = revealOnly ? `Cevap: ${cloze.answer}` : `Doğru cevap: "${cloze.answer}"`;
      feedback.classList.add('is-miss');
    }
  };

  inputRow.addEventListener('submit', e => { e.preventDefault(); evaluate(false); });
  showAnswerBtn.addEventListener('click', () => evaluate(true));

  card.append(inputRow, feedback, controls);
  container.replaceChildren(progress, card);
}

function downloadTextFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append?.(link);
  link.click?.();
  link.remove?.();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderInsightsDrawer() {
  if (!episodeAnalysis) return;
  const stats = $('insights-stats');
  const statCard = (label, value) => {
    const box = el('div', 'stat-card');
    box.append(el('span', '', label), el('strong', '', String(value)));
    return box;
  };
  const durationMin = episodeAnalysis.durationSeconds ? `${Math.round(episodeAnalysis.durationSeconds / 60)} dk` : '—';
  stats.replaceChildren(
    statCard('Toplam cümle', episodeAnalysis.cueCount),
    statCard('Benzersiz kelime', episodeAnalysis.uniqueWords),
    statCard('Konuşma hızı', episodeAnalysis.wordsPerMinute ? `${episodeAnalysis.wordsPerMinute} klm/dk` : durationMin),
    statCard('Yakalanan kalıp', episodeAnalysis.expressions.length)
  );

  const expList = $('insights-expressions');
  if (!episodeAnalysis.expressions.length) {
    expList.replaceChildren(el('p', 'vocabulary-empty', 'Bu bölümde yerleşik kalıp listesiyle eşleşen ifade bulunamadı.'));
  } else {
    const nodes = episodeAnalysis.expressions.map(exp => {
      const item = el('div', 'insight-item');
      const main = el('div', 'insight-item-main');
      main.append(
        el('strong', '', `${exp.phrase} (${exp.count}×)`),
        el('p', '', exp.meaning)
      );
      const actions = el('div', 'insight-item-actions');
      const goBtn = el('button', '', `${fmt(state.english[exp.firstIndex]?.start || 0)} ↗`);
      goBtn.type = 'button';
      goBtn.addEventListener('click', () => {
        closeDrawers();
        selectLine(exp.firstIndex, true);
      });
      const saveBtn = el('button', '', '+ Kaydet');
      saveBtn.type = 'button';
      const cue = state.english[exp.firstIndex];
      const exists = cue && vocabulary.some(v => v.term.toLowerCase() === exp.phrase.toLowerCase() && v.sentence === cue.text);
      if (exists) { saveBtn.textContent = '✓'; saveBtn.disabled = true; }
      saveBtn.addEventListener('click', () => {
        if (!cue || vocabulary.length >= 2000) return;
        vocabulary.push({
          term: exp.phrase,
          meaning: exp.meaning,
          sentence: cue.text,
          start: cue.start,
          fileName,
          addedAt: Date.now(),
          reps: 0,
          interval: 0,
          ease: 2.5,
          nextReview: Date.now(),
          category: exp.category
        });
        persistVocabulary();
        renderVocabulary();
        saveBtn.textContent = '✓';
        saveBtn.disabled = true;
      });
      actions.append(goBtn, saveBtn);
      item.append(main, actions);
      return item;
    });
    expList.replaceChildren(...nodes);
  }

  const wordGrid = $('insights-words');
  if (!episodeAnalysis.topWords.length) {
    wordGrid.replaceChildren(el('p', 'vocabulary-empty', 'Tekrarlayan kelime analizi için yeterli satır yok.'));
  } else {
    wordGrid.replaceChildren(...episodeAnalysis.topWords.map(item => {
      const btn = el('button', 'word-freq-chip', `${item.word} (${item.count})`);
      btn.type = 'button';
      btn.addEventListener('click', () => {
        closeDrawers();
        $('subtitle-search').value = item.word;
        renderTranscript();
        const visible = visibleIndices();
        if (visible.length) selectLine(visible[0], true);
        updateProgress();
      });
      return btn;
    }));
  }
}

function closeDrawers() {
  $('drawer-backdrop').classList.add('hidden');
  $('vocabulary-panel').classList.add('hidden');
  $('insights-drawer').classList.add('hidden');
  $('shortcuts-modal').classList.add('hidden');
}

function openVocabularyDrawer(tab = vocabTab) {
  closeDrawers();
  $('drawer-backdrop').classList.remove('hidden');
  $('vocabulary-panel').classList.remove('hidden');
  switchVocabTab(tab);
}

function openInsightsDrawer() {
  if (!state.english) return;
  closeDrawers();
  renderInsightsDrawer();
  $('drawer-backdrop').classList.remove('hidden');
  $('insights-drawer').classList.remove('hidden');
}

function openShortcutsModal() {
  closeDrawers();
  $('drawer-backdrop').classList.remove('hidden');
  $('shortcuts-modal').classList.remove('hidden');
}

function switchVocabTab(tab) {
  vocabTab = tab;
  $('vocab-tab-list').classList.toggle('is-active', tab === 'list');
  $('vocab-tab-cards').classList.toggle('is-active', tab === 'cards');
  $('vocab-tab-cloze').classList.toggle('is-active', tab === 'cloze');
  $('vocab-tab-list').setAttribute('aria-selected', String(tab === 'list'));
  $('vocab-tab-cards').setAttribute('aria-selected', String(tab === 'cards'));
  $('vocab-tab-cloze').setAttribute('aria-selected', String(tab === 'cloze'));

  $('vocab-list-view').classList.toggle('hidden', tab !== 'list');
  $('flashcard-view').classList.toggle('hidden', tab !== 'cards');
  $('cloze-view').classList.toggle('hidden', tab !== 'cloze');

  if (tab === 'cards') buildFlashcardDeck();
  if (tab === 'cloze') buildClozeDeck();
}

function applyReadingSettings() {
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const resolvedTheme = readingSettings.theme === 'system' ? (prefersDark ? 'dark' : 'light') : readingSettings.theme;
  document.documentElement.dataset.theme = resolvedTheme;
  document.documentElement.style.setProperty('--reading-size', `${readingSettings.fontSize}px`);
  document.documentElement.style.setProperty('--reading-leading', String(readingSettings.lineHeight));

  const themeColors = { light: '#f6f5f0', sepia: '#f3ebd9', dark: '#0f1714' };
  const metaTheme = document.querySelector?.('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', themeColors[resolvedTheme] || '#f6f5f0');

  $('reading-theme').value = readingSettings.theme;
  $('reading-size').value = readingSettings.fontSize;
  $('reading-size-value').textContent = `${readingSettings.fontSize} px`;
  $('reading-spacing').value = String(readingSettings.lineHeight);
  $('speech-rate').value = String(readingSettings.speechRate);

  state.recallMode = Boolean(readingSettings.recallMode);
  state.autoSpeak = Boolean(readingSettings.autoSpeak);
  syncStudyOptions();
  if (state.expandedIndex !== null) renderInlineTranslation(state.expandedIndex);
}

function saveReadingSettings() {
  readingSettings = {
    theme: $('reading-theme').value,
    fontSize: Number($('reading-size').value),
    lineHeight: Number($('reading-spacing').value),
    speechRate: Number($('speech-rate').value) || 0.85,
    voiceUri: $('speech-voice').value || '',
    recallMode: state.recallMode,
    autoSpeak: state.autoSpeak
  };
  applyReadingSettings();
  try {
    localStorage.setItem(StudyTools.settingsKey, JSON.stringify(readingSettings));
    $('settings-status').textContent = '';
  } catch {
    $('settings-status').textContent = 'Ayarlar yalnızca bu oturumda uygulanıyor.';
  }
}

function switchSourceTab(tabId) {
  const map = [
    ['tab-upload', 'panel-upload'],
    ['tab-paste', 'panel-paste'],
    ['tab-sample', 'panel-sample']
  ];
  for (const [btnId, panelId] of map) {
    const active = btnId === tabId;
    $(btnId).classList.toggle('is-active', active);
    $(btnId).setAttribute('aria-selected', String(active));
    $(btnId).tabIndex = active ? 0 : -1;
    $(panelId).classList.toggle('hidden', !active);
  }
}

// Compatibility bridge: allow tests or legacy code to toggle vocabulary-panel.open
try {
  const vocabPanelEl = $('vocabulary-panel');
  if (vocabPanelEl && !('open' in vocabPanelEl)) {
    Object.defineProperty(vocabPanelEl, 'open', {
      get() { return !vocabPanelEl.classList.contains('hidden'); },
      set(val) { if (val) openVocabularyDrawer('list'); else closeDrawers(); }
    });
  }
} catch { /* Safe ignore in restricted environments */ }

// Event listeners
$('english-file').addEventListener('change', event => handleFile(event.target.files[0]));
$('turkish-file').addEventListener('change', event => handleTurkishFile(event.target.files[0], false));
$('study-tr-file').addEventListener('change', event => handleTurkishFile(event.target.files[0], true));
$('clear-turkish').addEventListener('click', clearPendingTurkish);

const dropZone = $('english-drop');
dropZone.addEventListener('dragover', event => { event.preventDefault(); dropZone.classList.add('dragging'); });
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragging'));
dropZone.addEventListener('drop', event => {
  event.preventDefault();
  dropZone.classList.remove('dragging');
  handleFile(event.dataTransfer.files[0]);
});

const trDropZone = $('turkish-drop');
trDropZone.addEventListener('dragover', event => { event.preventDefault(); trDropZone.classList.add('dragging'); });
trDropZone.addEventListener('dragleave', () => trDropZone.classList.remove('dragging'));
trDropZone.addEventListener('drop', event => {
  event.preventDefault();
  trDropZone.classList.remove('dragging');
  handleTurkishFile(event.dataTransfer.files[0], false);
});

$('tab-upload').addEventListener('click', () => switchSourceTab('tab-upload'));
$('tab-paste').addEventListener('click', () => switchSourceTab('tab-paste'));
$('tab-sample').addEventListener('click', () => switchSourceTab('tab-sample'));
$('quick-sample').addEventListener('click', () => loadSampleSubtitle(true));
for (const tabId of ['tab-upload', 'tab-paste', 'tab-sample']) {
  $(tabId).addEventListener('keydown', event => {
    const tabs = ['tab-upload', 'tab-paste', 'tab-sample'];
    const index = tabs.indexOf(tabId);
    let next;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    switchSourceTab(tabs[next]);
    $(tabs[next]).focus();
  });
}
$('paste-start').addEventListener('click', () => handlePastedText($('paste-input').value, $('paste-title').value));
$('load-sample').addEventListener('click', () => loadSampleSubtitle($('sample-with-tr').checked));

$('start-button').addEventListener('click', startStudy);
$('resume-button').addEventListener('click', startStudy);

$('subtitle-search').addEventListener('input', () => {
  if (state.english) { renderTranscript(); updateProgress(); }
});
$('clear-search').addEventListener('click', () => {
  $('subtitle-search').value = '';
  if (state.english) { renderTranscript(); updateProgress(); }
  $('subtitle-search').focus?.();
});

$('all-lines').addEventListener('click', () => { if (state.english) setFilter('all'); });
$('marked-lines').addEventListener('click', () => { if (state.english) setFilter('bookmarks'); });
$('idiom-lines').addEventListener('click', () => { if (state.english) setFilter('idioms'); });
$('combine-sentences').addEventListener('change', event => changeGrouping(event.target.checked));

$('recall-toggle').addEventListener('click', () => {
  state.recallMode = !state.recallMode;
  readingSettings.recallMode = state.recallMode;
  saveReadingSettings();
});
$('autospeak-toggle').addEventListener('click', () => {
  state.autoSpeak = !state.autoSpeak;
  readingSettings.autoSpeak = state.autoSpeak;
  saveReadingSettings();
});

$('tr-offset-minus').addEventListener('click', () => {
  state.turkishOffset = Number((state.turkishOffset - 0.5).toFixed(1));
  syncTurkishMatches();
  renderInlineTranslation(state.current);
  scheduleSave();
});
$('tr-offset-plus').addEventListener('click', () => {
  state.turkishOffset = Number((state.turkishOffset + 0.5).toFixed(1));
  syncTurkishMatches();
  renderInlineTranslation(state.current);
  scheduleSave();
});
$('tr-remove-button').addEventListener('click', () => {
  state.turkishRaw = null;
  state.turkishFileName = '';
  state.turkishOffset = 0;
  syncTurkishMatches();
  updateInsightsBadge();
  renderInlineTranslation(state.current);
  scheduleSave();
});

$('jump-form').addEventListener('submit', event => {
  event.preventDefault();
  if (!state.english?.length) return;
  const seconds = parseJumpTime($('jump-time').value);
  if (seconds === null) { $('browse-status').textContent = 'Dakikayı 12:30 veya 01:12:30 biçiminde yaz.'; return; }
  jumpToTime(seconds);
});

$('new-files').addEventListener('click', () => {
  stopSpeech();
  closeDrawers();
  document.body.classList.remove('studying');
  updateResumeCard();
  $('study').classList.add('hidden');
  document.querySelector?.('.workspace')?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  $('english-file').focus?.({ preventScroll: true });
  $('start-button').textContent = 'Çalışmaya dön →';
});

$('prev-button').addEventListener('click', () => moveLine(-1));
$('next-button').addEventListener('click', () => moveLine(1));
$('dock-speak').addEventListener('click', speak);
$('stop-speech').addEventListener('click', stopSpeech);
$('speech-rate').addEventListener('change', () => { stopSpeech(); saveReadingSettings(); });
$('speech-voice').addEventListener('change', () => { stopSpeech(); saveReadingSettings(); });
$('transcript').addEventListener('scroll', positionWordMeaning);
window.addEventListener('resize', positionWordMeaning);

$('toggle-settings').addEventListener('click', () => {
  const panel = $('settings-panel');
  const open = panel.classList.toggle('hidden');
  $('toggle-settings').setAttribute('aria-expanded', String(!open));
});

$('quick-theme-toggle').addEventListener('click', () => {
  const order = ['light', 'sepia', 'dark'];
  const next = order[(order.indexOf(readingSettings.theme) + 1) % order.length];
  $('reading-theme').value = next;
  saveReadingSettings();
});

$('popover-close').addEventListener('click', () => {
  state.selectedWord = null;
  state.phraseMode = false;
  renderWordSelection();
});
$('popover-listen').addEventListener('click', () => {
  if (state.selectedWord) speakText(state.selectedWord.text, $('popover-listen'));
});
$('popover-save').addEventListener('click', () => {
  if (!state.selectedWord) return;
  const btn = $('popover-save');
  addVocabulary(state.selectedWord, btn.dataset.meaning, btn.dataset.category || '');
});
$('popover-expand-left').addEventListener('click', () => extendWordSelection(-1));
$('popover-expand-right').addEventListener('click', () => extendWordSelection(1));

$('topbar-vocab-button').addEventListener('click', () => openVocabularyDrawer('list'));
$('open-vocab').addEventListener('click', () => openVocabularyDrawer('list'));
$('open-insights').addEventListener('click', openInsightsDrawer);
$('open-shortcuts').addEventListener('click', openShortcutsModal);
$('close-vocab-drawer').addEventListener('click', closeDrawers);
$('close-insights-drawer').addEventListener('click', closeDrawers);
$('close-shortcuts-modal').addEventListener('click', closeDrawers);
$('drawer-backdrop').addEventListener('click', closeDrawers);

$('vocab-tab-list').addEventListener('click', () => switchVocabTab('list'));
$('vocab-tab-cards').addEventListener('click', () => switchVocabTab('cards'));
$('vocab-tab-cloze').addEventListener('click', () => switchVocabTab('cloze'));

for (const [id, filter] of [['vocab-filter-all', 'all'], ['vocab-filter-due', 'due'], ['vocab-filter-learned', 'learned']]) {
  $(id).addEventListener('click', () => {
    vocabFilter = filter;
    $('vocab-filter-all').setAttribute('aria-pressed', String(filter === 'all'));
    $('vocab-filter-due').setAttribute('aria-pressed', String(filter === 'due'));
    $('vocab-filter-learned').setAttribute('aria-pressed', String(filter === 'learned'));
    renderVocabulary();
  });
}

$('export-tsv').addEventListener('click', () => {
  if (!vocabulary.length) { $('vocabulary-status').textContent = 'İndirmek için önce listene kelime ekle.'; return; }
  downloadTextFile('altsatir-anki-kelimeler.tsv', StudyTools.exportVocabularyTsv(vocabulary), 'text/tab-separated-values;charset=utf-8');
  $('vocabulary-status').textContent = 'Anki uyumlu TSV dosyası indirildi.';
});

$('export-json').addEventListener('click', () => {
  if (!vocabulary.length) { $('vocabulary-status').textContent = 'Yedeklemek için önce listene kelime ekle.'; return; }
  downloadTextFile('altsatir-kelimeler-yedek.json', JSON.stringify(vocabulary, null, 2), 'application/json;charset=utf-8');
  $('vocabulary-status').textContent = 'JSON yedeği indirildi.';
});

$('import-json-input').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    if (file.size > StudyTools.limits.fileBytes) throw new Error('Yedek dosyası çok büyük.');
    const parsed = JSON.parse(await file.text());
    if (!Array.isArray(parsed)) throw new Error('Geçersiz kelime yedek biçimi.');
    let added = 0;
    for (const raw of parsed) {
      if (vocabulary.length >= 2000) break;
      const valid = StudyTools.validateVocabularyEntry(raw);
      if (!valid) continue;
      const exists = vocabulary.some(e => e.term.toLowerCase() === valid.term.toLowerCase() && e.sentence === valid.sentence);
      if (!exists) { vocabulary.push(valid); added++; }
    }
    persistVocabulary();
    renderVocabulary();
    $('vocabulary-status').textContent = `${added} yeni kelime içe aktarıldı.`;
  } catch (err) {
    $('vocabulary-status').textContent = err.message || 'Dosya içe aktarılamadı.';
  } finally {
    event.target.value = '';
  }
});

$('forget-session').addEventListener('click', () => {
  loadVersion++;
  clearTimeout(saveTimer);
  clearTimeout(prefetchTimer);
  clearTimeout(wordTranslationTimer);
  invalidateSession();
  state.english = null;
  state.rawCues = null;
  state.turkishRaw = null;
  state.turkishMatches = null;
  state.turkishFileName = '';
  state.turkishOffset = 0;
  state.selectedWord = null;
  state.expandedIndex = null;
  state.bookmarks.clear();
  state.visited.clear();
  state.revealedIndices.clear();
  episodeAnalysis = null;
  $('transcript').replaceChildren();
  stopSpeech();
  state.translations.clear();
  state.inFlight.clear();
  translationCache.clear();
  try { localStorage.removeItem(StudyTools.sessionKey); localStorage.removeItem(translationCacheKey); } catch { /* Storage may be disabled. */ }
  document.body.classList.remove('studying');
  $('study').classList.add('hidden');
  $('forget-session').classList.add('hidden');
  $('english-drop').classList.remove('ready');
  $('english-file').value = '';
  $('english-name').textContent = 'Dosya seç ya da buraya sürükle';
  $('start-button').disabled = true;
  $('upload-message').textContent = 'Kayıt silindi. Yeni bir altyazı yükleyebilirsin.';
  $('word-popover').classList.add('hidden');
  updateResumeCard();
});

document.addEventListener('click', event => {
  const popover = $('word-popover');
  if (popover.classList.contains('hidden')) return;
  if (!popover.contains?.(event.target) && !event.target?.closest?.('.subtitle-word, .pattern-chip')) {
    state.selectedWord = null;
    state.phraseMode = false;
    renderWordSelection();
  }
});

document.addEventListener('keydown', event => {
  const activeTag = document.activeElement?.tagName;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(activeTag) || document.activeElement?.isContentEditable || event.altKey || event.ctrlKey || event.metaKey) {
    if (event.key === 'Escape') closeDrawers();
    return;
  }

  if (event.key === 'Escape') {
    closeDrawers();
    state.selectedWord = null;
    state.phraseMode = false;
    renderWordSelection();
    stopSpeech();
    return;
  }

  if ($('study').classList.contains('hidden')) return;

  if (event.key === '/') {
    event.preventDefault();
    $('subtitle-search').focus?.();
    return;
  }
  if (event.key === '?') {
    event.preventDefault();
    if ($('shortcuts-modal').classList.contains('hidden')) openShortcutsModal(); else closeDrawers();
    return;
  }

  const keyLower = event.key.toLowerCase();
  if (event.key === 'ArrowRight') { event.preventDefault(); moveWord(1, event.shiftKey); return; }
  if (event.key === 'ArrowLeft') { event.preventDefault(); moveWord(-1, event.shiftKey); return; }
  if ((event.key === 'ArrowDown' || keyLower === 'j') && !event.repeat) { event.preventDefault(); moveLine(1); return; }
  if ((event.key === 'ArrowUp' || keyLower === 'k') && !event.repeat) { event.preventDefault(); moveLine(-1); return; }

  if (keyLower === 'r' && state.english?.[state.current]) {
    event.preventDefault();
    speakText(state.english[state.current].text, null, 0.7);
    return;
  }
  if ((keyLower === 't' || event.key === 'Enter') && activeTag !== 'BUTTON' && state.recallMode) {
    event.preventDefault();
    if (state.revealedIndices.has(state.current)) state.revealedIndices.delete(state.current);
    else state.revealedIndices.add(state.current);
    renderInlineTranslation(state.current);
    return;
  }
  if (keyLower === 'b') {
    event.preventDefault();
    toggleBookmark(state.current);
    return;
  }
  if (keyLower === 's' && state.selectedWord) {
    event.preventDefault();
    const btn = $('popover-save');
    if (!btn.disabled && btn.dataset.meaning) addVocabulary(state.selectedWord, btn.dataset.meaning, btn.dataset.category || '');
    return;
  }
  if (event.code === 'Space' && activeTag !== 'BUTTON') {
    event.preventDefault();
    if (isSpeaking) stopSpeech(); else speak();
  }
});

window.addEventListener('pagehide', saveSession);
$('vocabulary-search').addEventListener('input', renderVocabulary);
for (const id of ['reading-theme', 'reading-size', 'reading-spacing']) {
  $(id).addEventListener('input', saveReadingSettings);
  $(id).addEventListener('change', saveReadingSettings);
}
window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
  if (readingSettings.theme === 'system') applyReadingSettings();
});
if ('speechSynthesis' in window) {
  populateVoices();
  speechSynthesis.addEventListener?.('voiceschanged', populateVoices);
}

try {
  vocabulary = StudyTools.readVocabulary(localStorage);
  readingSettings = StudyTools.readSettings(localStorage);
} catch { /* Use session defaults if storage is unavailable. */ }

renderVocabulary();
applyReadingSettings();
restoreTranslationCache();
restoreSession();
