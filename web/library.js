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
  if (prepared) applyPreparedCues(prepared);
  else rebuildEnglishCues(state.combined);
  state.current = Math.min(saved.current, state.english.length - 1);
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
  $('english-name').textContent = `${fileName} · ${state.english.length} satır`;
  $('english-drop').classList.add('ready');
  $('start-button').disabled = false;
  $('start-button').textContent = 'Kaldığın yerden devam et →';
  $('upload-message').textContent = `Son çalışman hazır. ${state.current + 1}. satırdan devam edebilirsin.`;
  showUploadCharacter(null);
  $('forget-session').classList.remove('hidden');
  syncStudyOptions();
  updateResumeCard();
  hideLoading();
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
  if (vocabularyStorageProblem) {
    $('vocabulary-status').textContent = 'Kayıtlı kelime listesi doğrulanamadı. Mevcut kayıt korunuyor; değişiklikler yalnızca bu oturumda.';
    return false;
  }
  try {
    localStorage.setItem(StudyTools.vocabularyKey, JSON.stringify(vocabulary));
    $('vocabulary-status').textContent = 'Kelime listen bu tarayıcıda kaydedildi.';
    return true;
  } catch {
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
  const foldSearch = s => String(s || '').toLocaleLowerCase('tr').replace(/ı/g, 'i');
  const rawQuery = $('vocabulary-search').value.trim();
  const query = foldSearch(rawQuery);
  const matches = vocabulary.filter(entry => {
    const due = StudyTools.isDue(entry);
    if (vocabFilter === 'due' && !due) return false;
    if (vocabFilter === 'learned' && (due || !(entry.reps > 0))) return false;
    return foldSearch(`${entry.term} ${entry.meaning} ${entry.sentence}`).includes(query);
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
    more.append(el('summary', '', 'Diğer işlemler'));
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
  updateVocabBadges();
  flashcardIndex++;
  flashcardFlipped = false;
  renderFlashcardView();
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
    const empty = el('div', 'practice-empty');
    empty.append(character('empty'), el('p', 'vocabulary-empty', 'Tekrar etmek için önce bir kelime kaydet.'));
    container.replaceChildren(empty);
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
      btn.addEventListener('click', () => rateCurrentFlashcard(rating));
      return btn;
    };
    ratings.append(rateBtn('Tekrar sor (5 dk)', 'again', 'again'), rateBtn('İyi', 'good', 'good'), rateBtn('Kolay', 'easy', 'easy'));
    card.append(ratings);
  }
  container.replaceChildren(progress, card);
}

function buildClozeDeck() {
  const all = vocabulary
    .map(entry => ({ entry, cloze: StudyTools.buildClozeSentence(entry.term, entry.sentence) }))
    .filter(item => item.cloze);
  clozeDeck = [...all.filter(item => StudyTools.isDue(item.entry)), ...all.filter(item => !StudyTools.isDue(item.entry))];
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
  container.replaceChildren(progress, card);
  input.focus?.();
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
  const thirdStat = state.syntheticTime
    ? statCard('Toplam kelime', episodeAnalysis.wordCount)
    : statCard('Konuşma hızı', episodeAnalysis.wordsPerMinute ? `${episodeAnalysis.wordsPerMinute} klm/dk` : durationMin);
  stats.replaceChildren(
    statCard('Toplam cümle', episodeAnalysis.cueCount),
    statCard('Benzersiz kelime', episodeAnalysis.uniqueWords),
    thirdStat,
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
      return btn;
    }));
  }
}

function closeDrawers(restoreFocus = true) {
  activeOverlay = null;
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
  $('drawer-backdrop').classList.remove('hidden');
  $('vocabulary-panel').classList.remove('hidden');
  switchVocabTab(tab);
  $('close-vocab-drawer').focus?.();
}

function openInsightsDrawer() {
  if (!state.english) return;
  closeDrawers(false);
  $('study-menu').open = false;
  drawerOpener = document.activeElement;
  activeOverlay = 'insights-drawer';
  renderInsightsDrawer();
  $('drawer-backdrop').classList.remove('hidden');
  $('insights-drawer').classList.remove('hidden');
  $('close-insights-drawer').focus?.();
}

function openShortcutsModal() {
  closeDrawers(false);
  $('study-menu').open = false;
  drawerOpener = document.activeElement;
  activeOverlay = 'shortcuts-modal';
  $('drawer-backdrop').classList.remove('hidden');
  $('shortcuts-modal').classList.remove('hidden');
  $('close-shortcuts-modal').focus?.();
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

  const themeColors = { light: '#f7f3e9', sepia: '#eee5d2', dark: '#142329' };
  const metaTheme = document.querySelector?.('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', themeColors[resolvedTheme] || '#f7f3e9');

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
