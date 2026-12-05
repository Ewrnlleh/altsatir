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
  episodeAnalysis = StudyTools.analyzeEpisode(state.english, (_text, index) => state.english[index].idioms);
  updateInsightsBadge();
}

async function prepareEnglishCues(rawCues, combine, cancelled) {
  const grouped = StudyTools.groupCues(rawCues, combine);
  const english = [];
  for (let start = 0; start < grouped.length; start += 75) {
    if (cancelled()) return null;
    for (const cue of grouped.slice(start, start + 75)) {
      english.push({ ...cue, idioms: findIdiomMatches(cue.text) });
    }
    await yieldToBrowser();
  }
  const steps = StudyTools.analyzeEpisodeSteps(english, (_text, index) => english[index].idioms);
  let step;
  do {
    if (cancelled()) return null;
    step = steps.next();
    if (!step.done) await yieldToBrowser();
  } while (!step.done);
  return { english, analysis: step.value, combine };
}

function applyPreparedCues(prepared) {
  state.combined = prepared.combine;
  state.english = prepared.english;
  episodeAnalysis = prepared.analysis;
  syncTurkishMatches();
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

function loadStudyDataset({ name, enCues, trCues = null, trName = '', syntheticTime = false }, existingVersion = null) {
  const version = existingVersion === null ? ++loadVersion : existingVersion;
  const saved = (() => { try { return StudyTools.readSession(localStorage); } catch { return null; } })();
  const matchingSaved = saved && JSON.stringify(saved.rawCues || saved.cues) === JSON.stringify(enCues) ? saved : null;
  const combine = matchingSaved ? (matchingSaved.rawCues ? matchingSaved.combined !== false : false) : state.combined;
  const finish = prepared => {
    if (version !== loadVersion) return;
    finishStudyDataset({ name, enCues, trCues, trName, syntheticTime }, matchingSaved, prepared);
  };
  if (enCues.length > 400 && typeof requestAnimationFrame === 'function') {
    showLoading('Sahne hazırlanıyor…');
    $('upload-message').textContent = 'Sahne hazırlanıyor…';
    $('paste-message').textContent = 'Sahne hazırlanıyor…';
    showUploadCharacter('thinking');
    return prepareEnglishCues(enCues, combine, () => version !== loadVersion).then(prepared => {
      if (prepared) finish(prepared);
    });
  }
  finish(null);
}

function finishStudyDataset({ name, enCues, trCues, trName, syntheticTime }, saved, prepared) {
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

  if (saved) {
    adoptSavedStudy(saved, prepared);
    restoreTranslations(saved);
  } else if (prepared) {
    applyPreparedCues(prepared);
  } else {
    rebuildEnglishCues(state.combined);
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
  hideLoading();
  startStudy();
}

async function handleFile(file) {
  if (!file) return;
  const loading = ++loadVersion;
  if (!/\.(srt|vtt)$/i.test(file.name)) {
    $('upload-message').textContent = 'Lütfen .srt veya .vtt uzantılı bir dosya seç.';
    hideLoading();
    showUploadCharacter('error');
    return;
  }
  try {
    if (file.size > StudyTools.limits.fileBytes) throw new Error('Altyazı dosyası çok büyük. En fazla 2 MB destekleniyor.');
    showLoading('Altyazı okunuyor…');
    $('upload-message').textContent = 'Altyazı okunuyor…';
    showUploadCharacter('thinking');
    const cues = parseSubtitles(await SubtitleCodec.read(file));
    if (loading !== loadVersion) return;
    if (!cues.length) throw new Error('Dosyada okunabilir altyazı satırı bulunamadı.');
    await loadStudyDataset({
      name: file.name,
      enCues: cues,
      trCues: pendingTurkishRaw,
      trName: pendingTurkishName,
      syntheticTime: false
    }, loading);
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
    hideLoading();
    showUploadCharacter('error');
    $('start-button').disabled = true;
    updateResumeCard();
  }
}

async function handleTurkishFile(file, insideStudy = false) {
  if (!file) return;
  const statusEl = insideStudy ? $('study-tr-status') : $('upload-message');
  if (!/\.(srt|vtt)$/i.test(file.name)) {
    statusEl.textContent = 'Türkçe altyazı için .srt veya .vtt dosyası seç.';
    if (!insideStudy) showUploadCharacter('error');
    return;
  }
  try {
    if (file.size > StudyTools.limits.fileBytes) throw new Error('Türkçe altyazı çok büyük (en fazla 2 MB).');
    statusEl.textContent = 'Türkçe altyazı okunuyor…';
    if (!insideStudy) showUploadCharacter('thinking');
    const cues = parseSubtitles(await SubtitleCodec.read(file));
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
      showUploadCharacter('happy');
    }
  } catch (error) {
    statusEl.textContent = error.message || 'Türkçe altyazı okunamadı.';
    if (!insideStudy) showUploadCharacter('error');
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

async function handlePastedText(rawText, rawTitle = '') {
  const text = (rawText || '').trim();
  if (!text) {
    $('paste-message').textContent = 'Lütfen önce İngilizce altyazı veya metin yapıştır.';
    return;
  }
  const loading = ++loadVersion;
  try {
    showLoading('Metin hazırlanıyor…');
    await new Promise(resolve => setTimeout(resolve, 0));
    if (loading !== loadVersion) return;
    const isSubtitle = text.includes('-->');
    const cues = isSubtitle ? parseSubtitles(text) : StudyTools.parsePlainText(text);
    if (!cues.length) throw new Error('Yapıştırılan metinde okunabilir cümle bulunamadı.');
    const title = rawTitle.trim() || (isSubtitle ? 'Yapıştırılan Altyazı' : 'Yapıştırılan Metin');
    await loadStudyDataset({
      name: title,
      enCues: cues,
      trCues: null,
      trName: '',
      syntheticTime: !isSubtitle
    }, loading);
  } catch (error) {
    if (loading !== loadVersion) return;
    hideLoading();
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
