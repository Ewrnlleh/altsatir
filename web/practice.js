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
    ratings.append(
      rateBtn('Tekrar (5 dk)', 'again', 'again'),
      rateBtn('Zor', 'hard', 'hard'),
      rateBtn('İyi', 'good', 'good'),
      rateBtn('Kolay', 'easy', 'easy')
    );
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


function startDailyWorkout(mode = 'all') {
  dailyWorkoutMode = mode === 'weak' ? 'weak' : 'all';
  openVocabularyDrawer('daily');
}

function buildDailyWorkoutView() {
  if (dailyWorkoutMode === 'prep') {
    buildEpisodePrepView();
    return;
  }
  const basePool = getScopedVocabulary().length ? getScopedVocabulary() : vocabulary;
  const weakPool = dailyWorkoutMode === 'weak' && typeof StudyTools.isWeakWord === 'function'
    ? basePool.filter(e => StudyTools.isWeakWord(e))
    : [];
  const pool = weakPool.length ? weakPool : basePool;
  const goalCap = typeof StudyTools.readDailyStats === 'function' ? StudyTools.readDailyStats(localStorage).goal : 10;
  dailyDeck = typeof StudyTools.buildDailyWorkout === 'function'
    ? StudyTools.buildDailyWorkout(pool, Math.random, Math.max(5, Math.min(20, goalCap)))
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
  if (dailyWorkoutMode === 'prep') {
    renderEpisodePrepView();
    return;
  }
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
  const tourTitle = dailyWorkoutMode === 'weak' ? 'Zorlandıklarım Turu' : 'Karma Tur';
  const progress = el('div', 'practice-progress');
  progress.append(
    el('span', '', `Adım ${dailyIndex + 1} / ${dailyDeck.length}`),
    el('span', '', `${tourTitle} · ${modeLabel}`)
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
    for (const [label, r, cls] of [['Tekrar (5 dk)', 'again', 'again'], ['Zor', 'hard', 'hard'], ['İyi', 'good', 'good'], ['Kolay', 'easy', 'easy']]) {
      const btn = el('button', `srs-btn ${cls}`, label);
      btn.type = 'button';
      btn.addEventListener('click', () => rateDailyCard(r));
      ratings.append(btn);
    }
    card.append(ratings);
  }
  container.replaceChildren(backBar, progress, card);
}

let prepDeck = [];
let prepSavedCount = 0;
let prepSavedKeys = new Set();

function prepEntryKey(entry) {
  return `${String(entry?.term || '').toLowerCase()}::${String(entry?.sentence || '')}`;
}

function savePrepItemToVocabulary(entry) {
  if (!entry || !entry.term || !entry.meaning) return false;
  const termLower = entry.term.toLowerCase();
  const sentence = entry.sentence || '';
  if (vocabulary.some(v => v.term.toLowerCase() === termLower && v.sentence === sentence)) {
    prepSavedKeys.add(prepEntryKey(entry));
    return false;
  }
  if (vocabulary.length >= 2000) return false;
  vocabulary.push({
    term: entry.term,
    meaning: entry.meaning,
    sentence,
    start: Number.isFinite(entry.start) ? entry.start : 0,
    fileName,
    addedAt: Date.now(),
    reps: 0,
    interval: 0,
    ease: 2.5,
    nextReview: Date.now(),
    category: entry.level || entry.category || ''
  });
  persistVocabulary();
  updateVocabBadges();
  prepSavedKeys.add(prepEntryKey(entry));
  prepSavedCount++;
  return true;
}

function startEpisodePrep() {
  if (!state.english?.length) return;
  if (!episodeAnalysis) episodeAnalysis = StudyTools.analyzeEpisode(state.english, (_text, index) => state.english[index]?.idioms || []);
  dailyWorkoutMode = 'prep';
  openVocabularyDrawer('daily');
}

function buildEpisodePrepView() {
  if (!episodeAnalysis && state.english?.length) episodeAnalysis = StudyTools.analyzeEpisode(state.english, (_text, index) => state.english[index]?.idioms || []);
  prepDeck = typeof StudyTools.buildEpisodePrepDeck === 'function'
    ? StudyTools.buildEpisodePrepDeck(episodeAnalysis, state.english || [], knownWords, 8)
    : [];
  dailyIndex = 0;
  dailyCorrect = 0;
  dailyStepDone = false;
  dailySelectedOption = -1;
  prepSavedCount = 0;
  prepSavedKeys = new Set();
  renderEpisodePrepView();
}

function advancePrepStep() {
  dailyIndex++;
  dailyStepDone = false;
  dailySelectedOption = -1;
  renderEpisodePrepView();
}

function answerPrepQuiz(optionIndex) {
  if (dailyStepDone || dailyIndex >= prepDeck.length) return;
  const q = prepDeck[dailyIndex];
  if (!q || optionIndex < 0 || optionIndex >= q.options.length) return;
  dailyStepDone = true;
  dailySelectedOption = optionIndex;
  const ok = optionIndex === q.correctIndex;
  if (ok) dailyCorrect++;
  else savePrepItemToVocabulary(q.entry);
  recordDailyReviewProgress(1);
  renderEpisodePrepView();
}

function renderEpisodePrepView() {
  const container = $('daily-workout-view');
  if (!container) return;

  const backBar = el('div', 'practice-scope-bar');
  const backBtn = el('button', 'text-link', '← Bölüm özetine dön');
  backBtn.type = 'button';
  backBtn.addEventListener('click', openInsightsDrawer);
  backBar.append(backBtn, el('span', '', 'Bölüm Ön-Hazırlığı · 4 Şıklı Test'));

  if (!prepDeck.length) {
    const empty = el('div', 'practice-empty');
    empty.append(character('empty'), el('p', 'vocabulary-empty', 'Bu bölümde ön-hazırlık için yeni ileri kelime veya deyim bulunamadı.'));
    container.replaceChildren(backBar, empty);
    return;
  }

  if (dailyIndex >= prepDeck.length) {
    const done = el('div', 'flashcard');
    const savedNote = prepSavedCount > 0
      ? ` · Bilemediğin ${prepSavedCount} ifade otomatik listene eklendi.`
      : ' · Harika, tüm kritik ifadeleri tanıdın!';
    done.append(
      character('happy'),
      el('h3', 'flashcard-term', 'Ön-hazırlık tamamlandı! ⚡'),
      el('p', 'flashcard-context', `${prepDeck.length} soruda ${dailyCorrect} doğru${savedNote}`)
    );
    const controls = el('div', 'vocab-entry-controls');
    const startBtn = el('button', 'primary-button', 'Bölüme başla →');
    startBtn.type = 'button';
    startBtn.addEventListener('click', () => {
      closeDrawers();
      selectLine(0, true);
    });
    const retryBtn = el('button', '', 'Tekrar çöz');
    retryBtn.type = 'button';
    retryBtn.addEventListener('click', buildEpisodePrepView);
    controls.append(startBtn, retryBtn);
    done.append(controls);
    container.replaceChildren(backBar, done);
    return;
  }

  const q = prepDeck[dailyIndex];
  const progress = el('div', 'practice-progress');
  progress.append(
    el('span', '', `Soru ${dailyIndex + 1} / ${prepDeck.length}`),
    el('span', '', prepSavedCount ? `${prepSavedCount} yeni kayıt eklendi` : 'İzleme öncesi hızlı tarama')
  );

  const card = el('div', 'quiz-card');
  const titleRow = el('div', 'insight-title-row');
  titleRow.append(el('p', 'flashcard-term', q.entry.term));
  if (q.entry.level) titleRow.append(el('span', `badge cefr-pill is-${q.entry.level.toLowerCase()}`, q.entry.level));
  card.append(titleRow);

  const audioRow = el('div', 'vocab-entry-controls');
  const listenBtn = el('button', '', '▶ Kelime');
  listenBtn.type = 'button';
  listenBtn.addEventListener('click', () => speakText(q.entry.term, listenBtn));
  const sentenceBtn = el('button', '', '▶ Cümle');
  sentenceBtn.type = 'button';
  sentenceBtn.addEventListener('click', () => speakText(q.entry.sentence, sentenceBtn));
  audioRow.append(listenBtn, sentenceBtn);
  card.append(audioRow, buildHighlightedSentence('p', 'flashcard-context', q.entry.sentence, q.entry.term));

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
    btn.addEventListener('click', () => answerPrepQuiz(optIdx));
    optionsGrid.append(btn);
  });
  card.append(optionsGrid);

  if (dailyStepDone) {
    const ok = dailySelectedOption === q.correctIndex;
    const key = prepEntryKey(q.entry);
    const alreadySaved = prepSavedKeys.has(key) || vocabulary.some(v => v.term.toLowerCase() === q.entry.term.toLowerCase() && v.sentence === (q.entry.sentence || ''));
    const fbText = ok
      ? '✓ Doğru!'
      : `Doğru anlam: ${q.options[q.correctIndex]}${alreadySaved ? ' · Bilmediğin için listene eklendi' : ''}`;
    const fb = el('p', `cloze-feedback ${ok ? 'is-ok' : 'is-miss'}`, fbText);
    const actions = el('div', 'vocab-entry-controls');
    const nextBtn = el('button', 'primary-button', dailyIndex + 1 < prepDeck.length ? 'Sonraki soru →' : 'Sonucu gör →');
    nextBtn.type = 'button';
    nextBtn.addEventListener('click', advancePrepStep);
    actions.append(nextBtn);
    if (ok && !alreadySaved) {
      const saveBtn = el('button', '', '+ Listeye ekle');
      saveBtn.type = 'button';
      saveBtn.addEventListener('click', () => {
        savePrepItemToVocabulary(q.entry);
        saveBtn.textContent = '✓ Kayıtlı';
        saveBtn.disabled = true;
      });
      actions.append(saveBtn);
    }
    card.append(fb, actions);
  }
  container.replaceChildren(backBar, progress, card);
}
