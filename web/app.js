const state = {
  english: null,
  current: 0,
  mode: 'browse',
  visited: new Set(),
  expanded: new Set(),
  revealed: false,
  translations: new Map(),
  inFlight: new Map(),
  errors: new Map()
};
const $ = id => document.getElementById(id);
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
  if (!/\.(srt|vtt)$/i.test(file.name)) {
    $('upload-message').textContent = 'Lütfen .srt veya .vtt uzantılı bir dosya seç.';
    return;
  }
  try {
    const cues = parseSubtitles(await file.text());
    if (!cues.length) throw new Error('Dosyada okunabilir altyazı satırı bulunamadı.');
    state.english = cues;
    state.current = 0;
    state.visited.clear();
    state.expanded.clear();
    state.revealed = false;
    state.translations.clear();
    state.errors.clear();
    $('study').classList.add('hidden');
    $('english-name').textContent = `${file.name} · ${cues.length} satır`;
    $('english-drop').classList.add('ready');
    $('upload-message').textContent = 'Dosya hazır. Çalışmaya başlayabilirsin.';
    $('start-button').disabled = false;
  } catch (error) {
    state.english = null;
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
  const request = translateSentence(text)
    .then(result => { state.translations.set(text, result); return result; })
    .catch(error => { state.errors.set(text, error); throw error; })
    .finally(() => {
      state.inFlight.delete(text);
      if (state.english?.[state.current]?.text === text && state.revealed) renderTranslation();
    });
  state.inFlight.set(text, request);
  return request;
}

function renderTranslation() {
  const text = state.english?.[state.current]?.text;
  const line = $('turkish-line');
  const note = $('translation-note');
  const fallback = $('translation-fallback');
  $('reveal-button').setAttribute('aria-expanded', String(state.revealed));
  $('reveal-button').innerHTML = state.revealed ? 'Çeviriyi gizle <span>↑</span>' : 'Türkçeye çevir <span>↓</span>';
  line.classList.toggle('hidden', !state.revealed);
  note.classList.add('hidden');
  fallback.classList.add('hidden');
  if (!state.revealed || !text) return;
  const result = state.translations.get(text);
  if (result) {
    line.textContent = result.text;
    note.textContent = result.source === 'device'
      ? 'Tarayıcının yerel çeviri modeli kullanıldı.'
      : 'MyMemory üzerinden çevrildi; yalnızca bu cümle gönderildi.';
    note.classList.remove('hidden');
  } else if (state.errors.has(text)) {
    line.textContent = 'Çeviri alınamadı. Tekrar denemek için çeviriyi kapatıp aç.';
    fallback.href = `https://translate.google.com/?sl=en&tl=tr&text=${encodeURIComponent(text)}&op=translate`;
    fallback.classList.remove('hidden');
  } else {
    line.textContent = 'Çevriliyor…';
  }
}

function render() {
  const cue = state.english?.[state.current];
  if (!cue) return;
  if (state.mode === 'detail') state.visited.add(state.current);
  $('line-number').textContent = `CÜMLE ${String(state.current + 1).padStart(2, '0')} / ${state.english.length}`;
  $('line-time').textContent = fmt(cue.start);
  $('english-line').textContent = cue.text;
  renderTranslation();
  $('prev-button').disabled = state.current === 0;
  $('next-button').disabled = state.current === state.english.length - 1;
  updateProgress();
  const list = $('sentence-list');
  list.replaceChildren();
  state.english.forEach((item, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'sentence-item';
    button.setAttribute('role', 'listitem');
    if (index === state.current) button.classList.add('active');
    const number = document.createElement('span');
    number.className = 'sentence-index';
    number.textContent = state.visited.has(index) ? '✓' : String(index + 1);
    const preview = document.createElement('span');
    preview.className = 'sentence-preview';
    preview.textContent = item.text;
    button.append(number, preview);
    button.addEventListener('click', () => goTo(index));
    list.append(button);
  });
  list.querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function updateProgress() {
  $('progress-count').textContent = `${state.visited.size} / ${state.english.length}`;
  $('progress-bar').style.width = `${state.visited.size / state.english.length * 100}%`;
}

function updateBrowseStatus() {
  const query = $('subtitle-search').value.trim().toLocaleLowerCase('en');
  const matchCount = query ? state.english.filter(cue => cue.text.toLocaleLowerCase('en').includes(query)).length : state.english.length;
  $('browse-status').textContent = `${matchCount}${query ? ' sonuç' : ' satır'} · ${state.visited.size} görüldü · Satırdaki Çevir ve Dinle düğmelerini kullan`;
}

function renderInlineTranslation(index) {
  const row = $('transcript').querySelector(`[data-index="${index}"]`);
  if (!row) return;
  const expanded = state.expanded.has(index);
  const text = state.english[index].text;
  const answer = row.querySelector('.inline-translation');
  const fallback = row.querySelector('.inline-fallback');
  row.querySelector('.inline-translate').setAttribute('aria-expanded', String(expanded));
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

function toggleInlineTranslation(index) {
  if (state.expanded.has(index)) state.expanded.delete(index);
  else {
    state.expanded.add(index);
    state.visited.add(index);
    const row = $('transcript').querySelector(`[data-index="${index}"]`);
    if (row) row.querySelector('.transcript-mark').textContent = '✓';
    updateProgress();
    updateBrowseStatus();
    ensureTranslation(state.english[index].text).then(() => renderInlineTranslation(index)).catch(() => renderInlineTranslation(index));
  }
  renderInlineTranslation(index);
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
    row.dataset.index = index;
    row.setAttribute('role', 'listitem');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'transcript-row';
    if (index === state.current) button.classList.add('active');
    const time = document.createElement('span');
    time.className = 'transcript-time';
    time.textContent = fmt(cue.start);
    const line = document.createElement('span');
    line.className = 'transcript-text';
    line.textContent = cue.text;
    const mark = document.createElement('span');
    mark.className = 'transcript-mark';
    mark.textContent = state.visited.has(index) ? '✓' : '↗';
    button.append(time, line, mark);
    button.addEventListener('click', () => { goTo(index); setMode('detail'); });
    const actions = document.createElement('div');
    actions.className = 'inline-actions';
    const translate = document.createElement('button');
    translate.type = 'button';
    translate.className = 'inline-translate';
    translate.textContent = 'TR Çevir';
    translate.setAttribute('aria-expanded', String(state.expanded.has(index)));
    translate.setAttribute('aria-label', `${fmt(cue.start)} satırını Türkçeye çevir`);
    translate.addEventListener('click', () => toggleInlineTranslation(index));
    const listen = document.createElement('button');
    listen.type = 'button';
    listen.textContent = '▶ Dinle';
    listen.setAttribute('aria-label', `${fmt(cue.start)} satırını dinle`);
    listen.addEventListener('click', () => speakText(cue.text, listen));
    actions.append(translate, listen);
    const answer = document.createElement('p');
    answer.className = 'inline-translation hidden';
    answer.setAttribute('role', 'status');
    const fallback = document.createElement('a');
    fallback.className = 'inline-fallback hidden';
    fallback.textContent = 'Google Çeviri’de aç ↗';
    fallback.target = '_blank';
    fallback.rel = 'noopener noreferrer';
    row.append(button, actions, answer, fallback);
    fragment.append(row);
  }
  if (!matches.length) {
    const empty = document.createElement('p');
    empty.className = 'transcript-empty';
    empty.textContent = 'Bu aramayla eşleşen altyazı bulunamadı.';
    fragment.append(empty);
  }
  list.replaceChildren(fragment);
  for (const { index } of matches) if (state.expanded.has(index)) renderInlineTranslation(index);
  updateBrowseStatus();
}

function setMode(mode) {
  state.mode = mode;
  $('transcript').classList.toggle('hidden', mode !== 'browse');
  $('study-layout').classList.toggle('hidden', mode !== 'detail');
  $('browse-view').setAttribute('aria-pressed', String(mode === 'browse'));
  $('detail-view').setAttribute('aria-pressed', String(mode === 'detail'));
  if (mode === 'browse') renderTranscript();
  else render();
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
  goTo(index < 0 ? state.english.length - 1 : index);
  $('subtitle-search').value = '';
  setMode('browse');
  $('transcript').querySelector(`[data-index="${state.current}"]`)?.scrollIntoView({ block: 'center' });
  $('browse-status').textContent = `${fmt(seconds)} için en yakın satır: ${fmt(state.english[state.current].start)}`;
}

function goTo(index) {
  if (!state.english || index < 0 || index >= state.english.length) return;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  state.current = index;
  state.revealed = false;
  render();
}

function toggleTranslation() {
  state.revealed = !state.revealed;
  if (state.revealed) ensureTranslation(state.english[state.current].text).catch(() => {});
  renderTranslation();
}

$('start-button').addEventListener('click', () => {
  if (!state.english?.length) return;
  state.current = 0;
  state.visited.clear();
  state.expanded.clear();
  state.revealed = false;
  $('study').classList.remove('hidden');
  $('subtitle-search').value = '';
  $('jump-time').value = '';
  setMode('browse');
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
$('browse-view').addEventListener('click', () => setMode('browse'));
$('detail-view').addEventListener('click', () => setMode('detail'));
$('new-files').addEventListener('click', () => document.querySelector('.workspace').scrollIntoView({ behavior: 'smooth' }));
$('prev-button').addEventListener('click', () => goTo(state.current - 1));
$('next-button').addEventListener('click', () => goTo(state.current + 1));
$('reveal-button').addEventListener('click', toggleTranslation);
$('listen-button').addEventListener('click', speak);

function speak() {
  speakText(state.english[state.current].text, $('listen-button'));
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

document.addEventListener('keydown', event => {
  if ($('study').classList.contains('hidden') || ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
  if (event.key === '/') { event.preventDefault(); $('subtitle-search').focus(); return; }
  if (state.mode !== 'detail') return;
  if (event.key === 'ArrowRight') { event.preventDefault(); goTo(state.current + 1); }
  if (event.key === 'ArrowLeft') { event.preventDefault(); goTo(state.current - 1); }
  if (event.key.toLowerCase() === 't') toggleTranslation();
  if (event.code === 'Space' && document.activeElement.tagName !== 'BUTTON') { event.preventDefault(); speak(); }
});
