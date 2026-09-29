const state = { english: null, turkish: null, pairs: [], current: 0, learned: new Set(), revealed: false, offset: 0 };
const $ = (id) => document.getElementById(id);
const fmt = (seconds) => { const n = Math.floor(seconds); return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`; };

function parseTimestamp(value) {
  const match = value.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})$/);
  if (!match) return null;
  return Number(match[1] || 0) * 3600 + Number(match[2]) * 60 + Number(match[3]) + Number(match[4].padEnd(3, '0')) / 1000;
}

function parseSubtitles(content) {
  const blocks = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim().split(/\n\s*\n/);
  const cues = [];
  for (const block of blocks) {
    const lines = block.split('\n').map(x => x.trim());
    const timingIndex = lines.findIndex(x => x.includes('-->'));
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

function pairCues(english, turkish, offset = 0) {
  return english.map(en => {
    let best = null, bestScore = -Infinity;
    for (const tr of turkish) {
      const trStart = tr.start + offset, trEnd = tr.end + offset;
      if (trStart > en.end + 5) break;
      if (trEnd < en.start - 5) continue;
      const overlap = Math.max(0, Math.min(en.end, trEnd) - Math.max(en.start, trStart));
      const midpointDistance = Math.abs((en.start + en.end) / 2 - (trStart + trEnd) / 2);
      const score = overlap * 3 - midpointDistance;
      if (score > bestScore) { best = tr; bestScore = score; }
    }
    return { ...en, translation: best && bestScore > -4 ? best.text : '' };
  });
}

function alignmentScore(english, turkish, offset) {
  let score = 0, j = 0;
  for (const en of english) {
    while (j + 1 < turkish.length && turkish[j + 1].start + offset <= en.start) j++;
    const distance = Math.min(
      Math.abs(en.start - (turkish[j].start + offset)),
      j + 1 < turkish.length ? Math.abs(en.start - (turkish[j + 1].start + offset)) : Infinity
    );
    score += Math.max(0, 1 - distance / 1.2);
  }
  return score;
}

function estimateOffset(english, turkish) {
  const sample = cues => cues.filter((_, i) => i % Math.max(1, Math.floor(cues.length / 350)) === 0);
  const en = sample(english), tr = turkish;
  let bestOffset = 0, bestScore = -1;
  for (let offset = -180; offset <= 180; offset += 0.5) {
    const score = alignmentScore(en, tr, offset);
    if (score > bestScore) { bestScore = score; bestOffset = offset; }
  }
  for (let offset = bestOffset - 0.5; offset <= bestOffset + 0.501; offset += 0.1) {
    const score = alignmentScore(en, tr, offset);
    if (score > bestScore) { bestScore = score; bestOffset = offset; }
  }
  return { offset: Math.round(bestOffset * 10) / 10, score: bestScore, baseline: alignmentScore(en, tr, 0), sampleSize: en.length };
}

function updateSyncStatus(message = '') {
  if (!state.english || !state.turkish) return;
  const pairs = pairCues(state.english, state.turkish, state.offset);
  const matched = pairs.filter(pair => pair.translation).length;
  $('sync-status').textContent = `${message}${message ? ' · ' : ''}${matched} / ${pairs.length} İngilizce satırın Türkçe karşılığı bulundu.`;
  if (state.pairs.length) { state.pairs = pairs; render(); }
}

async function handleFile(kind, file) {
  if (!file) return;
  if (!/\.(srt|vtt)$/i.test(file.name)) {
    $('upload-message').textContent = 'Lütfen .srt veya .vtt uzantılı bir dosya seç.';
    return;
  }
  try {
    const cues = parseSubtitles(await file.text());
    if (!cues.length) throw new Error('Dosyada okunabilir altyazı satırı bulunamadı.');
    state[kind] = cues;
    state.offset = 0;
    $('sync-offset').value = '0';
    $(`${kind}-name`).textContent = `${file.name} · ${cues.length} satır`;
    $(`${kind}-drop`).classList.add('ready');
    $('upload-message').textContent = state.english && state.turkish
      ? 'Dosyalar hazır. Çalışmaya başlayabilirsin.'
      : 'Güzel! Şimdi diğer dilin altyazısını ekle.';
    $('start-button').disabled = !(state.english && state.turkish);
    $('sync-panel').classList.toggle('hidden', !(state.english && state.turkish));
    updateSyncStatus();
  } catch (error) {
    state[kind] = null;
    $(`${kind}-drop`).classList.remove('ready');
    $(`${kind}-name`).textContent = 'Dosya seç veya buraya bırak';
    $('upload-message').textContent = error.message || 'Dosya okunamadı.';
    $('start-button').disabled = true;
    $('sync-panel').classList.add('hidden');
  }
}

$('apply-sync').addEventListener('click', () => {
  const offset = Number($('sync-offset').value);
  if (!Number.isFinite(offset) || Math.abs(offset) > 3600) {
    $('sync-status').textContent = 'Lütfen -3600 ile 3600 arasında bir saniye değeri gir.';
    return;
  }
  state.offset = offset;
  updateSyncStatus(`Türkçe altyazı ${offset > 0 ? '+' : ''}${offset.toFixed(1)} saniye kaydırıldı`);
});
$('sync-offset').addEventListener('keydown', e => { if (e.key === 'Enter') $('apply-sync').click(); });
$('auto-sync').addEventListener('click', () => {
  if (!state.english || !state.turkish) return;
  const result = estimateOffset(state.english, state.turkish);
  const minScore = Math.max(3, result.sampleSize * 0.05);
  if (result.score < minScore) {
    $('sync-status').textContent = 'Güvenilir bir otomatik kayma bulunamadı. Saniye değerini elle ayarlayabilirsin.';
    return;
  }
  state.offset = result.offset;
  $('sync-offset').value = String(result.offset);
  updateSyncStatus(`Otomatik tahmin: ${result.offset > 0 ? '+' : ''}${result.offset.toFixed(1)} saniye. Birkaç satırı kontrol et`);
});

for (const [kind, prefix] of [['english', 'english'], ['turkish', 'turkish']]) {
  $(`${prefix}-file`).addEventListener('change', e => handleFile(kind, e.target.files[0]));
  const zone = $(`${prefix}-drop`);
  zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('dragging'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('dragging'));
  zone.addEventListener('drop', e => {
    e.preventDefault(); zone.classList.remove('dragging');
    handleFile(kind, e.dataTransfer.files[0]);
  });
}

function render() {
  const cue = state.pairs[state.current];
  if (!cue) return;
  $('line-number').textContent = `CÜMLE ${String(state.current + 1).padStart(2, '0')} / ${state.pairs.length}`;
  $('line-time').textContent = fmt(cue.start);
  $('english-line').textContent = cue.text;
  $('turkish-line').textContent = cue.translation || 'Bu zaman aralığı için Türkçe çeviri bulunamadı.';
  $('turkish-line').classList.toggle('hidden', !state.revealed);
  $('reveal-button').setAttribute('aria-expanded', String(state.revealed));
  $('reveal-button').innerHTML = state.revealed ? 'Çeviriyi gizle <span>↑</span>' : 'Çeviriyi göster <span>↓</span>';
  $('prev-button').disabled = state.current === 0;
  $('next-button').disabled = state.current === state.pairs.length - 1;
  const learned = state.learned.has(state.current);
  $('learn-button').textContent = learned ? '✓ Öğrenildi' : '✓ Öğrendim';
  $('learn-button').classList.toggle('learned', learned);
  $('learn-button').setAttribute('aria-pressed', String(learned));
  $('progress-count').textContent = `${state.learned.size} / ${state.pairs.length}`;
  $('progress-bar').style.width = `${state.learned.size / state.pairs.length * 100}%`;
  const list = $('sentence-list');
  list.replaceChildren();
  state.pairs.forEach((pair, index) => {
    const item = document.createElement('button');
    item.type = 'button'; item.className = 'sentence-item'; item.setAttribute('role', 'listitem');
    if (index === state.current) item.classList.add('active');
    if (state.learned.has(index)) item.classList.add('done');
    const number = document.createElement('span'); number.className = 'sentence-index'; number.textContent = state.learned.has(index) ? '✓' : String(index + 1);
    const preview = document.createElement('span'); preview.className = 'sentence-preview'; preview.textContent = pair.text;
    item.append(number, preview);
    item.addEventListener('click', () => goTo(index));
    list.append(item);
  });
  list.querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function goTo(index) {
  if (index < 0 || index >= state.pairs.length) return;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  state.current = index; state.revealed = false; render();
}

$('start-button').addEventListener('click', () => {
  state.pairs = pairCues(state.english, state.turkish, state.offset);
  if (!state.pairs.length) return;
  state.current = 0; state.learned.clear(); state.revealed = false;
  $('study').classList.remove('hidden'); render();
  $('study').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
$('new-files').addEventListener('click', () => document.querySelector('.workspace').scrollIntoView({ behavior: 'smooth' }));
$('prev-button').addEventListener('click', () => goTo(state.current - 1));
$('next-button').addEventListener('click', () => goTo(state.current + 1));
$('learn-button').addEventListener('click', () => { state.learned.has(state.current) ? state.learned.delete(state.current) : state.learned.add(state.current); render(); });
$('reveal-button').addEventListener('click', () => { state.revealed = !state.revealed; render(); });
$('listen-button').addEventListener('click', speak);
function speak() {
  if (!('speechSynthesis' in window)) { $('listen-button').textContent = 'Bu tarayıcıda seslendirme yok'; return; }
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(state.pairs[state.current].text);
  utterance.lang = 'en-US'; utterance.rate = 0.85;
  const voice = speechSynthesis.getVoices().find(v => v.lang.toLowerCase().startsWith('en'));
  if (voice) utterance.voice = voice;
  speechSynthesis.speak(utterance);
}
document.addEventListener('keydown', e => {
  if ($('study').classList.contains('hidden') || ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
  if (e.key === 'ArrowRight') { e.preventDefault(); goTo(state.current + 1); }
  if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(state.current - 1); }
  if (e.key.toLowerCase() === 't') { state.revealed = !state.revealed; render(); }
  if (e.code === 'Space' && document.activeElement.tagName !== 'BUTTON') { e.preventDefault(); speak(); }
});
