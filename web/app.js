const state = {
  english: null,
  rawCues: null,
  combined: true,
  bookmarks: new Set(),
  onlyBookmarks: false,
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
let readingSettings = { theme: 'light', fontSize: 17, lineHeight: 1.8 };
const translationCacheKey = 'altsatir-translations-v1';
const translationCache = new Map();
let speechVersion = 0;
function restoreTranslationCache() {
  try {
    const raw = localStorage.getItem(translationCacheKey);
    if (!raw || raw.length > 1000000) return;
    const entries = JSON.parse(raw);
    if (!Array.isArray(entries)) return;
    for (const entry of entries.slice(-2000)) {
      if (Array.isArray(entry) && typeof entry[0] === 'string' && entry[0].length > 0 && entry[0].length <= 1000 && typeof entry[1]?.text === 'string' && entry[1].text.length > 0 && entry[1].text.length <= 10000) {
        translationCache.set(entry[0], {text:entry[1].text,source:entry[1].source === 'device' ? 'device' : 'online'});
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
    localStorage.setItem(StudyTools.sessionKey, JSON.stringify({ fileName, current: state.current, visited: [...state.visited],
      cues: state.english.map(({ start, end, text }) => ({ start, end, text })),
      rawCues: state.rawCues || state.english.map(({ start, end, text }) => ({ start, end, text })),
      combined: state.combined, bookmarks: [...state.bookmarks],
      translations: [...state.translations].slice(-300) }));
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
        const text = cues[i].text;
        if (!state.translations.has(text) && !state.errors.has(text)) await ensureTranslation(text).catch(() => {});
      }
    } finally {
      prefetchBusy = false;
      if (version !== sessionVersion || current !== state.current) schedulePrefetch();
    }
  }, 700);
}
const $ = id => document.getElementById(id);
const wordPattern = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g;
const normalizeWord = word => word.toLowerCase().replace(/’/g, "'");
const verbForms = [
  ['give', 'gives', 'gave', 'given', 'giving'], ['get', 'gets', 'got', 'gotten', 'getting'],
  ['put', 'puts', 'putting'], ['take', 'takes', 'took', 'taken', 'taking'],
  ['hit', 'hits', 'hitting'], ['break', 'breaks', 'broke', 'broken', 'breaking'],
  ['throw', 'throws', 'threw', 'thrown', 'throwing'], ['burn', 'burns', 'burned', 'burnt', 'burning'],
  ['spill', 'spills', 'spilled', 'spilt', 'spilling'], ['bite', 'bites', 'bit', 'bitten', 'biting'],
  ['let', 'lets', 'letting'], ['miss', 'misses', 'missed', 'missing'],
  ['cost', 'costs', 'costing'], ['cut', 'cuts', 'cutting'], ['keep', 'keeps', 'kept', 'keeping'],
  ['hold', 'holds', 'held', 'holding'], ['cry', 'cries', 'cried', 'crying'],
  ['call', 'calls', 'called', 'calling'], ['turn', 'turns', 'turned', 'turning'],
  ['read', 'reads', 'reading'], ['bark', 'barks', 'barked', 'barking'],
  ['bury', 'buries', 'buried', 'burying'], ['run', 'runs', 'ran', 'running'],
  ['go', 'goes', 'went', 'gone', 'going'], ['draw', 'draws', 'drew', 'drawn', 'drawing'],
  ['fly', 'flies', 'flew', 'flown', 'flying'], ['sit', 'sits', 'sat', 'sitting'],
  ['hang', 'hangs', 'hung', 'hanging'], ['bring', 'brings', 'brought', 'bringing'],
  ['figure', 'figures', 'figured', 'figuring'], ['look', 'looks', 'looked', 'looking']
];
const idiomsByFirstWord = new Map();
for (const [phrase, meaning] of globalThis.SUBTITLE_IDIOMS || []) {
  const words = [...phrase.matchAll(wordPattern)].map(match => normalizeWord(match[0]));
  if (!words.length) continue;
  const forms = verbForms.find(forms => forms.includes(words[0])) || [words[0]];
  for (const form of forms) {
    const candidates = idiomsByFirstWord.get(form) || [];
    candidates.push({ words: [form, ...words.slice(1)], meaning, allowComma: phrase.includes(',') });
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
      if (!current || normalizeWord(current[0]) !== word) return false;
      if (j === 0) return true;
      const previous = words[i + j - 1];
      const separator = text.slice(previous.index + previous[0].length, current.index);
      return (candidate.allowComma ? /^[\s,-]+$/ : /^[\s-]+$/).test(separator);
    }));
    if (!found) { i++; continue; }
    const last = words[i + found.words.length - 1];
    matches.push({ startOffset: words[i].index, endOffset: last.index, end: last.index + last[0].length, meaning: found.meaning });
    i += found.words.length;
  }
  return matches;
}
const fmt = seconds => {
  const n = Math.floor(seconds);
  return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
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
    if (text.length > StudyTools.limits.cueText || cues.length > StudyTools.limits.cues) throw new Error('Altyazı sınırı aşıldı: en fazla 6000 satır ve satır başına 1000 karakter.');
  }
  cues.sort((a, b) => a.start - b.start);
  if (cues.length && !StudyTools.validCues(cues)) throw new Error('Altyazı geçersiz veya toplam metin sınırı aşıldı.');
  return cues;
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
    state.rawCues = cues;
    state.english = StudyTools.groupCues(cues, state.combined).map(cue => ({ ...cue, idioms: findIdiomMatches(cue.text) }));
    state.bookmarks.clear();
    state.onlyBookmarks = false;
    invalidateSession();
    state.inFlight.clear();
    fileName = file.name;
    document.body.classList.remove('studying');
    $('study-filename').textContent = file.name;
    state.current = 0;
    state.visited.clear();
    state.expandedIndex = null;
    state.selectedWord = null;
    state.phraseMode = false;
    clearTimeout(wordTranslationTimer);
    state.translations.clear();
    state.errors.clear();
    const saved = (() => { try { return StudyTools.readSession(localStorage); } catch { return null; } })();
    if (saved && JSON.stringify(saved.rawCues || saved.cues) === JSON.stringify(cues)) {
      adoptSavedStudy(saved);
      restoreTranslations(saved);
    }
    syncStudyOptions();
    $('study').classList.add('hidden');
    $('english-name').textContent = `${file.name} · ${cues.length} satır`;
    $('english-drop').classList.add('ready');
    $('upload-message').textContent = 'Dosya hazır. Çalışmaya başlayabilirsin.';
    $('start-button').disabled = false;
    $('start-button').textContent = state.visited.size ? 'Kaldığın yerden devam et →' : 'Çalışmaya başla →';
    updateResumeCard();
    scheduleSave();
    startStudy();
  } catch (error) {
    if (loading !== loadVersion) return;
    invalidateSession();
    clearTimeout(prefetchTimer);
    state.inFlight.clear();
    state.english = null;
    document.body.classList.remove('studying');
    $('study').classList.add('hidden');
    $('english-drop').classList.remove('ready');
    $('english-name').textContent = 'Dosya seç veya buraya bırak';
    $('upload-message').textContent = error.message || 'Dosya okunamadı.';
    $('start-button').disabled = true;
    updateResumeCard();
  }
}

$('english-file').addEventListener('change', event => handleFile(event.target.files[0]));
const dropZone = $('english-drop');
dropZone.addEventListener('dragover', event => { event.preventDefault(); dropZone.classList.add('dragging'); });
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragging'));
dropZone.addEventListener('drop', event => {
  event.preventDefault();
  dropZone.classList.remove('dragging');
  handleFile(event.dataTransfer.files[0]);
});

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

function isBookmarked(cue) { return cue.sourceIndices?.some(index => state.bookmarks.has(index)); }
function visibleIndices() {
  const query = $('subtitle-search').value.trim().toLocaleLowerCase('en');
  return state.english.map((cue, index) => ({ cue, index }))
    .filter(({ cue }) => (!state.onlyBookmarks || isBookmarked(cue)) && cue.text.toLocaleLowerCase('en').includes(query))
    .map(({ index }) => index);
}
function moveLine(direction) {
  const visible = visibleIndices();
  const index = direction > 0 ? visible.find(i => i > state.current) : visible.filter(i => i < state.current).at(-1);
  if (index !== undefined) selectLine(index);
}
function syncStudyOptions() {
  $('combine-sentences').checked = state.combined;
  $('all-lines').setAttribute('aria-pressed', String(!state.onlyBookmarks));
  $('marked-lines').setAttribute('aria-pressed', String(state.onlyBookmarks));
  $('marked-count').textContent = state.english ? state.english.filter(isBookmarked).length : 0;
}
function setFilter(onlyBookmarks) {
  state.onlyBookmarks = onlyBookmarks;
  syncStudyOptions();
  renderTranscript();
  const visible = visibleIndices();
  if (visible.length && !visible.includes(state.current)) selectLine(visible[0], false);
  updateProgress();
}
function toggleBookmark(index) {
  const cue = state.english[index];
  const marked = isBookmarked(cue);
  for (const source of cue.sourceIndices) {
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
  state.combined = enabled;
  state.english = StudyTools.groupCues(state.rawCues, enabled).map(cue => ({ ...cue, idioms: findIdiomMatches(cue.text) }));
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
  const matchCount = visibleIndices().length;
  $('browse-status').textContent = `${matchCount}${query ? ' sonuç' : state.onlyBookmarks ? ' işaretli cümle' : ' cümle'}${state.combined ? ' · Bölünmüş cümleler birleştiriliyor' : ''}`;
}

// Keep the sentence itself in place when panels above it change height.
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
  const answer = row.querySelector('.inline-translation');
  const fallback = row.querySelector('.inline-fallback');
  answer.classList.toggle('hidden', !expanded);
  fallback.classList.add('hidden');
  if (!expanded) return;
  const result = state.translations.get(text);
  if (result) answer.textContent = result.text;
  else if (state.errors.has(text)) {
    answer.textContent = navigatorIsOffline() ? 'İnternet bağlantısı yok. Bağlandıktan sonra tekrar deneyebilirsin.' : 'Çeviri hizmetinden yanıt alınamadı. Tekrar deneyebilirsin.';
    answer.append(createTranslationRetry(text, () => renderInlineTranslation(index)));
    fallback.href = `https://translate.google.com/?sl=en&tl=tr&text=${encodeURIComponent(text)}&op=translate`;
    fallback.classList.remove('hidden');
  } else answer.textContent = 'Çevriliyor…';
}

function navigatorIsOffline() { return typeof navigator !== 'undefined' && navigator.onLine === false; }
function createTranslationRetry(text, refresh) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'translation-retry';
  button.textContent = 'Tekrar dene';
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

function selectLine(index, scroll = true) {
  if (scroll) return updateSelectedLine(index, true);
  return preserveSentencePosition(index, () => updateSelectedLine(index, false));
}
function updateSelectedLine(index, scroll = true) {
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
    }
    syncStudyOptions();
    renderTranscript();
    row = $('transcript').querySelector(`[data-index="${index}"]`);
  } else {
    $('transcript').querySelector(`[data-index="${previous}"] .transcript-row`)?.classList.remove('active');
    $('transcript').querySelector(`[data-index="${previous}"]`)?.classList.remove('is-current');
    if (previousExpanded !== null && previousExpanded !== index) renderInlineTranslation(previousExpanded);
    row.querySelector('.transcript-row').classList.add('active');
    row.classList.add('is-current');
    row.querySelector('.transcript-mark').textContent = '✓';
    renderInlineTranslation(index);
    updateBrowseStatus();
  }
  updateProgress();
  const version = sessionVersion;
  const text = state.english[index].text;
  const refresh = () => { if (version === sessionVersion && state.english?.[index]?.text === text) renderInlineTranslation(index); };
  ensureTranslation(text).then(refresh).catch(refresh);
  scheduleSave();
  schedulePrefetch();
  if (scroll && row?.getBoundingClientRect) {
    const list = $('transcript');
    const sentence = row.querySelector('.transcript-row');
    const sentenceRect = sentence.getBoundingClientRect();
    list.scrollTop += sentenceRect.top - list.getBoundingClientRect().top - list.clientTop - (list.clientHeight - sentenceRect.height) / 2;
  }
}

function renderWordSelection() {
  return preserveSentencePosition(state.current, updateWordSelection);
}
function updateWordSelection() {
  $('transcript').querySelectorAll('.subtitle-word[aria-pressed="true"]').forEach(button => button.setAttribute('aria-pressed', 'false'));
  $('transcript').querySelectorAll('.word-meaning:not(.hidden)').forEach(panel => panel.classList.add('hidden'));
  $('transcript').querySelectorAll('.phrase-select.is-active').forEach(button => {
    button.classList.remove('is-active');
    button.textContent = 'İfade seç';
  });
  if (state.phraseMode) {
    const phraseButton = $('transcript').querySelector(`[data-index="${state.current}"] .phrase-select`);
    if (phraseButton) {
      phraseButton.classList.add('is-active');
      phraseButton.textContent = 'İfade seçimini iptal et';
    }
  }
  const selected = state.selectedWord;
  if (!selected) return;
  const row = $('transcript').querySelector(`[data-index="${selected.index}"]`);
  if (!row) return;
  row.querySelectorAll('.subtitle-word').forEach(button => {
    const offset = Number(button.dataset.offset);
    if (offset >= selected.startOffset && offset <= selected.endOffset) button.setAttribute('aria-pressed', 'true');
  });
  const panel = row.querySelector('.word-meaning');
  panel.classList.remove('hidden');
  const result = state.translations.get(selected.text);
  const contextual = StudyTools.contextMeaning(selected.text, state.english[selected.index].text);
  panel.textContent = selected.idiom
    ? `${selected.text} — ${selected.idiom.meaning} · Deyim adayı`
    : contextual ? `${selected.text} — ${contextual} · Bu cümledeki olası anlam`
    : `${selected.text} — ${result ? result.text : state.errors.has(selected.text) ? navigatorIsOffline() ? 'İnternet bağlantısı yok.' : 'Çeviri alınamadı.' : 'Çevriliyor…'}`;
  const meaning = selected.idiom?.meaning || contextual || result?.text;
  if (!meaning && state.errors.has(selected.text)) {
    panel.append(createTranslationRetry(selected.text, () => { if (state.selectedWord === selected) renderWordSelection(); }));
  }
  const save = document.createElement('button');
  save.type = 'button';
  save.className = 'save-word';
  const exists = vocabulary.some(entry => entry.term.toLowerCase() === selected.text.toLowerCase() && entry.sentence === state.english[selected.index].text);
  save.textContent = exists ? '✓ Kaydedildi' : '+ Kaydet';
  save.disabled = exists || !meaning;
  save.addEventListener('click', () => addVocabulary(selected, meaning));
  panel.append(document.createElement('br'), save);
  const listen = document.createElement('button');
  listen.type = 'button';
  listen.className = 'save-word';
  listen.textContent = '▶ Seçimi dinle';
  listen.addEventListener('click', () => speakText(selected.text, listen));
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'word-close';
  close.textContent = '×';
  close.setAttribute('aria-label', 'Kelime anlamını kapat');
  close.addEventListener('click', () => { state.selectedWord = null; state.phraseMode = false; renderWordSelection(); });
  panel.append(listen, close);
  positionWordMeaning();
}

function positionWordMeaning() {
  const selected = state.selectedWord;
  if (!selected) return;
  const list = $('transcript');
  const row = list.querySelector(`[data-index="${selected.index}"]`);
  const word = row?.querySelector(`[data-offset="${selected.offset}"]`);
  const panel = row?.querySelector('.word-meaning');
  if (!word?.getBoundingClientRect || !panel?.getBoundingClientRect) return;
  const bounds = list.getBoundingClientRect();
  const anchor = word.getBoundingClientRect();
  panel.style.visibility = anchor.bottom < bounds.top || anchor.top > bounds.bottom ? 'hidden' : 'visible';
  if (panel.style.visibility === 'hidden') return;
  const entry = row.getBoundingClientRect();
  panel.style.maxHeight = `${Math.max(100, list.clientHeight - 20)}px`;
  const box = panel.getBoundingClientRect();
  const left = Math.max(bounds.left + 10, Math.min(anchor.left, bounds.right - box.width - 10));
  const preferred = anchor.bottom + 8 + box.height <= bounds.bottom - 10 ? anchor.bottom + 8 : anchor.top - box.height - 8;
  const top = Math.max(bounds.top + 10, Math.min(preferred, bounds.bottom - box.height - 10));
  panel.style.left = `${left - entry.left}px`;
  panel.style.top = `${top - entry.top}px`;
}

function selectIdiom(index, offset, idiom) {
  selectLine(index, false);
  clearTimeout(wordTranslationTimer);
  state.selectedWord = {
    index, offset, anchorOffset: idiom.startOffset,
    startOffset: idiom.startOffset, endOffset: idiom.endOffset,
    text: state.english[index].text.slice(idiom.startOffset, idiom.end), idiom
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
  const words = [...cueText.matchAll(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)];
  const lastWord = words.find(word => word.index === endOffset);
  const selectedText = cueText.slice(startOffset, endOffset + (lastWord?.[0].length || text.length)).replace(/’/g, "'");
  const selected = { index, offset, anchorOffset, startOffset, endOffset, text: selectedText };
  state.selectedWord = selected;
  const refresh = () => { if (state.selectedWord === selected) renderWordSelection(); };
  const translate = () => {
    if (state.selectedWord === selected && !StudyTools.contextMeaning(selected.text, cueText)) ensureTranslation(selected.text).then(refresh).catch(refresh);
  };
  if (translationDelay) wordTranslationTimer = setTimeout(translate, translationDelay);
  else translate();
  renderWordSelection();
}

function appendSelectableWords(line, text, index) {
  let end = 0;
  const idioms = state.english[index].idioms;
  for (const match of text.matchAll(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)) {
    line.append(document.createTextNode(text.slice(end, match.index)));
    const word = document.createElement('button');
    word.type = 'button';
    word.className = 'subtitle-word';
    const idiom = idioms.find(item => match.index >= item.startOffset && match.index <= item.endOffset);
    if (idiom) word.classList.add('idiom-candidate');
    word.dataset.offset = match.index;
    word.textContent = match[0];
    word.setAttribute('aria-pressed', 'false');
    word.setAttribute('aria-label', idiom ? `${text.slice(idiom.startOffset, idiom.end)} deyim adayının Türkçe anlamı` : `${match[0]} kelimesinin Türkçe anlamı`);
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

function renderTranscript() {
  const list = $('transcript');
  const indices = visibleIndices();
  const pageSize = 200;
  const start = Math.floor(Math.max(0, indices.indexOf(state.current)) / pageSize) * pageSize;
  const matches = indices.slice(start, start + pageSize).map(index => ({ cue: state.english[index], index }));
  const fragment = document.createDocumentFragment();
  const pageButton = (text, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'transcript-page';
    button.textContent = text;
    button.addEventListener('click', () => selectLine(index, false));
    fragment.append(button);
  };
  if (start > 0) pageButton('↑ Önceki cümleleri göster', indices[start - 1]);
  for (const { cue, index } of matches) {
    const row = document.createElement('div');
    row.className = 'transcript-entry';
    if (index === state.current) row.classList.add('is-current');
    row.dataset.index = index;
    row.setAttribute('role', 'listitem');
    const button = document.createElement('div');
    button.className = 'transcript-row';
    if (index === state.current) button.classList.add('active');
    const time = document.createElement('button');
    time.type = 'button';
    time.setAttribute('aria-label', `${fmt(cue.start)} cümlesine git`);
    time.className = 'transcript-time';
    time.textContent = fmt(cue.start);
    const line = document.createElement('span');
    line.className = 'transcript-text';
    appendSelectableWords(line, cue.text, index);
    const mark = document.createElement('span');
    mark.className = 'transcript-mark';
    mark.textContent = state.visited.has(index) ? '✓' : '↗';
    button.append(time, line, mark);
    button.addEventListener('click', () => selectLine(index, false));
    const actions = document.createElement('div');
    actions.className = 'inline-actions';
    const listen = document.createElement('button');
    listen.type = 'button';
    listen.textContent = '▶ Dinle';
    listen.setAttribute('aria-label', `${fmt(cue.start)} satırını dinle`);
    listen.addEventListener('click', () => speakText(cue.text, listen));
    const phrase = document.createElement('button');
    phrase.type = 'button';
    phrase.className = 'phrase-select';
    phrase.textContent = 'İfade seç';
    phrase.addEventListener('click', () => {
      selectLine(index, false);
      state.phraseMode = !state.phraseMode;
      if (state.phraseMode) {
        clearTimeout(wordTranslationTimer);
        state.selectedWord = null;
      }
      renderWordSelection();
    });
    const bookmark = document.createElement('button');
    bookmark.type = 'button';
    bookmark.className = 'bookmark-button';
    bookmark.textContent = isBookmarked(cue) ? '★ İşaretli' : '☆ Sonra bak';
    bookmark.setAttribute('aria-pressed', String(Boolean(isBookmarked(cue))));
    bookmark.addEventListener('click', () => toggleBookmark(index));
    const more = document.createElement('details');
    more.className = 'row-more';
    const summary = document.createElement('summary');
    summary.textContent = 'Diğer';
    summary.setAttribute('aria-label', 'İfade seçimi ve cümle işaretleme');
    more.append(summary, phrase, bookmark);
    actions.append(listen, more);
    const answer = document.createElement('p');
    answer.className = 'inline-translation hidden';
    answer.setAttribute('role', 'status');
    const fallback = document.createElement('a');
    fallback.className = 'inline-fallback hidden';
    fallback.textContent = 'Google Çeviri’de aç ↗';
    fallback.target = '_blank';
    fallback.rel = 'noopener noreferrer';
    const meaning = document.createElement('p');
    meaning.className = 'word-meaning hidden';
    meaning.setAttribute('role', 'status');
    row.append(button, actions, meaning, answer, fallback);
    fragment.append(row);
  }
  if (start + pageSize < indices.length) pageButton('↓ Sonraki cümleleri göster', indices[start + pageSize]);
  if (!matches.length) {
    const empty = document.createElement('p');
    empty.className = 'transcript-empty';
    empty.textContent = state.onlyBookmarks ? 'Bu filtrede işaretli cümle yok. Tüm cümlelere dönüp Sonra bak ile işaretleyebilirsin.' : 'Bu aramayla eşleşen altyazı bulunamadı.';
    fragment.append(empty);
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
  $('study').scrollIntoView({ block: 'start' });
}
$('start-button').addEventListener('click', startStudy);
$('resume-button').addEventListener('click', startStudy);
$('subtitle-search').addEventListener('input', () => { if (state.english) { renderTranscript(); updateProgress(); } });
$('all-lines').addEventListener('click', () => { if (state.english) setFilter(false); });
$('marked-lines').addEventListener('click', () => { if (state.english) setFilter(true); });
$('combine-sentences').addEventListener('change', event => changeGrouping(event.target.checked));
$('jump-form').addEventListener('submit', event => {
  event.preventDefault();
  if (!state.english?.length) return;
  const seconds = parseJumpTime($('jump-time').value);
  if (seconds === null) { $('browse-status').textContent = 'Dakikayı 12:30 veya 01:12:30 biçiminde yaz.'; return; }
  jumpToTime(seconds);
});
$('new-files').addEventListener('click', () => {
  stopSpeech();
  document.body.classList.remove('studying');
  updateResumeCard();
  $('study').classList.add('hidden');
  document.querySelector('.workspace').scrollIntoView({ behavior: 'smooth', block: 'center' });
  $('english-file').focus({ preventScroll: true });
  $('start-button').textContent = 'Çalışmaya dön →';
});
$('prev-button').addEventListener('click', () => moveLine(-1));
$('next-button').addEventListener('click', () => moveLine(1));

function speak() {
  const row = $('transcript').querySelector(`[data-index="${state.current}"]`);
  if (row) speakText(state.english[state.current].text, row.querySelector('.inline-actions button:first-child'));
}

function speakText(text, button) {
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
  utterance.rate = [0.65,0.85,1,1.15].includes(rate) ? rate : 0.85;
  const voice = speechSynthesis.getVoices().find(item => item.lang.toLowerCase().startsWith('en'));
  if (voice) utterance.voice = voice;
  $('stop-speech').disabled = false;
  $('speech-status').textContent = 'Seslendiriliyor.';
  const finish = () => {
    if (version !== speechVersion) return;
    $('stop-speech').disabled = true;
    $('speech-status').textContent = 'Seslendirme tamamlandı.';
  };
  utterance.onend = finish;
  utterance.onerror = () => {
    if (version !== speechVersion) return;
    $('stop-speech').disabled = true;
    $('speech-status').textContent = 'Seslendirme başlatılamadı.';
  };
  speechSynthesis.speak(utterance);
}
function stopSpeech() {
  speechVersion++;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  $('stop-speech').disabled = true;
  $('speech-status').textContent = 'Seslendirme durduruldu.';
}
$('stop-speech').addEventListener('click', stopSpeech);
$('speech-rate').addEventListener('change', stopSpeech);
$('transcript').addEventListener('scroll', positionWordMeaning);
window.addEventListener('resize', positionWordMeaning);

function moveWord(direction, extend = false) {
  const cue = state.english?.[state.current];
  if (!cue) return;
  const words = [...cue.text.matchAll(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)];
  if (!words.length) return;
  const selected = state.selectedWord;
  const current = selected?.index === state.current ? words.findIndex(word => word.index === selected.offset) : -1;
  const next = current < 0 ? (direction > 0 ? 0 : words.length - 1) : current + direction;
  if (next < 0 || next >= words.length) return;
  const word = words[next];
  const idiom = !extend && cue.idioms.find(item => word.index >= item.startOffset && word.index <= item.endOffset);
  if (idiom) selectIdiom(state.current, word.index, idiom);
  else selectWord(state.current, word.index, word[0], 180, extend);
  $('transcript').querySelector(`[data-index="${state.current}"] [data-offset="${word.index}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

document.addEventListener('keydown', event => {
  if ($('study').classList.contains('hidden') || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName) || document.activeElement.isContentEditable || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === '/') {
    event.preventDefault();
    const tools = document.querySelector('.study-tools');
    if (tools) tools.open = true;
    $('subtitle-search').focus();
    return;
  }
  if (event.key === 'Escape') {
    state.selectedWord = null;
    state.phraseMode = false;
    renderWordSelection();
    stopSpeech();
    return;
  }
  if (['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(event.key)) {
    event.preventDefault();
    if (event.repeat && ['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    if (event.key === 'ArrowRight') moveWord(1, event.shiftKey);
    if (event.key === 'ArrowLeft') moveWord(-1, event.shiftKey);
    if (event.key === 'ArrowDown') moveLine(1);
    if (event.key === 'ArrowUp') moveLine(-1);
  }
  if (event.code === 'Space' && document.activeElement.tagName !== 'BUTTON') { event.preventDefault(); speak(); }
});

function restoreTranslations(saved) {
  for (const entry of Array.isArray(saved.translations) ? saved.translations.slice(-300) : []) {
    if (Array.isArray(entry) && typeof entry[0] === 'string' && entry[0].length <= 1000 && typeof entry[1]?.text === 'string' && entry[1].text.length <= 10000) {
      const result = { text: entry[1].text, source: entry[1].source === 'device' ? 'device' : 'online' };
      state.translations.set(entry[0], result);
      cacheTranslation(entry[0], result);
    }
  }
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
  $('resume-position').textContent = `${state.current + 1} / ${state.english.length}. cümle · ${fmt(state.english[state.current].start)} · ${state.visited.size} cümle gezildi`;
}
function adoptSavedStudy(saved) {
  state.rawCues = saved.rawCues || saved.cues;
  state.combined = saved.rawCues ? saved.combined !== false : false;
  state.english = StudyTools.groupCues(state.rawCues, state.combined).map(cue => ({ ...cue, idioms: findIdiomMatches(cue.text) }));
  state.current = Math.min(saved.current, state.english.length - 1);
  state.visited = new Set(saved.visited.filter(i => i < state.english.length));
  state.bookmarks = new Set((Array.isArray(saved.bookmarks) ? saved.bookmarks : []).filter(i => Number.isInteger(i) && i >= 0 && i < state.rawCues.length));
}
$('forget-session').addEventListener('click', () => {
  loadVersion++;
  clearTimeout(saveTimer);
  clearTimeout(prefetchTimer);
  clearTimeout(wordTranslationTimer);
  invalidateSession();
  state.english = null;
  state.rawCues = null;
  state.selectedWord = null;
  state.expandedIndex = null;
  state.bookmarks.clear();
  state.visited.clear();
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
  $('english-name').textContent = 'Dosya seç veya buraya bırak';
  $('start-button').disabled = true;
  $('upload-message').textContent = 'Kayıt silindi. Yeni bir altyazı yükleyebilirsin.';
  updateResumeCard();
});
window.addEventListener('pagehide', saveSession);
function persistVocabulary() {
  try {
    localStorage.setItem(StudyTools.vocabularyKey, JSON.stringify(vocabulary));
    $('vocabulary-status').textContent = 'Kelime listen bu tarayıcıda kaydedildi.';
  } catch { $('vocabulary-status').textContent = 'Kayıt kullanılamıyor. Kelime listendeki değişiklikler yalnızca bu oturumda tutuluyor.'; }
}
function addVocabulary(selected, meaning) {
  const cue = state.english?.[selected.index];
  if (!cue || state.selectedWord !== selected) return;
  if (!meaning || vocabulary.some(entry => entry.term.toLowerCase() === selected.text.toLowerCase() && entry.sentence === cue.text)) return;
  if (vocabulary.length >= 2000) {
    $('vocabulary-status').textContent = 'Liste 2000 kayda ulaştı. Yeni kelime eklemek için bazı kayıtları kaldır.';
    $('vocabulary-panel').open = true;
    return;
  }
  vocabulary.push({ term: selected.text, meaning, sentence: cue.text, start: cue.start, fileName });
  persistVocabulary();
  renderVocabulary();
  renderWordSelection();
}
function renderVocabulary() {
  $('vocabulary-count').textContent = vocabulary.length;
  const query = $('vocabulary-search').value.trim().toLocaleLowerCase('tr');
  const matches = vocabulary.filter(entry => `${entry.term} ${entry.meaning} ${entry.sentence}`.toLocaleLowerCase('tr').includes(query));
  const children = [];
  for (const entry of [...matches].reverse()) {
    const item = document.createElement('article');
    item.className = 'vocabulary-entry';
    const title = document.createElement('strong');
    title.textContent = entry.term;
    const meaning = document.createElement('p');
    meaning.className = 'vocabulary-meaning';
    meaning.textContent = entry.meaning;
    const sentence = document.createElement('blockquote');
    sentence.textContent = entry.sentence;
    const source = document.createElement('p');
    source.className = 'vocabulary-source';
    source.textContent = `${entry.fileName} · ${fmt(entry.start)}`;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Kaldır';
    remove.setAttribute('aria-label', `${entry.term} kaydını kelime listesinden kaldır`);
    remove.addEventListener('click', () => {
      vocabulary = vocabulary.filter(item => item !== entry);
      persistVocabulary();
      renderVocabulary();
      if (state.english) renderWordSelection();
    });
    item.append(title, meaning, sentence, source, remove);
    children.push(item);
  }
  if (!children.length) {
    const empty = document.createElement('p');
    empty.className = 'vocabulary-empty';
    empty.textContent = query ? 'Bu aramayla eşleşen kayıt yok.' : 'Bir kelime veya ifade seçip Kelime listeme ekle düğmesine dokun. Anlamı ve cümlesi burada saklanır.';
    children.push(empty);
  }
  $('vocabulary-list').replaceChildren(...children);
}
function applyReadingSettings() {
  const dark = readingSettings.theme === 'dark' || (readingSettings.theme === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.style.setProperty('--reading-size', `${readingSettings.fontSize}px`);
  document.documentElement.style.setProperty('--reading-leading', String(readingSettings.lineHeight));
  $('reading-theme').value = readingSettings.theme;
  $('reading-size').value = readingSettings.fontSize;
  $('reading-size-value').textContent = `${readingSettings.fontSize} px`;
  $('reading-spacing').value = String(readingSettings.lineHeight);
}
function saveReadingSettings() {
  readingSettings = { theme: $('reading-theme').value, fontSize: Number($('reading-size').value), lineHeight: Number($('reading-spacing').value) };
  applyReadingSettings();
  try { localStorage.setItem(StudyTools.settingsKey, JSON.stringify(readingSettings)); $('settings-status').textContent = ''; }
  catch { $('settings-status').textContent = 'Ayarlar yalnızca bu oturumda uygulanıyor.'; }
}
$('vocabulary-search').addEventListener('input', renderVocabulary);
for (const id of ['reading-theme', 'reading-size', 'reading-spacing']) $(id).addEventListener('input', saveReadingSettings);
window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change', () => { if (readingSettings.theme === 'system') applyReadingSettings(); });
try { vocabulary = StudyTools.readVocabulary(localStorage); readingSettings = StudyTools.readSettings(localStorage); } catch { /* Use session defaults if storage is unavailable. */ }
renderVocabulary();
applyReadingSettings();
restoreTranslationCache();
restoreSession();
