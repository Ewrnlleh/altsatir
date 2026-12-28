const { wordPattern, plainWord: normalizeWord } = StudyTools;
const possessiveForms = new Set(['my', 'your', 'his', 'her', 'its', 'our', 'their']);
const verbForms = globalThis.VERB_FORMS || [];
const spokenForms = globalThis.SPOKEN_FORMS || {};

const separableObjectPronouns = new Set(['it', 'this', 'that', 'them', 'me', 'you', 'him', 'her', 'us']);
const separablePhrasals = new Set([
  'figure out', 'put off', 'look up', 'work out', 'break up', 'make up', 'calm down', 'check out',
  'cut off', 'drop off', 'get back', 'keep up', 'let down', 'leave out', 'mess up', 'pass out',
  'pay off', 'pick up', 'point out', 'pull off', 'set up', 'shut up', 'slow down', 'sort out',
  'take off', 'take over', 'turn down', 'turn up', 'wake up', 'wear out', 'bring up', 'hang up',
  'kick out', 'knock out', 'back up', 'blow up', 'cheer up', 'fill out', 'give away', 'give up',
  'hold back', 'lay off', 'line up', 'make out', 'pay back', 'pull over', 'put on', 'sign up',
  'think over', 'throw away', 'try on', 'turn around', 'talk through',
  'rule out', 'cover up', 'tip off', 'turn in', 'patch up', 'rat out', 'lock down', 'track down',
  'brush off', 'cut out', 'fill in', 'hand over', 'narrow down', 'talk over', 'wrap up', 'walk through',
  'turn on', 'turn off', 'shut down', 'screw up', 'hook up', 'ask out', 'put down', 'put out', 'put away',
  'put together', 'put through', 'take out', 'take back', 'take down', 'take on', 'call off', 'call back', 'let go',
  'hold up', 'leave alone', 'piss off', 'run over', 'talk into', 'tie up', 'lock up', 'keep away'
]);

const idiomsByFirstWord = new Map();
for (const entry of globalThis.SUBTITLE_IDIOMS || []) {
  const [phrase, meaning, category = 'idiom'] = entry;
  const words = [...phrase.matchAll(wordPattern)].map(match => normalizeWord(match[0]));
  if (!words.length) continue;
  const forms = verbForms.find(list => list.includes(words[0])) || [words[0]];
  const separable = category === 'phrasal' && words.length === 2 && separablePhrasals.has(phrase.toLowerCase());
  for (const form of forms) {
    const candidates = idiomsByFirstWord.get(form) || [];
    candidates.push({
      words: [form, ...words.slice(1)],
      canonical: phrase,
      meaning,
      category,
      allowComma: phrase.includes(','),
      separable
    });
    candidates.sort((a, b) => b.words.length - a.words.length);
    idiomsByFirstWord.set(form, candidates);
  }
}

const literalObject = /^ (?:the|an?|my|your|his|her|our|their|its|these|those|me|you|him|us|them|it|top|one|(?:this|that)(?! (?:week|month|year|time|morning|afternoon|evening|minute|second|instant)))\b/i;
const literalPlace = /^ (?:here|there)\b/i;

/** Sözcükler burada kalıp olarak değil, düz anlamıyla mı geçiyor? "Put it on the table" giymek, "What kind of man" biraz değildir. */
function isLiteralUse(phrase, text, start, end, split) {
  const after = text.slice(end).replace(/[’‘`]/g, "'").replace(/\s+/g, ' ');
  if (split && ((/ (?:on|off|in|over)$/.test(phrase) && literalObject.test(after)) || (/ (?:on|in|over)$/.test(phrase) && literalPlace.test(after)))) return true;
  const pattern = globalThis.IDIOM_LITERALS?.[phrase];
  return Boolean(pattern) && pattern.test(`${text.slice(0, start).replace(/[’‘`]/g, "'").replace(/\s+/g, ' ')}_${text.slice(start, end).replace(/\s+/g, ' ')}_${after}`);
}

function findIdiomMatches(text) {
  const words = [...text.matchAll(wordPattern)];
  const matches = [];
  const wordEnd = index => words[index].index + words[index][0].length;
  for (let i = 0; i < words.length;) {
    const candidates = idiomsByFirstWord.get(normalizeWord(words[i][0])) || [];
    let found = candidates.find(candidate => candidate.words.every((word, j) => {
      const current = words[i + j];
      if (!current) return false;
      const token = normalizeWord(current[0]);
      const matched = word === 'your' ? possessiveForms.has(token) : token === word;
      if (!matched) return false;
      if (j === 0) return true;
      const previous = words[i + j - 1];
      const separator = text.slice(previous.index + previous[0].length, current.index);
      return (candidate.allowComma ? /^[\s,-]+$/ : /^[\s-]+$/).test(separator);
    }) && !isLiteralUse(candidate.canonical, text, words[i].index, wordEnd(i + candidate.words.length - 1), false));
    let span = found ? found.words.length : 0;
    if (!found && words[i + 2] && separableObjectPronouns.has(normalizeWord(words[i + 1][0]))) {
      const sep1 = text.slice(words[i].index + words[i][0].length, words[i + 1].index);
      const sep2 = text.slice(words[i + 1].index + words[i + 1][0].length, words[i + 2].index);
      if (/^\s+$/.test(sep1) && /^\s+$/.test(sep2)) {
        const thirdToken = normalizeWord(words[i + 2][0]);
        found = candidates.find(candidate => candidate.separable && candidate.words[1] === thirdToken && !isLiteralUse(candidate.canonical, text, words[i].index, wordEnd(i + 2), true));
        if (found) span = 3;
      }
    }
    if (!found) { i++; continue; }
    const last = words[i + span - 1];
    matches.push({
      startOffset: words[i].index,
      endOffset: last.index,
      end: last.index + last[0].length,
      meaning: found.meaning,
      category: found.category,
      canonical: found.canonical
    });
    i += span;
  }
  return matches;
}

const fmtOffset = seconds => `${seconds > 0 ? '+' : ''}${seconds.toFixed(1).replace('.', ',')} sn`;
const fmt = seconds => {
  const n = Math.max(0, Math.floor(seconds));
  const h = Math.floor(n / 3600);
  const m = Math.floor((n % 3600) / 60);
  const s = n % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

/** Kesirsiz saniye ile "00:00:01, 000" ve "00:00:01:000" gibi yaygın yazım hataları da okunur. */
function parseTimestamp(value) {
  const match = value.trim().match(/^(?:(\d+)\s*:\s*)?(\d{1,2})\s*:\s*(\d{1,2})(?:\s*[,.:]\s*(\d{1,3}))?$/);
  if (!match) return null;
  if (Number(match[2]) > 59 || Number(match[3]) > 59) return null;
  const seconds = Number(match[1] || 0) * 3600 + Number(match[2]) * 60 + Number(match[3]) + Number((match[4] || '').padEnd(3, '0')) / 1000;
  return Number.isFinite(seconds) && seconds <= StudyTools.limits.maxTime ? seconds : null;
}

const timeLinePattern = /^([\d:,.\s]{0,24}\d)\s*[-–—]+\s*>\s*((?:\d+\s*:\s*)?\d{1,2}\s*:\s*\d{1,2}(?:\s*[,.:]\s*\d{1,3})?)(?!\S)/;

/** Zaman satırındaki { start, end }; okunamıyorsa null. */
function parseTimeLine(line) {
  const match = line.match(timeLinePattern);
  if (!match) return null;
  const start = parseTimestamp(match[1]);
  let end = parseTimestamp(match[2]);
  if (start === null || end === null) return null;
  // Saniyenin kesri yazılmamışsa bir saniyeden kısa replik başladığı anda bitiyor görünür.
  if (end === start && !/[,.]/.test(match[0])) end += 1;
  return end > start ? { start, end } : null;
}

function parseAssTimestamp(value) {
  const match = value.trim().match(/^(\d+):(\d{2}):(\d{2})[.](\d{1,3})$/);
  if (!match) return null;
  if (Number(match[2]) > 59 || Number(match[3]) > 59) return null;
  const frac = match[4].length === 2 ? Number(match[4]) / 100 : Number(match[4].padEnd(3, '0')) / 1000;
  const seconds = Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) + frac;
  return Number.isFinite(seconds) && seconds <= StudyTools.limits.maxTime ? seconds : null;
}

/** .ass ve .ssa kayıtları: [{ start, end, lines }] */
function readAssRecords(content) {
  const lines = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const records = [];
  let inEvents = false;
  let fields = ['Layer', 'Start', 'End', 'Style', 'Name', 'MarginL', 'MarginR', 'MarginV', 'Effect', 'Text'];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^\[.+\]$/.test(line)) {
      inEvents = /^\[Events\]$/i.test(line);
      continue;
    }
    if (inEvents && /^Format:/i.test(line)) {
      fields = line.slice(7).split(',').map(f => f.trim());
      continue;
    }
    if (!/^Dialogue:/i.test(line)) continue;
    const startIdx = fields.findIndex(f => f.toLowerCase() === 'start');
    const endIdx = fields.findIndex(f => f.toLowerCase() === 'end');
    const textIdx = fields.findIndex(f => f.toLowerCase() === 'text');
    if (startIdx < 0 || endIdx < 0 || textIdx < 0) continue;
    const body = line.slice(9).trim();
    const cols = [];
    let pos = 0;
    for (let k = 0; k < textIdx; k++) {
      const comma = body.indexOf(',', pos);
      if (comma < 0) break;
      cols.push(body.slice(pos, comma));
      pos = comma + 1;
    }
    if (cols.length < textIdx) continue;
    cols.push(body.slice(pos));
    const start = parseAssTimestamp(cols[startIdx] || '');
    const end = parseAssTimestamp(cols[endIdx] || '');
    if (start === null || end === null || end <= start) continue;
    const rawText = cols[textIdx] || '';
    if (rawText.length > StudyTools.limits.cueText * 4) throw new Error('Altyazı satırının ham metni çok uzun.');
    const withoutDrawings = rawText.replace(/\{[^}]*\\p[1-9][^}]*\}[^{]*(?:\{[^}]*\\p0[^}]*\})?/g, ' ');
    records.push({ start, end, lines: cleanCueLines(withoutDrawings.replace(/\{[^{}]*\}/g, '')) });
  }
  return records;
}

/** Biçim etiketleri atılmış, boş olmayan satırlar. */
function cleanCueLines(text) {
  return StudyTools.decodeEntities(text.replace(/<[^<>]*>/g, '').replace(/\\[Nn]/g, '\n').replace(/\\[Hh]/g, ' '))
    .split('\n').map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

/** .srt ve .vtt kayıtları: [{ start, end, lines }]. Fazladan boş satır repliği bölmez. */
function readTimedRecords(content) {
  const lines = content.replace(/^\uFEFF/, '').replace(/\r+\n|\r/g, '\n').split('\n').map(line => line.trim());
  const isTimeLine = line => Boolean(line) && (line.includes('-->') || timeLinePattern.test(line));
  const records = [];
  let record = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const afterBlank = !lines[i - 1];
    if ((afterBlank || !record) && /^(?:NOTE|STYLE|REGION)(?:\s|$)/.test(line)) {
      while (lines[i + 1]) i++;
      record = null;
      continue;
    }
    if (isTimeLine(line)) {
      const time = parseTimeLine(line);
      record = time && { ...time, text: '' };
      if (record) records.push(record);
      continue;
    }
    if (!record) continue;
    let next = i + 1;
    while (next < lines.length && !lines[next]) next++;
    const adjacent = next === i + 1;
    const isName = isTimeLine(lines[next]) && (/^\d+$/.test(line) ? adjacent || afterBlank : adjacent && afterBlank);
    if (isName) continue; // sıradaki kaydın numarası ya da adı
    // Zamanı okunamayan kayıt atlanır, yazısı önceki repliğe eklenmez.
    const unreadable = afterBlank && (record.text ? /^\d/.test(line) : [line, lines[i + 1]].some(other => /^\d+:\d{1,2}:\d/.test(other || '')));
    if (unreadable) record = null;
    else record.text += `${line}\n`;
  }
  return records.map(({ start, end, text }) => {
    if (text.length > StudyTools.limits.cueText * 4) throw new Error('Altyazı satırının ham metni çok uzun.');
    return { start, end, lines: cleanCueLines(text.replace(/\{\\[^{}]*\}/g, '')) };
  });
}

function recordsToCues(records) {
  const cues = records.map(({ start, end, lines }) => ({ start, end, text: lines.join(' ') }));
  if (cues.length > StudyTools.limits.cues || cues.some(cue => cue.text.length > StudyTools.limits.cueText)) {
    throw new Error('Altyazı sınırı aşıldı: en fazla 6000 satır ve satır başına 1000 karakter.');
  }
  if (cues.length && !StudyTools.validCues(cues)) throw new Error('Altyazı geçersiz veya toplam metin sınırı aşıldı.');
  return cues;
}

/**
 * Altyazı metnini okur: { cues, trCues }. İki dil aynı dosyadaysa cues İngilizce, trCues Türkçe satırlardır;
 * tek dilli dosyada bütün satırlar cues içindedir ve trCues null olur.
 */
function parseSubtitles(content) {
  if (content.length > StudyTools.limits.fileBytes) throw new Error('Altyazı dosyası çok büyük. En fazla 2 MB destekleniyor.');
  const isAss = /^\s*\[Script Info\]/im.test(content) || /^\s*Dialogue:\s*\d+,/im.test(content);
  const records = StudyTools.unrollLines((isAss ? readAssRecords(content) : readTimedRecords(content))
    .filter(record => record.lines.length).sort((a, b) => a.start - b.start));
  const languages = StudyTools.splitLanguages(records);
  return { cues: recordsToCues(languages ? languages.english : records), trCues: languages && recordsToCues(languages.turkish) };
}

function rebuildEnglishCues(combine) {
  state.combined = combine;
  const sourceCues = StudyTools.cleanCuesSdh(state.rawCues, state.cleanSdh);
  state.english = StudyTools.groupCues(sourceCues, combine).map(cue => {
    const idioms = findIdiomMatches(cue.text);
    const grammar = StudyTools.findGrammarMatches ? StudyTools.findGrammarMatches(cue.text, idioms) : [];
    const connected = StudyTools.findConnectedSpeech ? StudyTools.findConnectedSpeech(cue.text, idioms, grammar) : [];
    return { ...cue, idioms, grammar, connected };
  });
  syncTurkishMatches();
  episodeAnalysis = StudyTools.analyzeEpisode(state.english, (_text, index) => state.english[index].idioms);
  updateInsightsBadge();
}

async function prepareEnglishCues(rawCues, combine, cancelled) {
  const sourceCues = StudyTools.cleanCuesSdh(rawCues, state.cleanSdh);
  const grouped = StudyTools.groupCues(sourceCues, combine);
  const english = [];
  for (let start = 0; start < grouped.length; start += 75) {
    if (cancelled()) return null;
    for (const cue of grouped.slice(start, start + 75)) {
      const idioms = findIdiomMatches(cue.text);
      const grammar = StudyTools.findGrammarMatches ? StudyTools.findGrammarMatches(cue.text, idioms) : [];
      const connected = StudyTools.findConnectedSpeech ? StudyTools.findConnectedSpeech(cue.text, idioms, grammar) : [];
      english.push({ ...cue, idioms, grammar, connected });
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
    const trSource = state.cleanSdh ? StudyTools.cleanCuesSdh(state.turkishRaw, true) : state.turkishRaw;
    state.turkishMatches = StudyTools.matchTurkishCues(state.english, trSource, state.turkishOffset);
  } else {
    state.turkishMatches = null;
  }
  updateTrSyncBar();
}

function updateTrSyncBar() {
  const active = Boolean(state.turkishRaw?.length);
  $('tr-sync-bar').classList.toggle('hidden', !active);
  if (active) {
    $('tr-sync-filename').textContent = sceneTitle(state.turkishFileName) || 'Türkçe altyazı';
    $('tr-offset-value').textContent = fmtOffset(state.turkishOffset);
  }
}

function updateInsightsBadge() {
  const count = episodeAnalysis?.expressions?.length || 0;
  $('insights-count').textContent = count;
  $('insights-count').classList.toggle('hidden', !count);
  const wordCount = episodeAnalysis?.wordCount || 0;
  const minCount = episodeAnalysis?.durationSeconds ? Math.max(1, Math.round(episodeAnalysis.durationSeconds / 60)) : 0;
  const parts = [`${state.english?.length || 0} cümle`];
  if (wordCount) parts.push(`${wordCount} kelime`);
  if (minCount && !state.syntheticTime) parts.push(`${minCount} dk`);
  if (state.turkishRaw?.length) parts.push('Türkçe altyazılı');
  $('study-meta').textContent = parts.join(', ');
}

function findMatchingSavedScene(name, enCues) {
  const targetId = StudyTools.sceneId(name, enCues);
  const rawJson = JSON.stringify(enCues);
  const fromShelf = sceneShelf.find(item => item.id === targetId || JSON.stringify(item.rawCues || item.cues) === rawJson);
  if (fromShelf) return fromShelf;
  const saved = (() => { try { return StudyTools.readSession(localStorage); } catch { return null; } })();
  return saved && JSON.stringify(saved.rawCues || saved.cues) === rawJson ? saved : null;
}

function loadStudyDataset({ name, enCues, trCues = null, trName = '', syntheticTime = false, explicitTr = false, embeddedMeta = null, youtubeVideoId = '', combineOverride = null }, existingVersion = null) {
  const version = existingVersion === null ? ++loadVersion : existingVersion;
  const matchingSaved = findMatchingSavedScene(name, enCues);
  const combine = combineOverride !== null
    ? Boolean(combineOverride)
    : (matchingSaved ? (matchingSaved.rawCues ? matchingSaved.combined !== false : false) : state.combined);
  const finish = prepared => {
    if (version !== loadVersion) return;
    finishStudyDataset({ name, enCues, trCues, trName, syntheticTime, explicitTr, embeddedMeta, youtubeVideoId, combineOverride }, matchingSaved, prepared);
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

function finishStudyDataset({ name, enCues, trCues, trName, syntheticTime, explicitTr = false, embeddedMeta = null, youtubeVideoId = '', combineOverride = null }, saved, prepared) {
  const incomingId = StudyTools.sceneId(name, enCues);
  if (state.english?.length) {
    const outgoingId = StudyTools.sceneId(fileName, state.rawCues || state.english);
    if (outgoingId !== incomingId) saveSession();
  }
  if (state.mediaUrl && state.mediaBoundSceneId && state.mediaBoundSceneId !== incomingId && !sameMediaStem(state.mediaName, name)) {
    detachMediaFile({ silent: true, keepYouTube: true });
  }
  const cleanIncomingYt = StudyTools.sanitizeYouTubeId
    ? StudyTools.sanitizeYouTubeId(youtubeVideoId || (!syntheticTime && saved?.youtubeVideoId ? saved.youtubeVideoId : ''))
    : '';
  const nextYtId = (!syntheticTime && !state.mediaUrl) ? cleanIncomingYt : '';
  if (state.youtubeVideoId && state.youtubeVideoId !== nextYtId) {
    detachYouTubeVideo({ silent: true, skipSave: true });
  }
  if (typeof clearShadowRecording === 'function') clearShadowRecording(false);
  state.rawCues = enCues;
  state.turkishRaw = trCues;
  state.turkishFileName = trName;
  state.turkishOffset = 0;
  state.syntheticTime = syntheticTime;
  state.studying = false;
  if (nextYtId) {
    state.youtubeVideoId = nextYtId;
    state.mediaCollapsed = false;
    $('media-filename').textContent = `YouTube (${nextYtId})`;
  } else {
    state.youtubeVideoId = '';
  }
  if (embeddedMeta) {
    state.embeddedTracks = Array.isArray(embeddedMeta.tracks) ? embeddedMeta.tracks : [];
    state.selectedEmbeddedEnId = embeddedMeta.enId ?? null;
    state.selectedEmbeddedTrId = embeddedMeta.trId ?? null;
    state.mediaOffset = 0;
  } else {
    state.embeddedTracks = [];
    state.selectedEmbeddedEnId = null;
    state.selectedEmbeddedTrId = null;
  }
  state.bookmarks.clear();
  state.onlyBookmarks = false;
  state.onlyIdioms = false;
  state.revealedIndices.clear();
  state.revealedEnIndices?.clear?.();
  invalidateSession();
  state.inFlight.clear();
  fileName = name;
  document.body.classList.remove('studying');
  showStudyScene();
  state.current = 0;
  state.visited.clear();
  state.expandedIndex = null;
  state.selectedWord = null;
  state.phraseMode = false;
  clearTimeout(wordTranslationTimer);
  state.translations.clear();
  state.errors.clear();

  if (saved) {
    adoptSavedStudy(saved, prepared, explicitTr ? { trCues, trName } : null);
    restoreTranslations(saved);
  } else if (prepared) {
    applyPreparedCues(prepared);
  } else {
    if (combineOverride !== null) state.combined = Boolean(combineOverride);
    rebuildEnglishCues(state.combined);
  }
  syncStudyOptions();
  $('study').classList.add('hidden');
  syncLandingUploadCards();
  $('upload-message').textContent = 'Hazır! İlk cümlene geçebilirsin.';
  $('start-button').disabled = false;
  $('start-button').textContent = 'Çalışmaya dön';
  updateResumeCard();
  scheduleSave();
  hideLoading();
  startStudy();
}

function syncLandingUploadCards() {
  if (state.english?.length) {
    $('english-name').textContent = `${sceneTitle(fileName)}, ${state.english.length} satır. Değiştirmek için tıkla.`;
    $('english-drop').classList.add('ready');
  } else {
    $('english-name').textContent = 'Türkçe altyazıyı ve videoyu da aynı anda bırakabilirsin.';
    $('english-drop').classList.remove('ready');
  }

  if (pendingTurkishRaw?.length) {
    $('turkish-name').textContent = `Hazır: ${pendingTurkishName}, ${pendingTurkishRaw.length} satır`;
    $('turkish-drop').classList.add('ready');
    $('clear-turkish').classList.remove('hidden');
    if ($('landing-tr-details')) $('landing-tr-details').open = true;
  } else if (state.turkishRaw?.length) {
    $('turkish-name').textContent = `Eşleşti: ${sceneTitle(state.turkishFileName) || 'Türkçe altyazı'}, ${state.turkishRaw.length} satır`;
    $('turkish-drop').classList.add('ready');
    $('clear-turkish').classList.remove('hidden');
    if ($('landing-tr-details')) $('landing-tr-details').open = true;
  } else {
    $('turkish-name').textContent = 'Yoksa boş bırak, cümleler otomatik çevrilir';
    $('turkish-drop').classList.remove('ready');
    $('clear-turkish').classList.add('hidden');
  }

  if (state.mediaUrl) {
    $('landing-media-name').textContent = `Bağlı: ${state.mediaName}`;
    $('media-drop').classList.add('ready');
    $('clear-landing-media').classList.remove('hidden');
    if ($('landing-media-details')) $('landing-media-details').open = true;
  } else if (state.youtubeVideoId) {
    $('landing-media-name').textContent = `YouTube bağlı (${state.youtubeVideoId})`;
    $('media-drop').classList.add('ready');
    $('clear-landing-media').classList.remove('hidden');
    if ($('landing-media-details')) $('landing-media-details').open = true;
  } else {
    $('landing-media-name').textContent = 'Replikleri oyuncu sesinden dinlemek için';
    $('media-drop').classList.remove('ready');
    $('clear-landing-media').classList.add('hidden');
  }
}

const subtitleExtPattern = /\.(srt|vtt|ass|ssa)$/i;
const mediaExtPattern = /\.(mp4|webm|mkv|mov|m4v|mp3|m4a|wav|ogg|aac|flac)$/i;
const videoContainerPattern = /\.(mp4|webm|mkv|mov|m4v)$/i;

function isMediaFile(file) {
  if (!file) return false;
  return mediaExtPattern.test(file.name || '') || Boolean(file.type && (file.type.startsWith('video/') || file.type.startsWith('audio/')));
}

function isVideoContainerFile(file) {
  if (!file) return false;
  return videoContainerPattern.test(file.name || '') || /^video\/(mp4|webm|x-matroska|matroska|quicktime)/i.test(file.type || '');
}

function normalizeMediaStem(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/[._\-\s]+(?:en|eng|english|tr|tur|turkish|turkce|türkçe|sdh|cc|hi|forced)$/i, '')
    .replace(/[._\-\s]+/g, ' ')
    .trim();
}

function sameMediaStem(a, b) {
  const sa = normalizeMediaStem(a);
  const sb = normalizeMediaStem(b);
  return Boolean(sa && sb && sa === sb);
}

function autoAlignTurkishIfNeeded() {
  if (state.english?.length >= 3 && state.turkishRaw?.length >= 3 && state.turkishOffset === 0) {
    const baseMatches = (state.turkishMatches || []).filter(Boolean).length;
    if (baseMatches < state.english.length * 0.35) {
      const est = StudyTools.estimateTurkishOffset(state.english, state.turkishRaw);
      if (Math.abs(est.offset) >= 0.5 && est.matchedCount > baseMatches + 1) {
        state.turkishOffset = est.offset;
        syncTurkishMatches();
        renderInlineTranslation(state.current);
        scheduleSave();
        $('tr-sync-status').textContent = `Zaman kayması otomatik hizalandı: ${fmtOffset(est.offset)} (${est.matchedCount}/${est.totalCount} eşleşme)`;
      }
    }
  }
}

function stagePendingTurkish(cues, name, openDetails = false) {
  pendingTurkishRaw = cues;
  pendingTurkishName = name;
  syncLandingUploadCards();
  if (openDetails && $('landing-tr-details')) $('landing-tr-details').open = true;
}

function attachMediaFile(file, options = {}) {
  const { silentLandingStatus = false } = options;
  if (!file) return false;
  if (!isMediaFile(file)) {
    const msg = 'Lütfen MP4, WebM, MKV veya MP3/M4A/WAV dosyası seç.';
    $('landing-media-file').value = '';
    $('study-media-file').value = '';
    $('media-status').textContent = msg;
    $('media-status').classList.remove('hidden');
    if (!state.studying) {
      $('upload-message').textContent = msg;
      showUploadCharacter('error');
    }
    return false;
  }
  if (state.youtubeVideoId) detachYouTubeVideo({ silent: true, skipSave: true });
  if (state.mediaUrl) URL.revokeObjectURL?.(state.mediaUrl);
  state.mediaUrl = URL.createObjectURL ? URL.createObjectURL(file) : `blob:local/${encodeURIComponent(file.name)}`;
  state.mediaName = file.name;
  state.mediaIsAudio = /\.(mp3|m4a|wav|ogg|aac|flac)$/i.test(file.name) || Boolean(file.type?.startsWith('audio/'));
  state.mediaCollapsed = false;
  state.mediaAudioWarning = '';
  state.mediaBoundSceneId = state.studying && state.english?.length ? StudyTools.sceneId(fileName, state.rawCues || state.english) : '';
  const media = $('study-media');
  media.src = state.mediaUrl;
  media.classList.toggle('is-audio', state.mediaIsAudio);
  syncLandingUploadCards();
  if ($('landing-media-details')) $('landing-media-details').open = true;
  $('landing-media-file').value = '';
  $('study-media-file').value = '';
  $('media-filename').textContent = file.name;
  $('media-status').textContent = '';
  $('media-status').classList.add('hidden');
  if (!state.studying && !silentLandingStatus) {
    $('upload-message').textContent = state.english?.length
      ? `${file.name} mevcut çalışmaya bağlandı. Devam edebilirsin.`
      : `${file.name} bağlandı. Şimdi İngilizce altyazı dosyanı seçebilirsin.`;
    showUploadCharacter('happy');
  }
  if (typeof syncMediaStage === 'function') syncMediaStage();
  return true;
}

function attachYouTubeVideo(rawUrlOrId, options = {}) {
  const { fromSettings = false } = options;
  const ytId = StudyTools.sanitizeYouTubeId ? StudyTools.sanitizeYouTubeId(rawUrlOrId) : '';
  if (!ytId) {
    if (fromSettings && $('study-yt-status')) {
      $('study-yt-status').textContent = 'Geçerli bir YouTube bağlantısı gir (watch, shorts, live veya youtu.be).';
    }
    return false;
  }
  if (state.syntheticTime) {
    if (fromSettings && $('study-yt-status')) {
      $('study-yt-status').textContent = 'YouTube senkronu için zaman kodlu altyazı veya YouTube transkripti gerekir.';
    }
    return false;
  }
  if (state.mediaUrl) detachMediaFile({ silent: true, keepYouTube: true, skipSave: true });
  if (state.youtubeVideoId && state.youtubeVideoId !== ytId) {
    detachYouTubeVideo({ silent: true, skipSave: true });
  }
  state.youtubeVideoId = ytId;
  state.mediaCollapsed = false;
  state.ytReady = false;
  state.ytPlaying = false;
  state.ytCurrentTime = 0;
  $('media-filename').textContent = `YouTube (${ytId})`;
  $('media-status').textContent = '';
  $('media-status').classList.add('hidden');
  if (fromSettings && $('study-yt-status')) {
    $('study-yt-status').textContent = `YouTube videosu (${ytId}) bağlandı.`;
  }
  syncLandingUploadCards();
  if (typeof syncMediaStage === 'function') syncMediaStage();
  if (state.english?.length) scheduleSave();
  return true;
}

function detachYouTubeVideo(options = {}) {
  const { skipSave = false } = options;
  clearTimeout(ytTickTimer);
  ytTickTimer = null;
  clearTimeout(ytHandshakeTimer);
  ytHandshakeTimer = null;
  state.youtubeVideoId = '';
  state.ytReady = false;
  state.ytPlaying = false;
  state.ytCurrentTime = 0;
  loadedYtEmbedId = '';
  const iframe = $('youtube-embed');
  if (iframe) {
    iframe.classList.add('hidden');
    iframe.removeAttribute?.('src');
    // Dolu çerçevenin adresi değişirse geçmişe adım eklenir. Çıkarılıp yeniden takılan çerçeve boş başlar, geri tuşu eski videoya uğramaz.
    const { parentNode, nextSibling } = iframe;
    iframe.remove?.();
    parentNode?.insertBefore?.(iframe, nextSibling);
  }
  $('study-media')?.classList.remove('hidden');
  if (!state.mediaUrl) {
    state.mediaLoop = false;
    state.mediaAutoPause = false;
    state.mediaCollapsed = false;
    state.mediaExpanded = false;
    state.mediaPseudoFullscreen = false;
    renderedMediaCaptionKey = '';
    if (typeof isStageFullscreen === 'function' && isStageFullscreen()) {
      document.exitFullscreen?.()?.catch?.(() => {});
    }
    $('media-filename').textContent = '';
    $('media-status').textContent = '';
    $('media-status').classList.add('hidden');
  }
  if ($('study-yt-status')) $('study-yt-status').textContent = '';
  syncLandingUploadCards();
  if (typeof syncMediaStage === 'function') syncMediaStage();
  if (!skipSave && state.english?.length) scheduleSave();
}

function detachMediaFile(options = {}) {
  const { silent = false, keepYouTube = false, skipSave = false } = options;
  const media = $('study-media');
  media.pause?.();
  if (state.mediaUrl) URL.revokeObjectURL?.(state.mediaUrl);
  state.mediaUrl = '';
  state.mediaName = '';
  state.mediaIsAudio = false;
  state.mediaLoop = false;
  state.mediaAutoPause = false;
  state.mediaCollapsed = false;
  state.mediaExpanded = false;
  state.mediaPseudoFullscreen = false;
  state.mediaOffset = 0;
  state.mediaAudioWarning = '';
  state.embeddedTracks = [];
  state.selectedEmbeddedEnId = null;
  state.selectedEmbeddedTrId = null;
  state.mediaBoundSceneId = '';
  renderedMediaCaptionKey = '';
  if (!keepYouTube && state.youtubeVideoId) {
    detachYouTubeVideo({ silent, skipSave });
  }
  if (typeof isStageFullscreen === 'function' && isStageFullscreen()) {
    document.exitFullscreen?.()?.catch?.(() => {});
  }
  if (typeof syncNativeVideoTextTrack === 'function') syncNativeVideoTextTrack(false);
  if (typeof syncEmbeddedTracksBar === 'function') syncEmbeddedTracksBar();
  media.src = '';
  media.removeAttribute?.('src');
  media.load?.();
  $('landing-media-file').value = '';
  $('study-media-file').value = '';
  syncLandingUploadCards();
  if (!state.youtubeVideoId) {
    $('media-filename').textContent = '';
    $('media-status').textContent = '';
    $('media-status').classList.add('hidden');
  }
  if (!silent && !state.studying) {
    $('upload-message').textContent = state.english?.length
      ? 'Medya kaldırıldı. Altyazıyla çalışmaya devam edebilirsin.'
      : 'Medya kaldırıldı. Dosyanı seçtiğinde çalışma başlar.';
    showUploadCharacter(null);
  }
  if (typeof syncMediaStage === 'function') syncMediaStage();
}

function applyAudioCodecWarning(codec) {
  state.mediaAudioWarning = codec || '';
  if (!codec) return;
  const msg = `Not: Bu videonun ses biçimi (${codec}) tarayıcıda desteklenmiyor olabilir. Ses çıkmıyorsa MP4/AAC sürümünü kullanabilir veya "Dinle" ile çalışabilirsin.`;
  $('media-status').textContent = msg;
  $('media-status').classList.remove('hidden');
}

function probeAttachedVideoAudio(file) {
  if (!file || !isVideoContainerFile(file) || typeof MediaSubtitles?.probeAudio !== 'function') return;
  const targetName = file.name;
  MediaSubtitles.probeAudio(file).then(res => {
    if (res?.unsupportedAudioCodec && state.mediaUrl && state.mediaName === targetName) {
      applyAudioCodecWarning(res.unsupportedAudioCodec);
    }
  }).catch(() => {});
}

function syncEmbeddedTracksBar() {
  const bar = $('embedded-tracks-bar');
  const enSel = $('embedded-en-select');
  const trSel = $('embedded-tr-select');
  if (!bar || !enSel || !trSel) return;
  const tracks = Array.isArray(state.embeddedTracks) ? state.embeddedTracks : [];
  const show = Boolean(state.mediaUrl && !state.syntheticTime && tracks.length > 1);
  bar.classList.toggle('hidden', !show);
  if (!show) return;

  const formatLabel = t => {
    const base = t.label || `Kanal ${t.id}`;
    return `${base} (${t.cues.length} satır)`;
  };
  const enCandidates = tracks.filter(t => t.detectedLang !== 'tr');
  const enList = enCandidates.length ? enCandidates : tracks;
  enSel.replaceChildren(...enList.map(t => {
    const opt = el('option', '', formatLabel(t));
    opt.value = String(t.id);
    return opt;
  }));
  enSel.value = state.selectedEmbeddedEnId !== null ? String(state.selectedEmbeddedEnId) : String(enList[0].id);

  const trOptions = [(() => { const o = el('option', '', 'Yok (Otomatik çeviri)'); o.value = ''; return o; })()];
  for (const t of tracks) {
    if (String(t.id) === enSel.value && tracks.length > 1) continue;
    const opt = el('option', '', formatLabel(t));
    opt.value = String(t.id);
    trOptions.push(opt);
  }
  trSel.replaceChildren(...trOptions);
  trSel.value = state.selectedEmbeddedTrId !== null ? String(state.selectedEmbeddedTrId) : '';
}

function switchEmbeddedEnTrack(rawId) {
  const track = (state.embeddedTracks || []).find(t => String(t.id) === String(rawId));
  if (!track || !track.cues?.length) return;
  const prevTime = state.english?.[state.current]?.start || 0;
  state.selectedEmbeddedEnId = track.id;
  if (String(state.selectedEmbeddedTrId) === String(track.id)) {
    state.selectedEmbeddedTrId = null;
    state.turkishRaw = null;
    state.turkishFileName = '';
    state.turkishOffset = 0;
  }
  state.rawCues = track.cues;
  state.bookmarks.clear();
  state.visited.clear();
  state.revealedIndices.clear();
  state.revealedEnIndices?.clear?.();
  state.selectedWord = null;
  renderedMediaCaptionKey = '';
  rebuildEnglishCues(state.combined);
  const idx = state.english.findIndex(c => c.end >= prevTime);
  state.current = idx >= 0 ? idx : Math.max(0, state.english.length - 1);
  syncEmbeddedTracksBar();
  renderTranscript();
  selectLine(state.current, false);
  scheduleSave();
}

function switchEmbeddedTrTrack(rawId) {
  if (!rawId) {
    state.selectedEmbeddedTrId = null;
    state.turkishRaw = null;
    state.turkishFileName = '';
    state.turkishOffset = 0;
    syncTurkishMatches();
    updateInsightsBadge();
    renderInlineTranslation(state.current);
    syncEmbeddedTracksBar();
    scheduleSave();
    return;
  }
  const track = (state.embeddedTracks || []).find(t => String(t.id) === String(rawId));
  if (!track || !track.cues?.length) return;
  state.selectedEmbeddedTrId = track.id;
  state.turkishRaw = track.cues;
  state.turkishFileName = `${fileName} (${track.label || 'Gömülü TR'})`;
  state.turkishOffset = 0;
  syncTurkishMatches();
  autoAlignTurkishIfNeeded();
  updateInsightsBadge();
  renderInlineTranslation(state.current);
  syncEmbeddedTracksBar();
  scheduleSave();
}

async function handleMediaInput(file, options = {}) {
  const { fromStudy = false, fromMainCard = false } = options;
  if (!file) return;
  if (fromStudy || !isMediaFile(file)) {
    if (attachMediaFile(file) && fromStudy) probeAttachedVideoAudio(file);
    return;
  }
  if (!fromMainCard && state.english?.length && sameMediaStem(fileName, file.name)) {
    if (attachMediaFile(file)) probeAttachedVideoAudio(file);
    return;
  }
  attachMediaFile(file, { silentLandingStatus: true });
  if (!isVideoContainerFile(file) || typeof MediaSubtitles?.extract !== 'function') {
    $('upload-message').textContent = `${file.name} bağlandı. Başlamak için İngilizce altyazı (.srt, .vtt veya .ass) seç.`;
    showUploadCharacter('happy');
    return;
  }

  const loading = ++loadVersion;
  showLoading('Videodaki gömülü altyazılar aranıyor…');
  $('upload-message').textContent = 'Videodaki gömülü altyazılar aranıyor…';
  showUploadCharacter('thinking');

  try {
    const extracted = await MediaSubtitles.extract(file, {
      cancelled: () => loading !== loadVersion,
      onProgress: pct => {
        if (loading !== loadVersion) return;
        const msg = `Videodaki altyazılar okunuyor… %${pct}`;
        showLoading(msg);
        $('upload-message').textContent = msg;
      }
    });
    if (loading !== loadVersion || !extracted) return;

    if (extracted.unsupportedAudioCodec) {
      applyAudioCodecWarning(extracted.unsupportedAudioCodec);
    }

    if (extracted.enTrack?.cues?.length) {
      const hadPendingTr = Boolean(pendingTurkishRaw?.length);
      const hasEmbeddedTr = Boolean(extracted.trTrack?.cues?.length);
      const trCues = hadPendingTr ? pendingTurkishRaw : (hasEmbeddedTr ? extracted.trTrack.cues : null);
      const trName = hadPendingTr
        ? pendingTurkishName
        : (hasEmbeddedTr ? `${file.name} (${extracted.trTrack.label || 'Gömülü TR'})` : '');
      state.mediaBoundSceneId = '';
      await loadStudyDataset({
        name: file.name,
        enCues: extracted.enTrack.cues,
        trCues,
        trName,
        syntheticTime: false,
        explicitTr: true,
        embeddedMeta: {
          tracks: extracted.tracks || [],
          enId: extracted.enTrack.id,
          trId: (!hadPendingTr && hasEmbeddedTr) ? extracted.trTrack.id : null
        }
      }, loading);
      if (loading === loadVersion) {
        if (hadPendingTr) clearPendingTurkish();
        autoAlignTurkishIfNeeded();
        if (extracted.unsupportedAudioCodec) applyAudioCodecWarning(extracted.unsupportedAudioCodec);
      }
      return;
    }

    hideLoading();
    if (extracted.onlyTurkish && extracted.trTrack?.cues?.length) {
      if (!pendingTurkishRaw?.length) {
        stagePendingTurkish(extracted.trTrack.cues, `${file.name} (Gömülü TR)`, true);
      }
      showUploadCharacter('thinking');
      $('upload-message').textContent = `${file.name} bağlandı; videoda yalnızca Türkçe gömülü altyazı bulundu ve hazırlandı. Başlamak için İngilizce altyazı (.srt, .vtt, .ass) ekle.`;
      return;
    }
    if (extracted.hasBitmapOnly) {
      showUploadCharacter('thinking');
      $('upload-message').textContent = `${file.name} bağlandı; videodaki altyazı görüntü tabanlı (PGS/VobSub). Metinle çalışmak için .srt, .vtt veya .ass altyazı ekle.`;
      return;
    }
    showUploadCharacter('thinking');
    $('upload-message').textContent = `${file.name} bağlandı; videoda gömülü altyazı bulunamadı. Başlamak için .srt, .vtt veya .ass altyazı ekle.`;
  } catch {
    if (loading !== loadVersion) return;
    hideLoading();
    showUploadCharacter('thinking');
    $('upload-message').textContent = `${file.name} bağlandı; gömülü altyazı okunamadı. Devam etmek için .srt, .vtt veya .ass altyazı ekle.`;
  }
}

async function handleSubtitleFiles(fileList) {
  const files = [...(fileList || [])].filter(Boolean);
  if (!files.length) return;
  const mediaFile = files.find(isMediaFile);
  const zipFiles = files.filter(f => typeof ZipSubtitles?.isZipFile === 'function' && ZipSubtitles.isZipFile(f));
  let subFiles = files.filter(f => subtitleExtPattern.test(f.name || ''));

  if (zipFiles.length) {
    try {
      showLoading('ZIP arşivi açılıyor…');
      $('upload-message').textContent = 'ZIP arşivi açılıyor…';
      showUploadCharacter('thinking');
      for (const zf of zipFiles) {
        const unpacked = await ZipSubtitles.extractFiles(zf);
        subFiles.push(...unpacked);
      }
    } catch (error) {
      $('upload-message').textContent = StudyTools.errorText(error, 'ZIP arşivi okunamadı.');
      hideLoading();
      showUploadCharacter('error');
      $('english-file').value = '';
      return;
    }
  }

  if (!subFiles.length) {
    if (!mediaFile) return handleFile(files[0]);
    $('english-file').value = '';
    return handleMediaInput(mediaFile, { fromMainCard: true });
  }
  if (mediaFile) {
    attachMediaFile(mediaFile, { silentLandingStatus: true });
    probeAttachedVideoAudio(mediaFile);
  }
  if (subFiles.length === 1) return handleFile(subFiles[0]);

  const loading = ++loadVersion;
  try {
    const selectedFiles = subFiles.slice(0, StudyTools.maxShelfItems * 2);
    for (const f of selectedFiles) {
      if (f.size > StudyTools.limits.fileBytes) throw new Error('Altyazı dosyası çok büyük. En fazla 2 MB destekleniyor.');
    }
    showLoading('Altyazılar hazırlanıyor…');
    $('upload-message').textContent = 'Altyazı dilleri algılanıyor…';
    showUploadCharacter('thinking');
    const parsed = [];
    for (const f of selectedFiles) {
      const { cues, trCues } = parseSubtitles(await SubtitleCodec.read(f));
      if (loading !== loadVersion) return;
      if (!cues.length) throw new Error(`${f.name} dosyasında okunabilir satır bulunamadı.`);
      parsed.push({ name: f.name, cues, lang: trCues ? 'en' : StudyTools.detectSubtitleLanguage(cues, f.name) });
      if (trCues) parsed.push({ name: f.name, cues: trCues, lang: 'tr' });
    }
    if (parsed.every(p => p.lang === 'tr')) {
      throw new Error('Seçilen dosyaların tümü Türkçe görünüyor. Lütfen en az bir İngilizce altyazı seç.');
    }

    const pairs = StudyTools.pairSubtitleFiles(parsed);
    const [first, ...extras] = pairs;
    await loadStudyDataset({
      name: first.en.name,
      enCues: first.en.cues,
      trCues: first.tr ? first.tr.cues : null,
      trName: first.tr ? first.tr.name : '',
      syntheticTime: false,
      explicitTr: true
    }, loading);
    if (loading !== loadVersion) return;
    if (first.tr) clearPendingTurkish();
    autoAlignTurkishIfNeeded();

    if (extras.length) {
      const now = Date.now();
      for (let idx = 0; idx < extras.length; idx++) {
        const extra = extras[idx];
        let trOffset = 0;
        if (extra.tr && extra.en.cues.length >= 3 && extra.tr.cues.length >= 3) {
          const groupedEn = StudyTools.groupCues(StudyTools.cleanCuesSdh(extra.en.cues, state.cleanSdh), state.combined);
          const baseMatches = StudyTools.matchTurkishCues(groupedEn, extra.tr.cues, 0).filter(Boolean).length;
          if (baseMatches < groupedEn.length * 0.35) {
            const est = StudyTools.estimateTurkishOffset(groupedEn, extra.tr.cues);
            if (Math.abs(est.offset) >= 0.5 && est.matchedCount > baseMatches + 1) trOffset = est.offset;
          }
        }
        const id = StudyTools.sceneId(extra.en.name, extra.en.cues);
        const known = sceneShelf.find(item => item.id === id);
        const turkish = { turkishRaw: extra.tr ? extra.tr.cues : null, turkishFileName: extra.tr ? extra.tr.name : '', turkishOffset: trOffset };
        const updatedAt = now - (idx + 1) * 1000;
        // Kitaplıkta olan bölüm yeniden seçilince kalınan yer ve işaretler korunur.
        upsertShelfSession(known ? { ...known, ...(extra.tr ? turkish : {}), updatedAt: Math.max(known.updatedAt, updatedAt) } : {
          id,
          fileName: extra.en.name,
          updatedAt,
          current: 0,
          currentSource: 0,
          visited: [],
          cues: extra.en.cues,
          rawCues: extra.en.cues,
          ...turkish,
          syntheticTime: false,
          combined: state.combined,
          bookmarks: [],
          translations: []
        });
      }
      saveSession();
      const pairedTrExtras = extras.filter(item => item.tr).length;
      const trNote = pairedTrExtras > 0 ? ` (${pairedTrExtras} TR eşleşmeli)` : '';
      const notice = `${first.en.name} açıldı; diğer ${extras.length} bölüm${trNote} Sahne Kitaplığına eklendi.`;
      $('upload-message').textContent = notice;
      $('save-status').textContent = notice;
    }
  } catch (error) {
    if (loading !== loadVersion) return;
    $('upload-message').textContent = StudyTools.errorText(error, 'Çift altyazı okunamadı.');
    hideLoading();
    showUploadCharacter('error');
  } finally {
    $('english-file').value = '';
  }
}

async function handleFile(file) {
  if (!file) return;
  if (typeof ZipSubtitles?.isZipFile === 'function' && ZipSubtitles.isZipFile(file)) {
    return handleSubtitleFiles([file]);
  }
  const loading = ++loadVersion;
  if (!subtitleExtPattern.test(file.name)) {
    $('upload-message').textContent = 'Lütfen .srt, .vtt, .ass veya .zip uzantılı bir dosya seç.';
    hideLoading();
    showUploadCharacter('error');
    return;
  }
  try {
    if (file.size > StudyTools.limits.fileBytes) throw new Error('Altyazı dosyası çok büyük. En fazla 2 MB destekleniyor.');
    showLoading('Altyazı okunuyor…');
    $('upload-message').textContent = 'Altyazı okunuyor…';
    showUploadCharacter('thinking');
    const { cues, trCues } = parseSubtitles(await SubtitleCodec.read(file));
    if (loading !== loadVersion) return;
    if (!cues.length) throw new Error('Dosyada okunabilir altyazı satırı bulunamadı. Başka bir .srt, .vtt, .ass ya da .zip dosyası seç.');
    if (!trCues && StudyTools.detectSubtitleLanguage(cues, file.name) === 'tr') {
      stagePendingTurkish(cues, file.name, true);
      hideLoading();
      showUploadCharacter('error');
      $('upload-message').textContent = 'Seçilen dosya Türkçe görünüyor; Türkçe altyazı olarak ayrıldı. Başlamak için İngilizce altyazı seç.';
      return;
    }
    const hadPendingTr = Boolean(pendingTurkishRaw);
    await loadStudyDataset({
      name: file.name,
      enCues: cues,
      trCues: hadPendingTr ? pendingTurkishRaw : trCues,
      trName: hadPendingTr ? pendingTurkishName : (trCues ? file.name : ''),
      syntheticTime: false,
      explicitTr: hadPendingTr || Boolean(trCues)
    }, loading);
    if (loading === loadVersion && hadPendingTr) {
      clearPendingTurkish();
      autoAlignTurkishIfNeeded();
    }
  } catch (error) {
    if (loading !== loadVersion) return;
    // Yeni dosya okunamadıysa önceki çalışma olduğu gibi kalır.
    const message = StudyTools.errorText(error, 'Dosya okunamadı.');
    $('upload-message').textContent = message;
    if (state.studying) showNotice(message);
    hideLoading();
    showUploadCharacter('error');
    syncLandingUploadCards();
    $('start-button').disabled = !state.english?.length;
  } finally {
    $('english-file').value = '';
  }
}

async function handleTurkishFile(file, insideStudy = false) {
  if (!file) return;
  const statusEl = insideStudy ? $('study-tr-status') : $('upload-message');
  const isZip = typeof ZipSubtitles?.isZipFile === 'function' && ZipSubtitles.isZipFile(file);
  if (!subtitleExtPattern.test(file.name) && !isZip) {
    statusEl.textContent = 'Türkçe altyazı için .srt, .vtt, .ass veya .zip dosyası seç.';
    if (!insideStudy) showUploadCharacter('error');
    if (insideStudy) $('study-tr-file').value = ''; else $('turkish-file').value = '';
    return;
  }
  const readTurkish = async source => {
    const { cues, trCues } = parseSubtitles(await SubtitleCodec.read(source));
    return trCues || cues;
  };
  try {
    let targetFile = file;
    let cues = null;
    if (isZip) {
      statusEl.textContent = 'ZIP arşivi açılıyor…';
      if (!insideStudy) showUploadCharacter('thinking');
      const unpacked = await ZipSubtitles.extractFiles(file);
      let firstValid = null;
      for (const candidate of unpacked) {
        const parsedCues = await readTurkish(candidate);
        if (!parsedCues.length) continue;
        if (!firstValid) firstValid = { file: candidate, cues: parsedCues };
        if (StudyTools.detectSubtitleLanguage(parsedCues, candidate.name) === 'tr') {
          targetFile = candidate;
          cues = parsedCues;
          break;
        }
      }
      if (!cues && firstValid) {
        targetFile = firstValid.file;
        cues = firstValid.cues;
      }
      if (!cues?.length) throw new Error('ZIP arşivinde okunabilir Türkçe altyazı bulunamadı.');
    } else {
      if (file.size > StudyTools.limits.fileBytes) throw new Error('Türkçe altyazı çok büyük (en fazla 2 MB).');
      statusEl.textContent = 'Türkçe altyazı okunuyor…';
      if (!insideStudy) showUploadCharacter('thinking');
      cues = await readTurkish(file);
      if (!cues.length) throw new Error('Türkçe altyazı dosyasında satır bulunamadı.');
    }

    if (insideStudy && state.english) {
      state.turkishRaw = cues;
      state.turkishFileName = targetFile.name;
      state.turkishOffset = 0;
      syncTurkishMatches();
      updateInsightsBadge();
      renderInlineTranslation(state.current);
      syncLandingUploadCards();
      scheduleSave();
      statusEl.textContent = `${targetFile.name} eşleştirildi.`;
    } else {
      stagePendingTurkish(cues, targetFile.name, false);
      statusEl.textContent = state.english?.length
        ? `${targetFile.name} hazır. 'Devam et' ile mevcut çalışmaya eşleşir veya yeni İngilizce altyazı seçebilirsin.`
        : 'Türkçe altyazı hazır. İngilizce altyazı yüklediğinde otomatik eşleşir.';
      showUploadCharacter('happy');
    }
  } catch (error) {
    statusEl.textContent = StudyTools.errorText(error, 'Türkçe altyazı okunamadı.');
    if (!insideStudy) showUploadCharacter('error');
  } finally {
    if (insideStudy) $('study-tr-file').value = ''; else $('turkish-file').value = '';
  }
}

function clearPendingTurkish() {
  pendingTurkishRaw = null;
  pendingTurkishName = '';
  $('turkish-file').value = '';
  syncLandingUploadCards();
}

// Türkçe göründüğü söylenen metin. Aynı metinle ikinci kez başlanırsa yanlış tanınmıştır, olduğu gibi açılır.
let turkishPaste = '';
const pasteHint = $('paste-message').textContent;

async function handlePastedText(rawText, rawTitle = '', rawTrText = '', rawYoutubeUrl = '') {
  let text = (rawText || '').trim();
  let trText = (rawTrText || '').trim();
  if (!text) {
    $('paste-message').textContent = 'Lütfen önce İngilizce altyazı, YouTube transkripti veya metin yapıştır.';
    return;
  }
  let youtubeVideoId = StudyTools.sanitizeYouTubeId(rawYoutubeUrl);
  if (rawYoutubeUrl.trim() && !youtubeVideoId) {
    $('paste-message').textContent = 'YouTube bağlantısı tanınmadı. Videonun adresini olduğu gibi yapıştır ya da o alanı boş bırak.';
    $('paste-youtube-url').focus?.();
    return;
  }
  const languageOf = value => StudyTools.detectSubtitleLanguage([{ text: value.slice(0, 20000) }]);
  if (trText && languageOf(text) === 'tr' && languageOf(trText) === 'en') [text, trText] = [trText, text];
  if (!youtubeVideoId) {
    const rawLines = text.replace(/\r\n?/g, '\n').split('\n');
    const firstNonEmptyIdx = rawLines.findIndex(line => line.trim());
    if (firstNonEmptyIdx >= 0) {
      const firstLine = rawLines[firstNonEmptyIdx].trim();
      const extracted = StudyTools.extractYouTubeVideoId ? StudyTools.extractYouTubeVideoId(firstLine) : '';
      const rest = rawLines.slice(firstNonEmptyIdx + 1).join('\n').trim();
      if (extracted && rest) {
        youtubeVideoId = extracted;
        text = rest;
      }
    }
  }
  const loading = ++loadVersion;
  try {
    showLoading('Metin hazırlanıyor…');
    await new Promise(resolve => setTimeout(resolve, 0));
    if (loading !== loadVersion) return;
    const isSubtitleLike = str => str.includes('-->') || /^\s*\[Script Info\]/im.test(str) || /^\s*Dialogue:\s*\d+,/im.test(str);
    let enCues = null;
    let trCues = null;
    let syntheticTime = false;
    let defaultTitle = 'Yapıştırılan Metin';

    if (isSubtitleLike(text)) {
      ({ cues: enCues, trCues } = parseSubtitles(text));
      syntheticTime = false;
      defaultTitle = 'Yapıştırılan Altyazı';
    } else {
      const ytEn = StudyTools.parseYouTubeTranscript?.(text);
      if (ytEn?.length) {
        enCues = ytEn;
        syntheticTime = false;
        defaultTitle = 'Zamanlı Transkript';
      } else if (!trText) {
        const bilingual = StudyTools.parseBilingualPlainText?.(text);
        if (bilingual?.enCues?.length) {
          enCues = bilingual.enCues;
          trCues = bilingual.trCues;
          syntheticTime = true;
          defaultTitle = 'Çift Dilli Metin';
        }
      }
      if (!enCues) {
        enCues = StudyTools.parsePlainText(text);
        syntheticTime = true;
      }
    }

    if (!enCues?.length) throw new Error('Yapıştırılan metinde okunabilir cümle bulunamadı.');
    if (!trCues && text !== turkishPaste && StudyTools.detectSubtitleLanguage(enCues) === 'tr') {
      turkishPaste = text;
      $('paste-tr-details').open = true;
      throw new Error('Bu metin Türkçe görünüyor. Buraya İngilizcesini, “Türkçesini de ekle” alanına Türkçesini yapıştır. Yine de böyle açmak için düğmeye yeniden bas.');
    }

    if (trText) {
      if (isSubtitleLike(trText)) {
        const turkish = parseSubtitles(trText);
        trCues = turkish.trCues || turkish.cues;
      } else {
        const ytTr = !syntheticTime ? StudyTools.parseYouTubeTranscript?.(trText) : null;
        trCues = ytTr?.length ? ytTr : StudyTools.alignPlainTurkishToEnglish(enCues, trText);
      }
      if (!trCues?.length) throw new Error('Türkçe metinde okunabilir satır bulunamadı.');
    }

    const title = rawTitle.trim() || defaultTitle;
    if (state.mediaUrl) detachMediaFile({ silent: true, keepYouTube: true });
    await loadStudyDataset({
      name: title,
      enCues,
      trCues: trCues || null,
      trName: trCues ? `${title} (TR)` : '',
      syntheticTime,
      explicitTr: true,
      youtubeVideoId: !syntheticTime ? youtubeVideoId : ''
    }, loading);
    if (loading === loadVersion) {
      $('paste-message').textContent = pasteHint;
      if (syntheticTime && youtubeVideoId) {
        showNotice('YouTube videosu eklenmedi: metinde zaman bilgisi yok. Videoyla çalışmak için transkripti zamanlarıyla birlikte yapıştır.', { stay: true });
      } else {
        $('paste-youtube-url').value = '';
      }
      if (!syntheticTime && trCues) autoAlignTurkishIfNeeded();
    }
  } catch (error) {
    if (loading !== loadVersion) return;
    hideLoading();
    $('paste-message').textContent = StudyTools.errorText(error, 'Metin okunamadı.');
  }
}

function loadSampleSubtitle(withTurkish = true, sceneId = '') {
  const scenes = Array.isArray(globalThis.SAMPLE_SCENES) && globalThis.SAMPLE_SCENES.length
    ? globalThis.SAMPLE_SCENES
    : (globalThis.SAMPLE_SUBTITLE ? [globalThis.SAMPLE_SUBTITLE] : []);
  const sample = (sceneId && scenes.find(s => s.id === sceneId)) || scenes[0];
  if (!sample) return;
  if (state.mediaUrl) detachMediaFile({ silent: true });
  loadStudyDataset({
    name: sample.fileName,
    enCues: sample.enCues.map(c => ({ ...c })),
    trCues: withTurkish ? sample.trCues.map(c => ({ ...c })) : null,
    trName: withTurkish ? sample.trFileName : '',
    syntheticTime: false,
    explicitTr: true
  });
}

async function loadScenePack(packId, withTurkish = true) {
  const packs = Array.isArray(globalThis.SCENE_PACKS) ? globalThis.SCENE_PACKS : [];
  const pack = packs.find(p => p.id === packId);
  if (!pack || !pack.path) return false;
  const loading = ++loadVersion;
  const statusEl = $('pack-status');
  if (statusEl) statusEl.textContent = `${pack.title} paketi yükleniyor…`;
  showLoading(`${pack.title} hazırlanıyor…`);
  try {
    const res = await fetch(pack.path);
    if (!res.ok) throw new Error(`Paket yüklenemedi (${res.status}).`);
    const data = await res.json();
    if (loading !== loadVersion) return false;
    if (!data || !StudyTools.validCues(data.enCues)) throw new Error('Sahne paketi geçersiz.');
    const trCues = withTurkish && Array.isArray(data.trCues) && StudyTools.validCues(data.trCues)
      ? data.trCues.map(c => ({ ...c }))
      : null;
    if (state.mediaUrl || state.youtubeVideoId) detachMediaFile({ silent: true, skipSave: true });
    if (statusEl) statusEl.textContent = '';
    await loadStudyDataset({
      name: data.fileName || `${pack.title}.srt`,
      enCues: data.enCues.map(c => ({ ...c })),
      trCues,
      trName: trCues ? (data.trFileName || `${pack.title}.tr.srt`) : '',
      syntheticTime: false,
      explicitTr: true,
      youtubeVideoId: StudyTools.sanitizeYouTubeId ? StudyTools.sanitizeYouTubeId(data.youtubeVideoId) : ''
    }, loading);
    return true;
  } catch (err) {
    if (loading !== loadVersion) return false;
    hideLoading();
    if (statusEl) statusEl.textContent = StudyTools.errorText(err, 'Sahne paketi açılamadı.');
    return false;
  }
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
    const quotaEmail = StudyTools.validateEmail ? StudyTools.validateEmail(readingSettings?.translationEmail) : '';
    if (quotaEmail) url.searchParams.set('de', quotaEmail);
    const controller = new AbortController();
    networkControllers.add(controller);
    const timeout = setTimeout(() => controller.abort(), 12000);
    let data;
    try {
      const response = await fetch(url, { signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
      // Günlük hak dolduğunda servis 429 ile birlikte açıklama gönderir; aşağıda okunur.
      if (!response.ok && response.status !== 429) throw new Error(`Çeviri servisi yanıt vermedi (${response.status}).`);
      const body = await readTranslationResponse(response);
      data = JSON.parse(body);
    } finally {
      clearTimeout(timeout);
      networkControllers.delete(controller);
    }
    if (data?.quotaFinished || /^\s*MYMEMORY WARNING:/i.test(data?.responseData?.translatedText)) {
      throw new Error(quotaEmail
        ? 'Çeviri servisi şu anda yanıt veremiyor (günlük kota doldu).'
        : 'Çeviri servisi şu anda yanıt veremiyor (günlük kota doldu). Ayarlar’dan e-posta ekleyerek kotayı 10 katına çıkarabilirsin.');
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

let deviceTranslatorPromise = null;

async function translateSentence(text) {
  if (typeof globalThis.Translator === 'function') {
    try {
      if (!deviceTranslatorPromise) {
        deviceTranslatorPromise = (async () => {
          const availability = await Translator.availability({ sourceLanguage: 'en', targetLanguage: 'tr' });
          if (availability !== 'available') return null;
          return Translator.create({ sourceLanguage: 'en', targetLanguage: 'tr' });
        })().catch(() => {
          deviceTranslatorPromise = null;
          return null;
        });
      }
      const translator = await deviceTranslatorPromise;
      if (translator) return { text: await translator.translate(text), source: 'device' };
      deviceTranslatorPromise = null;
    } catch {
      deviceTranslatorPromise = null;
      /* Fall back to online translation. */
    }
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
