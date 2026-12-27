function makeText(value) {
  return typeof document.createTextNode === 'function' ? document.createTextNode(value) : el('span', '', value);
}

function buildHighlightedSentence(tag, className, sentence, term) {
  const node = el(tag, className);
  const range = StudyTools.findTermRange(term, sentence);
  if (!range) {
    node.textContent = sentence;
    return node;
  }
  if (range.start > 0) node.append(makeText(sentence.slice(0, range.start)));
  node.append(el('mark', 'term-highlight', sentence.slice(range.start, range.end)));
  if (range.end < sentence.length) node.append(makeText(sentence.slice(range.end)));
  return node;
}

function restoreShelf() {
  try { sceneShelf = StudyTools.readShelf(localStorage); }
  catch { sceneShelf = []; }
  renderSceneShelf();
}

function renderSceneShelf() {
  const activeId = state.english?.length ? StudyTools.sceneId(fileName, state.rawCues || state.english) : '';
  const others = sceneShelf.filter(item => item.id !== activeId);
  const shelfEl = $('scene-shelf');
  const hasResume = Boolean(state.english?.length);
  shelfEl.classList.toggle('hidden', !others.length);
  document.body.classList.toggle('has-resume', hasResume);
  if (!others.length) {
    $('shelf-list').replaceChildren();
    return;
  }
  const nodes = others.map(item => {
    const row = el('div', 'shelf-item');
    const still = el('img', 'shelf-still');
    still.alt = '';
    showSceneStill(still, item.fileName);
    const frame = el('div', 'shelf-frame');
    frame.append(still);
    const title = sceneTitle(item.fileName);
    const info = el('div', 'shelf-item-info');
    info.append(el('strong', '', title));
    const total = item.cues.length;
    const visitedCount = item.visited.length;
    const pct = total ? Math.round((visitedCount / total) * 100) : 0;
    const meta = el('div', 'shelf-item-meta');
    meta.append(el('span', '', `${item.current + 1} / ${total}. cümle, %${pct}`));
    if (item.bookmarks?.length) meta.append(el('span', '', `${item.bookmarks.length} işaretli`));
    if (item.turkishRaw?.length) meta.append(el('span', 'tr-badge', 'TR'));
    if (item.youtubeVideoId) meta.append(el('span', 'tr-badge', 'YT'));
    info.append(meta);

    const actions = el('div', 'shelf-item-actions');
    const openBtn = el('button', 'shelf-open-btn', 'Aç');
    openBtn.type = 'button';
    openBtn.setAttribute('aria-label', `Aç: ${title}`);
    openBtn.addEventListener('click', () => openShelfScene(item.id));
    const removeBtn = el('button', 'shelf-remove-btn', '×');
    removeBtn.type = 'button';
    removeBtn.setAttribute('aria-label', `${title} kaydını kitaplıktan kaldır`);
    removeBtn.addEventListener('click', event => removeShelfScene(item.id, event));
    actions.append(openBtn, removeBtn);

    row.append(frame, info, actions);
    return row;
  });
  $('shelf-list').replaceChildren(...nodes);
}

function openShelfScene(id) {
  const clicked = sceneShelf.find(entry => entry.id === id);
  if (!clicked) return;
  if (state.english?.length) saveSession();
  const item = sceneShelf.find(entry => entry.id === id) || clicked;
  if (state.mediaUrl && (typeof sameMediaStem !== 'function' || !sameMediaStem(state.mediaName, item.fileName))) {
    detachMediaFile({ silent: true });
  }
  return loadStoredScene(item, startStudy);
}

/** Kayıtlı sahneyi açık çalışma yapar. Uzun sahne, ekran donmasın diye parça parça hazırlanır. */
function loadStoredScene(item, onReady = () => {}) {
  const raw = item.rawCues || item.cues;
  const version = ++loadVersion;
  const combine = item.rawCues ? item.combined !== false : false;
  const finish = prepared => {
    if (version !== loadVersion) return;
    finishRestoreSession(item, prepared);
    saveSession({ force: true });
    onReady();
  };
  if (raw.length > 400 && typeof requestAnimationFrame === 'function') {
    showLoading('Sahne hazırlanıyor…');
    return prepareEnglishCues(raw, combine, () => version !== loadVersion).then(prepared => {
      if (prepared) finish(prepared);
    });
  }
  finish(null);
}

function removeShelfScene(id, event) {
  storageClearVersion++;
  const removed = sceneShelf.filter(entry => entry.id === id);
  sceneShelf = sceneShelf.filter(entry => entry.id !== id);
  persistShelf({ removed: [id] });
  renderSceneShelf();
  if (!removed.length) return;
  showUndoToast(`“${sceneTitle(removed[0].fileName)}” kitaplıktan kaldırıldı.`, () => putScenesBack(removed), event);
}

function putScenesBack(scenes) {
  sceneShelf = StudyTools.mergeShelves(sceneShelf, scenes);
  persistShelf({ restored: scenes.map(scene => scene.id) });
  renderSceneShelf();
}

/** Açık çalışmayı ve bütün çevirileri hemen siler. "Geri al" için kopyaları yalnız bildirim açıkken bellekte durur. */
function forgetActiveStudy(event) {
  const study = state.english?.length ? buildCurrentSessionPayload() : null;
  const translations = [...translationCache];
  if (study) {
    sceneShelf = sceneShelf.filter(item => item.id !== study.id);
    persistShelf({ removed: [study.id] });
  }
  resetActiveStudy();
  try { localStorage.removeItem(StudyTools.sessionKey); localStorage.removeItem(translationCacheKey); } catch { /* Storage may be disabled. */ }
  if (AltSatirDB.isAvailable()) {
    AltSatirDB.del(StudyTools.sessionKey).catch(() => {});
    AltSatirDB.del(translationCacheKey).catch(() => {});
  }
  $('upload-message').textContent = 'Kayıt silindi. Yeni bir altyazı yükleyebilirsin.';
  if (!study) return;
  showUndoToast(`“${sceneTitle(study.fileName)}” silindi.`, () => {
    for (const [text, result] of translations) if (!translationCache.has(text)) cacheTranslation(text, result);
    putScenesBack([study]);
    // Bu arada başka sahne açıldıysa o açık kalır.
    if (state.english?.length) saveSession();
    else loadStoredScene(study);
  }, event);
}

let undoTimer = null;
let pendingUndoAction = null;
let noticeOpener = null;

function hideUndoToast() {
  clearTimeout(undoTimer);
  undoTimer = null;
  pendingUndoAction = null;
  const banner = $('undo-banner');
  const hadFocus = banner?.contains?.(document.activeElement);
  banner?.classList.add('hidden');
  if (hadFocus) {
    noticeOpener?.focus?.();
    // Bildirimi açan düğme silinen satırla gittiyse klavye odağı yine sayfada kalsın.
    if (document.activeElement !== noticeOpener && !activeOverlay) $('main-content').focus?.({ preventScroll: true });
  }
  noticeOpener = null;
}

/** Ekranın altında bildirim gösterir. `link` seçili bir alanda durur. `link` ya da `stay` verilirse kullanıcı kapatana kadar kalır. */
function showNotice(label, { onUndo = null, link = '', stay = false } = {}) {
  const banner = $('undo-banner');
  const labelEl = $('undo-label');
  const linkField = $('notice-link');
  if (!banner || !labelEl) return;
  clearTimeout(undoTimer);
  undoTimer = null;
  noticeOpener = document.activeElement;
  pendingUndoAction = onUndo;
  labelEl.textContent = label;
  $('undo-action').classList.toggle('hidden', !onUndo);
  linkField.classList.toggle('hidden', !link);
  linkField.value = link;
  banner.classList.remove('hidden');
  if (link) {
    linkField.focus?.();
    linkField.select?.();
  } else if (!stay) {
    undoTimer = setTimeout(hideUndoToast, onUndo ? 10000 : 6000);
  }
}

/** Klavyeyle silende (`event.detail` 0) silinen satırın düğmesi de gider; odak "Geri al" düğmesine geçer. */
function showUndoToast(label, onUndo, event) {
  showNotice(label, { onUndo });
  if (event?.detail === 0) $('undo-action').focus?.();
}

function runUndoToast() {
  const fn = pendingUndoAction;
  hideUndoToast();
  if (typeof fn === 'function') fn();
}

/** Açık çalışmayı bellekten de kapatır; yoksa sayfadan ayrılırken saveSession silinen kaydı geri yazar. */
function resetActiveStudy() {
  loadVersion++;
  storageClearVersion++;
  clearTimeout(saveTimer);
  clearTimeout(prefetchTimer);
  clearTimeout(wordTranslationTimer);
  invalidateSession();
  savedStudy = null;
  state.english = null;
  state.rawCues = null;
  state.turkishRaw = null;
  state.turkishMatches = null;
  state.turkishFileName = '';
  state.turkishOffset = 0;
  state.selectedWord = null;
  state.expandedIndex = null;
  state.studying = false;
  state.bookmarks.clear();
  state.visited.clear();
  state.revealedIndices.clear();
  state.translations.clear();
  state.inFlight.clear();
  translationCache.clear();
  episodeAnalysis = null;
  stopSpeech();
  if (typeof clearShadowRecording === 'function') clearShadowRecording(false);
  if (state.mediaUrl || state.youtubeVideoId) detachMediaFile({ silent: true, skipSave: true });
  clearPendingTurkish();
  document.body.classList.remove('studying');
  $('transcript').replaceChildren();
  for (const id of ['study', 'forget-session', 'word-popover']) $(id).classList.add('hidden');
  $('english-file').value = '';
  $('start-button').disabled = true;
  updateResumeCard();
}

/** Bellekteki bütün kayıtları bırakır, ekranı ilk açılıştaki hâline döndürür. Saklanan kayıtlara dokunmaz. */
function forgetEverything() {
  forgetCount++;
  seenStamps = { cleared: readTabStamps()?.cleared };
  vocabulary = [];
  vocabularyStorageProblem = false;
  knownWords = new Set();
  sceneShelf = [];
  editingVocabEntry = null;
  synced.vocabulary = '[]';
  synced.knownWords = [];
  hideUndoToast();
  closeDrawers(false);
  state.errors.clear();
  resetActiveStudy();
  readingSettings = StudyTools.readSettings(localStorage);
  synced.settings = { ...readingSettings };
  state.recallMode = false;
  state.blindListen = false;
  state.autoSpeak = false;
  state.cleanSdh = false;
  applyReadingSettings();
  renderVocabulary();
  updateDailyReviewUi();
  if (typeof syncOnboardingUi === 'function') syncOnboardingUi();
}

/** Kayıtlar başka sekmeden silindiyse bu sekme de unutur; yoksa bellekteki kopyayı geri yazardı. */
function forgetIfCleared() {
  if (readTabStamps()?.cleared === seenStamps?.cleared) return;
  forgetEverything();
  $('upload-message').textContent = 'Kayıtlar başka bir sekmeden silindi. Yeni bir altyazı yükleyebilirsin.';
}

let clearAllArmed = false;
let clearAllTimer = null;

async function clearAllLocalData() {
  const btn = $('clear-all-data');
  const status = $('clear-data-status');
  if (!clearAllArmed) {
    clearAllArmed = true;
    if (btn) btn.textContent = 'Emin misin? Tekrar tıkla';
    clearTimeout(clearAllTimer);
    clearAllTimer = setTimeout(() => {
      clearAllArmed = false;
      if (btn) btn.textContent = 'Bu tarayıcıdaki tüm verileri sil';
    }, 5000);
    return;
  }
  clearAllArmed = false;
  clearTimeout(clearAllTimer);
  if (btn) btn.textContent = 'Bu tarayıcıdaki tüm verileri sil';

  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith('altsatir-')) localStorage.removeItem(k);
    }
    // Açık olan öbür sekmelere haber: bellekteki kopyalarını bırakırlar. Silme bitince yazılır.
    localStorage.setItem(`${tabStampPrefix}cleared`, `${tabId}${++tabWrites}`);
  } catch { /* Ignore restricted storage */ }
  forgetEverything();
  $('upload-message').textContent = 'Yeni bir altyazı yükleyebilirsin.';

  // Sitenin çevrimdışı kopyası (altsatir-shell-*) kişisel veri değildir. Silinirse site internetsiz açılmaz.
  const databaseKeys = [
    StudyTools.sessionKey,
    StudyTools.shelfKey,
    StudyTools.vocabularyKey,
    StudyTools.settingsKey,
    StudyTools.knownWordsKey,
    translationCacheKey,
    'altsatir-pending-share-v1'
  ];
  await Promise.allSettled(databaseKeys.map(k => AltSatirDB.del(k)));
  if (status) status.textContent = 'Bu tarayıcıdaki bütün AltSatır kayıtların silindi.';
}

function clearSceneShelf(event) {
  storageClearVersion++;
  const activeId = state.english?.length ? StudyTools.sceneId(fileName, state.rawCues || state.english) : '';
  const cleared = sceneShelf.filter(entry => entry.id !== activeId);
  const clearedIds = cleared.map(entry => entry.id);
  sceneShelf = sceneShelf.filter(entry => entry.id === activeId);
  persistShelf({ removed: clearedIds });
  renderSceneShelf();
  if (cleared.length) {
    showUndoToast(`${cleared.length} sahne kitaplıktan kaldırıldı.`, () => putScenesBack(cleared), event);
  }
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

function adoptSavedStudy(saved, prepared = null, trOverride = null) {
  state.rawCues = saved.rawCues || saved.cues;
  state.combined = saved.rawCues ? saved.combined !== false : false;
  if (trOverride) {
    state.turkishRaw = Array.isArray(trOverride.trCues) ? trOverride.trCues : null;
    state.turkishFileName = typeof trOverride.trName === 'string' ? trOverride.trName : '';
    state.turkishOffset = 0;
  } else {
    state.turkishRaw = Array.isArray(saved.turkishRaw) ? saved.turkishRaw : null;
    state.turkishFileName = typeof saved.turkishFileName === 'string' ? saved.turkishFileName : '';
    state.turkishOffset = Number.isFinite(saved.turkishOffset) ? saved.turkishOffset : 0;
  }
  state.syntheticTime = Boolean(saved.syntheticTime);
  state.mediaOffset = Number.isFinite(saved.mediaOffset) ? Math.max(-60, Math.min(60, Number(saved.mediaOffset.toFixed(1)))) : 0;
  const savedYtId = !state.syntheticTime && StudyTools.sanitizeYouTubeId ? StudyTools.sanitizeYouTubeId(saved.youtubeVideoId) : '';
  if (state.youtubeVideoId && state.youtubeVideoId !== savedYtId && typeof detachYouTubeVideo === 'function') {
    detachYouTubeVideo({ silent: true, skipSave: true });
  }
  if (savedYtId && !state.mediaUrl) {
    state.youtubeVideoId = savedYtId;
    state.mediaCollapsed = false;
    $('media-filename').textContent = `YouTube (${savedYtId})`;
  } else {
    state.youtubeVideoId = '';
  }
  if (prepared) applyPreparedCues(prepared);
  else rebuildEnglishCues(state.combined);
  if (Number.isInteger(saved.currentSource) && saved.rawCues) {
    let mapped = state.english.findIndex(cue => cue.sourceIndices.includes(saved.currentSource));
    if (mapped < 0) mapped = state.english.findIndex(cue => (cue.sourceIndices?.[0] ?? 0) >= saved.currentSource);
    state.current = mapped >= 0 ? mapped : Math.min(saved.current, state.english.length - 1);
  } else {
    state.current = Math.min(saved.current, state.english.length - 1);
  }
  state.visited = new Set(saved.visited.filter(i => i < state.english.length));
  state.bookmarks = new Set((Array.isArray(saved.bookmarks) ? saved.bookmarks : []).filter(i => Number.isInteger(i) && i >= 0 && i < state.rawCues.length));
}

function restoreSession() {
  let saved;
  try { saved = StudyTools.readSession(localStorage); } catch { return; }
  if (!saved) return;
  const version = loadVersion;
  const raw = saved.rawCues || saved.cues;
  const combine = saved.rawCues ? saved.combined !== false : false;
  const finish = prepared => {
    if (version !== loadVersion) return;
    finishRestoreSession(saved, prepared);
  };
  if (raw.length > 400 && typeof requestAnimationFrame === 'function') {
    showLoading('Son çalışman hazırlanıyor…');
    $('upload-message').textContent = 'Son çalışman hazırlanıyor…';
    showUploadCharacter('thinking');
    return prepareEnglishCues(raw, combine, () => version !== loadVersion).then(prepared => {
      if (prepared) finish(prepared);
    }).catch(() => {
      if (version === loadVersion) {
        $('upload-message').textContent = 'Son çalışma hazırlanamadı. Yeni bir dosya seçebilirsin.';
        hideLoading();
        showUploadCharacter('error');
      }
    });
  }
  finish(null);
}

function finishRestoreSession(saved, prepared) {
  adoptSavedStudy(saved, prepared);
  fileName = typeof saved.fileName === 'string' ? saved.fileName : 'Son altyazı';
  restoreTranslations(saved);
  showStudyScene();
  if (typeof syncLandingUploadCards === 'function') syncLandingUploadCards();
  $('start-button').disabled = false;
  $('start-button').textContent = 'Kaldığın yerden devam et';
  $('upload-message').textContent = `Son çalışman hazır. ${state.current + 1}. satırdan devam edebilirsin.`;
  showUploadCharacter(null);
  $('forget-session').classList.remove('hidden');
  const activeId = StudyTools.sceneId(fileName, state.rawCues || state.english);
  if (!sceneShelf.some(item => item.id === activeId)) {
    const valid = StudyTools.validateShelfEntry({ ...saved, id: activeId, fileName });
    if (valid) {
      sceneShelf = [valid, ...sceneShelf].slice(0, StudyTools.maxShelfItems);
      persistShelf({ restored: [activeId] });
    }
  }
  rememberStudy(saved.updatedAt);
  syncStudyOptions();
  updateResumeCard();
  hideLoading();
}

function updateResumeCard() {
  const ready = Boolean(state.english?.length);
  $('resume-card').classList.toggle('hidden', !ready);
  renderSceneShelf();
  if (!ready) return;
  const cue = state.english[state.current];
  const translation = state.turkishMatches?.[state.current] || state.translations.get(cue.text)?.text || '';
  $('resume-filename').textContent = sceneTitle(fileName);
  showSceneStill($('resume-still'), fileName);
  $('resume-line-en').textContent = cue.text;
  $('resume-line-en').classList.toggle('hidden', state.blindListen);
  $('resume-line-tr').textContent = translation;
  $('resume-line-tr').classList.toggle('hidden', !translation || state.blindListen || state.recallMode);
  const pct = Math.round((state.visited.size / state.english.length) * 100);
  $('resume-position').textContent = `${state.current + 1} / ${state.english.length}. cümle, bölümün %${pct}’i gezildi`;
  $('resume-progress-bar').style.width = `${pct}%`;
}

function persistVocabulary() {
  if (vocabularyStorageProblem) {
    $('vocabulary-status').textContent = 'Kayıtlı kelime listesi doğrulanamadı. Mevcut kayıt korunuyor; değişiklikler yalnızca bu oturumda.';
    return false;
  }
  vocabMutationVersion++;
  if (!takeStored('vocabulary')) {
    refreshFromOtherTabs().then(persistVocabulary);
    return true;
  }
  const snapshot = vocabulary.slice(0, 2000);
  const raw = JSON.stringify(snapshot);
  const hasIdb = AltSatirDB.isAvailable();
  const written = !hasIdb ? null
    : snapshot.length ? AltSatirDB.set(StudyTools.vocabularyKey, snapshot) : AltSatirDB.del(StudyTools.vocabularyKey);
  synced.vocabulary = raw;
  try {
    localStorage.setItem(StudyTools.vocabularyKey, raw);
    announceChange('vocabulary');
    $('vocabulary-status').textContent = 'Kelime listen bu tarayıcıda kaydedildi.';
    return true;
  } catch {
    if (hasIdb) {
      try { localStorage.removeItem(StudyTools.vocabularyKey); } catch { /* Ignore */ }
      written.then(() => announceChange('vocabulary'));
      $('vocabulary-status').textContent = 'Kelime listen bu tarayıcıda kaydedildi.';
      return true;
    }
    $('vocabulary-status').textContent = 'Kayıt kullanılamıyor. Kelime listendeki değişiklikler yalnızca bu oturumda tutuluyor.';
    return false;
  }
}

function insertVocabularyEntry({ term, meaning, sentence, start = 0, sourceFile = fileName, category = '', note = '', markCoach = true }) {
  const cleanTerm = String(term || '').trim().slice(0, 120);
  const cleanMeaning = String(meaning || '').trim().slice(0, 240);
  if (!cleanTerm || !cleanMeaning) return { status: 'invalid' };
  const cleanSentence = String(sentence || cleanTerm).trim().slice(0, 500) || cleanTerm;
  if (vocabulary.some(v => v.term.toLowerCase() === cleanTerm.toLowerCase() && v.sentence === cleanSentence)) {
    return { status: 'duplicate' };
  }
  if (vocabulary.length >= 2000) return { status: 'limit' };
  const entry = {
    term: cleanTerm,
    meaning: cleanMeaning,
    sentence: cleanSentence,
    start: Number.isFinite(start) ? start : 0,
    fileName: sourceFile || 'Kişisel liste',
    addedAt: Date.now(),
    reps: 0,
    interval: 0,
    ease: 2.5,
    nextReview: Date.now(),
    ...(category ? { category } : {}),
    ...(note ? { note: String(note).trim().slice(0, 500) } : {})
  };
  vocabulary.push(entry);
  persistVocabulary();
  updateVocabBadges();
  if (markCoach && typeof markOnboardingStep === 'function') markOnboardingStep('save');
  return { status: 'added', entry };
}

function addVocabulary(selected, meaning, category = '') {
  const cue = state.english?.[selected.index];
  if (!cue || state.selectedWord !== selected || !meaning) return;
  const res = insertVocabularyEntry({
    term: selected.text,
    meaning,
    sentence: cue.text,
    start: cue.start,
    sourceFile: fileName,
    category
  });
  if (res.status === 'limit') {
    $('vocabulary-status').textContent = 'Liste 2000 kayda ulaştı. Yeni kelime eklemek için bazı kayıtları kaldır.';
    openVocabularyDrawer('list');
    return;
  }
  if (res.status !== 'added') return;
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
  if (typeof updateDailyReviewUi === 'function') updateDailyReviewUi();
}

function getScopedVocabulary() {
  if (vocabSourceFilter === '__current__') {
    return fileName ? vocabulary.filter(entry => entry.fileName === fileName) : vocabulary;
  }
  if (vocabSourceFilter) {
    return vocabulary.filter(entry => entry.fileName === vocabSourceFilter);
  }
  return vocabulary;
}

function syncVocabSourceOptions() {
  const select = $('vocabulary-source-filter');
  const counts = new Map();
  for (const entry of vocabulary) {
    counts.set(entry.fileName, (counts.get(entry.fileName) || 0) + 1);
  }
  const options = [];
  const allOpt = el('option', '', `Tüm bölümler (${vocabulary.length})`);
  allOpt.value = '';
  options.push(allOpt);
  if (state.english && fileName) {
    const curOpt = el('option', '', `Sadece bu bölüm: ${sceneTitle(fileName)} (${counts.get(fileName) || 0})`);
    curOpt.value = '__current__';
    options.push(curOpt);
  }
  for (const [name, count] of counts.entries()) {
    if (!name || (state.english && fileName && name === fileName)) continue;
    const opt = el('option', '', `${sceneTitle(name)} (${count})`);
    opt.value = name;
    options.push(opt);
  }
  if (state.english && fileName && vocabSourceFilter === fileName) {
    vocabSourceFilter = '__current__';
  }
  if (vocabSourceFilter && vocabSourceFilter !== '__current__' && !counts.has(vocabSourceFilter)) {
    vocabSourceFilter = '';
  }
  if (vocabSourceFilter === '__current__' && (!state.english || !fileName)) {
    vocabSourceFilter = '';
  }
  select.replaceChildren(...options);
  select.value = vocabSourceFilter;

  const scoped = getScopedVocabulary();
  const due = scoped.filter(e => StudyTools.isDue(e)).length;
  const learned = scoped.filter(e => !StudyTools.isDue(e) && e.reps > 0).length;
  $('vocabulary-summary').textContent = `${scoped.length} kayıt, ${due} tekrar bekliyor, ${learned} pekiştirildi`;
}

function buildPracticeScopeBar(refreshFn) {
  if (!state.english || !fileName) return null;
  const inCurrent = vocabulary.filter(e => e.fileName === fileName).length;
  if (!inCurrent && vocabSourceFilter !== '__current__') return null;
  const bar = el('div', 'practice-scope-bar');
  const isCurrentOnly = vocabSourceFilter === '__current__';
  bar.append(el('span', '', isCurrentOnly ? `Kapsam: Sadece bu bölüm (${inCurrent})` : `Kapsam: Tüm bölümler (${vocabulary.length})`));
  const toggleBtn = el('button', 'mode-chip', isCurrentOnly ? 'Tüm bölümleri çalış' : `Sadece bu bölüm (${inCurrent})`);
  toggleBtn.type = 'button';
  toggleBtn.setAttribute('aria-pressed', String(isCurrentOnly));
  toggleBtn.addEventListener('click', () => {
    vocabSourceFilter = isCurrentOnly ? '' : '__current__';
    syncVocabSourceOptions();
    refreshFn();
  });
  bar.append(toggleBtn);
  return bar;
}

function renderVocabulary() {
  updateVocabBadges();
  syncVocabSourceOptions();
  const foldSearch = s => String(s || '').toLocaleLowerCase('tr').replace(/ı/g, 'i');
  const rawQuery = $('vocabulary-search').value.trim();
  const query = foldSearch(rawQuery);
  const scoped = getScopedVocabulary();
  const matches = scoped.filter(entry => {
    const due = StudyTools.isDue(entry);
    if (vocabFilter === 'due' && !due) return false;
    if (vocabFilter === 'learned' && (due || !(entry.reps > 0))) return false;
    if (vocabFilter === 'weak' && (!StudyTools.isWeakWord || !StudyTools.isWeakWord(entry))) return false;
    return foldSearch(`${entry.term} ${entry.meaning} ${entry.sentence} ${entry.note || ''}`).includes(query);
  });

  const children = [];
  for (const entry of [...matches].reverse()) {
    const item = document.createElement('article');
    item.className = 'vocabulary-entry';

    const head = el('div', 'vocab-entry-head');
    head.append(el('strong', '', entry.term));

    const controls = el('div', 'vocab-entry-controls');
    const listenTerm = el('button', '', 'Kelimeyi dinle');
    listenTerm.type = 'button';
    listenTerm.addEventListener('click', () => speakText(entry.term, listenTerm));

    const listenSentence = el('button', '', 'Cümleyi dinle');
    listenSentence.type = 'button';
    listenSentence.addEventListener('click', () => speakText(entry.sentence, listenSentence));

    const editBtn = el('button', '', editingVocabEntry === entry ? 'Vazgeç' : 'Düzenle');
    editBtn.type = 'button';
    editBtn.addEventListener('click', () => {
      editingVocabEntry = editingVocabEntry === entry ? null : entry;
      renderVocabulary();
    });

    const removeBtn = el('button', '', 'Kaldır');
    removeBtn.type = 'button';
    removeBtn.setAttribute('aria-label', `${entry.term} kaydını kelime listesinden kaldır`);
    removeBtn.addEventListener('click', () => {
      const removedIndex = vocabulary.indexOf(entry);
      if (removedIndex < 0) return;
      vocabulary = vocabulary.filter(v => v !== entry);
      if (editingVocabEntry === entry) editingVocabEntry = null;
      persistVocabulary();
      renderVocabulary();
      if (state.english) renderWordSelection();
      showUndoToast(`"${entry.term}" kelime listenden kaldırıldı.`, () => {
        if (!vocabulary.includes(entry)) {
          const insertAt = Math.min(removedIndex, vocabulary.length);
          vocabulary.splice(insertAt, 0, entry);
          persistVocabulary();
          renderVocabulary();
          if (state.english) renderWordSelection();
        }
      });
    });

    const more = document.createElement('details');
    more.className = 'vocab-more';
    more.append(el('summary', '', 'İşlemler'));
    const moreActions = el('div', 'vocab-more-actions');
    moreActions.append(listenSentence, editBtn, removeBtn);
    more.append(moreActions);
    controls.append(listenTerm, more);
    head.append(controls);
    item.append(head);

    if (editingVocabEntry === entry) {
      const editRow = el('div', 'vocab-edit-row');
      const input = document.createElement('input');
      input.type = 'text';
      input.value = entry.meaning;
      input.setAttribute('aria-label', 'Türkçe anlamı');
      const noteInput = document.createElement('input');
      noteInput.type = 'text';
      noteInput.maxLength = 500;
      noteInput.value = entry.note || '';
      noteInput.placeholder = 'Kişisel not / ipucu (isteğe bağlı)';
      noteInput.setAttribute('aria-label', 'Kişisel not');
      const saveBtn = el('button', 'mini-action', 'Kaydet');
      saveBtn.type = 'button';
      const commit = () => {
        const nextMeaning = input.value.trim();
        if (nextMeaning) {
          entry.meaning = nextMeaning;
          const nextNote = noteInput.value.trim().slice(0, 500);
          if (nextNote) entry.note = nextNote;
          else delete entry.note;
          editingVocabEntry = null;
          persistVocabulary();
          renderVocabulary();
        }
      };
      saveBtn.addEventListener('click', commit);
      input.addEventListener('keydown', e => { if (e.key === 'Enter') commit(); });
      noteInput.addEventListener('keydown', e => { if (e.key === 'Enter') commit(); });
      editRow.append(input, noteInput, saveBtn);
      item.append(editRow);
    } else {
      item.append(el('p', 'vocabulary-meaning', entry.meaning));
      if (entry.note) item.append(el('p', 'vocab-note', `Not: ${entry.note}`));
    }

    const sentence = buildHighlightedSentence('blockquote', '', entry.sentence, entry.term);
    item.append(sentence);

    const meta = el('div', 'vocab-meta-line');
    const due = StudyTools.isDue(entry);
    const statusText = due ? 'Tekrar zamanı' : `${entry.interval || 1} gün sonra tekrar`;
    const pill = el('span', `srs-pill${due ? ' is-due' : ''}`, statusText);
    const source = el('span', 'vocabulary-source', `${sceneTitle(entry.fileName)}, ${fmt(entry.start)}`);
    meta.append(source, pill);
    if (state.english && entry.fileName === fileName) {
      const jumpBtn = el('button', 'text-link', 'Sahneye git');
      jumpBtn.type = 'button';
      jumpBtn.addEventListener('click', () => {
        closeDrawers();
        const exact = state.english.findIndex(c => c.text === entry.sentence && Math.abs(c.start - entry.start) < 2);
        const targetIdx = exact >= 0 ? exact : state.english.findIndex(c => c.text === entry.sentence);
        if (targetIdx >= 0) {
          clearFiltersForCueAndSelect(targetIdx, true);
        } else {
          jumpToTime(entry.start);
        }
      });
      meta.append(jumpBtn);
    }
    item.append(meta);
    children.push(item);
  }

  if (!children.length) {
    const emptyText = rawQuery
      ? 'Bu aramayla eşleşen kayıt yok.'
      : vocabFilter === 'due'
        ? 'Şu an tekrar zamanı gelen kelime yok. Harikasın!'
        : vocabFilter === 'weak'
          ? 'Şu an zorlandığın kelime görünmüyor. Harika gidiyorsun!'
          : 'Bir kelime veya ifade seçip "Kaydet" düğmesine bas. Anlamı ve sahne cümlesi burada saklanır.';
    children.push(el('p', 'vocabulary-empty', emptyText));
  }
  $('vocabulary-list').replaceChildren(...children);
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

function persistKnownWords() {
  knownWordsMutationVersion++;
  if (!takeStored('knownWords')) {
    refreshFromOtherTabs().then(persistKnownWords);
    return true;
  }
  const snapshot = StudyTools.sanitizeKnownWords([...knownWords]);
  knownWords = new Set(snapshot);
  const hasIdb = AltSatirDB.isAvailable();
  const written = !hasIdb ? null
    : snapshot.length ? AltSatirDB.set(StudyTools.knownWordsKey, snapshot) : AltSatirDB.del(StudyTools.knownWordsKey);
  synced.knownWords = snapshot;
  try {
    // Boş liste de yazılır: kaydın hiç olmaması "yer kalmadı, veritabanına bak" demektir.
    localStorage.setItem(StudyTools.knownWordsKey, JSON.stringify(snapshot));
    announceChange('knownWords');
    return true;
  } catch {
    if (hasIdb) {
      try { localStorage.removeItem(StudyTools.knownWordsKey); } catch { /* Ignore */ }
      written.then(() => announceChange('knownWords'));
      return true;
    }
    return false;
  }
}

function markWordKnown(word) {
  const clean = StudyTools.sanitizeKnownWords([word])[0];
  if (!clean) return;
  knownWords.add(clean);
  persistKnownWords();
  if (episodeAnalysis) renderInsightsDrawer();
}

function resetKnownWords() {
  knownWords.clear();
  persistKnownWords();
  if (episodeAnalysis) renderInsightsDrawer();
}

function buildSceneCard(className, scene, cueCount) {
  const card = el('button', className);
  card.type = 'button';
  const still = el('img', 'scene-still');
  still.loading = 'lazy';
  still.alt = '';
  still.width = 320;
  still.height = 180;
  still.src = `./stills/${scene.id}.svg`;
  card.append(
    still,
    el('strong', '', scene.title),
    el('span', 'sample-scene-meta', `${scene.level}, ${scene.genre}, ${cueCount} cümle`),
    el('span', 'sample-scene-desc', scene.description)
  );
  return card;
}

function renderSampleScenes() {
  const grid = $('sample-scene-grid');
  const scenes = Array.isArray(globalThis.SAMPLE_SCENES) ? globalThis.SAMPLE_SCENES : [];
  if (!grid || !scenes.length) return;
  if (!scenes.some(s => s.id === selectedSampleId)) selectedSampleId = scenes[0].id;
  const cards = scenes.map(scene => {
    const selected = scene.id === selectedSampleId;
    const card = buildSceneCard(`sample-scene-card${selected ? ' is-selected' : ''}`, scene, scene.trCues.length);
    card.setAttribute('role', 'radio');
    card.setAttribute('aria-checked', String(selected));
    card.dataset.sceneId = scene.id;
    card.addEventListener('click', () => {
      selectedSampleId = scene.id;
      renderSampleScenes();
    });
    card.addEventListener('dblclick', () => {
      selectedSampleId = scene.id;
      loadSampleSubtitle($('sample-with-tr').checked, selectedSampleId);
    });
    return card;
  });
  const hadFocus = grid.contains?.(document.activeElement);
  grid.replaceChildren(...cards);
  if (hadFocus) cards.find(card => card.dataset.sceneId === selectedSampleId)?.focus();
}

let packLevelFilter = 'all';

function renderScenePacks() {
  const grid = $('scene-pack-grid');
  const packs = Array.isArray(globalThis.SCENE_PACKS) ? globalThis.SCENE_PACKS : [];
  if (!grid || !packs.length) return;
  const filtered = packs.filter(pack => {
    if (packLevelFilter === 'all') return true;
    const lvl = String(pack.level || '').toUpperCase();
    if (packLevelFilter === 'A2') return lvl.includes('A2');
    if (packLevelFilter === 'B1') return lvl.includes('B1');
    if (packLevelFilter === 'B2') return lvl.includes('B2') || lvl.includes('C1');
    return true;
  });
  const cards = filtered.map(pack => {
    const card = buildSceneCard('sample-scene-card pack-card', pack, pack.cueCount);
    card.dataset.packId = pack.id;
    card.addEventListener('click', () => {
      if (typeof loadScenePack === 'function') {
        loadScenePack(pack.id, $('sample-with-tr')?.checked !== false);
      }
    });
    return card;
  });
  grid.replaceChildren(...cards);
}

function printPair(term, meaning) {
  const row = el('li', 'print-row');
  row.append(el('strong', '', term), el('span', '', meaning));
  return row;
}

function printEpisodeSummary() {
  if (!episodeAnalysis || !state.english?.length) return;
  const sheet = $('print-sheet');
  if (!sheet) return;
  const nodes = [];
  const head = el('header', 'print-header');
  head.append(
    el('h1', '', `Bölüm özeti: ${sceneTitle(fileName) || 'Sahne'}`),
    el('p', '', `${episodeAnalysis.cueCount} cümle, ${episodeAnalysis.uniqueWords} benzersiz kelime${episodeAnalysis.cefrTotal ? `, %${episodeAnalysis.basicRatio} temel ve orta (A1–B1), %${100 - episodeAnalysis.basicRatio} ileri (B2–C1)` : ''}`)
  );
  nodes.push(head);

  const visibleAdvanced = (episodeAnalysis.advancedWords || []).filter(item => !knownWords.has(item.word));
  if (visibleAdvanced.length) {
    const sec = el('section', 'print-section');
    sec.append(el('h2', '', 'İleri seviye kelimeler (B2–C1)'));
    const list = el('ul', 'print-list');
    for (const item of visibleAdvanced.slice(0, 30)) {
      list.append(printPair(`${item.word} (${item.level}, ${item.count}×)`, item.meaning));
    }
    sec.append(list);
    nodes.push(sec);
  }

  if (episodeAnalysis.expressions.length) {
    const sec = el('section', 'print-section');
    sec.append(el('h2', '', 'Deyimler, fiil kalıpları ve konuşma dili'));
    const list = el('ul', 'print-list');
    for (const exp of episodeAnalysis.expressions.slice(0, 40)) {
      list.append(printPair(`${exp.phrase} (${exp.count}×)`, exp.meaning));
    }
    sec.append(list);
    nodes.push(sec);
  }

  if (episodeAnalysis.grammarPatterns?.length) {
    const sec = el('section', 'print-section');
    sec.append(el('h2', '', 'Dilbilgisi yapıları'));
    const list = el('ul', 'print-list');
    for (const g of episodeAnalysis.grammarPatterns.slice(0, 30)) {
      list.append(printPair(`${g.phrase} (${g.count}×)`, `${g.title}: ${g.meaning}`));
    }
    sec.append(list);
    nodes.push(sec);
  }

  if (episodeAnalysis.connectedSpeech?.length) {
    const sec = el('section', 'print-section');
    sec.append(el('h2', '', 'Hızlı konuşma ve ses birleşmeleri'));
    const list = el('ul', 'print-list');
    for (const cs of episodeAnalysis.connectedSpeech.slice(0, 30)) {
      list.append(printPair(`${cs.phrase} (${cs.count}×)`, `${cs.title}: ${cs.meaning}`));
    }
    sec.append(list);
    nodes.push(sec);
  }

  sheet.replaceChildren(...nodes);
  window.print?.();
}

function printVocabularySheet() {
  const scoped = getScopedVocabulary();
  if (!scoped.length) {
    $('vocabulary-status').textContent = vocabulary.length ? 'Seçili kapsamda yazdırılacak kelime yok.' : 'Yazdırmak için önce listene kelime ekle.';
    return;
  }
  const sheet = $('print-sheet');
  if (!sheet) return;
  const scopeName = vocabSourceFilter === '__current__' ? fileName : vocabSourceFilter;
  const scopeLabel = sceneTitle(scopeName) || 'Tüm bölümler';
  const head = el('header', 'print-header');
  head.append(
    el('h1', '', 'Kelime listem'),
    el('p', '', `${scopeLabel}, ${scoped.length} kayıt`)
  );
  const list = el('ul', 'print-list');
  for (const entry of scoped) {
    const card = printPair(entry.term, entry.meaning);
    card.append(el('p', 'print-sentence', entry.sentence));
    if (entry.note) card.append(el('p', 'print-note', `Not: ${entry.note}`));
    list.append(card);
  }
  sheet.replaceChildren(head, list);
  window.print?.();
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
  const thirdStat = state.syntheticTime
    ? statCard('Toplam kelime', episodeAnalysis.wordCount)
    : statCard('Konuşma hızı', episodeAnalysis.wordsPerMinute ? `${episodeAnalysis.wordsPerMinute} klm/dk` : durationMin);
  stats.replaceChildren(
    statCard('Toplam cümle', episodeAnalysis.cueCount),
    statCard('Benzersiz kelime', episodeAnalysis.uniqueWords),
    thirdStat,
    statCard('Yakalanan kalıp', episodeAnalysis.expressions.length)
  );

  const cefrBox = $('insights-cefr');
  if (cefrBox) {
    const total = episodeAnalysis.cefrTotal || 0;
    const counts = episodeAnalysis.cefrCounts || { A1: 0, A2: 0, B1: 0, B2: 0, C1: 0 };
    if (total > 0) {
      const a12 = counts.A1 + counts.A2;
      const b1 = counts.B1;
      const b2c1 = counts.B2 + counts.C1;
      const basicPct = episodeAnalysis.basicRatio;
      const advPct = Math.max(0, 100 - basicPct);
      const summary = el('p', 'cefr-summary', `Seviye profili: %${basicPct} temel ve orta (A1–B1), %${advPct} ileri (B2–C1)`);
      const bar = el('div', 'cefr-bar');
      bar.setAttribute('aria-hidden', 'true');
      if (a12 > 0) { const s = el('span', 'cefr-seg is-a'); s.style.width = `${(a12 / total) * 100}%`; bar.append(s); }
      if (b1 > 0) { const s = el('span', 'cefr-seg is-b1'); s.style.width = `${(b1 / total) * 100}%`; bar.append(s); }
      if (b2c1 > 0) { const s = el('span', 'cefr-seg is-adv'); s.style.width = `${(b2c1 / total) * 100}%`; bar.append(s); }
      const pills = el('div', 'cefr-pills');
      for (const lvl of ['A1', 'A2', 'B1', 'B2', 'C1']) {
        if (counts[lvl] > 0) pills.append(el('span', `badge cefr-pill is-${lvl.toLowerCase()}`, `${lvl}: ${counts[lvl]}`));
      }
      cefrBox.replaceChildren(summary, bar, pills);
      cefrBox.classList.remove('hidden');
    } else {
      cefrBox.replaceChildren();
      cefrBox.classList.add('hidden');
    }
  }

  let hiddenInEpisode = 0;
  const advList = $('insights-advanced');
  if (advList) {
    const allAdv = episodeAnalysis.advancedWords || [];
    const visibleAdv = allAdv.filter(item => !knownWords.has(item.word));
    hiddenInEpisode += allAdv.length - visibleAdv.length;
    if (!visibleAdv.length) {
      const msg = allAdv.length
        ? 'Bu bölümdeki tüm B2–C1 kelimeleri biliyorum olarak işaretledin.'
        : 'Bu bölümde B2–C1 seviyesinde sözlük eşleşmesi bulunamadı.';
      advList.replaceChildren(el('p', 'vocabulary-empty', msg));
    } else {
      const advNodes = visibleAdv.map(adv => {
        const item = el('div', 'insight-item');
        const main = el('div', 'insight-item-main');
        const titleRow = el('div', 'insight-title-row');
        titleRow.append(
          el('strong', '', `${adv.word} (${adv.count}×)`),
          el('span', `badge cefr-pill is-${adv.level.toLowerCase()}`, adv.level)
        );
        main.append(titleRow, el('p', '', adv.meaning));
        const actions = el('div', 'insight-item-actions');
        const jumpLabel = state.syntheticTime ? `#${adv.firstIndex + 1}` : fmt(state.english[adv.firstIndex]?.start || 0);
        const goBtn = el('button', '', jumpLabel);
        goBtn.type = 'button';
        goBtn.addEventListener('click', () => {
          closeDrawers();
          selectLine(adv.firstIndex, true);
        });
        const saveBtn = el('button', '', 'Kaydet');
        saveBtn.type = 'button';
        const cue = state.english[adv.firstIndex];
        const termToSave = adv.surface || adv.word;
        const exists = cue && vocabulary.some(v => v.term.toLowerCase() === termToSave.toLowerCase() && v.sentence === cue.text);
        if (exists) { saveBtn.textContent = 'Kayıtlı'; saveBtn.disabled = true; }
        saveBtn.addEventListener('click', () => {
          if (!cue) return;
          const res = insertVocabularyEntry({
            term: termToSave,
            meaning: adv.meaning,
            sentence: cue.text,
            start: cue.start,
            sourceFile: fileName,
            category: adv.level
          });
          if (res.status === 'added' || res.status === 'duplicate') {
            renderVocabulary();
            saveBtn.textContent = 'Kayıtlı';
            saveBtn.disabled = true;
          }
        });
        const knownBtn = el('button', 'known-word-btn', 'Biliyorum');
        knownBtn.type = 'button';
        knownBtn.setAttribute('aria-label', `${adv.word} kelimesini biliyorum olarak gizle`);
        knownBtn.addEventListener('click', () => markWordKnown(adv.word));
        actions.append(goBtn, saveBtn, knownBtn);
        item.append(main, actions);
        return item;
      });
      advList.replaceChildren(...advNodes);
    }
  }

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
      const jumpLabel = state.syntheticTime ? `#${exp.firstIndex + 1}` : fmt(state.english[exp.firstIndex]?.start || 0);
      const goBtn = el('button', '', jumpLabel);
      goBtn.type = 'button';
      goBtn.addEventListener('click', () => {
        closeDrawers();
        selectLine(exp.firstIndex, true);
      });
      const saveBtn = el('button', '', 'Kaydet');
      saveBtn.type = 'button';
      const cue = state.english[exp.firstIndex];
      const exists = cue && vocabulary.some(v => v.term.toLowerCase() === exp.phrase.toLowerCase() && v.sentence === cue.text);
      if (exists) { saveBtn.textContent = 'Kayıtlı'; saveBtn.disabled = true; }
      saveBtn.addEventListener('click', () => {
        if (!cue) return;
        const res = insertVocabularyEntry({
          term: exp.phrase,
          meaning: exp.meaning,
          sentence: cue.text,
          start: cue.start,
          sourceFile: fileName,
          category: exp.category
        });
        if (res.status === 'added' || res.status === 'duplicate') {
          renderVocabulary();
          saveBtn.textContent = 'Kayıtlı';
          saveBtn.disabled = true;
        }
      });
      actions.append(goBtn, saveBtn);
      item.append(main, actions);
      return item;
    });
    expList.replaceChildren(...nodes);
  }

  const grammarSec = $('insights-grammar-section');
  const grammarList = $('insights-grammar');
  const gItems = episodeAnalysis.grammarPatterns || [];
  if (grammarSec && grammarList) {
    grammarSec.classList.toggle('hidden', !gItems.length);
    if (gItems.length) {
      grammarList.replaceChildren(...gItems.map(g => {
        const item = el('div', 'insight-item');
        const main = el('div', 'insight-item-main');
        const titleRow = el('div', 'insight-title-row');
        titleRow.append(el('strong', '', `${g.phrase} (${g.count}×)`), el('span', 'badge is-grammar', g.title));
        main.append(titleRow, el('p', '', g.meaning));
        const actions = el('div', 'insight-item-actions');
        const jumpLabel = state.syntheticTime ? `#${g.firstIndex + 1}` : fmt(state.english[g.firstIndex]?.start || 0);
        const goBtn = el('button', '', jumpLabel);
        goBtn.type = 'button';
        goBtn.addEventListener('click', () => { closeDrawers(); selectLine(g.firstIndex, true); });
        const dizBtn = el('button', '', 'Cümleyi diz');
        dizBtn.type = 'button';
        dizBtn.title = 'Bu dilbilgisi cümlesiyle cümle dizme pratiği yap';
        dizBtn.addEventListener('click', () => {
          scrambleSource = 'scene';
          openVocabularyDrawer('scramble');
          buildScrambleDeckView(g.firstIndex);
        });
        actions.append(goBtn, dizBtn);
        item.append(main, actions);
        return item;
      }));
    } else {
      grammarList.replaceChildren();
    }
  }

  const connectedSec = $('insights-connected-section');
  const connectedList = $('insights-connected');
  const cItems = episodeAnalysis.connectedSpeech || [];
  if (connectedSec && connectedList) {
    connectedSec.classList.toggle('hidden', !cItems.length);
    if (cItems.length) {
      connectedList.replaceChildren(...cItems.map(cs => {
        const item = el('div', 'insight-item');
        const main = el('div', 'insight-item-main');
        const titleRow = el('div', 'insight-title-row');
        titleRow.append(el('strong', '', `${cs.phrase} (${cs.count}×)`), el('span', 'badge is-connected', cs.title));
        main.append(titleRow, el('p', '', cs.meaning));
        const actions = el('div', 'insight-item-actions');
        const jumpLabel = state.syntheticTime ? `#${cs.firstIndex + 1}` : fmt(state.english[cs.firstIndex]?.start || 0);
        const goBtn = el('button', '', jumpLabel);
        goBtn.type = 'button';
        goBtn.addEventListener('click', () => { closeDrawers(); selectLine(cs.firstIndex, true); });
        actions.append(goBtn);
        item.append(main, actions);
        return item;
      }));
    } else {
      connectedList.replaceChildren();
    }
  }

  const wordGrid = $('insights-words');
  const wordSection = wordGrid?.parentElement;
  const visibleTopWords = episodeAnalysis.topWords.filter(item => !knownWords.has(item.word));
  hiddenInEpisode += episodeAnalysis.topWords.length - visibleTopWords.length;
  if (!episodeAnalysis.topWords.length) {
    wordGrid.replaceChildren();
    wordSection?.classList?.add?.('hidden');
  } else {
    wordSection?.classList?.remove?.('hidden');
    if (!visibleTopWords.length) {
      wordGrid.replaceChildren(el('p', 'vocabulary-empty', 'Sık geçen tüm kelimeleri biliyorum olarak işaretledin.'));
    } else {
      wordGrid.replaceChildren(...visibleTopWords.map(item => {
        const pair = el('span', 'word-freq-pair');
        const btn = el('button', 'word-freq-chip', `${item.word} (${item.count})`);
        btn.type = 'button';
        btn.addEventListener('click', () => {
          closeDrawers();
          state.onlyBookmarks = false;
          state.onlyIdioms = false;
          $('subtitle-search').value = item.word;
          $('study-controls').classList.remove('hidden');
          $('study-controls').open = true;
          $('toggle-study-tools').setAttribute('aria-expanded', 'true');
          setLineListVisible(true);
          syncStudyOptions();
          renderTranscript();
          const visible = visibleIndices();
          if (visible.length) selectLine(visible[0], true);
          updateProgress();
        });
        const dismissBtn = el('button', 'word-known-mini');
        dismissBtn.type = 'button';
        dismissBtn.title = 'Biliyorum (özetten gizle)';
        dismissBtn.setAttribute('aria-label', `${item.word} kelimesini biliyorum olarak gizle`);
        dismissBtn.addEventListener('click', () => markWordKnown(item.word));
        pair.append(btn, dismissBtn);
        return pair;
      }));
    }
  }

  const prepBar = $('insights-prep-bar');
  if (prepBar && typeof StudyTools.buildEpisodePrepDeck === 'function') {
    const prepCount = StudyTools.buildEpisodePrepDeck(episodeAnalysis, state.english || [], knownWords, 8).length;
    prepBar.classList.toggle('hidden', prepCount === 0);
  }

  const knownBar = $('insights-known-bar');
  if (knownBar) {
    if (knownWords.size > 0) {
      const label = el('span', '', `Bildiğin ${knownWords.size} kelime özetlerden gizleniyor${hiddenInEpisode ? ` (bu bölümde ${hiddenInEpisode})` : ''}.`);
      const resetBtn = el('button', 'text-link', 'Tümünü geri göster');
      resetBtn.type = 'button';
      resetBtn.addEventListener('click', resetKnownWords);
      knownBar.replaceChildren(label, resetBtn);
      knownBar.classList.remove('hidden');
    } else {
      knownBar.replaceChildren();
      knownBar.classList.add('hidden');
    }
  }
}

/** "Araçlar" menüsünü kapatır; odak gizlenen bir öğede kalmasın diye menü düğmesine geçer. */
function closeStudyMenu() {
  const menu = $('study-menu');
  const hadFocus = menu.contains?.(document.activeElement);
  menu.open = false;
  if (hadFocus) menu.querySelector('summary')?.focus({ preventScroll: true });
}

function closeDrawers(restoreFocus = true) {
  activeOverlay = null;
  document.body?.classList?.remove?.('has-overlay');
  $('drawer-backdrop').classList.add('hidden');
  $('vocabulary-panel').classList.add('hidden');
  $('insights-drawer').classList.add('hidden');
  $('shortcuts-modal').classList.add('hidden');
  if (restoreFocus && drawerOpener) {
    drawerOpener.focus?.();
    drawerOpener = null;
  }
}

function openVocabularyDrawer(tab = vocabTab) {
  closeDrawers(false);
  closeStudyMenu();
  drawerOpener = document.activeElement;
  activeOverlay = 'vocabulary-panel';
  document.body?.classList?.add?.('has-overlay');
  $('drawer-backdrop').classList.remove('hidden');
  $('vocabulary-panel').classList.remove('hidden');
  switchVocabTab(tab);
  if (typeof markOnboardingStep === 'function') markOnboardingStep('next');
  $('close-vocab-drawer').focus?.();
}

function openInsightsDrawer() {
  if (!state.english) return;
  closeDrawers(false);
  closeStudyMenu();
  drawerOpener = document.activeElement;
  activeOverlay = 'insights-drawer';
  renderInsightsDrawer();
  document.body?.classList?.add?.('has-overlay');
  $('drawer-backdrop').classList.remove('hidden');
  $('insights-drawer').classList.remove('hidden');
  $('close-insights-drawer').focus?.();
}

function openShortcutsModal() {
  closeDrawers(false);
  closeStudyMenu();
  drawerOpener = document.activeElement;
  activeOverlay = 'shortcuts-modal';
  document.body?.classList?.add?.('has-overlay');
  $('drawer-backdrop').classList.remove('hidden');
  $('shortcuts-modal').classList.remove('hidden');
  $('close-shortcuts-modal').focus?.();
}

function switchVocabTab(tab) {
  vocabTab = tab;
  const tabs = [
    ['list', 'vocab-tab-list', 'vocab-list-view', renderVocabulary],
    ['cards', 'vocab-tab-cards', 'flashcard-view', buildFlashcardDeck],
    ['cloze', 'vocab-tab-cloze', 'cloze-view', buildClozeDeck],
    ['dictation', 'vocab-tab-dictation', 'dictation-view', buildDictationDeck],
    ['quiz', 'vocab-tab-quiz', 'quiz-view', buildQuizDeckView],
    ['scramble', 'vocab-tab-scramble', 'scramble-view', buildScrambleDeckView]
  ];
  for (const [key, btnId, viewId, renderFn] of tabs) {
    const active = tab === key;
    const btn = $(btnId);
    if (btn) {
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
      btn.tabIndex = active ? 0 : -1;
    }
    $(viewId)?.classList.toggle('hidden', !active);
    if (active) renderFn();
  }
  $('daily-workout-view')?.classList.toggle('hidden', tab !== 'daily');
  if (tab === 'daily') buildDailyWorkoutView();
}

let dailyDeck = [];
let dailyIndex = 0;
let dailyCorrect = 0;
let dailyStepDone = false;
let dailyCardFlipped = false;
let dailySelectedOption = -1;
let dailyWorkoutMode = 'all';

function readOnboardingState() {
  const fallback = { dismissedLanding: false, dismissedCoach: false, tap: false, save: false, next: false };
  try {
    const raw = localStorage.getItem(StudyTools.onboardKey || 'altsatir-onboard-v1');
    if (!raw) return fallback;
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object') return fallback;
    return {
      dismissedLanding: Boolean(p.dismissedLanding),
      dismissedCoach: Boolean(p.dismissedCoach),
      tap: Boolean(p.tap),
      save: Boolean(p.save),
      next: Boolean(p.next)
    };
  } catch {
    return fallback;
  }
}

function writeOnboardingState(next) {
  try {
    localStorage.setItem(StudyTools.onboardKey || 'altsatir-onboard-v1', JSON.stringify(next));
  } catch { /* Ignore storage errors */ }
}

function syncOnboardingUi() {
  const ob = readOnboardingState();
  const tapDone = ob.tap;
  const saveDone = ob.save || vocabulary.length > 0;
  const nextDone = ob.next;
  const allDone = tapDone && saveDone && nextDone;

  const strip = $('onboarding-strip');
  if (strip) strip.classList.toggle('hidden', ob.dismissedLanding);

  const coach = $('study-coach');
  if (coach) {
    const atEnd = $('scene-complete') && !$('scene-complete').classList.contains('hidden');
    coach.classList.toggle('hidden', ob.dismissedCoach || Boolean(atEnd));
    const stepMap = {
      tap: [tapDone, '1. Kelimeye dokun'],
      save: [saveDone, '2. Kaydet'],
      next: [nextDone, '3. Sonraki cümleye geç']
    };
    const stepsEl = $('coach-steps');
    if (stepsEl && typeof stepsEl.querySelectorAll === 'function') {
      stepsEl.querySelectorAll('[data-coach-step]').forEach(node => {
        const key = node.dataset?.coachStep;
        if (!key || !stepMap[key]) return;
        const [done, label] = stepMap[key];
        node.classList.toggle('is-done', done);
        node.textContent = done ? `${label} (tamam)` : label;
      });
    }
    const hintSpan = $('study-hint')?.querySelector?.('span');
    if (hintSpan) {
      hintSpan.textContent = allDone
        ? 'Üç adımı da tamamladın. Bu ipucunu × ile gizleyebilirsin.'
        : 'Bir kelimeye dokun, kaydet, sonraki cümleye geç.';
    }
  }
}

function markOnboardingStep(step) {
  if (!['tap', 'save', 'next'].includes(step)) return;
  const ob = readOnboardingState();
  if (ob[step]) {
    syncOnboardingUi();
    return;
  }
  ob[step] = true;
  writeOnboardingState(ob);
  syncOnboardingUi();
}

function dismissLandingOnboarding() {
  const ob = readOnboardingState();
  ob.dismissedLanding = true;
  writeOnboardingState(ob);
  syncOnboardingUi();
}

function dismissStudyCoach() {
  const ob = readOnboardingState();
  ob.dismissedCoach = true;
  writeOnboardingState(ob);
  syncOnboardingUi();
}

function reopenOnboarding() {
  const ob = readOnboardingState();
  ob.dismissedLanding = false;
  ob.dismissedCoach = false;
  writeOnboardingState(ob);
  syncOnboardingUi();
  closeStudyMenu();
}

function recordDailyReviewProgress(count = 1) {
  if (typeof StudyTools.recordDailyReview === 'function') {
    StudyTools.recordDailyReview(localStorage, count);
  }
  updateDailyReviewUi();
}

function updateDailyReviewUi() {
  const stats = typeof StudyTools.readDailyStats === 'function'
    ? StudyTools.readDailyStats(localStorage)
    : { reviewedToday: 0, goal: 10, streak: 0, history: [] };
  const total = vocabulary.length;
  const dueCount = vocabulary.filter(e => StudyTools.isDue(e)).length;
  const pct = Math.min(100, Math.round((stats.reviewedToday / Math.max(1, stats.goal)) * 100));
  const streakLabel = stats.streak > 0 ? `, ${stats.streak} günlük seri` : '';
  const metaText = `Bugün ${stats.reviewedToday} / ${stats.goal} tekrar${streakLabel}`;
  const titleText = dueCount > 0
    ? `Bugün ${dueCount} kelime tekrar bekliyor`
    : (stats.reviewedToday >= stats.goal
      ? 'Bugünkü tekrar hedefin tamam!'
      : `${total} kayıtlı kelimen pekiştirmeye hazır`);

  document.body?.classList?.toggle?.('has-daily', total > 0);
  const goalStr = String([5, 10, 15, 20].includes(stats.goal) ? stats.goal : 10);
  if ($('daily-goal-select')) $('daily-goal-select').value = goalStr;
  if ($('landing-daily-goal')) $('landing-daily-goal').value = goalStr;

  const card = $('daily-review-card');
  if (card) {
    card.classList.toggle('hidden', total === 0);
    if ($('daily-review-title')) $('daily-review-title').textContent = titleText;
    if ($('daily-review-meta')) $('daily-review-meta').textContent = metaText;
    if ($('daily-review-bar')) $('daily-review-bar').style.width = `${pct}%`;
  }

  const banner = $('drawer-daily-banner');
  if (banner) {
    banner.classList.toggle('hidden', total === 0);
    if ($('drawer-daily-title')) $('drawer-daily-title').textContent = dueCount > 0 ? `Günlük karma tekrar (${dueCount} bekliyor)` : 'Günlük karma tekrar';
    if ($('drawer-daily-meta')) $('drawer-daily-meta').textContent = metaText;
  }

  renderLearningSummary(stats);
}

function renderLearningSummary(stats) {
  const box = $('learning-summary-box');
  if (!box || typeof StudyTools.summarizeLearningProgress !== 'function') return;
  if (!vocabulary.length) {
    box.classList.add('hidden');
    box.replaceChildren();
    return;
  }
  const sum = StudyTools.summarizeLearningProgress(vocabulary, stats);
  box.classList.remove('hidden');

  const weekRow = el('div', 'week-strip');
  weekRow.append(el('span', 'week-strip-label', `Son 7 gün (${sum.activeDays7}/7)`));
  const dots = el('div', 'week-dots');
  for (const day of sum.last7Days) {
    const dot = el('span', `day-dot${day.active ? ' is-active' : ''}${day.isToday ? ' is-today' : ''}`, day.label);
    dot.title = `${day.date}${day.active ? ', çalışıldı' : ''}`;
    dots.append(dot);
  }
  weekRow.append(dots);

  const masteryRow = el('div', 'mastery-pills');
  masteryRow.append(
    el('span', 'mastery-pill', `Yeni: ${sum.newCount}`),
    el('span', 'mastery-pill is-learning', `Öğreniliyor: ${sum.learning}`),
    el('span', 'mastery-pill is-learned', `Kalıcı: ${sum.learned}`)
  );

  const nodes = [weekRow, masteryRow];
  if (sum.weakCount > 0) {
    const weakBtn = el('button', 'tool-chip weak-drill-btn', `Zorlandıklarımı çalış (${sum.weakCount})`);
    weakBtn.id = 'start-weak-workout';
    weakBtn.type = 'button';
    weakBtn.addEventListener('click', () => startDailyWorkout('weak'));
    nodes.push(weakBtn);
  }
  box.replaceChildren(...nodes);
}

function applyReadingSettings() {
  // Önceki sürümün sayfasında theme.js yoktur; sayfa yenilenene kadar açık temayla çalışır.
  const shownTheme = globalThis.applyTheme?.(readingSettings.theme) || 'light';
  document.documentElement.style.setProperty('--reading-size', `${readingSettings.fontSize}px`);
  document.documentElement.style.setProperty('--reading-leading', String(readingSettings.lineHeight));

  const themeNames = { light: 'Açık', sepia: 'Sepya', dark: 'Koyu' };
  for (const btnId of ['quick-theme-toggle', 'study-theme-toggle']) {
    const btn = $(btnId);
    if (btn) {
      btn.textContent = themeNames[shownTheme];
      btn.setAttribute('aria-label', `Temayı değiştir (şu an: ${themeNames[shownTheme]})`);
    }
  }

  $('reading-theme').value = readingSettings.theme;
  $('reading-size').value = readingSettings.fontSize;
  $('reading-size-value').textContent = `${readingSettings.fontSize} px`;
  $('reading-spacing').value = String(readingSettings.lineHeight);
  $('speech-rate').value = String(readingSettings.speechRate);
  if ($('translation-email')) $('translation-email').value = readingSettings.translationEmail || '';

  state.recallMode = Boolean(readingSettings.recallMode);
  state.blindListen = Boolean(readingSettings.blindListen);
  state.autoSpeak = Boolean(readingSettings.autoSpeak);
  state.cleanSdh = Boolean(readingSettings.cleanSdh);
  syncStudyOptions();
  if (state.expandedIndex !== null) renderInlineTranslation(state.expandedIndex);
}

function persistReadingSettings() {
  settingsMutationVersion++;
  // Yalnız burada değişen ayarlar yazılır; başka sekmede seçilen tema ya da yazı boyu geri alınmaz.
  const stored = readLocalCopy(StudyTools.settingsKey);
  const changed = Object.entries(readingSettings).filter(([name, value]) => value !== synced.settings[name]);
  const record = stored ? StudyTools.sanitizeSettingsObject({ ...stored, ...Object.fromEntries(changed) }) : readingSettings;
  synced.settings = { ...readingSettings };
  const hasIdb = AltSatirDB.isAvailable();
  const written = hasIdb ? AltSatirDB.set(StudyTools.settingsKey, record) : null;
  try {
    localStorage.setItem(StudyTools.settingsKey, JSON.stringify(record));
    announceChange('settings');
    return true;
  } catch {
    if (hasIdb) {
      try { localStorage.removeItem(StudyTools.settingsKey); } catch { /* Ignore */ }
      written.then(() => announceChange('settings'));
      return true;
    }
    return false;
  }
}

function saveReadingSettings() {
  const rawEmail = $('translation-email')?.value || '';
  const validEmail = StudyTools.validateEmail ? StudyTools.validateEmail(rawEmail) : '';
  readingSettings = {
    theme: $('reading-theme').value,
    fontSize: Number($('reading-size').value),
    lineHeight: Number($('reading-spacing').value),
    speechRate: Number($('speech-rate').value) || 0.85,
    voiceUri: $('speech-voice').value || '',
    recallMode: state.recallMode,
    blindListen: state.blindListen,
    autoSpeak: state.autoSpeak,
    cleanSdh: state.cleanSdh,
    translationEmail: validEmail
  };
  applyReadingSettings();
  if (persistReadingSettings()) {
    $('settings-status').textContent = rawEmail.trim() && !validEmail
      ? 'Geçersiz e-posta biçimi; kota e-postası kaydedilmedi.'
      : '';
  } else {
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
