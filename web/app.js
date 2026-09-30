const state = {
  english: null,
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
function saveSession() {
  if (!state.english) return;
  try {
    localStorage.setItem(StudyTools.sessionKey, JSON.stringify({ fileName, current: state.current, visited: [...state.visited],
      cues: state.english.map(({ start, end, text }) => ({ start, end, text })),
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
  return Number(match[1] || 0) * 3600 + Number(match[2]) * 60 + Number(match[3]) + Number(match[4].padEnd(3, '0')) / 1000;
}

function parseSubtitles(content) {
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
    const text = lines.slice(timingIndex + 1).join(' ')
      .replace(/<[^>]*>/g, '').replace(/\{\\[^}]*\}/g, '')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/\s+/g, ' ').trim();
    if (text) cues.push({ start, end, text });
  }
  return cues.sort((a, b) => a.start - b.start);
}

async function handleFile(file) {
  if (!file) return;
  const loading = ++loadVersion;
  if (!/\.(srt|vtt)$/i.test(file.name)) {
    $('upload-message').textContent = 'Lütfen .srt veya .vtt uzantılı bir dosya seç.';
    return;
  }
  try {
    const cues = parseSubtitles(await file.text());
    if (loading !== loadVersion) return;
    if (!cues.length) throw new Error('Dosyada okunabilir altyazı satırı bulunamadı.');
    state.english = cues.map(cue => ({ ...cue, idioms: findIdiomMatches(cue.text) }));
    sessionVersion++;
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
    if (saved && JSON.stringify(saved.cues) === JSON.stringify(cues)) {
      state.current = saved.current;
      state.visited = new Set(saved.visited);
      restoreTranslations(saved);
    }
    $('study').classList.add('hidden');
    $('english-name').textContent = `${file.name} · ${cues.length} satır`;
    $('english-drop').classList.add('ready');
    $('upload-message').textContent = 'Dosya hazır. Çalışmaya başlayabilirsin.';
    $('start-button').disabled = false;
    $('start-button').textContent = state.visited.size ? 'Kaldığın yerden devam et →' : 'Çalışmaya başla →';
    scheduleSave();
  } catch (error) {
    if (loading !== loadVersion) return;
    sessionVersion++;
    clearTimeout(prefetchTimer);
    state.inFlight.clear();
    state.english = null;
    document.body.classList.remove('studying');
    $('study').classList.add('hidden');
    $('english-drop').classList.remove('ready');
    $('english-name').textContent = 'Dosya seç veya buraya bırak';
    $('upload-message').textContent = error.message || 'Dosya okunamadı.';
    $('start-button').disabled = true;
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
    const timeout = setTimeout(() => controller.abort(), 12000);
    let data;
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error(`Çeviri servisi yanıt vermedi (${response.status}).`);
      data = await response.json();
    } finally {
      clearTimeout(timeout);
    }
    if (Number(data.responseStatus) !== 200 || !data.responseData?.translatedText) {
      throw new Error('Çeviri servisi şu anda yanıt veremiyor.');
    }
    const decoder = document.createElement('textarea');
    decoder.innerHTML = data.responseData.translatedText;
    results.push(decoder.value.trim());
  }
  return results.join(' ');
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
  if (state.inFlight.has(text)) return state.inFlight.get(text);
  state.errors.delete(text);
  const version = sessionVersion;
  const request = translateSentence(text)
    .then(result => { if (version === sessionVersion) { state.translations.set(text, result); scheduleSave(); } return result; })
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
  $('progress-count').textContent = `${state.visited.size} görüldü`;
  $('progress-bar').style.width = `${state.visited.size / state.english.length * 100}%`;
  const progress = $('progress-bar').parentElement;
  progress.setAttribute('role', 'progressbar');
  progress.setAttribute('aria-label', 'Görülen altyazı satırları');
  progress.setAttribute('aria-valuemin', '0');
  progress.setAttribute('aria-valuemax', String(state.english.length));
  progress.setAttribute('aria-valuenow', String(state.visited.size));
  $('prev-button').disabled = state.current === 0;
  $('next-button').disabled = state.current === state.english.length - 1;
}

function updateBrowseStatus() {
  const query = $('subtitle-search').value.trim().toLocaleLowerCase('en');
  const matchCount = query ? state.english.filter(cue => cue.text.toLocaleLowerCase('en').includes(query)).length : state.english.length;
  $('browse-status').textContent = `${matchCount}${query ? ' sonuç' : ' satır'} · ${state.visited.size} görüldü · Satıra dokun veya İlerle ile devam et`;
}

function renderInlineTranslation(index) {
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
    answer.textContent = 'Çeviri alınamadı.';
    fallback.href = `https://translate.google.com/?sl=en&tl=tr&text=${encodeURIComponent(text)}&op=translate`;
    fallback.classList.remove('hidden');
  } else answer.textContent = 'Çevriliyor…';
}

function selectLine(index, scroll = true) {
  if (!state.english || index < 0 || index >= state.english.length) return;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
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
    $('subtitle-search').value = '';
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
  ensureTranslation(state.english[index].text).then(() => renderInlineTranslation(index)).catch(() => renderInlineTranslation(index));
  scheduleSave();
  schedulePrefetch();
  if (scroll) row?.scrollIntoView({ block: 'center' });
}

function renderWordSelection() {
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
    : contextual ? `${selected.text} — ${contextual} · Cümledeki ipuçlarına göre olası anlam`
    : `${selected.text} — ${result ? result.text : state.errors.has(selected.text) ? 'Çeviri alınamadı. Seçimi tekrar yap.' : 'Çevriliyor…'} · Bağlam için aşağıdaki cümle çevirisini incele.`;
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
  const query = $('subtitle-search').value.trim().toLocaleLowerCase('en');
  const matches = state.english.map((cue, index) => ({ cue, index }))
    .filter(({ cue }) => cue.text.toLocaleLowerCase('en').includes(query));
  const fragment = document.createDocumentFragment();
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
    button.addEventListener('click', () => selectLine(index));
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
    actions.append(listen, phrase);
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
  if (!matches.length) {
    const empty = document.createElement('p');
    empty.className = 'transcript-empty';
    empty.textContent = 'Bu aramayla eşleşen altyazı bulunamadı.';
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

$('start-button').addEventListener('click', () => {
  if (!state.english?.length) return;
  state.expandedIndex = null;
  state.selectedWord = null;
  state.phraseMode = false;
  $('study').classList.remove('hidden');
  document.body.classList.add('studying');
  $('subtitle-search').value = '';
  $('jump-time').value = '';
  renderTranscript();
  selectLine(state.current, false);
  $('study').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
$('subtitle-search').addEventListener('input', () => { if (state.english) renderTranscript(); });
$('jump-form').addEventListener('submit', event => {
  event.preventDefault();
  if (!state.english?.length) return;
  const seconds = parseJumpTime($('jump-time').value);
  if (seconds === null) { $('browse-status').textContent = 'Dakikayı 12:30 veya 01:12:30 biçiminde yaz.'; return; }
  jumpToTime(seconds);
});
$('new-files').addEventListener('click', () => {
  document.body.classList.remove('studying');
  document.querySelector('.workspace').scrollIntoView({ behavior: 'smooth', block: 'center' });
  $('english-file').focus({ preventScroll: true });
  $('start-button').textContent = 'Çalışmaya dön →';
});
$('prev-button').addEventListener('click', () => selectLine(state.current - 1));
$('next-button').addEventListener('click', () => selectLine(state.current + 1));

function speak() {
  const row = $('transcript').querySelector(`[data-index="${state.current}"]`);
  if (row) speakText(state.english[state.current].text, row.querySelector('.inline-actions button:first-child'));
}

function speakText(text, button) {
  if (!('speechSynthesis' in window)) {
    button.textContent = 'Seslendirme yok';
    return;
  }
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  utterance.rate = 0.85;
  const voice = speechSynthesis.getVoices().find(item => item.lang.toLowerCase().startsWith('en'));
  if (voice) utterance.voice = voice;
  speechSynthesis.speak(utterance);
}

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
  if (event.key === '/') { event.preventDefault(); $('subtitle-search').focus(); return; }
  if (['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(event.key)) {
    event.preventDefault();
    if (event.repeat && ['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    if (event.key === 'ArrowRight') moveWord(1, event.shiftKey);
    if (event.key === 'ArrowLeft') moveWord(-1, event.shiftKey);
    if (event.key === 'ArrowDown') selectLine(state.current + 1);
    if (event.key === 'ArrowUp') selectLine(state.current - 1);
  }
  if (event.code === 'Space' && document.activeElement.tagName !== 'BUTTON') { event.preventDefault(); speak(); }
});

function restoreTranslations(saved) {
  for (const entry of Array.isArray(saved.translations) ? saved.translations : []) {
    if (Array.isArray(entry) && typeof entry[0] === 'string' && typeof entry[1]?.text === 'string') state.translations.set(entry[0], entry[1]);
  }
}
function restoreSession() {
  let saved;
  try { saved = StudyTools.readSession(localStorage); } catch { return; }
  if (!saved) return;
  state.english = saved.cues.map(cue => ({ ...cue, idioms: findIdiomMatches(cue.text) }));
  state.current = saved.current;
  state.visited = new Set(saved.visited);
  fileName = typeof saved.fileName === 'string' ? saved.fileName : 'Son altyazı';
  restoreTranslations(saved);
  $('study-filename').textContent = fileName;
  $('english-name').textContent = `${fileName} · ${state.english.length} satır`;
  $('english-drop').classList.add('ready');
  $('start-button').disabled = false;
  $('start-button').textContent = 'Kaldığın yerden devam et →';
  $('upload-message').textContent = `Son çalışman hazır. ${state.current + 1}. satırdan devam edebilirsin.`;
  $('forget-session').classList.remove('hidden');
}
$('forget-session').addEventListener('click', () => {
  clearTimeout(saveTimer);
  clearTimeout(prefetchTimer);
  sessionVersion++;
  state.english = null;
  state.translations.clear();
  state.inFlight.clear();
  try { localStorage.removeItem(StudyTools.sessionKey); } catch { /* Storage may be disabled. */ }
  document.body.classList.remove('studying');
  $('study').classList.add('hidden');
  $('forget-session').classList.add('hidden');
  $('english-drop').classList.remove('ready');
  $('english-file').value = '';
  $('english-name').textContent = 'Dosya seç veya buraya bırak';
  $('start-button').disabled = true;
  $('upload-message').textContent = 'Kayıt silindi. Yeni bir altyazı yükleyebilirsin.';
});
window.addEventListener('pagehide', saveSession);
restoreSession();
