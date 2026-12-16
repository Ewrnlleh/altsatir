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
  document.body.classList.toggle('has-resume', hasResume || Boolean(others.length));
  if (!others.length) {
    $('shelf-list').replaceChildren();
    return;
  }
  const nodes = others.map(item => {
    const row = el('div', 'shelf-item');
    const info = el('div', 'shelf-item-info');
    info.append(el('strong', '', item.fileName));
    const total = item.cues.length;
    const visitedCount = item.visited.length;
    const pct = total ? Math.round((visitedCount / total) * 100) : 0;
    const meta = el('div', 'shelf-item-meta');
    meta.append(el('span', '', `${item.current + 1}/${total} cümle · %${pct}`));
    if (item.bookmarks?.length) meta.append(el('span', '', `★ ${item.bookmarks.length}`));
    if (item.turkishRaw?.length) meta.append(el('span', 'tr-badge', 'TR'));
    if (item.youtubeVideoId) meta.append(el('span', 'tr-badge', 'YT'));
    info.append(meta);

    const actions = el('div', 'shelf-item-actions');
    const openBtn = el('button', 'shelf-open-btn', 'Aç →');
    openBtn.type = 'button';
    openBtn.addEventListener('click', () => openShelfScene(item.id));
    const removeBtn = el('button', 'shelf-remove-btn', '×');
    removeBtn.type = 'button';
    removeBtn.setAttribute('aria-label', `${item.fileName} kaydını kitaplıktan kaldır`);
    removeBtn.addEventListener('click', () => removeShelfScene(item.id));
    actions.append(openBtn, removeBtn);

    row.append(info, actions);
    return row;
  });
  $('shelf-list').replaceChildren(...nodes);
}

function openShelfScene(id) {
  const item = sceneShelf.find(entry => entry.id === id);
  if (!item) return;
  if (state.english?.length) saveSession();
  if (state.mediaUrl && (typeof sameMediaStem !== 'function' || !sameMediaStem(state.mediaName, item.fileName))) {
    detachMediaFile({ silent: true });
  }
  const raw = item.rawCues || item.cues;
  const version = ++loadVersion;
  const combine = item.rawCues ? item.combined !== false : false;
  const finish = prepared => {
    if (version !== loadVersion) return;
    finishRestoreSession(item, prepared);
    saveSession();
    startStudy();
  };
  if (raw.length > 400 && typeof requestAnimationFrame === 'function') {
    showLoading('Sahne hazırlanıyor…');
    return prepareEnglishCues(raw, combine, () => version !== loadVersion).then(prepared => {
      if (prepared) finish(prepared);
    });
  }
  finish(null);
}

function removeShelfScene(id) {
  storageClearVersion++;
  sceneShelf = sceneShelf.filter(entry => entry.id !== id);
  persistShelf();
  renderSceneShelf();
}

function clearSceneShelf() {
  storageClearVersion++;
  const activeId = state.english?.length ? StudyTools.sceneId(fileName, state.rawCues || state.english) : '';
  sceneShelf = activeId ? sceneShelf.filter(entry => entry.id === activeId) : [];
  persistShelf();
  renderSceneShelf();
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
  $('study-filename').textContent = fileName;
  if (typeof syncLandingUploadCards === 'function') syncLandingUploadCards();
  $('start-button').disabled = false;
  $('start-button').textContent = 'Kaldığın yerden devam et →';
  $('upload-message').textContent = `Son çalışman hazır. ${state.current + 1}. satırdan devam edebilirsin.`;
  showUploadCharacter(null);
  $('forget-session').classList.remove('hidden');
  const activeId = StudyTools.sceneId(fileName, state.rawCues || state.english);
  if (!sceneShelf.some(item => item.id === activeId)) {
    const valid = StudyTools.validateShelfEntry({ ...saved, id: activeId, fileName });
    if (valid) {
      sceneShelf = [valid, ...sceneShelf].slice(0, StudyTools.maxShelfItems);
      persistShelf();
    }
  }
  syncStudyOptions();
  updateResumeCard();
  hideLoading();
}

function updateResumeCard() {
  const ready = Boolean(state.english?.length);
  $('resume-card').classList.toggle('hidden', !ready);
  renderSceneShelf();
  if (!ready) return;
  $('resume-filename').textContent = fileName;
  const pct = Math.round((state.visited.size / state.english.length) * 100);
  $('resume-position').textContent = `${state.current + 1} / ${state.english.length}. cümle · ${state.syntheticTime ? `#${state.current + 1}` : fmt(state.english[state.current].start)} · ${state.visited.size} cümle gezildi (%${pct})`;
  $('resume-progress-bar').style.width = `${pct}%`;
}

function persistVocabulary() {
  if (vocabularyStorageProblem) {
    $('vocabulary-status').textContent = 'Kayıtlı kelime listesi doğrulanamadı. Mevcut kayıt korunuyor; değişiklikler yalnızca bu oturumda.';
    return false;
  }
  vocabMutationVersion++;
  const snapshot = vocabulary.slice(0, 2000);
  const hasIdb = AltSatirDB.isAvailable();
  if (hasIdb) {
    if (!snapshot.length) AltSatirDB.del(StudyTools.vocabularyKey).catch(() => {});
    else AltSatirDB.set(StudyTools.vocabularyKey, snapshot).catch(() => {});
  }
  try {
    localStorage.setItem(StudyTools.vocabularyKey, JSON.stringify(snapshot));
    $('vocabulary-status').textContent = 'Kelime listen bu tarayıcıda kaydedildi.';
    return true;
  } catch {
    if (hasIdb) {
      try { localStorage.removeItem(StudyTools.vocabularyKey); } catch { /* Ignore */ }
      $('vocabulary-status').textContent = 'Kelime listen bu tarayıcıda kaydedildi.';
      return true;
    }
    $('vocabulary-status').textContent = 'Kayıt kullanılamıyor. Kelime listendeki değişiklikler yalnızca bu oturumda tutuluyor.';
    return false;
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
  if (typeof markOnboardingStep === 'function') markOnboardingStep('save');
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
    const curOpt = el('option', '', `Sadece bu bölüm: ${fileName} (${counts.get(fileName) || 0})`);
    curOpt.value = '__current__';
    options.push(curOpt);
  }
  for (const [name, count] of counts.entries()) {
    if (!name) continue;
    const opt = el('option', '', `${name} (${count})`);
    opt.value = name;
    options.push(opt);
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
  $('vocabulary-summary').textContent = `${scoped.length} kayıt · ${due} tekrar zamanı · ${learned} pekiştirildi`;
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
    return foldSearch(`${entry.term} ${entry.meaning} ${entry.sentence} ${entry.note || ''}`).includes(query);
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

    const more = document.createElement('details');
    more.className = 'vocab-more';
    more.append(el('summary', '', '⋯ İşlemler'));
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
    const source = el('span', 'vocabulary-source', `${entry.fileName} · ${fmt(entry.start)}`);
    meta.append(source, pill);
    if (state.english && entry.fileName === fileName) {
      const jumpBtn = el('button', 'text-link', 'Sahneye git ↗');
      jumpBtn.type = 'button';
      jumpBtn.addEventListener('click', () => {
        closeDrawers();
        const exact = state.english.findIndex(c => c.text === entry.sentence && Math.abs(c.start - entry.start) < 2);
        const targetIdx = exact >= 0 ? exact : state.english.findIndex(c => c.text === entry.sentence);
        if (targetIdx >= 0) {
          $('subtitle-search').value = '';
          if (state.onlyBookmarks && !isBookmarked(state.english[targetIdx])) state.onlyBookmarks = false;
          if (state.onlyIdioms && !hasPattern(state.english[targetIdx])) state.onlyIdioms = false;
          syncStudyOptions();
          renderTranscript();
          selectLine(targetIdx, true);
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
        : 'Bir kelime veya ifade seçip "+ Kaydet" düğmesine bas. Anlamı ve sahne cümlesi burada saklanır.';
    children.push(el('p', 'vocabulary-empty', emptyText));
  }
  $('vocabulary-list').replaceChildren(...children);
}

function rateCurrentFlashcard(rating) {
  if (flashcardIndex >= flashcardDeck.length) return;
  const cardData = flashcardDeck[flashcardIndex];
  const updated = StudyTools.reviewVocabularyItem(cardData, rating);
  const idx = vocabulary.indexOf(cardData);
  if (idx >= 0) vocabulary[idx] = updated;
  flashcardDeck[flashcardIndex] = updated;
  persistVocabulary();
  recordDailyReviewProgress(1);
  updateVocabBadges();
  flashcardIndex++;
  flashcardFlipped = false;
  renderFlashcardView();
}

function buildFlashcardDeck() {
  const scoped = getScopedVocabulary();
  const due = scoped.filter(e => StudyTools.isDue(e));
  const rest = scoped.filter(e => !StudyTools.isDue(e));
  flashcardDeck = [...due, ...rest];
  flashcardIndex = 0;
  flashcardFlipped = false;
  renderFlashcardView();
}

function renderFlashcardView() {
  const container = $('flashcard-view');
  const scopeBar = buildPracticeScopeBar(buildFlashcardDeck);
  if (!flashcardDeck.length) {
    const empty = el('div', 'practice-empty');
    const msg = vocabulary.length && vocabSourceFilter
      ? 'Seçili bölümde henüz kayıtlı kelime yok. Kapsamı tüm bölümlere alabilirsin.'
      : 'Tekrar etmek için önce bir kelime kaydet.';
    empty.append(character('empty'), el('p', 'vocabulary-empty', msg));
    container.replaceChildren(...(scopeBar ? [scopeBar, empty] : [empty]));
    return;
  }
  if (flashcardIndex >= flashcardDeck.length) {
    const done = el('div', 'flashcard');
    done.append(
      character('happy'),
      el('h3', 'flashcard-term', 'Tur tamamlandı!'),
      el('p', 'flashcard-context', `${flashcardDeck.length} kartın tamamını gözden geçirdin.`)
    );
    const restart = el('button', 'primary-button', 'Yeniden başlat');
    restart.type = 'button';
    restart.addEventListener('click', buildFlashcardDeck);
    done.append(restart);
    container.replaceChildren(...(scopeBar ? [scopeBar, done] : [done]));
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
  const listenBtn = el('button', '', '▶ Kelime');
  listenBtn.type = 'button';
  listenBtn.addEventListener('click', () => speakText(cardData.term, listenBtn));
  const sentenceBtn = el('button', '', '▶ Cümle');
  sentenceBtn.type = 'button';
  sentenceBtn.addEventListener('click', () => speakText(cardData.sentence, sentenceBtn));
  audioRow.append(listenBtn, sentenceBtn);
  card.append(audioRow);

  card.append(buildHighlightedSentence('p', 'flashcard-context', cardData.sentence, cardData.term));

  if (!flashcardFlipped) {
    const flip = el('button', 'primary-button', 'Anlamını göster');
    flip.type = 'button';
    flip.addEventListener('click', () => { flashcardFlipped = true; renderFlashcardView(); });
    card.append(flip);
  } else {
    card.append(el('div', 'flashcard-answer', cardData.meaning));
    if (cardData.note) card.append(el('p', 'vocab-note', `Not: ${cardData.note}`));
    const ratings = el('div', 'srs-buttons');
    const rateBtn = (label, rating, cls) => {
      const btn = el('button', `srs-btn ${cls}`, label);
      btn.type = 'button';
      btn.addEventListener('click', () => rateCurrentFlashcard(rating));
      return btn;
    };
    ratings.append(rateBtn('Tekrar sor (5 dk)', 'again', 'again'), rateBtn('İyi', 'good', 'good'), rateBtn('Kolay', 'easy', 'easy'));
    card.append(ratings);
  }
  container.replaceChildren(...(scopeBar ? [scopeBar, progress, card] : [progress, card]));
}

function buildClozeDeck() {
  const scoped = getScopedVocabulary();
  const all = scoped
    .map(entry => ({ entry, cloze: StudyTools.buildClozeSentence(entry.term, entry.sentence) }))
    .filter(item => item.cloze);
  clozeDeck = [...all.filter(item => StudyTools.isDue(item.entry)), ...all.filter(item => !StudyTools.isDue(item.entry))];
  clozeIndex = 0;
  clozeChecked = false;
  renderClozeView();
}

function renderClozeView() {
  const container = $('cloze-view');
  const scopeBar = buildPracticeScopeBar(buildClozeDeck);
  if (!clozeDeck.length) {
    const empty = el('p', 'vocabulary-empty', 'Boşluk doldurma için kayıtlı kelimenin kendi cümlesinde geçtiği en az bir kart gerekir.');
    container.replaceChildren(...(scopeBar ? [scopeBar, empty] : [empty]));
    return;
  }
  if (clozeIndex >= clozeDeck.length) {
    const done = el('div', 'cloze-card');
    done.append(el('h3', 'flashcard-term', 'Alıştırma bitti!'), el('p', 'flashcard-context', `${clozeDeck.length} cümlenin tamamını tamamladın.`));
    const restart = el('button', 'primary-button', 'Tekrar çöz');
    restart.type = 'button';
    restart.addEventListener('click', buildClozeDeck);
    done.append(restart);
    container.replaceChildren(...(scopeBar ? [scopeBar, done] : [done]));
    return;
  }

  const { entry, cloze } = clozeDeck[clozeIndex];
  const progress = el('div', 'practice-progress');
  progress.append(el('span', '', `Soru ${clozeIndex + 1} / ${clozeDeck.length}`), el('span', '', entry.fileName));

  const card = el('div', 'cloze-card');
  card.append(el('p', 'flashcard-context', cloze.masked));
  card.append(el('p', 'vocabulary-meaning', `İpucu (Türkçe anlamı): ${entry.meaning}`));
  if (entry.note) card.append(el('p', 'vocab-note', `Not: ${entry.note}`));

  const inputRow = el('form', 'cloze-input-row');
  const input = document.createElement('input');
  input.type = 'text';
  input.placeholder = 'Eksik ifadeyi yaz...';
  input.autocomplete = 'off';
  input.setAttribute('aria-label', 'Eksik kelime veya ifade');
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

  let clozeReviewed = false;
  const norm = s => s.trim().toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, ' ');
  const evaluate = revealOnly => {
    clozeChecked = true;
    checkBtn.textContent = 'Sonraki →';
    feedback.classList.remove('hidden', 'is-ok', 'is-miss');
    if (!revealOnly && norm(input.value) === norm(cloze.answer)) {
      feedback.textContent = `✓ Doğru! "${cloze.answer}"`;
      feedback.classList.add('is-ok');
      if (!clozeReviewed) {
        clozeReviewed = true;
        const currentItem = clozeDeck[clozeIndex];
        const idx = vocabulary.indexOf(currentItem.entry);
        if (idx >= 0) {
          const updated = StudyTools.reviewVocabularyItem(currentItem.entry, 'good');
          vocabulary[idx] = updated;
          currentItem.entry = updated;
          persistVocabulary();
          recordDailyReviewProgress(1);
          updateVocabBadges();
        }
      }
    } else {
      feedback.textContent = revealOnly ? `Cevap: ${cloze.answer}` : `Doğru cevap: "${cloze.answer}"`;
      feedback.classList.add('is-miss');
    }
  };

  inputRow.addEventListener('submit', e => {
    e.preventDefault();
    if (clozeChecked) {
      clozeIndex++;
      clozeChecked = false;
      renderClozeView();
    } else {
      evaluate(false);
    }
  });
  showAnswerBtn.addEventListener('click', () => evaluate(true));

  card.append(inputRow, feedback, controls);
  container.replaceChildren(...(scopeBar ? [scopeBar, progress, card] : [progress, card]));
  input.focus?.();
}

function buildDictationHint(text, level) {
  const words = String(text || '').match(/[A-Za-z0-9]+(?:['’‘`-][A-Za-z0-9]+)*/g) || [];
  if (level === 1) return words.map(w => '_'.repeat(Math.min(w.length, 10))).join('  ');
  if (level >= 2) return words.map(w => w[0] + '_'.repeat(Math.max(0, Math.min(w.length - 1, 9)))).join('  ');
  return '';
}

function buildDictationDeck() {
  const hasScene = Boolean(state.english?.length);
  const scopedVocab = getScopedVocabulary();
  if (dictationSource === 'scene' && !hasScene) dictationSource = 'vocab';
  if (dictationSource === 'vocab' && !scopedVocab.length && hasScene) dictationSource = 'scene';

  if (dictationSource === 'scene' && hasScene) {
    const total = state.english.length;
    const deck = [];
    for (let offset = 0; offset < total && deck.length < 25; offset++) {
      const idx = (state.current + offset) % total;
      const cue = state.english[idx];
      const cleaned = StudyTools.cleanSpeechText(cue.text);
      const tokenCount = (cleaned.match(/[A-Za-z0-9]+/g) || []).length;
      if (tokenCount < 2 && total > 3) continue;
      deck.push({
        text: cleaned,
        start: cue.start,
        trHint: state.turkishMatches?.[idx] || state.translations.get(cue.text)?.text || '',
        fromScene: true,
        cueIndex: idx,
        sourceLabel: `${fileName} · ${state.syntheticTime ? `#${idx + 1}` : fmt(cue.start)}`
      });
    }
    dictationDeck = deck;
  } else {
    const seen = new Set();
    const deck = [];
    for (const entry of scopedVocab) {
      const cleaned = StudyTools.cleanSpeechText(entry.sentence);
      if (!cleaned || seen.has(cleaned.toLowerCase())) continue;
      seen.add(cleaned.toLowerCase());
      deck.push({
        text: cleaned,
        start: entry.start,
        trHint: `${entry.term} — ${entry.meaning}`,
        fromScene: false,
        sourceLabel: entry.fileName
      });
    }
    dictationDeck = deck;
  }
  dictationIndex = 0;
  dictationChecked = false;
  dictationHintLevel = 0;
  dictationShowTr = false;
  renderDictationView();
}

function renderDictationView() {
  const container = $('dictation-view');
  const hasScene = Boolean(state.english?.length);
  const hasVocab = Boolean(getScopedVocabulary().length);

  const sourceBar = hasScene && hasVocab ? el('div', 'practice-scope-bar') : null;
  if (sourceBar) {
    sourceBar.append(el('span', '', 'Dikte kaynağı:'));
    const controls = el('div', 'vocab-entry-controls');
    const sceneBtn = el('button', 'mode-chip', 'Aktif sahne');
    sceneBtn.type = 'button';
    sceneBtn.setAttribute('aria-pressed', String(dictationSource === 'scene'));
    sceneBtn.addEventListener('click', () => { dictationSource = 'scene'; buildDictationDeck(); });
    const vocabBtn = el('button', 'mode-chip', 'Kelime listem');
    vocabBtn.type = 'button';
    vocabBtn.setAttribute('aria-pressed', String(dictationSource === 'vocab'));
    vocabBtn.addEventListener('click', () => { dictationSource = 'vocab'; buildDictationDeck(); });
    controls.append(sceneBtn, vocabBtn);
    sourceBar.append(controls);
  }

  if (!dictationDeck.length) {
    const empty = el('div', 'practice-empty');
    empty.append(character('empty'), el('p', 'vocabulary-empty', 'Dinle ve Yaz pratiği için bir sahne aç veya kelime listene en az bir kayıt ekle.'));
    container.replaceChildren(...(sourceBar ? [sourceBar, empty] : [empty]));
    return;
  }

  if (dictationIndex >= dictationDeck.length) {
    const done = el('div', 'dictation-card');
    done.append(
      character('happy'),
      el('h3', 'flashcard-term', 'Dikte turu tamamlandı!'),
      el('p', 'flashcard-context', `${dictationDeck.length} cümleyi dinleyerek çalıştın.`)
    );
    const restart = el('button', 'primary-button', 'Yeniden başla');
    restart.type = 'button';
    restart.addEventListener('click', buildDictationDeck);
    done.append(restart);
    container.replaceChildren(...(sourceBar ? [sourceBar, done] : [done]));
    return;
  }

  const item = dictationDeck[dictationIndex];
  const progress = el('div', 'practice-progress');
  progress.append(el('span', '', `Cümle ${dictationIndex + 1} / ${dictationDeck.length}`), el('span', '', item.sourceLabel));

  const card = el('div', 'dictation-card');
  const audioRow = el('div', 'vocab-entry-controls');
  const playBtn = el('button', 'primary-button', '▶ Cümleyi dinle');
  playBtn.type = 'button';
  playBtn.addEventListener('click', () => speakText(item.text, playBtn));
  const slowBtn = el('button', '', '0,7× Yavaş');
  slowBtn.type = 'button';
  slowBtn.addEventListener('click', () => speakText(item.text, slowBtn, 0.7));
  audioRow.append(playBtn, slowBtn);
  if (item.fromScene && (state.mediaUrl || state.youtubeVideoId) && !state.syntheticTime) {
    const clipBtn = el('button', '', '🎬 Sahne sesi');
    clipBtn.type = 'button';
    clipBtn.addEventListener('click', () => {
      stopSpeech();
      if (!state.mediaUrl && state.youtubeVideoId && typeof sendYouTubeCommand === 'function') {
        const target = Math.max(0, item.start + (state.mediaOffset || 0) - 0.04);
        state.ytCurrentTime = target;
        ytLastSyncAt = Date.now();
        sendYouTubeCommand('seekTo', [target, true]);
        sendYouTubeCommand('playVideo', []);
        return;
      }
      const media = $('study-media');
      if (typeof markProgrammaticSeek === 'function') markProgrammaticSeek();
      media.currentTime = Math.max(0, item.start + (state.mediaOffset || 0) - 0.04);
      media.play?.()?.catch?.(() => {});
    });
    audioRow.append(clipBtn);
  }
  card.append(audioRow);

  if (dictationHintLevel > 0) {
    card.append(el('p', 'dictation-hint', buildDictationHint(item.text, dictationHintLevel)));
  }
  if (dictationShowTr && item.trHint) {
    card.append(el('p', 'vocabulary-meaning', `Türkçe ipucu: ${item.trHint}`));
  }

  const form = el('form', 'cloze-input-row');
  const input = document.createElement('input');
  input.type = 'text';
  input.placeholder = 'Duyduğun cümleyi yaz...';
  input.autocomplete = 'off';
  input.setAttribute('aria-label', 'Duyduğun cümle');
  const checkBtn = el('button', 'primary-button', 'Kontrol et');
  checkBtn.type = 'submit';
  form.append(input, checkBtn);

  const feedback = el('p', 'cloze-feedback hidden');
  const diffBox = el('div', 'dictation-diff hidden');

  const controls = el('div', 'vocab-entry-controls');
  const hintBtn = el('button', '', dictationHintLevel === 0 ? 'İpucu: Kelime yapısı' : dictationHintLevel === 1 ? 'İpucu: İlk harfler' : 'İpucunu gizle');
  hintBtn.type = 'button';
  hintBtn.addEventListener('click', () => {
    dictationHintLevel = (dictationHintLevel + 1) % 3;
    renderDictationView();
  });
  controls.append(hintBtn);
  if (item.trHint) {
    const trBtn = el('button', '', dictationShowTr ? 'Türkçeyi gizle' : 'Türkçe ipucu');
    trBtn.type = 'button';
    trBtn.addEventListener('click', () => {
      dictationShowTr = !dictationShowTr;
      renderDictationView();
    });
    controls.append(trBtn);
  }
  const nextBtn = el('button', '', 'Sonraki →');
  nextBtn.type = 'button';
  nextBtn.addEventListener('click', () => {
    dictationIndex++;
    dictationChecked = false;
    dictationHintLevel = 0;
    dictationShowTr = false;
    renderDictationView();
  });
  controls.append(nextBtn);

  const evaluateDictation = () => {
    const grade = StudyTools.gradeDictation(item.text, input.value);
    dictationChecked = true;
    checkBtn.textContent = 'Sonraki →';
    feedback.classList.remove('hidden', 'is-ok', 'is-miss');
    feedback.classList.add(grade.exact ? 'is-ok' : 'is-miss');
    feedback.textContent = grade.exact
      ? `✓ Mükemmel! %100 (${grade.matchedCount}/${grade.expectedCount} kelime)`
      : `%${grade.accuracy} doğruluk (${grade.matchedCount}/${grade.expectedCount} kelime) — Doğru cümle aşağıda:`;
    diffBox.replaceChildren(...grade.tokens.map(tok => el('span', `dictation-token ${tok.ok ? 'is-ok' : 'is-miss'}`, tok.word)));
    diffBox.classList.remove('hidden');
  };

  form.addEventListener('submit', e => {
    e.preventDefault();
    if (dictationChecked) {
      dictationIndex++;
      dictationChecked = false;
      dictationHintLevel = 0;
      dictationShowTr = false;
      renderDictationView();
    } else {
      evaluateDictation();
    }
  });

  card.append(form, feedback, diffBox, controls);
  container.replaceChildren(...(sourceBar ? [sourceBar, progress, card] : [progress, card]));
  input.focus?.();
}

function buildQuizDeckView() {
  const scoped = getScopedVocabulary();
  quizDeck = StudyTools.buildQuizDeck ? StudyTools.buildQuizDeck(scoped, vocabulary) : [];
  quizIndex = 0;
  quizScore = 0;
  quizAnswered = false;
  quizSelectedOption = -1;
  renderQuizView();
}

function answerCurrentQuiz(optionIndex) {
  if (quizAnswered || quizIndex >= quizDeck.length) return;
  const q = quizDeck[quizIndex];
  if (optionIndex < 0 || optionIndex >= q.options.length) return;
  quizAnswered = true;
  quizSelectedOption = optionIndex;
  const correct = optionIndex === q.correctIndex;
  if (correct) quizScore++;
  const idx = vocabulary.indexOf(q.entry);
  if (idx >= 0) {
    const updated = StudyTools.reviewVocabularyItem(q.entry, correct ? 'good' : 'again');
    vocabulary[idx] = updated;
    q.entry = updated;
    persistVocabulary();
    recordDailyReviewProgress(1);
    updateVocabBadges();
  }
  renderQuizView();
}

function renderQuizView() {
  const container = $('quiz-view');
  if (!container) return;
  const scopeBar = buildPracticeScopeBar(buildQuizDeckView);
  if (!quizDeck.length) {
    const empty = el('div', 'practice-empty');
    const msg = vocabulary.length && vocabSourceFilter
      ? 'Seçili bölümde henüz kayıtlı kelime yok. Kapsamı tüm bölümlere alabilirsin.'
      : 'Hızlı 4 şıklı test için önce en az bir kelime kaydet.';
    empty.append(character('empty'), el('p', 'vocabulary-empty', msg));
    container.replaceChildren(...(scopeBar ? [scopeBar, empty] : [empty]));
    return;
  }
  if (quizIndex >= quizDeck.length) {
    const done = el('div', 'quiz-card');
    const pct = Math.round((quizScore / quizDeck.length) * 100);
    done.append(
      character('happy'),
      el('h3', 'flashcard-term', 'Test tamamlandı!'),
      el('p', 'flashcard-context', `${quizDeck.length} soruda ${quizScore} doğru (%${pct}).`)
    );
    const restart = el('button', 'primary-button', 'Yeniden çöz');
    restart.type = 'button';
    restart.addEventListener('click', buildQuizDeckView);
    done.append(restart);
    container.replaceChildren(...(scopeBar ? [scopeBar, done] : [done]));
    return;
  }

  const q = quizDeck[quizIndex];
  const progress = el('div', 'practice-progress');
  progress.append(
    el('span', '', `Soru ${quizIndex + 1} / ${quizDeck.length}`),
    el('span', '', `Doğru: ${quizScore}`)
  );

  const card = el('div', 'quiz-card');
  card.append(el('p', 'flashcard-term', q.entry.term));

  const audioRow = el('div', 'vocab-entry-controls');
  const listenBtn = el('button', '', '▶ Kelime');
  listenBtn.type = 'button';
  listenBtn.addEventListener('click', () => speakText(q.entry.term, listenBtn));
  const sentenceBtn = el('button', '', '▶ Cümle');
  sentenceBtn.type = 'button';
  sentenceBtn.addEventListener('click', () => speakText(q.entry.sentence, sentenceBtn));
  audioRow.append(listenBtn, sentenceBtn);
  card.append(audioRow);

  card.append(buildHighlightedSentence('p', 'flashcard-context', q.entry.sentence, q.entry.term));

  const optionsGrid = el('div', 'quiz-options');
  q.options.forEach((optText, optIdx) => {
    let cls = 'quiz-option';
    if (quizAnswered) {
      if (optIdx === q.correctIndex) cls += ' is-correct';
      else if (optIdx === quizSelectedOption) cls += ' is-wrong';
    }
    const btn = el('button', cls);
    btn.type = 'button';
    btn.disabled = quizAnswered;
    btn.append(el('span', 'quiz-key', String(optIdx + 1)), makeText(optText));
    btn.addEventListener('click', () => answerCurrentQuiz(optIdx));
    optionsGrid.append(btn);
  });
  card.append(optionsGrid);

  if (quizAnswered) {
    const isOk = quizSelectedOption === q.correctIndex;
    const fb = el('p', `cloze-feedback ${isOk ? 'is-ok' : 'is-miss'}`, isOk
      ? '✓ Doğru!'
      : `Doğru anlam: ${q.options[q.correctIndex]}`);
    const nextBtn = el('button', 'primary-button', quizIndex + 1 < quizDeck.length ? 'Sonraki soru →' : 'Sonucu gör →');
    nextBtn.type = 'button';
    nextBtn.addEventListener('click', () => {
      quizIndex++;
      quizAnswered = false;
      quizSelectedOption = -1;
      renderQuizView();
    });
    card.append(fb, nextBtn);
  }

  container.replaceChildren(...(scopeBar ? [scopeBar, progress, card] : [progress, card]));
}

function resetCurrentScrambleItem() {
  scramblePlaced = [];
  scrambleChecked = false;
  scrambleUsedHint = false;
}

function buildScrambleDeckView(preferredCueIndex = null) {
  const hasScene = Boolean(state.english?.length);
  const scopedVocab = getScopedVocabulary();
  if (Number.isInteger(preferredCueIndex) && hasScene) scrambleSource = 'scene';
  if (scrambleSource === 'scene' && !hasScene) scrambleSource = 'vocab';
  if (scrambleSource === 'vocab' && !scopedVocab.length && hasScene) scrambleSource = 'scene';

  scrambleDeck = StudyTools.buildScrambleDeck
    ? StudyTools.buildScrambleDeck({
        source: scrambleSource,
        cues: state.english || [],
        currentIndex: state.current || 0,
        turkishMatches: state.turkishMatches,
        translations: state.translations,
        scopedVocab,
        fileName,
        syntheticTime: state.syntheticTime,
        preferredCueIndex
      })
    : [];
  scrambleIndex = 0;
  resetCurrentScrambleItem();
  renderScrambleView();
}

function placeScrambleChip(shuffledIdx) {
  if (scrambleChecked || scrambleIndex >= scrambleDeck.length) return;
  const item = scrambleDeck[scrambleIndex];
  const chip = item?.shuffled?.[shuffledIdx];
  if (!chip || scramblePlaced.some(p => p.id === chip.id)) return;
  scramblePlaced.push(chip);
  renderScrambleView();
}

function removeScrambleSlot(slotIdx) {
  if (scrambleChecked || slotIdx < 0 || slotIdx >= scramblePlaced.length) return;
  scramblePlaced.splice(slotIdx, 1);
  renderScrambleView();
}

function giveScrambleHint() {
  if (scrambleChecked || scrambleIndex >= scrambleDeck.length) return;
  const item = scrambleDeck[scrambleIndex];
  const norm = w => String(w || '').toLowerCase().replace(/[’‘`]/g, "'");
  // Trim any wrong suffix first so hint places the next correct token cleanly
  while (scramblePlaced.length > 0) {
    const idx = scramblePlaced.length - 1;
    if (norm(scramblePlaced[idx].word) === norm(item.tokens[idx])) break;
    scramblePlaced.pop();
  }
  const nextPos = scramblePlaced.length;
  if (nextPos >= item.tokens.length) return;
  const targetNorm = norm(item.tokens[nextPos]);
  const usedIds = new Set(scramblePlaced.map(p => p.id));
  const candidate = item.shuffled.find(chip => !usedIds.has(chip.id) && chip.norm === targetNorm);
  if (candidate) {
    scrambleUsedHint = true;
    scramblePlaced.push(candidate);
    renderScrambleView();
  }
}

function evaluateScramble(revealOnly = false) {
  if (scrambleIndex >= scrambleDeck.length) return;
  const item = scrambleDeck[scrambleIndex];
  if (revealOnly) {
    scrambleUsedHint = true;
    scramblePlaced = item.tokens.map((word, id) => ({ id, word, norm: word.toLowerCase().replace(/[’‘`]/g, "'") }));
  }
  const grade = StudyTools.checkScrambleAnswer(item.tokens, scramblePlaced.map(p => p.word));
  scrambleChecked = true;
  if (item.entry) {
    const idx = vocabulary.indexOf(item.entry);
    if (idx >= 0) {
      const rating = (grade.exact && !revealOnly && !scrambleUsedHint) ? 'good' : 'again';
      const updated = StudyTools.reviewVocabularyItem(item.entry, rating);
      vocabulary[idx] = updated;
      item.entry = updated;
      persistVocabulary();
      recordDailyReviewProgress(1);
      updateVocabBadges();
    }
  }
  renderScrambleView();
}

function renderScrambleView() {
  const container = $('scramble-view');
  if (!container) return;
  const hasScene = Boolean(state.english?.length);
  const hasVocab = Boolean(getScopedVocabulary().length);

  const sourceBar = hasScene && hasVocab ? el('div', 'practice-scope-bar') : null;
  if (sourceBar) {
    sourceBar.append(el('span', '', 'Dizme kaynağı:'));
    const controls = el('div', 'vocab-entry-controls');
    const sceneBtn = el('button', 'mode-chip', 'Aktif sahne');
    sceneBtn.type = 'button';
    sceneBtn.setAttribute('aria-pressed', String(scrambleSource === 'scene'));
    sceneBtn.addEventListener('click', () => { scrambleSource = 'scene'; buildScrambleDeckView(); });
    const vocabBtn = el('button', 'mode-chip', 'Kelime listem');
    vocabBtn.type = 'button';
    vocabBtn.setAttribute('aria-pressed', String(scrambleSource === 'vocab'));
    vocabBtn.addEventListener('click', () => { scrambleSource = 'vocab'; buildScrambleDeckView(); });
    controls.append(sceneBtn, vocabBtn);
    sourceBar.append(controls);
  }
  const scopeBar = !sourceBar && scrambleSource === 'vocab' ? buildPracticeScopeBar(() => buildScrambleDeckView()) : null;
  const topBar = sourceBar || scopeBar;

  if (!scrambleDeck.length) {
    const empty = el('div', 'practice-empty');
    empty.append(character('empty'), el('p', 'vocabulary-empty', 'Cümle dizme egzersizi için en az 3 kelimelik cümle içeren bir sahne aç veya kelime listene kayıt ekle.'));
    container.replaceChildren(...(topBar ? [topBar, empty] : [empty]));
    return;
  }

  if (scrambleIndex >= scrambleDeck.length) {
    const done = el('div', 'scramble-card');
    done.append(
      character('happy'),
      el('h3', 'flashcard-term', 'Cümle dizme bitti!'),
      el('p', 'flashcard-context', `${scrambleDeck.length} cümlenin tamamını sıraladın.`)
    );
    const restart = el('button', 'primary-button', 'Yeniden çöz');
    restart.type = 'button';
    restart.addEventListener('click', () => buildScrambleDeckView());
    done.append(restart);
    container.replaceChildren(...(topBar ? [topBar, done] : [done]));
    return;
  }

  const item = scrambleDeck[scrambleIndex];
  const progress = el('div', 'practice-progress');
  const timeSuffix = item.fromScene && !state.syntheticTime && Number.isFinite(item.start) ? ` · ${fmt(item.start)}` : '';
  progress.append(
    el('span', '', `Cümle ${scrambleIndex + 1} / ${scrambleDeck.length}`),
    el('span', '', `${item.sourceLabel}${timeSuffix}`)
  );

  const card = el('div', 'scramble-card');
  if (item.patternBadge) {
    card.append(el('span', 'badge is-grammar', item.patternBadge));
  }
  if (item.trHint) {
    card.append(el('p', 'vocabulary-meaning', item.trHint));
  }

  const audioRow = el('div', 'vocab-entry-controls');
  const listenBtn = el('button', '', '▶ Cümleyi dinle');
  listenBtn.type = 'button';
  listenBtn.addEventListener('click', () => speakText(item.sentence, listenBtn));
  const slowBtn = el('button', '', '0,7× Yavaş');
  slowBtn.type = 'button';
  slowBtn.addEventListener('click', () => speakText(item.sentence, slowBtn, 0.7));
  audioRow.append(listenBtn, slowBtn);
  if (item.fromScene && (state.mediaUrl || state.youtubeVideoId) && !state.syntheticTime) {
    const clipBtn = el('button', '', '🎬 Sahne sesi');
    clipBtn.type = 'button';
    clipBtn.addEventListener('click', () => {
      stopSpeech();
      if (!state.mediaUrl && state.youtubeVideoId && typeof sendYouTubeCommand === 'function') {
        const target = Math.max(0, item.start + (state.mediaOffset || 0) - 0.04);
        state.ytCurrentTime = target;
        ytLastSyncAt = Date.now();
        sendYouTubeCommand('seekTo', [target, true]);
        sendYouTubeCommand('playVideo', []);
        return;
      }
      const media = $('study-media');
      if (typeof markProgrammaticSeek === 'function') markProgrammaticSeek();
      media.currentTime = Math.max(0, item.start + (state.mediaOffset || 0) - 0.04);
      media.play?.()?.catch?.(() => {});
    });
    audioRow.append(clipBtn);
  }
  card.append(audioRow);

  const grade = scrambleChecked ? StudyTools.checkScrambleAnswer(item.tokens, scramblePlaced.map(p => p.word)) : null;

  const slotsBox = el('div', 'scramble-slots');
  slotsBox.setAttribute('aria-label', 'Oluşturulan cümle');
  if (!scramblePlaced.length) {
    slotsBox.append(el('span', 'scramble-slot-empty', 'Aşağıdaki kelimelere dokunarak cümleyi doğru sıraya diz…'));
  } else {
    scramblePlaced.forEach((chip, sIdx) => {
      let cls = 'scramble-chip is-placed';
      if (grade) cls += grade.slots[sIdx]?.ok ? ' is-ok' : ' is-miss';
      const btn = el('button', cls, chip.word);
      btn.type = 'button';
      btn.disabled = scrambleChecked;
      btn.addEventListener('click', () => removeScrambleSlot(sIdx));
      slotsBox.append(btn);
    });
  }
  card.append(slotsBox);

  const usedIds = new Set(scramblePlaced.map(p => p.id));
  const available = item.shuffled
    .map((chip, shuffledIdx) => ({ chip, shuffledIdx }))
    .filter(entry => !usedIds.has(entry.chip.id));

  const bankBox = el('div', 'scramble-bank');
  bankBox.setAttribute('aria-label', 'Karışık kelimeler');
  available.forEach(({ chip, shuffledIdx }, pos) => {
    const btn = el('button', 'scramble-chip');
    btn.type = 'button';
    btn.disabled = scrambleChecked;
    if (pos < 9 && !scrambleChecked) {
      btn.append(el('span', 'quiz-key', String(pos + 1)), makeText(chip.word));
    } else {
      btn.textContent = chip.word;
    }
    btn.addEventListener('click', () => placeScrambleChip(shuffledIdx));
    bankBox.append(btn);
  });
  card.append(bankBox);

  if (grade) {
    const fb = el('p', `cloze-feedback ${grade.exact ? 'is-ok' : 'is-miss'}`, grade.exact
      ? `✓ Doğru dizilim! “${item.sentence}”`
      : `Doğru sıra (${grade.correctCount}/${grade.total}): “${item.sentence}”`);
    card.append(fb);
  }

  const actions = el('div', 'vocab-entry-controls');
  if (!scrambleChecked) {
    const checkBtn = el('button', 'primary-button', 'Kontrol et');
    checkBtn.type = 'button';
    checkBtn.disabled = scramblePlaced.length === 0;
    checkBtn.addEventListener('click', () => evaluateScramble(false));

    const undoBtn = el('button', '', '⌫ Geri al');
    undoBtn.type = 'button';
    undoBtn.disabled = scramblePlaced.length === 0;
    undoBtn.addEventListener('click', () => removeScrambleSlot(scramblePlaced.length - 1));

    const hintBtn = el('button', '', 'İpucu');
    hintBtn.type = 'button';
    hintBtn.disabled = available.length === 0;
    hintBtn.addEventListener('click', giveScrambleHint);

    const revealBtn = el('button', '', 'Cevabı göster');
    revealBtn.type = 'button';
    revealBtn.addEventListener('click', () => evaluateScramble(true));

    actions.append(checkBtn, undoBtn, hintBtn, revealBtn);
  } else {
    const nextBtn = el('button', 'primary-button', scrambleIndex + 1 < scrambleDeck.length ? 'Sonraki cümle →' : 'Sonucu gör →');
    nextBtn.type = 'button';
    nextBtn.addEventListener('click', () => {
      scrambleIndex++;
      resetCurrentScrambleItem();
      renderScrambleView();
    });
    actions.append(nextBtn);
  }
  card.append(actions);

  container.replaceChildren(...(topBar ? [topBar, progress, card] : [progress, card]));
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
  const snapshot = StudyTools.sanitizeKnownWords([...knownWords]);
  knownWords = new Set(snapshot);
  const hasIdb = AltSatirDB.isAvailable();
  if (hasIdb) {
    if (!snapshot.length) AltSatirDB.del(StudyTools.knownWordsKey).catch(() => {});
    else AltSatirDB.set(StudyTools.knownWordsKey, snapshot).catch(() => {});
  }
  try {
    if (!snapshot.length) localStorage.removeItem(StudyTools.knownWordsKey);
    else localStorage.setItem(StudyTools.knownWordsKey, JSON.stringify(snapshot));
    return true;
  } catch {
    if (hasIdb) {
      try { localStorage.removeItem(StudyTools.knownWordsKey); } catch { /* Ignore */ }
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

function renderSampleScenes() {
  const grid = $('sample-scene-grid');
  const scenes = Array.isArray(globalThis.SAMPLE_SCENES) ? globalThis.SAMPLE_SCENES : [];
  if (!grid || !scenes.length) return;
  if (!scenes.some(s => s.id === selectedSampleId)) selectedSampleId = scenes[0].id;
  const cards = scenes.map(scene => {
    const selected = scene.id === selectedSampleId;
    const card = el('button', `sample-scene-card${selected ? ' is-selected' : ''}`);
    card.type = 'button';
    card.setAttribute('role', 'radio');
    card.setAttribute('aria-checked', String(selected));
    card.dataset.sceneId = scene.id;
    const meta = el('div', 'sample-scene-meta');
    meta.append(el('span', 'badge', scene.level), el('span', 'sample-scene-genre', `${scene.genre} · ${scene.trCues.length} cümle`));
    card.append(meta, el('strong', '', scene.title), el('span', 'sample-scene-desc', scene.description));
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
  grid.replaceChildren(...cards);
}

function renderScenePacks() {
  const grid = $('scene-pack-grid');
  const packs = Array.isArray(globalThis.SCENE_PACKS) ? globalThis.SCENE_PACKS : [];
  if (!grid || !packs.length) return;
  const cards = packs.map(pack => {
    const card = el('button', 'sample-scene-card pack-card');
    card.type = 'button';
    card.dataset.packId = pack.id;
    const meta = el('div', 'sample-scene-meta');
    meta.append(el('span', 'badge', pack.level), el('span', 'sample-scene-genre', `${pack.genre} · ${pack.cueCount} cümle`));
    card.append(meta, el('strong', '', pack.title), el('span', 'sample-scene-desc', pack.description));
    card.addEventListener('click', () => {
      if (typeof loadScenePack === 'function') {
        loadScenePack(pack.id, $('sample-with-tr')?.checked !== false);
      }
    });
    return card;
  });
  grid.replaceChildren(...cards);
}

function printEpisodeSummary() {
  if (!episodeAnalysis || !state.english?.length) return;
  const sheet = $('print-sheet');
  if (!sheet) return;
  const nodes = [];
  const head = el('header', 'print-header');
  head.append(
    el('h1', '', `AltSatır — Bölüm Çalışma Özeti: ${fileName || 'Sahne'}`),
    el('p', '', `${episodeAnalysis.cueCount} cümle · ${episodeAnalysis.uniqueWords} benzersiz kelime${episodeAnalysis.cefrTotal ? ` · %${episodeAnalysis.basicRatio} A1–B1 / %${100 - episodeAnalysis.basicRatio} B2–C1` : ''}`)
  );
  nodes.push(head);

  const visibleAdvanced = (episodeAnalysis.advancedWords || []).filter(item => !knownWords.has(item.word));
  if (visibleAdvanced.length) {
    const sec = el('section', 'print-section');
    sec.append(el('h2', '', 'Öne Çıkan İleri Seviye Kelimeler (B2–C1)'));
    const list = el('ul', 'print-list');
    for (const item of visibleAdvanced.slice(0, 30)) {
      const li = el('li', 'print-row');
      li.append(el('strong', '', `${item.word} [${item.level}] (${item.count}×)`), makeText(` — ${item.meaning}`));
      list.append(li);
    }
    sec.append(list);
    nodes.push(sec);
  }

  if (episodeAnalysis.expressions.length) {
    const sec = el('section', 'print-section');
    sec.append(el('h2', '', 'Deyimler, Fiil Kalıpları ve Konuşma Dili'));
    const list = el('ul', 'print-list');
    for (const exp of episodeAnalysis.expressions.slice(0, 40)) {
      const li = el('li', 'print-row');
      li.append(el('strong', '', `${exp.phrase} (${exp.count}×)`), makeText(` — ${exp.meaning}`));
      list.append(li);
    }
    sec.append(list);
    nodes.push(sec);
  }

  if (episodeAnalysis.grammarPatterns?.length) {
    const sec = el('section', 'print-section');
    sec.append(el('h2', '', 'Yakalanan Dilbilgisi Yapıları'));
    const list = el('ul', 'print-list');
    for (const g of episodeAnalysis.grammarPatterns.slice(0, 30)) {
      const li = el('li', 'print-row');
      li.append(el('strong', '', `${g.phrase} [${g.title}] (${g.count}×)`), makeText(` — ${g.meaning}`));
      list.append(li);
    }
    sec.append(list);
    nodes.push(sec);
  }

  if (episodeAnalysis.connectedSpeech?.length) {
    const sec = el('section', 'print-section');
    sec.append(el('h2', '', 'Hızlı Konuşma ve Ses Birleşmeleri'));
    const list = el('ul', 'print-list');
    for (const cs of episodeAnalysis.connectedSpeech.slice(0, 30)) {
      const li = el('li', 'print-row');
      li.append(el('strong', '', `${cs.phrase} [${cs.title}] (${cs.count}×)`), makeText(` — ${cs.meaning}`));
      list.append(li);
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
  const scopeLabel = vocabSourceFilter === '__current__' && fileName
    ? `Bölüm: ${fileName}`
    : (vocabSourceFilter || 'Tüm bölümler');
  const head = el('header', 'print-header');
  head.append(
    el('h1', '', 'AltSatır — Kişisel Kelime Çalışma Kâğıdı'),
    el('p', '', `${scopeLabel} · ${scoped.length} kayıt`)
  );
  const list = el('div', 'print-vocab-grid');
  for (const entry of scoped) {
    const card = el('article', 'print-row print-vocab-item');
    card.append(
      el('strong', '', entry.term),
      makeText(` — ${entry.meaning}`),
      el('p', 'print-sentence', entry.sentence)
    );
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
      const summary = el('p', 'cefr-summary', `Seviye profili: %${basicPct} Temel–Orta (A1–B1) · %${advPct} İleri (B2–C1)`);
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
        const goBtn = el('button', '', `${jumpLabel} ↗`);
        goBtn.type = 'button';
        goBtn.addEventListener('click', () => {
          closeDrawers();
          selectLine(adv.firstIndex, true);
        });
        const saveBtn = el('button', '', '+ Kaydet');
        saveBtn.type = 'button';
        const cue = state.english[adv.firstIndex];
        const termToSave = adv.surface || adv.word;
        const exists = cue && vocabulary.some(v => v.term.toLowerCase() === termToSave.toLowerCase() && v.sentence === cue.text);
        if (exists) { saveBtn.textContent = '✓ Kayıtlı'; saveBtn.disabled = true; }
        saveBtn.addEventListener('click', () => {
          if (!cue || vocabulary.length >= 2000) return;
          vocabulary.push({
            term: termToSave,
            meaning: adv.meaning,
            sentence: cue.text,
            start: cue.start,
            fileName,
            addedAt: Date.now(),
            reps: 0,
            interval: 0,
            ease: 2.5,
            nextReview: Date.now(),
            category: adv.level
          });
          persistVocabulary();
          renderVocabulary();
          saveBtn.textContent = '✓ Kayıtlı';
          saveBtn.disabled = true;
        });
        const knownBtn = el('button', 'known-word-btn', '✓ Biliyorum');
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
      const goBtn = el('button', '', `${jumpLabel} ↗`);
      goBtn.type = 'button';
      goBtn.addEventListener('click', () => {
        closeDrawers();
        selectLine(exp.firstIndex, true);
      });
      const saveBtn = el('button', '', '+ Kaydet');
      saveBtn.type = 'button';
      const cue = state.english[exp.firstIndex];
      const exists = cue && vocabulary.some(v => v.term.toLowerCase() === exp.phrase.toLowerCase() && v.sentence === cue.text);
      if (exists) { saveBtn.textContent = '✓ Kayıtlı'; saveBtn.disabled = true; }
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
        saveBtn.textContent = '✓ Kayıtlı';
        saveBtn.disabled = true;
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
        const goBtn = el('button', '', `${jumpLabel} ↗`);
        goBtn.type = 'button';
        goBtn.addEventListener('click', () => { closeDrawers(); selectLine(g.firstIndex, true); });
        const dizBtn = el('button', '', '🧩 Diz');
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
        titleRow.append(el('strong', '', `🎧 ${cs.phrase} (${cs.count}×)`), el('span', 'badge is-connected', cs.title));
        main.append(titleRow, el('p', '', cs.meaning));
        const actions = el('div', 'insight-item-actions');
        const jumpLabel = state.syntheticTime ? `#${cs.firstIndex + 1}` : fmt(state.english[cs.firstIndex]?.start || 0);
        const goBtn = el('button', '', `${jumpLabel} ↗`);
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
        const dismissBtn = el('button', 'word-known-mini', '✓');
        dismissBtn.type = 'button';
        dismissBtn.title = 'Biliyorum (özetten gizle)';
        dismissBtn.setAttribute('aria-label', `${item.word} kelimesini biliyorum olarak gizle`);
        dismissBtn.addEventListener('click', () => markWordKnown(item.word));
        pair.append(btn, dismissBtn);
        return pair;
      }));
    }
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
  $('study-menu').open = false;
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
  $('study-menu').open = false;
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
  $('study-menu').open = false;
  drawerOpener = document.activeElement;
  activeOverlay = 'shortcuts-modal';
  document.body?.classList?.add?.('has-overlay');
  $('drawer-backdrop').classList.remove('hidden');
  $('shortcuts-modal').classList.remove('hidden');
  $('close-shortcuts-modal').focus?.();
}

function switchVocabTab(tab) {
  vocabTab = tab;
  $('vocab-tab-list').classList.toggle('is-active', tab === 'list');
  $('vocab-tab-cards').classList.toggle('is-active', tab === 'cards');
  $('vocab-tab-cloze').classList.toggle('is-active', tab === 'cloze');
  $('vocab-tab-dictation').classList.toggle('is-active', tab === 'dictation');
  $('vocab-tab-quiz')?.classList.toggle('is-active', tab === 'quiz');
  $('vocab-tab-scramble')?.classList.toggle('is-active', tab === 'scramble');
  $('vocab-tab-list').setAttribute('aria-selected', String(tab === 'list'));
  $('vocab-tab-cards').setAttribute('aria-selected', String(tab === 'cards'));
  $('vocab-tab-cloze').setAttribute('aria-selected', String(tab === 'cloze'));
  $('vocab-tab-dictation').setAttribute('aria-selected', String(tab === 'dictation'));
  $('vocab-tab-quiz')?.setAttribute('aria-selected', String(tab === 'quiz'));
  $('vocab-tab-scramble')?.setAttribute('aria-selected', String(tab === 'scramble'));
  $('vocab-tab-list').tabIndex = tab === 'list' ? 0 : -1;
  $('vocab-tab-cards').tabIndex = tab === 'cards' ? 0 : -1;
  $('vocab-tab-cloze').tabIndex = tab === 'cloze' ? 0 : -1;
  $('vocab-tab-dictation').tabIndex = tab === 'dictation' ? 0 : -1;
  if ($('vocab-tab-quiz')) $('vocab-tab-quiz').tabIndex = tab === 'quiz' ? 0 : -1;
  if ($('vocab-tab-scramble')) $('vocab-tab-scramble').tabIndex = tab === 'scramble' ? 0 : -1;

  $('vocab-list-view').classList.toggle('hidden', tab !== 'list');
  $('flashcard-view').classList.toggle('hidden', tab !== 'cards');
  $('cloze-view').classList.toggle('hidden', tab !== 'cloze');
  $('dictation-view').classList.toggle('hidden', tab !== 'dictation');
  $('quiz-view')?.classList.toggle('hidden', tab !== 'quiz');
  $('scramble-view')?.classList.toggle('hidden', tab !== 'scramble');
  $('daily-workout-view')?.classList.toggle('hidden', tab !== 'daily');

  if (tab === 'list') renderVocabulary();
  if (tab === 'cards') buildFlashcardDeck();
  if (tab === 'cloze') buildClozeDeck();
  if (tab === 'dictation') buildDictationDeck();
  if (tab === 'quiz') buildQuizDeckView();
  if (tab === 'scramble') buildScrambleDeckView();
  if (tab === 'daily') buildDailyWorkoutView();
}

let dailyDeck = [];
let dailyIndex = 0;
let dailyCorrect = 0;
let dailyStepDone = false;
let dailyCardFlipped = false;
let dailySelectedOption = -1;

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
      save: [saveDone, '2. + Kaydet'],
      next: [nextDone, '3. İlerle / Tekrar']
    };
    const stepsEl = $('coach-steps');
    if (stepsEl && typeof stepsEl.querySelectorAll === 'function') {
      stepsEl.querySelectorAll('[data-coach-step]').forEach(node => {
        const key = node.dataset?.coachStep;
        if (!key || !stepMap[key]) return;
        const [done, label] = stepMap[key];
        node.classList.toggle('is-done', done);
        node.textContent = done ? `✓ ${label}` : label;
      });
    }
    const hintSpan = $('study-hint')?.querySelector?.('span');
    if (hintSpan) {
      hintSpan.textContent = allDone
        ? 'Harika! Temel akışı tamamladın; istediğin zaman × ile gizleyebilirsin.'
        : 'Bir kelimeye dokun, kaydet ve tekrar et.';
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
  if ($('study-menu')) $('study-menu').open = false;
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
    : { reviewedToday: 0, goal: 10, streak: 0 };
  const total = vocabulary.length;
  const dueCount = vocabulary.filter(e => StudyTools.isDue(e)).length;
  const pct = Math.min(100, Math.round((stats.reviewedToday / Math.max(1, stats.goal)) * 100));
  const streakLabel = stats.streak > 0 ? ` · 🔥 ${stats.streak} gün seri` : '';
  const metaText = `Bugün ${stats.reviewedToday} / ${stats.goal} tekrar${streakLabel}`;
  const titleText = dueCount > 0
    ? `Bugün ${dueCount} kelime tekrar bekliyor`
    : (stats.reviewedToday >= stats.goal
      ? 'Bugünkü tekrar hedefin tamam! 🎉'
      : `${total} kayıtlı kelimen pekiştirmeye hazır`);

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
    if ($('drawer-daily-title')) $('drawer-daily-title').textContent = dueCount > 0 ? `⚡ Günlük Karma Tekrar (${dueCount} bekliyor)` : '⚡ Günlük Karma Tekrar';
    if ($('drawer-daily-meta')) $('drawer-daily-meta').textContent = metaText;
  }
}

function startDailyWorkout() {
  openVocabularyDrawer('daily');
}

function buildDailyWorkoutView() {
  const pool = getScopedVocabulary().length ? getScopedVocabulary() : vocabulary;
  dailyDeck = typeof StudyTools.buildDailyWorkout === 'function'
    ? StudyTools.buildDailyWorkout(pool, Math.random, 10)
    : [];
  dailyIndex = 0;
  dailyCorrect = 0;
  dailyStepDone = false;
  dailyCardFlipped = false;
  dailySelectedOption = -1;
  renderDailyWorkoutView();
}

function applyDailySrs(item, rating) {
  const idx = vocabulary.indexOf(item.entry);
  if (idx >= 0) {
    const updated = StudyTools.reviewVocabularyItem(item.entry, rating);
    vocabulary[idx] = updated;
    item.entry = updated;
    persistVocabulary();
  }
  recordDailyReviewProgress(1);
  updateVocabBadges();
}

function advanceDailyStep() {
  dailyIndex++;
  dailyStepDone = false;
  dailyCardFlipped = false;
  dailySelectedOption = -1;
  renderDailyWorkoutView();
}

function answerDailyQuiz(optionIndex) {
  if (dailyStepDone || dailyIndex >= dailyDeck.length) return;
  const item = dailyDeck[dailyIndex];
  const q = item.quizItem;
  if (!q || optionIndex < 0 || optionIndex >= q.options.length) return;
  dailyStepDone = true;
  dailySelectedOption = optionIndex;
  const ok = optionIndex === q.correctIndex;
  if (ok) dailyCorrect++;
  applyDailySrs(item, ok ? 'good' : 'again');
  renderDailyWorkoutView();
}

function rateDailyCard(rating) {
  if (dailyIndex >= dailyDeck.length) return;
  const item = dailyDeck[dailyIndex];
  if (rating !== 'again') dailyCorrect++;
  applyDailySrs(item, rating);
  advanceDailyStep();
}

function renderDailyWorkoutView() {
  const container = $('daily-workout-view');
  if (!container) return;

  const backBar = el('div', 'practice-scope-bar');
  const backBtn = el('button', 'text-link', '← Kelime listesine dön');
  backBtn.type = 'button';
  backBtn.addEventListener('click', () => switchVocabTab('list'));
  const stats = typeof StudyTools.readDailyStats === 'function' ? StudyTools.readDailyStats(localStorage) : { reviewedToday: 0, goal: 10, streak: 0 };
  backBar.append(backBtn, el('span', '', `Bugün ${stats.reviewedToday}/${stats.goal}${stats.streak ? ` · 🔥 ${stats.streak} gün` : ''}`));

  if (!dailyDeck.length) {
    const empty = el('div', 'practice-empty');
    empty.append(character('empty'), el('p', 'vocabulary-empty', 'Günlük karma tekrar için önce bir sahneden kelime kaydet.'));
    container.replaceChildren(backBar, empty);
    return;
  }

  if (dailyIndex >= dailyDeck.length) {
    const done = el('div', 'flashcard');
    done.append(
      character('happy'),
      el('h3', 'flashcard-term', 'Günlük tur tamamlandı! 🎉'),
      el('p', 'flashcard-context', `${dailyDeck.length} adımda ${dailyCorrect} başarılı tekrar · Bugün toplam ${stats.reviewedToday}/${stats.goal}${stats.streak ? ` · 🔥 ${stats.streak} gün seri` : ''}.`)
    );
    const controls = el('div', 'vocab-entry-controls');
    const againBtn = el('button', 'primary-button', 'Yeni tur başlat');
    againBtn.type = 'button';
    againBtn.addEventListener('click', buildDailyWorkoutView);
    const listBtn = el('button', '', 'Listeye dön');
    listBtn.type = 'button';
    listBtn.addEventListener('click', () => switchVocabTab('list'));
    controls.append(againBtn, listBtn);
    done.append(controls);
    container.replaceChildren(backBar, done);
    return;
  }

  const item = dailyDeck[dailyIndex];
  const modeLabel = item.mode === 'quiz' ? '4 Şıklı Test' : (item.mode === 'cloze' ? 'Boşluk Doldurma' : 'Tekrar Kartı');
  const progress = el('div', 'practice-progress');
  progress.append(
    el('span', '', `Adım ${dailyIndex + 1} / ${dailyDeck.length}`),
    el('span', '', `Karma Tur · ${modeLabel}`)
  );

  if (item.mode === 'quiz' && item.quizItem) {
    const q = item.quizItem;
    const card = el('div', 'quiz-card');
    card.append(el('p', 'flashcard-term', item.entry.term));
    const audioRow = el('div', 'vocab-entry-controls');
    const listenBtn = el('button', '', '▶ Kelime');
    listenBtn.type = 'button';
    listenBtn.addEventListener('click', () => speakText(item.entry.term, listenBtn));
    const sentenceBtn = el('button', '', '▶ Cümle');
    sentenceBtn.type = 'button';
    sentenceBtn.addEventListener('click', () => speakText(item.entry.sentence, sentenceBtn));
    audioRow.append(listenBtn, sentenceBtn);
    card.append(audioRow, buildHighlightedSentence('p', 'flashcard-context', item.entry.sentence, item.entry.term));

    const optionsGrid = el('div', 'quiz-options');
    q.options.forEach((optText, optIdx) => {
      let cls = 'quiz-option';
      if (dailyStepDone) {
        if (optIdx === q.correctIndex) cls += ' is-correct';
        else if (optIdx === dailySelectedOption) cls += ' is-wrong';
      }
      const btn = el('button', cls);
      btn.type = 'button';
      btn.disabled = dailyStepDone;
      btn.append(el('span', 'quiz-key', String(optIdx + 1)), makeText(optText));
      btn.addEventListener('click', () => answerDailyQuiz(optIdx));
      optionsGrid.append(btn);
    });
    card.append(optionsGrid);

    if (dailyStepDone) {
      const ok = dailySelectedOption === q.correctIndex;
      const fb = el('p', `cloze-feedback ${ok ? 'is-ok' : 'is-miss'}`, ok ? '✓ Doğru!' : `Doğru anlam: ${q.options[q.correctIndex]}`);
      const nextBtn = el('button', 'primary-button', dailyIndex + 1 < dailyDeck.length ? 'Sonraki adım →' : 'Turu bitir →');
      nextBtn.type = 'button';
      nextBtn.addEventListener('click', advanceDailyStep);
      card.append(fb, nextBtn);
    }
    container.replaceChildren(backBar, progress, card);
    return;
  }

  if (item.mode === 'cloze' && item.cloze) {
    const card = el('div', 'cloze-card');
    card.append(
      el('p', 'flashcard-context', item.cloze.masked),
      el('p', 'vocabulary-meaning', `İpucu: ${item.entry.meaning}`)
    );
    const form = el('form', 'cloze-input-row');
    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = 'Eksik kelimeyi yaz...';
    input.autocomplete = 'off';
    input.setAttribute('aria-label', 'Eksik kelime');
    const checkBtn = el('button', 'primary-button', 'Kontrol et');
    checkBtn.type = 'submit';
    form.append(input, checkBtn);

    const feedback = el('p', 'cloze-feedback hidden');
    const controls = el('div', 'vocab-entry-controls');
    const revealBtn = el('button', '', 'Cevabı göster');
    revealBtn.type = 'button';
    const skipBtn = el('button', '', 'Geç →');
    skipBtn.type = 'button';
    skipBtn.addEventListener('click', advanceDailyStep);
    controls.append(revealBtn, skipBtn);

    let graded = false;
    const norm = s => s.trim().toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, ' ');
    const evaluate = revealOnly => {
      dailyStepDone = true;
      checkBtn.textContent = dailyIndex + 1 < dailyDeck.length ? 'Sonraki →' : 'Bitir →';
      feedback.classList.remove('hidden', 'is-ok', 'is-miss');
      const ok = !revealOnly && norm(input.value) === norm(item.cloze.answer);
      feedback.textContent = ok ? `✓ Doğru! "${item.cloze.answer}"` : `Doğru cevap: "${item.cloze.answer}"`;
      feedback.classList.add(ok ? 'is-ok' : 'is-miss');
      if (!graded) {
        graded = true;
        if (ok) dailyCorrect++;
        applyDailySrs(item, ok ? 'good' : 'again');
      }
    };
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (dailyStepDone) advanceDailyStep();
      else evaluate(false);
    });
    revealBtn.addEventListener('click', () => evaluate(true));

    card.append(form, feedback, controls);
    container.replaceChildren(backBar, progress, card);
    return;
  }

  // Fallback / Card step
  const card = el('div', 'flashcard');
  card.append(el('p', 'flashcard-term', item.entry.term));
  const audioRow = el('div', 'vocab-entry-controls');
  const listenBtn = el('button', '', '▶ Kelime');
  listenBtn.type = 'button';
  listenBtn.addEventListener('click', () => speakText(item.entry.term, listenBtn));
  const sentenceBtn = el('button', '', '▶ Cümle');
  sentenceBtn.type = 'button';
  sentenceBtn.addEventListener('click', () => speakText(item.entry.sentence, sentenceBtn));
  audioRow.append(listenBtn, sentenceBtn);
  card.append(audioRow, buildHighlightedSentence('p', 'flashcard-context', item.entry.sentence, item.entry.term));

  if (!dailyCardFlipped) {
    const flip = el('button', 'primary-button', 'Anlamını göster');
    flip.type = 'button';
    flip.addEventListener('click', () => { dailyCardFlipped = true; renderDailyWorkoutView(); });
    card.append(flip);
  } else {
    card.append(el('div', 'flashcard-answer', item.entry.meaning));
    const ratings = el('div', 'srs-buttons');
    for (const [label, r, cls] of [['Tekrar sor (5 dk)', 'again', 'again'], ['İyi', 'good', 'good'], ['Kolay', 'easy', 'easy']]) {
      const btn = el('button', `srs-btn ${cls}`, label);
      btn.type = 'button';
      btn.addEventListener('click', () => rateDailyCard(r));
      ratings.append(btn);
    }
    card.append(ratings);
  }
  container.replaceChildren(backBar, progress, card);
}

function applyReadingSettings() {
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const resolvedTheme = readingSettings.theme === 'system' ? (prefersDark ? 'dark' : 'light') : readingSettings.theme;
  document.documentElement.dataset.theme = resolvedTheme;
  document.documentElement.style.setProperty('--reading-size', `${readingSettings.fontSize}px`);
  document.documentElement.style.setProperty('--reading-leading', String(readingSettings.lineHeight));

  const themeColors = { light: '#f7f3e9', sepia: '#eee5d2', dark: '#142329' };
  const themeLabels = { light: '☀ Açık', sepia: '📜 Sepya', dark: '☾ Koyu' };
  const themeNames = { light: 'Açık', sepia: 'Sepya', dark: 'Koyu' };
  const metaTheme = document.querySelector?.('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', themeColors[resolvedTheme] || '#f7f3e9');
  for (const btnId of ['quick-theme-toggle', 'study-theme-toggle']) {
    const btn = $(btnId);
    if (btn) {
      btn.textContent = themeLabels[resolvedTheme] || '☀ Açık';
      btn.setAttribute('aria-label', `Temayı değiştir (şu an: ${themeNames[resolvedTheme] || 'Açık'})`);
    }
  }

  $('reading-theme').value = readingSettings.theme;
  $('reading-size').value = readingSettings.fontSize;
  $('reading-size-value').textContent = `${readingSettings.fontSize} px`;
  $('reading-spacing').value = String(readingSettings.lineHeight);
  $('speech-rate').value = String(readingSettings.speechRate);
  if ($('translation-email')) $('translation-email').value = readingSettings.translationEmail || '';

  state.recallMode = Boolean(readingSettings.recallMode);
  state.autoSpeak = Boolean(readingSettings.autoSpeak);
  state.cleanSdh = Boolean(readingSettings.cleanSdh);
  syncStudyOptions();
  if (state.expandedIndex !== null) renderInlineTranslation(state.expandedIndex);
}

function persistReadingSettings() {
  settingsMutationVersion++;
  const hasIdb = AltSatirDB.isAvailable();
  if (hasIdb) {
    AltSatirDB.set(StudyTools.settingsKey, readingSettings).catch(() => {});
  }
  try {
    localStorage.setItem(StudyTools.settingsKey, JSON.stringify(readingSettings));
    return true;
  } catch {
    if (hasIdb) {
      try { localStorage.removeItem(StudyTools.settingsKey); } catch { /* Ignore */ }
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
