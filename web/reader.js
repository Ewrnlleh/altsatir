function isBookmarked(cue) { return cue.sourceIndices?.some(index => state.bookmarks.has(index)); }

function hasPattern(cue) {
  if (cue.idioms?.length || cue.grammar?.length || cue.connected?.length) return true;
  for (const match of cue.text.matchAll(wordPattern)) {
    if (spokenForms[normalizeWord(match[0])]?.slang) return true;
  }
  return false;
}

function visibleIndices() {
  const rawQuery = $('subtitle-search').value.trim();
  const enQuery = rawQuery.toLocaleLowerCase('en');
  const trQuery = rawQuery.toLocaleLowerCase('tr');
  return state.english.map((cue, index) => ({ cue, index }))
    .filter(({ cue, index }) => {
      if (state.onlyBookmarks && !isBookmarked(cue)) return false;
      if (state.onlyIdioms && !hasPattern(cue)) return false;
      if (!rawQuery) return true;
      if (cue.text.toLocaleLowerCase('en').includes(enQuery)) return true;
      const trMatch = state.turkishMatches?.[index];
      return Boolean(trMatch && trMatch.toLocaleLowerCase('tr').includes(trQuery));
    })
    .map(({ index }) => index);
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
  const noPrev = !visible.some(index => index < state.current);
  $('prev-button').disabled = noPrev;
  $('dock-prev').disabled = noPrev;
  $('next-button').disabled = !visible.some(index => index > state.current);
  const atEnd = visible.length > 0 && state.current === state.english.length - 1 && visible.includes(state.current);
  $('next-button').classList.toggle('hidden', atEnd);
  $('finish-practice').classList.toggle('hidden', !atEnd);
  $('scene-complete').classList.toggle('hidden', !atEnd);
  if ($('study-coach')) {
    if (atEnd) $('study-coach').classList.add('hidden');
    else if (typeof syncOnboardingUi === 'function') syncOnboardingUi();
  } else {
    $('study-hint').classList.toggle('hidden', state.visited.size > 1 || atEnd);
  }
}

function moveLine(direction) {
  const visible = visibleIndices();
  const index = direction > 0 ? visible.find(i => i > state.current) : visible.filter(i => i < state.current).at(-1);
  if (index !== undefined) {
    selectLine(index, true, true);
    if (direction > 0 && typeof markOnboardingStep === 'function') markOnboardingStep('next');
  }
}

function syncStudyOptions() {
  $('combine-sentences').checked = state.combined;
  $('clean-sdh').checked = state.cleanSdh;
  $('all-lines').setAttribute('aria-pressed', String(!state.onlyBookmarks && !state.onlyIdioms));
  $('marked-lines').setAttribute('aria-pressed', String(state.onlyBookmarks));
  $('idiom-lines').setAttribute('aria-pressed', String(state.onlyIdioms));
  $('marked-count').textContent = state.english ? state.english.filter(isBookmarked).length : 0;
  $('idiom-count').textContent = state.english ? state.english.filter(hasPattern).length : 0;
  $('recall-toggle').setAttribute('aria-pressed', String(state.recallMode));
  $('quick-recall').setAttribute('aria-pressed', String(state.recallMode));
  $('media-recall-toggle')?.setAttribute('aria-pressed', String(state.recallMode));
  $('autospeak-toggle').setAttribute('aria-pressed', String(state.autoSpeak));
  $('quick-autospeak').setAttribute('aria-pressed', String(state.autoSpeak));
  $('quick-media').setAttribute('aria-pressed', String(hasActiveMedia() && !state.mediaCollapsed));
  const activeTools = [state.recallMode && 'Kendini dene', state.autoSpeak && 'Oto-oku'].filter(Boolean);
  $('extra-controls-summary').textContent = activeTools.length ? `Dakikaya git ve kelime gezintisi · ${activeTools.join(', ')} açık` : 'Dakikaya git ve kelime gezintisi';
}

function setFilter(mode) {
  state.onlyBookmarks = mode === 'bookmarks';
  state.onlyIdioms = mode === 'idioms';
  syncStudyOptions();
  renderTranscript();
  const visible = visibleIndices();
  if (visible.length && !visible.includes(state.current)) selectLine(visible[0], false);
  updateProgress();
}

function toggleBookmark(index) {
  const cue = state.english[index];
  if (!cue) return;
  const marked = isBookmarked(cue);
  for (const source of cue.sourceIndices || [index]) {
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

function changeSdhCleaning(enabled) {
  const previous = state.cleanSdh;
  state.cleanSdh = Boolean(enabled);
  readingSettings.cleanSdh = state.cleanSdh;
  saveReadingSettings();
  if (!state.english) return;
  const currentSource = state.english[state.current]?.sourceIndices?.[0] ?? 0;
  const visitedSources = new Set([...state.visited].flatMap(i => state.english[i]?.sourceIndices || []));
  if (state.rawCues.length > 400 && typeof requestAnimationFrame === 'function') {
    const raw = state.rawCues;
    const version = sessionVersion;
    const loading = loadVersion;
    const cancelled = () => raw !== state.rawCues || version !== sessionVersion || loading !== loadVersion;
    $('clean-sdh').disabled = true;
    $('settings-status').textContent = 'Altyazı efektleri güncelleniyor…';
    return prepareEnglishCues(raw, state.combined, cancelled).then(prepared => {
      if (prepared && !cancelled()) finishGrouping(state.combined, currentSource, visitedSources, prepared);
    }).catch(() => {
      if (!cancelled()) {
        state.cleanSdh = previous;
        readingSettings.cleanSdh = previous;
        $('clean-sdh').checked = previous;
        $('settings-status').textContent = 'Altyazı efektleri güncellenemedi. Yeniden deneyebilirsin.';
      }
    }).finally(() => {
      $('clean-sdh').disabled = false;
    });
  }
  finishGrouping(state.combined, currentSource, visitedSources, null);
}

function changeGrouping(enabled) {
  if (!state.english) return;
  const currentSource = state.english[state.current].sourceIndices[0];
  const visitedSources = new Set([...state.visited].flatMap(i => state.english[i]?.sourceIndices || []));
  if (state.rawCues.length > 400 && typeof requestAnimationFrame === 'function') {
    const raw = state.rawCues;
    const version = sessionVersion;
    const loading = loadVersion;
    const cancelled = () => raw !== state.rawCues || version !== sessionVersion || loading !== loadVersion;
    $('combine-sentences').disabled = true;
    $('settings-status').textContent = 'Cümleler hazırlanıyor…';
    return prepareEnglishCues(raw, enabled, cancelled).then(prepared => {
      if (prepared && !cancelled()) finishGrouping(enabled, currentSource, visitedSources, prepared);
    }).catch(() => {
      if (!cancelled()) {
        $('combine-sentences').checked = state.combined;
        $('settings-status').textContent = 'Cümleler hazırlanamadı. Yeniden deneyebilirsin.';
      }
    }).finally(() => {
      $('combine-sentences').disabled = false;
    });
  }
  finishGrouping(enabled, currentSource, visitedSources, null);
}

function finishGrouping(enabled, currentSource, visitedSources, prepared) {
  if (prepared) applyPreparedCues(prepared);
  else rebuildEnglishCues(enabled);
  $('settings-status').textContent = '';
  let nextIndex = state.english.findIndex(cue => cue.sourceIndices.includes(currentSource));
  if (nextIndex < 0) {
    nextIndex = state.english.findIndex(cue => (cue.sourceIndices?.[0] ?? 0) >= currentSource);
    if (nextIndex < 0) nextIndex = Math.max(0, state.english.length - 1);
  }
  state.current = Math.max(0, nextIndex);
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
  $('clear-search').classList.toggle('hidden', !query);
  const matchCount = visibleIndices().length;
  const filterLabel = query
    ? ' sonuç'
    : state.onlyBookmarks
      ? ' işaretli cümle'
      : state.onlyIdioms
        ? ' kalıp içeren cümle'
        : ' cümle';
  $('browse-status').textContent = `${matchCount}${filterLabel}${state.combined ? ' · Bölünmüş cümleler birleştiriliyor' : ''}`;
}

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
  const result = preserveSentencePosition(state.current, () => updateInlineTranslation(index));
  if (index === state.current) renderMediaCaption();
  return result;
}

function updateInlineTranslation(index) {
  if (!state.english?.[index]) return;
  const row = $('transcript').querySelector(`[data-index="${index}"]`);
  if (!row) return;
  const expanded = state.expandedIndex === index;
  const text = state.english[index].text;
  const wrap = row.querySelector('.inline-translation-wrap');
  const answer = row.querySelector('.inline-translation');
  const revealBtn = row.querySelector('.reveal-translation');
  const fallback = row.querySelector('.inline-fallback');
  const patternsBox = row.querySelector('.row-patterns');

  if (wrap) {
    wrap.classList.toggle('hidden', !expanded);
    const masked = expanded && state.recallMode && !state.revealedIndices.has(index);
    wrap.classList.toggle('is-masked', masked);
    if (revealBtn) revealBtn.classList.toggle('hidden', !masked);
  } else {
    answer.classList.toggle('hidden', !expanded);
  }
  fallback.classList.add('hidden');
  if (patternsBox) patternsBox.classList.toggle('hidden', !expanded || !patternsBox.childNodes?.length);

  if (!expanded) return;

  const trSubtitle = state.turkishMatches?.[index];
  if (trSubtitle) {
    const pill = el('span', 'tr-source-pill', 'TR Altyazı');
    answer.replaceChildren(pill, document.createTextNode(trSubtitle));
    return;
  }

  const result = state.translations.get(text);
  if (result) {
    if (result.source === 'device') {
      const pill = el('span', 'tr-source-pill', 'Cihaz içi');
      answer.replaceChildren(pill, document.createTextNode(result.text));
    } else {
      answer.textContent = result.text;
    }
  } else if (state.errors.has(text)) {
    const errMsg = state.errors.get(text)?.message || '';
    answer.textContent = navigatorIsOffline()
      ? 'İnternet bağlantısı yok. Bağlandıktan sonra tekrar deneyebilirsin.'
      : (/kota doldu/i.test(errMsg) ? errMsg : 'Çeviri hizmetinden yanıt alınamadı. Tekrar deneyebilirsin.');
    answer.append(createTranslationRetry(text, () => renderInlineTranslation(index)));
    appendOfflineGlossaryHint(answer, state.english[index]);
    fallback.href = `https://translate.google.com/?sl=en&tl=tr&text=${encodeURIComponent(text)}&op=translate`;
    fallback.classList.remove('hidden');
  } else {
    answer.textContent = 'Çevriliyor…';
  }
}

function appendOfflineGlossaryHint(container, cue) {
  if (!container || !cue?.text || typeof StudyTools?.offlineSentenceGlossary !== 'function') return;
  const items = StudyTools.offlineSentenceGlossary(cue.text, cue.idioms || []);
  if (!items.length) return;
  const hint = el('span', 'offline-glossary-hint');
  hint.append(el('strong', '', 'Çevrimdışı sözlük: '));
  hint.append(document.createTextNode(items.map(it => `${it.term} (${it.meaning})`).join(' · ')));
  container.append(hint);
}

function navigatorIsOffline() { return typeof navigator !== 'undefined' && navigator.onLine === false; }

function createTranslationRetry(text, refresh) {
  const button = el('button', 'translation-retry', 'Tekrar dene');
  button.type = 'button';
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

function selectLine(index, scroll = true, fromUserNav = false) {
  if (scroll) return updateSelectedLine(index, true, fromUserNav);
  return preserveSentencePosition(index, () => updateSelectedLine(index, false, fromUserNav));
}

function updateSelectedLine(index, scroll = true, fromUserNav = false) {
  if (!state.english || index < 0 || index >= state.english.length) return;
  stopSpeech();
  const previous = state.current;
  if (previous !== index) {
    clearTimeout(wordTranslationTimer);
    state.selectedWord = null;
    state.phraseMode = false;
    if (state.shadowRecording || state.shadowAudioUrl) clearShadowRecording(state.shadowBarOpen);
    renderWordSelection();
  }
  const previousExpanded = state.expandedIndex;
  state.current = index;
  state.expandedIndex = index;
  state.visited.add(index);

  let row = $('transcript').querySelector(`[data-index="${index}"]`);
  if (!row) {
    pendingTranscriptScroll = scroll ? index : null;
    if (!visibleIndices().includes(index)) {
      $('subtitle-search').value = '';
      if (state.onlyBookmarks && !isBookmarked(state.english[index])) state.onlyBookmarks = false;
      if (state.onlyIdioms && !hasPattern(state.english[index])) state.onlyIdioms = false;
    }
    syncStudyOptions();
    renderTranscript();
    row = $('transcript').querySelector(`[data-index="${index}"]`);
  } else {
    $('transcript').querySelector(`[data-index="${previous}"] .transcript-row`)?.classList.remove('active');
    $('transcript').querySelector(`[data-index="${previous}"]`)?.classList.remove('is-current');
    if (previousExpanded !== null && previousExpanded !== index) renderInlineTranslation(previousExpanded);
    row.querySelector('.transcript-row').classList.add('active');
    row.classList.add('is-current', 'is-visited');
    row.querySelector('.transcript-mark').textContent = '✓';
    renderInlineTranslation(index);
    updateBrowseStatus();
  }

  updateProgress();
  const version = sessionVersion;
  const text = state.english[index].text;
  if (!state.turkishMatches?.[index]) {
    const refresh = () => { if (version === sessionVersion && state.english?.[index]?.text === text) renderInlineTranslation(index); };
    ensureTranslation(text).then(refresh).catch(refresh);
  }
  scheduleSave();
  schedulePrefetch();

  if (scroll && row?.getBoundingClientRect) {
    const list = $('transcript');
    const sentence = row.querySelector('.transcript-row');
    const sentenceRect = sentence.getBoundingClientRect();
    list.scrollTop += sentenceRect.top - list.getBoundingClientRect().top - list.clientTop - (list.clientHeight - sentenceRect.height) / 2;
  }

  if (hasActiveMedia() && !mediaAutoAdvancing) {
    seekMediaToCue(index);
  }
  renderMediaCaption();
  if (fromUserNav && state.autoSpeak) speak();
}

function getLineWords(text) {
  return [...text.matchAll(wordPattern)];
}

function renderWordSelection() {
  return preserveSentencePosition(state.current, updateWordSelection);
}

function updateWordSelection() {
  $('phrase-hint').classList.toggle('hidden', !state.phraseMode);
  $('current-phrase').setAttribute('aria-pressed', String(state.phraseMode));
  $('current-phrase').textContent = state.phraseMode ? 'Seçimi bitir' : 'İfade seç';
  $('transcript').querySelectorAll('.subtitle-word[aria-pressed="true"]').forEach(button => button.setAttribute('aria-pressed', 'false'));
  $('media-caption-en')?.querySelectorAll?.('.subtitle-word[aria-pressed="true"]').forEach(button => button.setAttribute('aria-pressed', 'false'));
  $('transcript').querySelectorAll('.phrase-select.is-active').forEach(button => {
    button.classList.remove('is-active');
    button.textContent = 'İfade seç';
  });
  if (state.phraseMode) {
    const phraseButton = $('transcript').querySelector(`[data-index="${state.current}"] .phrase-select`);
    if (phraseButton) {
      phraseButton.classList.add('is-active');
      phraseButton.textContent = 'Seçimi bitir';
    }
  }

  const popover = $('word-popover');
  const selected = state.selectedWord;
  if (!selected || !state.english?.[selected.index]) {
    state.pausedForWord = false;
    $('popover-resume-media')?.classList.add('hidden');
    popover.classList.add('hidden');
    return;
  }

  const row = $('transcript').querySelector(`[data-index="${selected.index}"]`);
  if (row) {
    row.querySelectorAll('.subtitle-word').forEach(button => {
      const offset = Number(button.dataset.offset);
      if (offset >= selected.startOffset && offset <= selected.endOffset) button.setAttribute('aria-pressed', 'true');
    });
  }
  if (selected.index === state.current) {
    $('media-caption-en')?.querySelectorAll?.('.subtitle-word').forEach(button => {
      const offset = Number(button.dataset.offset);
      if (offset >= selected.startOffset && offset <= selected.endOffset) button.setAttribute('aria-pressed', 'true');
    });
  }

  const cueText = state.english[selected.index].text;
  const normalizedSelected = normalizeWord(selected.text);
  const spoken = !selected.idiom && spokenForms[normalizedSelected];
  const contextual = !selected.idiom && !spoken && StudyTools.contextMeaning(selected.text, cueText);
  const dictEntry = !selected.idiom && !spoken && !contextual && StudyTools.dictionaryLookup(selected.text);
  const result = state.translations.get(selected.text);

  $('popover-term').textContent = selected.text;
  const badge = $('popover-badge');
  const expandedEl = $('popover-expanded');
  badge.className = 'popover-badge hidden';
  expandedEl.classList.add('hidden');

  let meaning = '';
  if (selected.idiom) {
    const labels = { idiom: 'Deyim adayı', phrasal: 'Fiil kalıbı', expression: 'Konuşma kalıbı', grammar: 'Dilbilgisi yapısı', connected: 'Hızlı konuşma' };
    badge.textContent = labels[selected.idiom.category] || 'Kalıp';
    if (selected.idiom.category === 'grammar') {
      badge.classList.add('is-grammar');
      if (selected.idiom.title) {
        expandedEl.textContent = `Kalıp: ${selected.idiom.title}`;
        expandedEl.classList.remove('hidden');
      }
    } else if (selected.idiom.category === 'connected') {
      badge.classList.add('is-connected');
      if (selected.idiom.title) {
        expandedEl.textContent = `Ses birleşmesi: ${selected.idiom.title}`;
        expandedEl.classList.remove('hidden');
      }
    }
    badge.classList.remove('hidden');
    meaning = selected.idiom.meaning;
  } else if (spoken) {
    badge.textContent = spoken.slang ? 'Konuşma dili' : 'Kısaltma';
    badge.classList.add('is-slang');
    badge.classList.remove('hidden');
    expandedEl.textContent = `Açılımı: ${spoken.expanded} · ${spoken.note}`;
    expandedEl.classList.remove('hidden');
    meaning = spoken.meaning;
  } else if (contextual) {
    badge.textContent = 'Bağlam anlamı';
    badge.classList.add('is-context');
    badge.classList.remove('hidden');
    meaning = contextual;
  } else if (dictEntry) {
    badge.textContent = `Sözlük · ${dictEntry.level}`;
    badge.classList.add('is-dict');
    badge.classList.remove('hidden');
    if (dictEntry.lemma !== normalizedSelected) {
      expandedEl.textContent = `Kök: ${dictEntry.lemma}`;
      expandedEl.classList.remove('hidden');
    }
    meaning = dictEntry.meaning;
  } else if (result) {
    meaning = result.text;
  }

  const meaningEl = $('popover-meaning');
  const retryEl = $('popover-retry');
  retryEl.replaceChildren();

  if (meaning) {
    meaningEl.textContent = meaning;
  } else if (state.errors.has(selected.text)) {
    meaningEl.textContent = navigatorIsOffline() ? 'İnternet bağlantısı yok.' : 'Çeviri alınamadı.';
    retryEl.append(createTranslationRetry(selected.text, () => { if (state.selectedWord === selected) renderWordSelection(); }));
  } else {
    meaningEl.textContent = 'Çevriliyor…';
  }

  const saveBtn = $('popover-save');
  const exists = vocabulary.some(entry => entry.term.toLowerCase() === selected.text.toLowerCase() && entry.sentence === cueText);
  saveBtn.textContent = exists ? '✓ Kaydedildi' : '+ Kaydet';
  saveBtn.disabled = exists || !meaning;
  saveBtn.dataset.meaning = meaning || '';
  saveBtn.dataset.category = selected.idiom?.category || (spoken ? 'slang' : '');

  const words = getLineWords(cueText);
  const firstIdx = words.findIndex(w => w.index === selected.startOffset);
  const lastIdx = words.findIndex(w => w.index === selected.endOffset);
  $('popover-expand-left').disabled = firstIdx <= 0;
  $('popover-expand-right').disabled = lastIdx < 0 || lastIdx >= words.length - 1;
  $('popover-resume-media')?.classList.toggle('hidden', !(state.pausedForWord && hasActiveMedia()));

  popover.classList.remove('hidden');
  positionWordMeaning();
}

function pauseMediaForWordLookup() {
  if (!hasActiveMedia()) return;
  if (isYouTubeMediaActive()) {
    if (state.ytPlaying) {
      state.ytPlaying = false;
      stopYouTubeTickTimer();
      sendYouTubeCommand('pauseVideo', []);
      state.pausedForWord = true;
      syncMediaStage();
    }
    return;
  }
  const media = $('study-media');
  if (media && media.paused === false) {
    media.pause?.();
    state.pausedForWord = true;
    syncMediaStage();
  }
}

function resumeMediaAfterWordLookup() {
  const shouldResume = state.pausedForWord && hasActiveMedia();
  state.pausedForWord = false;
  state.selectedWord = null;
  state.phraseMode = false;
  renderWordSelection();
  if (!shouldResume) return;
  if (isYouTubeMediaActive()) {
    state.ytPlaying = true;
    ytLastSyncAt = Date.now();
    sendYouTubeCommand('playVideo', []);
    startYouTubeTickTimer();
    syncMediaStage();
    return;
  }
  const media = $('study-media');
  const p = media?.play?.();
  if (p?.catch) p.catch(() => {});
  syncMediaStage();
}

function positionWordMeaning() {
  const selected = state.selectedWord;
  const popover = $('word-popover');
  if (!selected || popover.classList.contains('hidden')) return;

  const useMediaAnchor = Boolean(selected.fromMediaOverlay || isStageFullscreen() || state.mediaPseudoFullscreen);
  popover.classList.toggle('is-media-overlay', useMediaAnchor);
  let word = null;
  let clipBounds = null;
  if (useMediaAnchor && selected.index === state.current) {
    word = $('media-caption-en')?.querySelector?.(`[data-offset="${selected.offset}"]`) || null;
  }
  if (!word) {
    const list = $('transcript');
    const row = list.querySelector(`[data-index="${selected.index}"]`);
    word = row?.querySelector(`[data-offset="${selected.offset}"]`) || null;
    clipBounds = list.getBoundingClientRect ? list.getBoundingClientRect() : null;
  }
  if (!word?.getBoundingClientRect || !popover.getBoundingClientRect) return;

  const anchor = word.getBoundingClientRect();
  if (clipBounds && (anchor.bottom < clipBounds.top || anchor.top > clipBounds.bottom)) {
    popover.style.visibility = 'hidden';
    return;
  }
  popover.style.visibility = 'visible';

  const vw = document.documentElement?.clientWidth || window.innerWidth || 1024;
  const vh = document.documentElement?.clientHeight || window.innerHeight || 768;
  const box = popover.getBoundingClientRect();
  const width = box.width || 320;
  const height = box.height || 180;
  const bottomPad = useMediaAnchor ? 12 : (vw <= 760 ? 86 : 10);
  const left = width >= vw - 24 ? 10 : Math.max(10, Math.min(anchor.left, vw - width - 10));
  const preferredTop = useMediaAnchor
    ? (anchor.top - height - 8 >= 10 ? anchor.top - height - 8 : anchor.bottom + 8)
    : (anchor.bottom + 8 + height <= vh - bottomPad ? anchor.bottom + 8 : anchor.top - height - 8);
  const top = Math.max(10, Math.min(preferredTop, vh - height - bottomPad));
  popover.style.left = `${left}px`;
  popover.style.top = `${top}px`;
}

function selectIdiom(index, offset, idiom, fromMediaOverlay = false) {
  selectLine(index, false);
  pauseMediaForWordLookup();
  clearTimeout(wordTranslationTimer);
  state.selectedWord = {
    index,
    offset,
    anchorOffset: idiom.startOffset,
    startOffset: idiom.startOffset,
    endOffset: idiom.endOffset,
    text: state.english[index].text.slice(idiom.startOffset, idiom.end),
    idiom,
    ...(fromMediaOverlay ? { fromMediaOverlay: true } : {})
  };
  if (typeof markOnboardingStep === 'function') markOnboardingStep('tap');
  renderWordSelection();
}

function findExactIdiom(index, startOffset, endOffset) {
  return (state.english?.[index]?.idioms || []).find(item => item.startOffset === startOffset && item.endOffset === endOffset)
    || (state.english?.[index]?.grammar || []).find(item => item.startOffset === startOffset && item.endOffset === endOffset)
    || (state.english?.[index]?.connected || []).find(item => item.startOffset === startOffset && item.endOffset === endOffset)
    || null;
}

function selectWord(index, offset, text, translationDelay = 0, extend = false, fromMediaOverlay = false) {
  selectLine(index, false);
  pauseMediaForWordLookup();
  clearTimeout(wordTranslationTimer);
  const anchorOffset = extend && state.selectedWord?.index === index ? state.selectedWord.anchorOffset : offset;
  const startOffset = Math.min(anchorOffset, offset);
  const endOffset = Math.max(anchorOffset, offset);
  const cueText = state.english[index].text;
  const words = getLineWords(cueText);
  const lastWord = words.find(word => word.index === endOffset);
  const selectedText = cueText.slice(startOffset, endOffset + (lastWord?.[0].length || text.length)).replace(/’/g, "'");
  const matchedIdiom = findExactIdiom(index, startOffset, endOffset);
  const overlayFlag = fromMediaOverlay || Boolean(extend && state.selectedWord?.fromMediaOverlay);
  const selected = {
    index, offset, anchorOffset, startOffset, endOffset, text: selectedText,
    ...(matchedIdiom ? { idiom: matchedIdiom } : {}),
    ...(overlayFlag ? { fromMediaOverlay: true } : {})
  };
  state.selectedWord = selected;
  if (typeof markOnboardingStep === 'function') markOnboardingStep('tap');

  const normalized = normalizeWord(selectedText);
  const hasOffline = Boolean(matchedIdiom || spokenForms[normalized] || StudyTools.contextMeaning(selectedText, cueText) || StudyTools.dictionaryLookup(selectedText));
  const refresh = () => { if (state.selectedWord === selected) renderWordSelection(); };
  const translate = () => {
    if (state.selectedWord === selected && !hasOffline) ensureTranslation(selected.text).then(refresh).catch(refresh);
  };
  if (translationDelay) wordTranslationTimer = setTimeout(translate, translationDelay);
  else translate();
  renderWordSelection();
}

function extendWordSelection(direction) {
  const selected = state.selectedWord;
  if (!selected || !state.english?.[selected.index]) return;
  const cueText = state.english[selected.index].text;
  const words = getLineWords(cueText);
  const firstIdx = words.findIndex(w => w.index === selected.startOffset);
  const lastIdx = words.findIndex(w => w.index === selected.endOffset);
  if (firstIdx < 0 || lastIdx < 0) return;

  const newFirst = direction < 0 ? Math.max(0, firstIdx - 1) : firstIdx;
  const newLast = direction > 0 ? Math.min(words.length - 1, lastIdx + 1) : lastIdx;
  if (newFirst === firstIdx && newLast === lastIdx) return;

  const startOffset = words[newFirst].index;
  const endWord = words[newLast];
  const endOffset = endWord.index;
  const nextText = cueText.slice(startOffset, endOffset + endWord[0].length).replace(/’/g, "'");
  const matchedIdiom = findExactIdiom(selected.index, startOffset, endOffset);
  const nextSelected = {
    index: selected.index,
    offset: direction < 0 ? startOffset : endOffset,
    anchorOffset: startOffset,
    startOffset,
    endOffset,
    text: nextText,
    ...(matchedIdiom ? { idiom: matchedIdiom } : {}),
    ...(selected.fromMediaOverlay ? { fromMediaOverlay: true } : {})
  };
  state.selectedWord = nextSelected;
  const hasOffline = Boolean(matchedIdiom || spokenForms[normalizeWord(nextText)] || StudyTools.contextMeaning(nextText, cueText) || StudyTools.dictionaryLookup(nextText));
  const refresh = () => { if (state.selectedWord === nextSelected) renderWordSelection(); };
  if (!hasOffline) ensureTranslation(nextText).then(refresh).catch(refresh);
  renderWordSelection();
}

function appendSelectableWords(line, text, index, fromMediaOverlay = false) {
  let end = 0;
  const idioms = state.english[index].idioms || [];
  for (const match of text.matchAll(wordPattern)) {
    line.append(document.createTextNode(text.slice(end, match.index)));
    const word = document.createElement('button');
    word.type = 'button';
    word.className = 'subtitle-word';
    const idiom = idioms.find(item => match.index >= item.startOffset && match.index <= item.endOffset);
    const spoken = spokenForms[normalizeWord(match[0])];
    if (idiom) word.classList.add('idiom-candidate');
    else if (spoken?.slang) word.classList.add('spoken-slang');

    word.dataset.offset = match.index;
    word.textContent = match[0];
    word.setAttribute('aria-pressed', 'false');
    word.setAttribute('aria-label', idiom
      ? `${text.slice(idiom.startOffset, idiom.end)} deyim adayının Türkçe anlamı`
      : `${match[0]} kelimesinin Türkçe anlamı`);
    word.addEventListener('click', event => {
      event.stopPropagation();
      if (fromMediaOverlay) {
        if (isYouTubeMediaActive()) {
          if (state.ytPlaying) sendYouTubeCommand('pauseVideo');
        } else {
          const media = $('study-media');
          if (media && media.paused === false) media.pause?.();
        }
      }
      if (state.phraseMode && state.selectedWord?.index === index) {
        state.phraseMode = false;
        selectWord(index, match.index, match[0], 0, true, fromMediaOverlay);
      } else if (idiom && !event.shiftKey && !state.phraseMode) {
        selectIdiom(index, match.index, idiom, fromMediaOverlay);
      } else {
        selectWord(index, match.index, match[0], 0, event.shiftKey, fromMediaOverlay);
      }
    });
    line.append(word);
    end = match.index + match[0].length;
  }
  line.append(document.createTextNode(text.slice(end)));
}

function buildRowPatterns(cue, index) {
  const box = el('div', 'row-patterns hidden');
  const seen = new Set();
  for (const idiom of cue.idioms || []) {
    const label = cue.text.slice(idiom.startOffset, idiom.end);
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const chip = el('button', 'pattern-chip');
    chip.type = 'button';
    chip.append(el('strong', '', label), document.createTextNode(` — ${idiom.meaning}`));
    chip.addEventListener('click', event => {
      event.stopPropagation();
      selectIdiom(index, idiom.startOffset, idiom);
    });
    box.append(chip);
  }
  for (const g of cue.grammar || []) {
    const label = cue.text.slice(g.startOffset, g.end);
    const key = `g:${g.title.toLowerCase()}:${label.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const chip = el('button', 'pattern-chip is-grammar');
    chip.type = 'button';
    chip.append(el('strong', '', label), document.createTextNode(` · ${g.title} — ${g.meaning}`));
    chip.addEventListener('click', event => {
      event.stopPropagation();
      selectIdiom(index, g.startOffset, g);
    });
    box.append(chip);
  }
  for (const cs of (cue.connected || []).slice(0, 2)) {
    const label = cue.text.slice(cs.startOffset, cs.end);
    const key = `c:${label.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const chip = el('button', 'pattern-chip is-connected');
    chip.type = 'button';
    chip.append(el('strong', '', `🎧 ${label}`), document.createTextNode(` · ${cs.title}`));
    chip.addEventListener('click', event => {
      event.stopPropagation();
      selectIdiom(index, cs.startOffset, cs);
    });
    box.append(chip);
  }
  for (const match of cue.text.matchAll(wordPattern)) {
    const token = normalizeWord(match[0]);
    const spoken = spokenForms[token];
    if (spoken?.slang && !seen.has(token)) {
      seen.add(token);
      const chip = el('button', 'pattern-chip is-slang');
      chip.type = 'button';
      chip.append(el('strong', '', match[0]), document.createTextNode(` (${spoken.expanded}) — ${spoken.meaning}`));
      chip.addEventListener('click', event => {
        event.stopPropagation();
        selectWord(index, match.index, match[0], 0, false);
      });
      box.append(chip);
    }
  }
  return box;
}

let transcriptRenderVersion = 0;
let pendingTranscriptScroll = null;

function renderTranscript() {
  const version = ++transcriptRenderVersion;
  const source = state.english;
  const list = $('transcript');
  const indices = visibleIndices();
  const pageSize = 200;
  const start = Math.floor(Math.max(0, indices.indexOf(state.current)) / pageSize) * pageSize;
  const matches = indices.slice(start, start + pageSize).map(index => ({ cue: state.english[index], index }));
  const fragment = document.createDocumentFragment();

  const pageButton = (text, index) => {
    const button = el('button', 'transcript-page', text);
    button.type = 'button';
    button.addEventListener('click', () => selectLine(index, false));
    fragment.append(button);
  };

  if (start > 0) pageButton('↑ Önceki cümleleri göster', indices[start - 1]);

  const buildRow = ({ cue, index }) => {
    const row = document.createElement('div');
    row.className = 'transcript-entry';
    if (index === state.current) row.classList.add('is-current');
    if (state.visited.has(index)) row.classList.add('is-visited');
    row.dataset.index = index;
    row.setAttribute('role', 'listitem');

    const button = el('div', 'transcript-row');
    if (index === state.current) button.classList.add('active');

    const time = el('button', 'transcript-time', state.syntheticTime ? `#${index + 1}` : fmt(cue.start));
    time.type = 'button';
    time.setAttribute('aria-label', `${state.syntheticTime ? `${index + 1}.` : fmt(cue.start)} cümlesine git`);

    const line = el('span', 'transcript-text');
    appendSelectableWords(line, cue.text, index);

    const mark = el('span', 'transcript-mark', state.visited.has(index) ? '✓' : '↗');
    button.append(time, line, mark);
    button.addEventListener('click', () => selectLine(index, false));

    const actions = el('div', 'inline-actions');
    const listen = el('button', '', '▶ Dinle');
    listen.type = 'button';
    listen.setAttribute('aria-label', `${state.syntheticTime ? `${index + 1}.` : fmt(cue.start)} satırını dinle`);
    listen.addEventListener('click', event => { event.stopPropagation(); speakText(cue.text, listen); });

    const slowListen = el('button', '', '0,7× Yavaş');
    slowListen.type = 'button';
    slowListen.title = 'Yavaş hızda dinle (R)';
    slowListen.addEventListener('click', event => { event.stopPropagation(); speakText(cue.text, slowListen, 0.7); });

    const phrase = el('button', 'phrase-select', 'İfade seç');
    phrase.type = 'button';
    phrase.addEventListener('click', event => {
      event.stopPropagation();
      selectLine(index, false);
      state.phraseMode = !state.phraseMode;
      if (state.phraseMode) {
        clearTimeout(wordTranslationTimer);
        state.selectedWord = null;
      }
      renderWordSelection();
    });

    const bookmark = el('button', 'bookmark-button', isBookmarked(cue) ? '★ İşaretli' : '☆ Sonra bak');
    bookmark.type = 'button';
    bookmark.setAttribute('aria-pressed', String(Boolean(isBookmarked(cue))));
    bookmark.addEventListener('click', event => { event.stopPropagation(); toggleBookmark(index); });

    actions.append(listen, slowListen, bookmark, phrase);

    const translationWrap = el('div', 'inline-translation-wrap hidden');
    const answer = el('p', 'inline-translation');
    answer.setAttribute('role', 'status');
    const revealBtn = el('button', 'reveal-translation hidden', 'Çeviriyi gör (T)');
    revealBtn.type = 'button';
    revealBtn.addEventListener('click', event => {
      event.stopPropagation();
      state.revealedIndices.add(index);
      renderInlineTranslation(index);
    });
    translationWrap.append(answer, revealBtn);

    const fallback = el('a', 'inline-fallback hidden', 'Google Çeviri’de aç ↗');
    fallback.target = '_blank';
    fallback.rel = 'noopener noreferrer';

    const patternsBox = buildRowPatterns(cue, index);

    row.append(button, translationWrap, patternsBox, actions, fallback);
    fragment.append(row);
  };

  const finish = () => {
    if (version !== transcriptRenderVersion || source !== state.english) return;
    if (start + pageSize < indices.length) pageButton('↓ Sonraki cümleleri göster', indices[start + pageSize]);
    if (!matches.length) {
      const hasQuery = Boolean($('subtitle-search').value.trim());
      const emptyText = hasQuery
        ? state.onlyBookmarks
          ? 'İşaretli cümleler arasında bu aramayla eşleşen satır bulunamadı.'
          : state.onlyIdioms
            ? 'Kalıp içeren cümleler arasında bu aramayla eşleşen satır bulunamadı.'
            : 'Bu aramayla eşleşen altyazı bulunamadı.'
        : state.onlyBookmarks
          ? 'İşaretli cümle yok. İstediğin satırda "Sonra bak" düğmesine basabilirsin.'
          : state.onlyIdioms
            ? 'Bu bölümde yerleşik kalıp listesiyle eşleşen satır bulunamadı.'
            : 'Gösterilecek altyazı bulunamadı.';
      fragment.append(el('p', 'transcript-empty', emptyText));
    }
    list.replaceChildren(fragment);
    if (typeof list.querySelectorAll === 'function') {
      for (const previous of list.querySelectorAll('.transcript-entry.is-current')) {
        previous.classList.remove('is-current');
        previous.querySelector('.transcript-row')?.classList.remove('active');
      }
      const current = list.querySelector(`[data-index="${state.current}"]`);
      if (current) {
        current.classList.add('is-current');
        current.querySelector('.transcript-row')?.classList.add('active');
        if (state.visited.has(state.current)) {
          current.classList.add('is-visited');
          const mark = current.querySelector('.transcript-mark');
          if (mark) mark.textContent = '✓';
        }
        if (pendingTranscriptScroll === state.current && current.getBoundingClientRect) {
          const sentence = current.querySelector('.transcript-row');
          const rect = sentence.getBoundingClientRect();
          list.scrollTop += rect.top - list.getBoundingClientRect().top - list.clientTop - (list.clientHeight - rect.height) / 2;
        }
      }
    }
    pendingTranscriptScroll = null;
    if (state.expandedIndex !== null) renderInlineTranslation(state.expandedIndex);
    renderWordSelection();
    updateBrowseStatus();
  };

  if (source.length > 400 && typeof requestAnimationFrame === 'function') {
    list.replaceChildren(el('p', 'transcript-empty', 'Cümleler hazırlanıyor…'));
    let offset = 0;
    const buildChunk = () => {
      if (version !== transcriptRenderVersion || source !== state.english) return;
      const end = Math.min(offset + 15, matches.length);
      while (offset < end) buildRow(matches[offset++]);
      if (offset < matches.length) yieldToBrowser().then(buildChunk);
      else finish();
    };
    buildChunk();
    return;
  }
  for (const match of matches) buildRow(match);
  finish();
}

function parseJumpTime(value) {
  const parts = value.trim().split(':');
  if (parts.length < 2 || parts.length > 3 || !/^\d{1,3}$/.test(parts[0]) || parts.slice(1).some(part => !/^\d{1,2}$/.test(part))) return null;
  const numbers = parts.map(Number);
  if (numbers.at(-1) > 59 || (parts.length === 3 && numbers[1] > 59)) return null;
  return parts.length === 2 ? numbers[0] * 60 + numbers[1] : numbers[0] * 3600 + numbers[1] * 60 + numbers[2];
}

function parseJumpLine(value) {
  const trimmed = value.trim();
  const match = trimmed.match(/^(#)?(\d+)$/);
  if (!match) return null;
  if (!match[1] && !state.syntheticTime) return null;
  const line = Number(match[2]);
  return Number.isInteger(line) && line >= 1 ? line : null;
}

function jumpToLineNumber(lineNumber) {
  const targetIndex = Math.max(0, Math.min(state.english.length - 1, lineNumber - 1));
  $('subtitle-search').value = '';
  if (state.onlyBookmarks && !isBookmarked(state.english[targetIndex])) state.onlyBookmarks = false;
  if (state.onlyIdioms && !hasPattern(state.english[targetIndex])) state.onlyIdioms = false;
  syncStudyOptions();
  renderTranscript();
  selectLine(targetIndex);
  $('browse-status').textContent = `#${targetIndex + 1}. cümleye geçildi.`;
}

function jumpToTime(seconds) {
  const index = state.english.findIndex(cue => cue.end >= seconds);
  const targetIndex = index < 0 ? state.english.length - 1 : index;
  $('subtitle-search').value = '';
  if (state.onlyBookmarks && !isBookmarked(state.english[targetIndex])) state.onlyBookmarks = false;
  if (state.onlyIdioms && !hasPattern(state.english[targetIndex])) state.onlyIdioms = false;
  syncStudyOptions();
  renderTranscript();
  selectLine(targetIndex);
  $('browse-status').textContent = `${fmt(seconds)} için en yakın satır: ${fmt(state.english[state.current].start)}`;
}

function resumeStudyWithPending() {
  if (!state.english?.length) return;
  if (pendingTurkishRaw?.length) {
    state.turkishRaw = pendingTurkishRaw;
    state.turkishFileName = pendingTurkishName;
    state.turkishOffset = 0;
    clearPendingTurkish();
    syncTurkishMatches();
    if (typeof autoAlignTurkishIfNeeded === 'function') autoAlignTurkishIfNeeded();
    updateInsightsBadge();
    updateResumeCard();
    scheduleSave();
  }
  startStudy();
}

function startStudy() {
  if (!state.english?.length) return;
  state.studying = true;
  if (state.mediaUrl) {
    state.mediaBoundSceneId = StudyTools.sceneId(fileName, state.rawCues || state.english);
  }
  state.expandedIndex = null;
  state.selectedWord = null;
  state.phraseMode = false;
  renderedMediaCaptionKey = '';
  $('study').classList.remove('hidden');
  document.body.classList.add('studying');
  $('subtitle-search').value = '';
  $('jump-time').value = '';
  syncMediaStage();
  renderTranscript();
  selectLine(state.current);
  $('study').scrollIntoView?.({ block: 'start' });
}

function isStageFullscreen() {
  const fs = document.fullscreenElement || document.webkitFullscreenElement || null;
  return Boolean(fs && fs === $('media-stage'));
}

function isNativeVideoFullscreen() {
  const fs = document.fullscreenElement || document.webkitFullscreenElement || null;
  const media = $('study-media');
  return Boolean((fs && fs === media) || media?.webkitDisplayingFullscreen);
}

function isYouTubeMediaActive() {
  return !state.mediaUrl && Boolean(state.youtubeVideoId) && !state.syntheticTime;
}

function hasActiveMedia() {
  return (Boolean(state.mediaUrl) || Boolean(state.youtubeVideoId)) && !state.syntheticTime;
}

function sendYouTubeCommand(func, args = []) {
  const iframe = $('youtube-embed');
  const win = iframe?.contentWindow;
  if (!win || typeof win.postMessage !== 'function') return false;
  try {
    win.postMessage(JSON.stringify({
      event: 'command',
      func,
      args,
      id: 'altsatir-yt',
      channel: 'widget'
    }), 'https://www.youtube-nocookie.com');
    return true;
  } catch {
    return false;
  }
}

function sendYouTubeListeningHandshake() {
  const iframe = $('youtube-embed');
  const win = iframe?.contentWindow;
  if (!win || typeof win.postMessage !== 'function') return;
  try {
    win.postMessage(JSON.stringify({
      event: 'listening',
      id: 'altsatir-yt',
      channel: 'widget'
    }), 'https://www.youtube-nocookie.com');
    sendYouTubeCommand('addEventListener', ['onReady']);
    sendYouTubeCommand('addEventListener', ['onStateChange']);
  } catch { /* Ignore cross-origin handshake errors before load */ }
}

function stopYouTubeTickTimer() {
  clearTimeout(ytTickTimer);
  ytTickTimer = null;
}

function getInterpolatedYouTubeTime() {
  const base = Number(state.ytCurrentTime) || 0;
  if (!state.ytPlaying || !ytLastSyncAt) return base;
  const elapsed = Math.max(0, Math.min(2.5, (Date.now() - ytLastSyncAt) / 1000));
  return base + elapsed;
}

function evaluateYouTubeTimeSync(rawTime) {
  if (!isYouTubeMediaActive() || !state.english?.length) return;
  const t = Number(rawTime) || 0;
  const offset = state.mediaOffset || 0;
  const cue = state.english[state.current];
  const cueEnd = cue ? Math.max(0.05, cue.end + offset) : 0;
  if (state.mediaLoop && cue && t >= cueEnd) {
    const target = Math.max(0, cue.start + offset - 0.04);
    state.ytCurrentTime = target;
    ytLastSyncAt = Date.now();
    sendYouTubeCommand('seekTo', [target, true]);
    sendYouTubeCommand('playVideo', []);
    return;
  }
  if (state.mediaAutoPause && cue && t >= cueEnd) {
    if (state.ytPlaying) {
      state.ytPlaying = false;
      stopYouTubeTickTimer();
      sendYouTubeCommand('pauseVideo', []);
      syncMediaStage();
    }
    return;
  }
  if (state.mediaFollow && state.ytPlaying) {
    const subTime = t - offset;
    const idx = state.english.findIndex(c => subTime >= c.start && subTime < c.end);
    if (idx >= 0 && idx !== state.current) {
      mediaAutoAdvancing = true;
      try { selectLine(idx, true, false); }
      finally { mediaAutoAdvancing = false; }
    }
  }
}

function startYouTubeTickTimer() {
  if (ytTickTimer) return;
  const tick = () => {
    ytTickTimer = null;
    if (!state.ytPlaying || !isYouTubeMediaActive()) return;
    evaluateYouTubeTimeSync(getInterpolatedYouTubeTime());
    if (state.ytPlaying && isYouTubeMediaActive()) {
      ytTickTimer = setTimeout(tick, 120);
    }
  };
  ytTickTimer = setTimeout(tick, 120);
}

function ensureYouTubeEmbedLoaded() {
  const iframe = $('youtube-embed');
  const video = $('study-media');
  if (!iframe || !isYouTubeMediaActive()) {
    iframe?.classList.add('hidden');
    video?.classList.remove('hidden');
    return;
  }
  video?.classList.add('hidden');
  iframe.classList.remove('hidden');
  if (navigatorIsOffline()) {
    $('media-status').textContent = 'Çevrimdışısın — YouTube videosu yüklenemez ancak altyazı ve çevrimdışı sözlükle çalışmaya devam edebilirsin.';
    $('media-status').classList.remove('hidden');
    return;
  }
  if (!state.studying || state.mediaCollapsed) return;
  if (loadedYtEmbedId === state.youtubeVideoId) return;
  loadedYtEmbedId = state.youtubeVideoId;
  state.ytReady = false;
  state.ytPlaying = false;
  const originParam = typeof location !== 'undefined' && /^https?:/i.test(location.protocol)
    ? `&origin=${encodeURIComponent(location.origin)}`
    : '';
  iframe.src = `https://www.youtube-nocookie.com/embed/${state.youtubeVideoId}?enablejsapi=1&playsinline=1&rel=0${originParam}`;
  clearTimeout(ytHandshakeTimer);
  let attempts = 0;
  const retryHandshake = () => {
    ytHandshakeTimer = null;
    attempts++;
    if (state.ytReady || !isYouTubeMediaActive() || attempts > 10) return;
    sendYouTubeListeningHandshake();
    ytHandshakeTimer = setTimeout(retryHandshake, 350);
  };
  sendYouTubeListeningHandshake();
  ytHandshakeTimer = setTimeout(retryHandshake, 350);
}

function handleYouTubeMessage(event) {
  if (!isYouTubeMediaActive()) return;
  if (event.origin !== 'https://www.youtube-nocookie.com' && event.origin !== 'https://www.youtube.com') return;
  const iframeWin = $('youtube-embed')?.contentWindow;
  if (iframeWin && event.source && event.source !== iframeWin) return;
  let msg = event.data;
  if (typeof msg === 'string') {
    try { msg = JSON.parse(msg); } catch { return; }
  }
  if (!msg || typeof msg !== 'object') return;
  state.ytReady = true;
  if (ytHandshakeTimer) {
    clearTimeout(ytHandshakeTimer);
    ytHandshakeTimer = null;
  }

  let stateChanged = false;
  if (msg.event === 'onStateChange' && typeof msg.info === 'number') {
    const nextPlaying = msg.info === 1;
    if (nextPlaying !== state.ytPlaying) {
      state.ytPlaying = nextPlaying;
      stateChanged = true;
    }
  }
  if (msg.event === 'infoDelivery' && msg.info && typeof msg.info === 'object') {
    if (typeof msg.info.playerState === 'number') {
      const nextPlaying = msg.info.playerState === 1;
      if (nextPlaying !== state.ytPlaying) {
        state.ytPlaying = nextPlaying;
        stateChanged = true;
      }
    }
    if (Number.isFinite(Number(msg.info.currentTime))) {
      state.ytCurrentTime = Number(msg.info.currentTime);
      ytLastSyncAt = Date.now();
      evaluateYouTubeTimeSync(state.ytCurrentTime);
    }
  }
  if (state.ytPlaying) startYouTubeTickTimer();
  else stopYouTubeTickTimer();
  if (stateChanged) syncMediaStage();
}

function isMediaEnlarged() {
  return hasActiveMedia() && !state.mediaIsAudio && (state.mediaExpanded || state.mediaPseudoFullscreen || isStageFullscreen());
}

function markProgrammaticSeek() {
  programmaticMediaSeek = true;
  clearTimeout(programmaticSeekTimer);
  programmaticSeekTimer = setTimeout(() => { programmaticMediaSeek = false; }, 250);
}

function getCueTranslationText(index) {
  const cue = state.english?.[index];
  if (!cue) return '';
  if (state.turkishMatches?.[index]) return state.turkishMatches[index];
  return state.translations.get(cue.text)?.text || '';
}

function syncNativeVideoTextTrack(enable) {
  const media = $('study-media');
  if (!media) return;
  if (!enable) {
    if (nativeVideoTextTrack) nativeVideoTextTrack.mode = 'disabled';
    return;
  }
  if (typeof media.addTextTrack !== 'function' || typeof globalThis.VTTCue !== 'function' || !state.english?.length) return;
  if (!nativeVideoTextTrack) {
    nativeVideoTextTrack = media.addTextTrack('subtitles', 'AltSatır (EN + TR)', 'tr');
  }
  const track = nativeVideoTextTrack;
  track.mode = 'showing';
  if (track.cues) {
    while (track.cues.length) {
      try { track.removeCue(track.cues[0]); } catch { break; }
    }
  }
  const offset = state.mediaOffset || 0;
  const maskedCurrent = state.recallMode && !state.revealedIndices.has(state.current);
  for (let i = 0; i < state.english.length; i++) {
    const cue = state.english[i];
    const tr = (i === state.current && maskedCurrent) ? '' : getCueTranslationText(i);
    const body = tr ? `${cue.text}\n${tr}` : cue.text;
    const vStart = Math.max(0, cue.start + offset);
    const vEnd = Math.max(vStart + 0.2, cue.end + offset);
    try {
      track.addCue(new globalThis.VTTCue(vStart, vEnd, body));
    } catch { /* Ignore invalid cue range */ }
  }
}

function renderMediaCaption() {
  const enlarged = isMediaEnlarged();
  const captionBox = $('media-caption-box');
  if (captionBox) captionBox.classList.toggle('hidden', !enlarged);
  for (const id of ['media-prev-cue', 'media-next-cue', 'media-recall-toggle']) {
    $(id)?.classList.toggle('hidden', !enlarged);
  }
  syncNativeVideoTextTrack(isNativeVideoFullscreen());
  if (!enlarged || !state.english?.length) return;

  const index = state.current;
  const cue = state.english[index];
  if (!cue) return;

  const enEl = $('media-caption-en');
  const captionKey = `${index}::${cue.text}`;
  if (enEl && renderedMediaCaptionKey !== captionKey) {
    enEl.replaceChildren();
    appendSelectableWords(enEl, cue.text, index, true);
    renderedMediaCaptionKey = captionKey;
  }
  if (enEl && state.selectedWord?.index === index) {
    enEl.querySelectorAll?.('.subtitle-word').forEach(button => {
      const offset = Number(button.dataset.offset);
      button.setAttribute('aria-pressed', String(offset >= state.selectedWord.startOffset && offset <= state.selectedWord.endOffset));
    });
  }

  const trWrap = $('media-caption-tr-wrap');
  const trEl = $('media-caption-tr');
  const revealBtn = $('media-reveal-tr');
  const masked = state.recallMode && !state.revealedIndices.has(index);
  trWrap?.classList.toggle('is-masked', masked);
  revealBtn?.classList.toggle('hidden', !masked);
  if (!trEl) return;

  const trSubtitle = state.turkishMatches?.[index];
  if (trSubtitle) {
    const pill = el('span', 'tr-source-pill', 'TR Altyazı');
    trEl.replaceChildren(pill, document.createTextNode(trSubtitle));
    return;
  }

  const result = state.translations.get(cue.text);
  if (result) {
    if (result.source === 'device') {
      const pill = el('span', 'tr-source-pill', 'Cihaz içi');
      trEl.replaceChildren(pill, document.createTextNode(result.text));
    } else {
      trEl.textContent = result.text;
    }
  } else if (state.errors.has(cue.text)) {
    const errMsg = state.errors.get(cue.text)?.message || '';
    trEl.textContent = navigatorIsOffline()
      ? 'İnternet bağlantısı yok. Bağlandıktan sonra tekrar deneyebilirsin.'
      : (/kota doldu/i.test(errMsg) ? errMsg : 'Çeviri hizmetinden yanıt alınamadı. Tekrar deneyebilirsin.');
    trEl.append(createTranslationRetry(cue.text, () => renderInlineTranslation(index)));
    appendOfflineGlossaryHint(trEl, cue);
  } else {
    trEl.textContent = 'Çevriliyor…';
    const version = sessionVersion;
    const expectedText = cue.text;
    ensureTranslation(expectedText)
      .then(() => { if (version === sessionVersion && state.english?.[state.current]?.text === expectedText) renderMediaCaption(); })
      .catch(() => { if (version === sessionVersion && state.english?.[state.current]?.text === expectedText) renderMediaCaption(); });
  }
}

function toggleMediaExpanded() {
  if (!hasActiveMedia() || state.mediaIsAudio) return;
  if (isStageFullscreen()) {
    document.exitFullscreen?.()?.catch?.(() => {});
  }
  if (state.mediaPseudoFullscreen) {
    state.mediaPseudoFullscreen = false;
  }
  state.mediaExpanded = !state.mediaExpanded;
  syncMediaStage();
}

function toggleMediaFullscreen() {
  if (!hasActiveMedia() || state.mediaIsAudio) return;
  const stage = $('media-stage');
  if (isStageFullscreen()) {
    document.exitFullscreen?.()?.catch?.(() => {});
    return;
  }
  if (state.mediaPseudoFullscreen) {
    state.mediaPseudoFullscreen = false;
    syncMediaStage();
    return;
  }
  if (typeof stage.requestFullscreen === 'function') {
    const req = stage.requestFullscreen();
    if (req && typeof req.catch === 'function') {
      req.catch(() => {
        state.mediaPseudoFullscreen = true;
        syncMediaStage();
      });
    }
  } else {
    state.mediaPseudoFullscreen = true;
    syncMediaStage();
  }
}

function handleFullscreenChange() {
  const popover = $('word-popover');
  const stage = $('media-stage');
  if (popover) {
    if (isStageFullscreen()) {
      if (popover.parentElement !== stage) stage.append(popover);
    } else if (popover.parentElement === stage && document.body?.append) {
      document.body.append(popover);
    }
  }
  syncMediaStage();
  positionWordMeaning();
}

function syncMediaStage() {
  const hasMedia = hasActiveMedia();
  const ytActive = isYouTubeMediaActive();
  const showStage = hasMedia && !state.mediaCollapsed;
  const stage = $('media-stage');
  stage.classList.toggle('hidden', !showStage);
  $('quick-media').setAttribute('aria-pressed', String(showStage));
  $('quick-media').textContent = !hasMedia
    ? '🎬 Medya'
    : (ytActive ? (showStage ? '▶ YouTube açık' : '▶ YouTube göster') : (showStage ? '🎬 Medya açık' : '🎬 Medyayı göster'));
  const inFullscreen = isStageFullscreen() || state.mediaPseudoFullscreen;
  stage.classList.toggle('is-expanded', showStage && !state.mediaIsAudio && state.mediaExpanded && !inFullscreen);
  stage.classList.toggle('is-pseudo-fullscreen', showStage && !state.mediaIsAudio && state.mediaPseudoFullscreen && !isStageFullscreen());
  if (!hasMedia) {
    $('youtube-embed')?.classList.add('hidden');
    $('study-media')?.classList.remove('hidden');
    renderMediaCaption();
    return;
  }
  if (ytActive) {
    ensureYouTubeEmbedLoaded();
    $('media-play-toggle').textContent = state.ytPlaying ? '⏸ Duraklat' : '▶ Repliği oynat';
    if (!$('media-filename').textContent) $('media-filename').textContent = `YouTube (${state.youtubeVideoId})`;
  } else {
    $('youtube-embed')?.classList.add('hidden');
    $('study-media')?.classList.remove('hidden');
    const media = $('study-media');
    $('media-play-toggle').textContent = media.paused !== false ? '▶ Repliği oynat' : '⏸ Duraklat';
  }
  $('media-loop-toggle').setAttribute('aria-pressed', String(state.mediaLoop));
  $('media-autopause-toggle').setAttribute('aria-pressed', String(state.mediaAutoPause));
  $('media-follow-toggle').setAttribute('aria-pressed', String(state.mediaFollow));
  $('media-recall-toggle')?.setAttribute('aria-pressed', String(state.recallMode));
  $('media-study-preset')?.setAttribute('aria-pressed', String(Boolean(state.mediaAutoPause && (state.mediaIsAudio || state.mediaExpanded))));

  const canEnlarge = !state.mediaIsAudio;
  $('media-expand-toggle')?.classList.toggle('hidden', !canEnlarge || inFullscreen);
  $('media-fullscreen-toggle')?.classList.toggle('hidden', !canEnlarge);
  $('media-fullscreen-corner')?.classList.toggle('hidden', !canEnlarge);
  if ($('media-expand-toggle')) {
    $('media-expand-toggle').setAttribute('aria-pressed', String(state.mediaExpanded));
    $('media-expand-toggle').textContent = state.mediaExpanded ? '⤡ Küçült' : '⤢ Büyüt';
  }
  if ($('media-fullscreen-toggle')) {
    $('media-fullscreen-toggle').setAttribute('aria-pressed', String(inFullscreen));
    $('media-fullscreen-toggle').textContent = inFullscreen ? '✕ Küçült' : '⛶ Tam ekran';
  }
  if ($('media-fullscreen-corner')) {
    $('media-fullscreen-corner').textContent = inFullscreen ? '✕ Çık' : '⛶ Tam ekran';
    $('media-fullscreen-corner').setAttribute('aria-label', inFullscreen ? 'Tam ekrandan çık' : 'Videoyu tam ekran yap');
  }
  if ($('media-offset-value')) {
    const off = Number(state.mediaOffset || 0);
    const sign = off > 0 ? '+' : '';
    $('media-offset-value').textContent = `${sign}${off.toFixed(1)} sn`;
  }
  if (typeof syncEmbeddedTracksBar === 'function') syncEmbeddedTracksBar();
  renderMediaCaption();
}

function adjustMediaOffset(delta) {
  state.mediaOffset = Number(Math.max(-60, Math.min(60, (state.mediaOffset || 0) + delta)).toFixed(1));
  if (Object.is(state.mediaOffset, -0)) state.mediaOffset = 0;
  syncMediaStage();
  if (hasActiveMedia() && state.english?.[state.current]) {
    seekMediaToCue(state.current);
  }
  scheduleSave();
}

function seekMediaToCue(index) {
  if (!hasActiveMedia() || !state.english?.[index]) return;
  const target = Math.max(0, state.english[index].start + (state.mediaOffset || 0) - 0.04);
  if (isYouTubeMediaActive()) {
    state.ytCurrentTime = target;
    ytLastSyncAt = Date.now();
    sendYouTubeCommand('seekTo', [target, true]);
    return;
  }
  const media = $('study-media');
  markProgrammaticSeek();
  media.currentTime = target;
}

function playCurrentCueMedia() {
  if (!hasActiveMedia() || !state.english?.[state.current]) return;
  stopSpeech();
  if (isYouTubeMediaActive()) {
    if (state.mediaCollapsed) state.mediaCollapsed = false;
    ensureYouTubeEmbedLoaded();
    seekMediaToCue(state.current);
    sendYouTubeCommand('playVideo', []);
    state.ytPlaying = true;
    ytLastSyncAt = Date.now();
    startYouTubeTickTimer();
    syncMediaStage();
    return;
  }
  const media = $('study-media');
  seekMediaToCue(state.current);
  const p = media.play?.();
  if (p?.catch) p.catch(() => {});
  syncMediaStage();
}

function toggleCueMediaPlayback() {
  if (!hasActiveMedia() || !state.english?.[state.current]) return;
  if (isYouTubeMediaActive()) {
    if (state.ytPlaying) {
      state.ytPlaying = false;
      stopYouTubeTickTimer();
      sendYouTubeCommand('pauseVideo', []);
      syncMediaStage();
    } else {
      playCurrentCueMedia();
    }
    return;
  }
  const media = $('study-media');
  if (media.paused === false) {
    media.pause?.();
    syncMediaStage();
  } else {
    playCurrentCueMedia();
  }
}

function toggleMediaLoop() {
  state.mediaLoop = !state.mediaLoop;
  syncMediaStage();
}

function toggleMediaStudyPreset() {
  if (!hasActiveMedia()) return;
  const active = state.mediaAutoPause && (state.mediaIsAudio || state.mediaExpanded);
  if (!active) {
    state.mediaAutoPause = true;
    state.mediaFollow = true;
    if (!state.mediaIsAudio) state.mediaExpanded = true;
  } else {
    state.mediaAutoPause = false;
    if (!state.mediaIsAudio) state.mediaExpanded = false;
  }
  syncMediaStage();
  positionWordMeaning();
}

function handleMediaSeeked() {
  if (programmaticMediaSeek) {
    programmaticMediaSeek = false;
    clearTimeout(programmaticSeekTimer);
    return;
  }
  if (!state.mediaUrl || !state.english?.length || state.syntheticTime || !state.mediaFollow) return;
  const media = $('study-media');
  const t = Number(media.currentTime) || 0;
  const subTime = t - (state.mediaOffset || 0);
  let idx = state.english.findIndex(c => subTime >= c.start && subTime <= c.end);
  if (idx < 0) {
    idx = 0;
    for (let i = 0; i < state.english.length; i++) {
      if (state.english[i].start <= subTime) idx = i;
      else break;
    }
  }
  if (idx >= 0 && idx !== state.current) {
    mediaAutoAdvancing = true;
    try { selectLine(idx, true, false); }
    finally { mediaAutoAdvancing = false; }
  } else {
    renderMediaCaption();
  }
}

function handleMediaTimeUpdate() {
  if (!state.mediaUrl || !state.english?.length || state.syntheticTime) return;
  const media = $('study-media');
  const t = Number(media.currentTime) || 0;
  const offset = state.mediaOffset || 0;
  if (!state.mediaIsAudio && !state.mediaAudioWarning && media.paused === false && t > 1.2 &&
      typeof media.webkitAudioDecodedByteCount === 'number' && media.webkitAudioDecodedByteCount === 0 &&
      (!media.audioTracks || media.audioTracks.length === 0) && typeof applyAudioCodecWarning === 'function') {
    applyAudioCodecWarning('AC3 / DTS');
  }
  const cue = state.english[state.current];
  const cueEnd = cue ? Math.max(0.05, cue.end + offset) : 0;
  if (state.mediaLoop && cue && t >= cueEnd) {
    markProgrammaticSeek();
    media.currentTime = Math.max(0, cue.start + offset - 0.04);
    if (media.paused) media.play?.()?.catch?.(() => {});
    return;
  }
  if (state.mediaAutoPause && cue && t >= cueEnd) {
    if (media.paused === false) media.pause?.();
    syncMediaStage();
    return;
  }
  if (state.mediaFollow && media.paused === false) {
    const subTime = t - offset;
    const idx = state.english.findIndex(c => subTime >= c.start && subTime < c.end);
    if (idx >= 0 && idx !== state.current) {
      mediaAutoAdvancing = true;
      try { selectLine(idx, true, false); }
      finally { mediaAutoAdvancing = false; }
    }
  }
}

function speak() {
  const row = $('transcript').querySelector(`[data-index="${state.current}"]`);
  speakText(state.english[state.current].text, row?.querySelector('.inline-actions button:first-child'));
}

function pickBestEnglishVoice() {
  if (!('speechSynthesis' in window)) return null;
  const voices = speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().startsWith('en'));
  if (!voices.length) return null;
  if (readingSettings.voiceUri) {
    const chosen = voices.find(v => v.voiceURI === readingSettings.voiceUri);
    if (chosen) return chosen;
  }
  const score = voice => {
    let s = 0;
    const name = voice.name.toLowerCase();
    if (name.includes('natural') || name.includes('neural') || name.includes('google')) s += 40;
    if (name.includes('samantha') || name.includes('aria') || name.includes('jenny') || name.includes('daniel')) s += 25;
    if (voice.lang.toLowerCase() === 'en-us') s += 10;
    if (voice.localService) s += 5;
    return s;
  };
  return [...voices].sort((a, b) => score(b) - score(a))[0];
}

function populateVoices() {
  if (!('speechSynthesis' in window)) return;
  const select = $('speech-voice');
  const voices = speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().startsWith('en'));
  const current = readingSettings.voiceUri || '';
  const options = [el('option', '', 'Otomatik en iyi ses')];
  options[0].value = '';
  for (const voice of voices) {
    const opt = el('option', '', `${voice.name} (${voice.lang})`);
    opt.value = voice.voiceURI;
    options.push(opt);
  }
  select.replaceChildren(...options);
  select.value = voices.some(v => v.voiceURI === current) ? current : '';
}

function speakText(text, button, customRate) {
  if (!('speechSynthesis' in window)) {
    $('speech-status').textContent = 'Bu tarayıcı seslendirmeyi desteklemiyor.';
    if (button) button.textContent = 'Seslendirme yok';
    return;
  }
  stopSpeech();
  const version = speechVersion;
  const spokenText = StudyTools.cleanSpeechText ? StudyTools.cleanSpeechText(text) : text;
  const utterance = new SpeechSynthesisUtterance(spokenText);
  activeUtterance = utterance;
  utterance.lang = 'en-US';
  const rate = Number($('speech-rate').value);
  utterance.rate = Number.isFinite(customRate) ? customRate : ([0.65, 0.85, 1, 1.15].includes(rate) ? rate : 0.85);
  const voice = pickBestEnglishVoice();
  if (voice) utterance.voice = voice;
  isSpeaking = true;
  $('stop-speech').disabled = false;
  $('speech-status').textContent = 'Seslendiriliyor.';
  const finish = () => {
    if (version !== speechVersion) return;
    activeUtterance = null;
    isSpeaking = false;
    $('stop-speech').disabled = true;
    $('speech-status').textContent = 'Seslendirme tamamlandı.';
  };
  utterance.onend = finish;
  utterance.onerror = () => {
    if (version !== speechVersion) return;
    activeUtterance = null;
    isSpeaking = false;
    $('stop-speech').disabled = true;
    $('speech-status').textContent = 'Seslendirme başlatılamadı.';
  };
  if (speechSynthesis.paused) speechSynthesis.resume?.();
  speechSynthesis.speak(utterance);
}

function stopSpeech() {
  const wasActive = isSpeaking || Boolean(globalThis.speechSynthesis?.speaking || globalThis.speechSynthesis?.pending);
  speechVersion++;
  activeUtterance = null;
  isSpeaking = false;
  $('stop-speech').disabled = true;
  if (wasActive) {
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    $('speech-status').textContent = 'Seslendirme durduruldu.';
  }
}

function moveWord(direction, extend = false) {
  const cue = state.english?.[state.current];
  if (!cue) return;
  const words = getLineWords(cue.text);
  if (!words.length) return;
  const selected = state.selectedWord;
  let current = -1;
  if (selected?.index === state.current) {
    const refOffset = !extend
      ? (direction > 0 ? selected.endOffset : selected.startOffset)
      : (selected.idiom ? (direction > 0 ? selected.endOffset : selected.startOffset) : selected.offset);
    current = words.findIndex(word => word.index === refOffset);
    if (extend && selected.idiom) {
      state.selectedWord.anchorOffset = direction > 0 ? selected.startOffset : selected.endOffset;
    }
  }
  const next = current < 0 ? (direction > 0 ? 0 : words.length - 1) : current + direction;
  if (next < 0 || next >= words.length) return;
  const word = words[next];
  const idiom = !extend && (cue.idioms || []).find(item => word.index >= item.startOffset && word.index <= item.endOffset);
  if (idiom) selectIdiom(state.current, word.index, idiom);
  else selectWord(state.current, word.index, word[0], 180, extend);
  $('transcript').querySelector(`[data-index="${state.current}"] [data-offset="${word.index}"]`)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}

let lastSwipeAt = 0;

function animateSwipeTarget(target, direction) {
  if (!target?.classList) return;
  const cls = direction > 0 ? 'swipe-from-right' : 'swipe-from-left';
  target.classList.remove('swipe-from-right', 'swipe-from-left');
  target.classList.add(cls);
  setTimeout(() => target.classList?.remove?.(cls), 220);
}

function bindSwipeSurface(surface, requireCurrentEntry = false) {
  if (!surface || typeof surface.addEventListener !== 'function') return;
  let tracking = false;
  let aborted = false;
  let startX = 0;
  let startY = 0;
  let startTime = 0;

  surface.addEventListener('touchstart', event => {
    tracking = false;
    aborted = false;
    if (!state.english?.length || state.phraseMode || activeOverlay) return;
    if (!event.touches || event.touches.length !== 1) return;
    const tag = event.target?.tagName;
    if (['INPUT', 'TEXTAREA', 'SELECT', 'A'].includes(tag)) return;
    if (requireCurrentEntry && !event.target?.closest?.('.transcript-entry.is-current')) return;
    const touch = event.touches[0];
    startX = touch.clientX;
    startY = touch.clientY;
    startTime = Date.now();
    tracking = true;
  }, { passive: true });

  surface.addEventListener('touchmove', event => {
    if (!tracking || aborted) return;
    if (!event.touches || event.touches.length !== 1) {
      aborted = true;
      return;
    }
    const touch = event.touches[0];
    const adx = Math.abs(touch.clientX - startX);
    const ady = Math.abs(touch.clientY - startY);
    if (ady > 28 && ady > adx) aborted = true;
  }, { passive: true });

  surface.addEventListener('touchcancel', () => {
    tracking = false;
    aborted = false;
  }, { passive: true });

  surface.addEventListener('touchend', event => {
    if (!tracking || aborted) {
      tracking = false;
      aborted = false;
      return;
    }
    tracking = false;
    const touch = event.changedTouches?.[0];
    if (!touch) return;
    const dx = touch.clientX - startX;
    const dy = touch.clientY - startY;
    const elapsed = Date.now() - startTime;
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.6 || elapsed > 750) return;

    lastSwipeAt = Date.now();
    const direction = dx < 0 ? 1 : -1;
    const prevIndex = state.current;
    moveLine(direction);
    if (state.current !== prevIndex) {
      const target = requireCurrentEntry
        ? $('transcript').querySelector(`[data-index="${state.current}"]`)
        : surface;
      animateSwipeTarget(target, direction);
    }
  }, { passive: true });

  surface.addEventListener('click', event => {
    if (Date.now() - lastSwipeAt < 320) {
      event.stopPropagation?.();
      event.preventDefault?.();
    }
  }, true);
}

function initSwipeNavigation() {
  bindSwipeSurface($('transcript'), true);
  bindSwipeSurface($('media-caption-box'), false);
}

function getSpeechRecognitionCtor() {
  return globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition || null;
}

function stopShadowRecognizer() {
  if (shadowRecognizer) {
    try { shadowRecognizer.abort?.(); } catch { /* Ignore */ }
    shadowRecognizer = null;
  }
  state.shadowRecognizing = false;
}

function syncShadowBar() {
  const bar = $('shadow-bar');
  const chip = $('quick-shadow');
  const open = Boolean(state.shadowBarOpen && state.english?.length);
  if (bar) bar.classList.toggle('hidden', !open);
  if (chip) chip.setAttribute('aria-pressed', String(open));
  const recBtn = $('shadow-record-btn');
  if (recBtn) {
    recBtn.textContent = state.shadowRecording ? '⏹ Durdur' : '🎙 Kaydet';
    recBtn.setAttribute('aria-pressed', String(state.shadowRecording));
  }
  const hasClip = Boolean(state.shadowAudioUrl) && !state.shadowRecording;
  if ($('shadow-play-btn')) $('shadow-play-btn').disabled = !hasClip;
  if ($('shadow-compare-btn')) $('shadow-compare-btn').disabled = !hasClip;
  const speechBtn = $('shadow-recognize-btn');
  if (speechBtn) {
    const supported = Boolean(getSpeechRecognitionCtor());
    speechBtn.classList.toggle('hidden', !supported);
    speechBtn.textContent = state.shadowRecognizing ? '⏹ Dinleniyor…' : '🗣 Söyle & Kontrol Et';
    speechBtn.setAttribute('aria-pressed', String(state.shadowRecognizing));
  }
}

function stopShadowStream() {
  if (shadowMediaRecorder && shadowMediaRecorder.state && shadowMediaRecorder.state !== 'inactive') {
    try { shadowMediaRecorder.stop(); } catch { /* Ignore */ }
  }
  if (shadowMediaStream) {
    shadowMediaStream.getTracks?.().forEach(track => track.stop?.());
    shadowMediaStream = null;
  }
  shadowMediaRecorder = null;
  state.shadowRecording = false;
}

function clearShadowRecording(keepBarOpen = true) {
  shadowCompareSession++;
  if (shadowAudioPlayer) {
    shadowAudioPlayer.pause?.();
    shadowAudioPlayer = null;
  }
  stopShadowStream();
  stopShadowRecognizer();
  if (state.shadowAudioUrl) {
    URL.revokeObjectURL?.(state.shadowAudioUrl);
    state.shadowAudioUrl = '';
  }
  state.shadowCueIndex = -1;
  if (!keepBarOpen) state.shadowBarOpen = false;
  const diffBox = $('shadow-speech-diff');
  if (diffBox) {
    diffBox.replaceChildren();
    diffBox.classList.add('hidden');
  }
  if ($('shadow-status')) {
    $('shadow-status').textContent = 'Repliği dinle, ardından kendi sesinle tekrar edip karşılaştır (yalnızca bu cihazda bellekte tutulur).';
  }
  syncShadowBar();
}

function toggleShadowBar(force) {
  const next = force === undefined ? !state.shadowBarOpen : Boolean(force);
  state.shadowBarOpen = next;
  if (!next) {
    shadowCompareSession++;
    if (shadowAudioPlayer) { shadowAudioPlayer.pause?.(); shadowAudioPlayer = null; }
    stopShadowStream();
    stopShadowRecognizer();
  }
  syncShadowBar();
}

function toggleShadowSpeechCheck() {
  const cue = state.english?.[state.current];
  if (!cue) return;
  if (state.shadowRecognizing) {
    stopShadowRecognizer();
    if ($('shadow-status')) $('shadow-status').textContent = 'Konuşma kontrolü durduruldu.';
    syncShadowBar();
    return;
  }
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    if ($('shadow-status')) $('shadow-status').textContent = 'Bu tarayıcı konuşma tanımayı desteklemiyor.';
    return;
  }
  stopSpeech();
  stopShadowStream();
  const cueIdx = state.current;
  const targetText = StudyTools.cleanSpeechText ? StudyTools.cleanSpeechText(cue.text) : cue.text;
  try {
    const rec = new Ctor();
    shadowRecognizer = rec;
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = event => {
      if (shadowRecognizer !== rec || state.current !== cueIdx) return;
      const transcript = String(event?.results?.[0]?.[0]?.transcript || '').trim();
      const grade = StudyTools.gradeDictation(targetText, transcript);
      const diffBox = $('shadow-speech-diff');
      if (diffBox) {
        diffBox.replaceChildren(...grade.tokens.map(tok => el('span', `dictation-token ${tok.ok ? 'is-ok' : 'is-miss'}`, tok.word)));
        diffBox.classList.remove('hidden');
      }
      if ($('shadow-status')) {
        $('shadow-status').textContent = grade.exact
          ? `✓ Harika telaffuz! %100 eşleşme (“${transcript}”)`
          : `%${grade.accuracy} eşleşme (${grade.matchedCount}/${grade.expectedCount} kelime) — Algılanan: “${transcript}”`;
      }
    };
    rec.onerror = event => {
      if (shadowRecognizer !== rec) return;
      state.shadowRecognizing = false;
      shadowRecognizer = null;
      const code = event?.error || '';
      if ($('shadow-status')) {
        $('shadow-status').textContent = code === 'not-allowed'
          ? 'Mikrofon izni verilmedi.'
          : (code === 'no-speech' ? 'Ses algılanamadı, tekrar deneyebilirsin.' : 'Konuşma tanıma başlatılamadı (çevrimdışı veya desteklenmiyor olabilir).');
      }
      syncShadowBar();
    };
    rec.onend = () => {
      if (shadowRecognizer === rec) {
        shadowRecognizer = null;
        state.shadowRecognizing = false;
        syncShadowBar();
      }
    };
    state.shadowRecognizing = true;
    const diffBox = $('shadow-speech-diff');
    if (diffBox) { diffBox.replaceChildren(); diffBox.classList.add('hidden'); }
    if ($('shadow-status')) $('shadow-status').textContent = 'Dinleniyor… Aktif İngilizce repliği yüksek sesle oku.';
    syncShadowBar();
    rec.start();
  } catch {
    stopShadowRecognizer();
    if ($('shadow-status')) $('shadow-status').textContent = 'Konuşma tanıma başlatılamadı.';
    syncShadowBar();
  }
}

async function toggleShadowRecording() {
  if (!state.english?.length) return;
  if (state.shadowRecording && shadowMediaRecorder) {
    try { shadowMediaRecorder.stop(); } catch { stopShadowStream(); syncShadowBar(); }
    return;
  }
  if (!globalThis.navigator?.mediaDevices?.getUserMedia || typeof globalThis.MediaRecorder !== 'function') {
    if ($('shadow-status')) $('shadow-status').textContent = 'Bu tarayıcı mikrofonla ses kaydını desteklemiyor.';
    return;
  }
  stopSpeech();
  if (isYouTubeMediaActive() && state.ytPlaying) {
    state.ytPlaying = false;
    stopYouTubeTickTimer();
    sendYouTubeCommand('pauseVideo', []);
  }
  const media = $('study-media');
  if (media && media.paused === false) media.pause?.();
  if (shadowAudioPlayer) { shadowAudioPlayer.pause?.(); shadowAudioPlayer = null; }
  if (state.shadowAudioUrl) {
    URL.revokeObjectURL?.(state.shadowAudioUrl);
    state.shadowAudioUrl = '';
  }
  const cueIdx = state.current;
  try {
    const stream = await globalThis.navigator.mediaDevices.getUserMedia({ audio: true });
    shadowMediaStream = stream;
    const chunks = [];
    const recorder = new globalThis.MediaRecorder(stream);
    shadowMediaRecorder = recorder;
    recorder.ondataavailable = event => {
      if (event?.data && event.data.size > 0) chunks.push(event.data);
    };
    recorder.onstop = () => {
      stream.getTracks?.().forEach(track => track.stop?.());
      if (shadowMediaStream === stream) shadowMediaStream = null;
      if (shadowMediaRecorder === recorder) shadowMediaRecorder = null;
      state.shadowRecording = false;
      if (chunks.length && state.current === cueIdx) {
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        state.shadowAudioUrl = URL.createObjectURL ? URL.createObjectURL(blob) : 'blob:shadow-clip';
        state.shadowCueIndex = cueIdx;
        if ($('shadow-status')) $('shadow-status').textContent = 'Kaydın hazır (yalnızca bu cihazda bellekte tutulur). Dinleyebilir veya karşılaştırabilirsin.';
      } else if ($('shadow-status')) {
        $('shadow-status').textContent = 'Kayıt durduruldu.';
      }
      syncShadowBar();
    };
    recorder.onerror = () => {
      stream.getTracks?.().forEach(track => track.stop?.());
      shadowMediaStream = null;
      shadowMediaRecorder = null;
      state.shadowRecording = false;
      if ($('shadow-status')) $('shadow-status').textContent = 'Ses kaydı sırasında hata oluştu.';
      syncShadowBar();
    };
    recorder.start();
    state.shadowRecording = true;
    if ($('shadow-status')) $('shadow-status').textContent = 'Kaydediliyor… Bitirmek için "⏹ Durdur" düğmesine bas.';
    syncShadowBar();
  } catch {
    stopShadowStream();
    if ($('shadow-status')) $('shadow-status').textContent = 'Mikrofon izni verilmedi veya mikrofon bulunamadı.';
    syncShadowBar();
  }
}

function playShadowRecording() {
  if (!state.shadowAudioUrl || typeof globalThis.Audio !== 'function') return Promise.resolve(false);
  stopSpeech();
  if (isYouTubeMediaActive() && state.ytPlaying) {
    state.ytPlaying = false;
    stopYouTubeTickTimer();
    sendYouTubeCommand('pauseVideo', []);
  }
  const media = $('study-media');
  if (media && media.paused === false) media.pause?.();
  if (shadowAudioPlayer) {
    shadowAudioPlayer.pause?.();
    shadowAudioPlayer = null;
  }
  const audio = new globalThis.Audio(state.shadowAudioUrl);
  shadowAudioPlayer = audio;
  if ($('shadow-status')) $('shadow-status').textContent = 'Kendi kaydın çalınıyor…';
  return new Promise(resolve => {
    const done = msg => {
      if (shadowAudioPlayer === audio) shadowAudioPlayer = null;
      if (msg && $('shadow-status')) $('shadow-status').textContent = msg;
      resolve(true);
    };
    audio.onended = () => done('Kayıt dinlendi. Tekrar kaydedebilir veya orijinalle karşılaştırabilirsin.');
    audio.onerror = () => done('Kayıt oynatılamadı.');
    const p = audio.play?.();
    if (p?.catch) p.catch(() => done('Kayıt oynatılamadı.'));
  });
}

async function compareShadowRecording() {
  const cue = state.english?.[state.current];
  if (!state.shadowAudioUrl || !cue) return;
  const cmpId = ++shadowCompareSession;
  if ($('shadow-status')) $('shadow-status').textContent = '1/2 Orijinal replik çalınıyor…';

  if (state.mediaUrl && !state.syntheticTime) {
    const media = $('study-media');
    const offset = state.mediaOffset || 0;
    const targetEnd = Math.max(0.2, cue.end + offset);
    seekMediaToCue(state.current);
    await new Promise(resolve => {
      let finished = false;
      const cleanup = () => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        media.removeEventListener?.('timeupdate', onTick);
        media.removeEventListener?.('pause', cleanup);
        media.removeEventListener?.('ended', cleanup);
        resolve();
      };
      const onTick = () => {
        if ((Number(media.currentTime) || 0) >= targetEnd || cmpId !== shadowCompareSession) {
          media.pause?.();
          cleanup();
        }
      };
      const timer = setTimeout(() => { media.pause?.(); cleanup(); }, Math.max(1500, Math.min(20000, (cue.end - cue.start + 0.8) * 1000)));
      media.addEventListener?.('timeupdate', onTick);
      media.addEventListener?.('pause', cleanup);
      media.addEventListener?.('ended', cleanup);
      const p = media.play?.();
      if (p?.catch) p.catch(cleanup);
    });
  } else if ('speechSynthesis' in window) {
    await new Promise(resolve => {
      let done = false;
      const finishWait = () => { if (!done) { done = true; clearTimeout(timer); resolve(); } };
      speakText(cue.text);
      const utt = activeUtterance;
      const timer = setTimeout(finishWait, Math.max(2000, Math.min(15000, cue.text.length * 110)));
      if (utt) {
        const origEnd = utt.onend;
        const origErr = utt.onerror;
        utt.onend = () => { origEnd?.(); finishWait(); };
        utt.onerror = () => { origErr?.(); finishWait(); };
      } else {
        finishWait();
      }
    });
  }

  if (cmpId !== shadowCompareSession || !state.shadowAudioUrl) return;
  if ($('shadow-status')) $('shadow-status').textContent = '2/2 Senin kaydın çalınıyor…';
  await playShadowRecording();
}
