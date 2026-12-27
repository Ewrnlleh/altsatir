/**
 * v22 ve öncesinin Service Worker'ı dosyaları tek tek yenilediği için bu betikler eski bir sayfayla açılabilir.
 * O zaman karışık önbelleği siler ve sayfayı bir kez yeniler. Eski ziyaretçi kalmayınca silinebilir.
 */
async function replaceOutdatedPage() {
  const once = 'altsatir-page-renewed';
  if (sessionStorage.getItem(once)) return;
  // HEAD isteği önbellekten yanıtlanmaz; internet yoksa çevrimdışı kopyaya dokunulmaz.
  if (!(await fetch('./index.html', { method: 'HEAD', cache: 'no-store' })).ok) return;
  sessionStorage.setItem(once, '1');
  const keys = await caches.keys();
  await Promise.all(keys.filter(key => /^altsatir-shell-v(1?\d|2[0-2])$/.test(key)).map(key => caches.delete(key)));
  location.reload();
}
if (typeof applyTheme !== 'function' && typeof navigator !== 'undefined' && navigator.serviceWorker?.controller) replaceOutdatedPage().catch(() => {});

// Event listeners
$('english-file').addEventListener('change', event => handleSubtitleFiles(event.target.files));
$('turkish-file').addEventListener('change', event => handleTurkishFile(event.target.files[0], false));
$('study-tr-file').addEventListener('change', event => handleTurkishFile(event.target.files[0], true));
$('clear-turkish').addEventListener('click', () => {
  if (pendingTurkishRaw) {
    clearPendingTurkish();
  } else if (state.turkishRaw) {
    state.turkishRaw = null;
    state.turkishFileName = '';
    state.turkishOffset = 0;
    syncTurkishMatches();
    updateInsightsBadge();
    if (state.english) renderInlineTranslation(state.current);
    syncLandingUploadCards();
    scheduleSave();
  }
});
$('landing-media-file').addEventListener('change', event => handleMediaInput(event.target.files[0], { fromStudy: false, fromMainCard: false }));
$('study-media-file').addEventListener('change', event => handleMediaInput(event.target.files[0], { fromStudy: true, fromMainCard: false }));
$('clear-landing-media').addEventListener('click', detachMediaFile);

const dropZone = $('english-drop');
dropZone.addEventListener('dragover', event => { event.preventDefault(); dropZone.classList.add('dragging'); });
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragging'));
dropZone.addEventListener('drop', event => {
  event.preventDefault();
  dropZone.classList.remove('dragging');
  handleSubtitleFiles(event.dataTransfer.files);
});

const trDropZone = $('turkish-drop');
trDropZone.addEventListener('dragover', event => { event.preventDefault(); trDropZone.classList.add('dragging'); });
trDropZone.addEventListener('dragleave', () => trDropZone.classList.remove('dragging'));
trDropZone.addEventListener('drop', event => {
  event.preventDefault();
  trDropZone.classList.remove('dragging');
  handleTurkishFile(event.dataTransfer.files[0], false);
});

const mediaDropZone = $('media-drop');
mediaDropZone.addEventListener('dragover', event => { event.preventDefault(); mediaDropZone.classList.add('dragging'); });
mediaDropZone.addEventListener('dragleave', () => mediaDropZone.classList.remove('dragging'));
mediaDropZone.addEventListener('drop', event => {
  event.preventDefault();
  mediaDropZone.classList.remove('dragging');
  handleMediaInput(event.dataTransfer.files[0], { fromStudy: false, fromMainCard: false });
});

$('tab-upload').addEventListener('click', () => switchSourceTab('tab-upload'));
$('tab-paste').addEventListener('click', () => switchSourceTab('tab-paste'));
$('tab-sample').addEventListener('click', () => switchSourceTab('tab-sample'));
$('quick-sample').addEventListener('click', () => loadSampleSubtitle(true));
for (const tabId of ['tab-upload', 'tab-paste', 'tab-sample']) {
  $(tabId).addEventListener('keydown', event => {
    const tabs = ['tab-upload', 'tab-paste', 'tab-sample'];
    const index = tabs.indexOf(tabId);
    let next;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    switchSourceTab(tabs[next]);
    $(tabs[next]).focus();
  });
}
$('paste-start').addEventListener('click', () => handlePastedText($('paste-input').value, $('paste-title').value, $('paste-tr-input')?.value || '', $('paste-youtube-url')?.value || ''));
$('load-sample').addEventListener('click', () => loadSampleSubtitle($('sample-with-tr').checked, selectedSampleId));

$('start-button').addEventListener('click', resumeStudyWithPending);
$('resume-button').addEventListener('click', resumeStudyWithPending);
$('cancel-loading').addEventListener('click', () => {
  loadVersion++;
  transcriptRenderVersion++;
  invalidateSession();
  hideLoading();
  showUploadCharacter(null);
  $('upload-message').textContent = 'Hazırlama iptal edildi.';
  $('paste-message').textContent = 'Hazırlama iptal edildi.';
  if (!$('study').classList.contains('hidden') || state.studying) {
    state.studying = false;
    document.body.classList.remove('studying');
    $('study').classList.add('hidden');
    updateResumeCard();
  }
});

let subtitleSearchTimer = null;
$('subtitle-search').addEventListener('input', () => {
  if (!state.english) return;
  clearTimeout(subtitleSearchTimer);
  subtitleSearchTimer = setTimeout(() => {
    if (!state.english) return;
    if ($('subtitle-search').value.trim()) setLineListVisible(true);
    renderTranscript();
    updateProgress();
  }, 100);
});
$('clear-search').addEventListener('click', () => {
  clearTimeout(subtitleSearchTimer);
  $('subtitle-search').value = '';
  if (state.english) { renderTranscript(); updateProgress(); }
  $('subtitle-search').focus?.();
});

$('all-lines').addEventListener('click', () => { if (state.english) setFilter('all'); });
$('marked-lines').addEventListener('click', () => { if (state.english) setFilter('bookmarks'); });
$('idiom-lines').addEventListener('click', () => { if (state.english) setFilter('idioms'); });
$('combine-sentences').addEventListener('change', event => changeGrouping(event.target.checked));
$('clean-sdh').addEventListener('change', event => changeSdhCleaning(event.target.checked));

const toggleRecallMode = () => {
  state.recallMode = !state.recallMode;
  if (state.recallMode && state.blindListen) state.blindListen = false;
  readingSettings.recallMode = state.recallMode;
  readingSettings.blindListen = state.blindListen;
  saveReadingSettings();
};
const toggleBlindListenMode = () => {
  state.blindListen = !state.blindListen;
  if (state.blindListen && state.recallMode) state.recallMode = false;
  readingSettings.blindListen = state.blindListen;
  readingSettings.recallMode = state.recallMode;
  state.revealedEnIndices?.clear?.();
  state.revealedIndices?.clear?.();
  saveReadingSettings();
  if (state.blindListen && state.english?.[state.current] && !hasActiveMedia()) speak();
};
const toggleAutoSpeakMode = () => {
  state.autoSpeak = !state.autoSpeak;
  readingSettings.autoSpeak = state.autoSpeak;
  saveReadingSettings();
};
$('quick-recall').addEventListener('click', toggleRecallMode);
$('quick-blind')?.addEventListener('click', toggleBlindListenMode);
$('quick-autospeak').addEventListener('click', toggleAutoSpeakMode);

$('tr-offset-minus').addEventListener('click', () => {
  state.turkishOffset = Number((state.turkishOffset - 0.5).toFixed(1));
  $('tr-sync-status').textContent = '';
  syncTurkishMatches();
  renderInlineTranslation(state.current);
  scheduleSave();
});
$('tr-offset-plus').addEventListener('click', () => {
  state.turkishOffset = Number((state.turkishOffset + 0.5).toFixed(1));
  $('tr-sync-status').textContent = '';
  syncTurkishMatches();
  renderInlineTranslation(state.current);
  scheduleSave();
});
$('tr-auto-sync').addEventListener('click', () => {
  if (!state.english?.length || !state.turkishRaw?.length) return;
  const result = StudyTools.estimateTurkishOffset(state.english, state.turkishRaw);
  state.turkishOffset = result.offset;
  syncTurkishMatches();
  renderInlineTranslation(state.current);
  scheduleSave();
  $('tr-sync-status').textContent = `Otomatik hizalandı: ${fmtOffset(result.offset)} (${result.matchedCount}/${result.totalCount} eşleşme)`;
});
$('tr-remove-button').addEventListener('click', () => {
  state.turkishRaw = null;
  state.turkishFileName = '';
  state.turkishOffset = 0;
  $('tr-sync-status').textContent = '';
  syncTurkishMatches();
  updateInsightsBadge();
  renderInlineTranslation(state.current);
  syncLandingUploadCards();
  scheduleSave();
});

const showJumpError = message => {
  $('jump-error').textContent = message;
  $('jump-error').classList.toggle('hidden', !message);
  $('jump-time').setAttribute('aria-invalid', String(Boolean(message)));
};
$('jump-time').addEventListener('input', () => showJumpError(''));
$('jump-form').addEventListener('submit', event => {
  event.preventDefault();
  if (!state.english?.length) return;
  const raw = $('jump-time').value;
  const lineNumber = parseJumpLine(raw);
  const seconds = parseJumpTime(raw);
  if (lineNumber === null && seconds === null) {
    showJumpError('Dakikayı 12:30, 01:12:30 veya satırı #15 biçiminde yaz.');
    return;
  }
  showJumpError('');
  if (lineNumber !== null) { jumpToLineNumber(lineNumber); return; }
  jumpToTime(seconds);
});

$('new-files').addEventListener('click', () => {
  stopSpeech();
  if (typeof clearShadowRecording === 'function') clearShadowRecording(false);
  closeDrawers();
  state.studying = false;
  document.body.classList.remove('studying');
  syncLandingUploadCards();
  updateResumeCard();
  $('study').classList.add('hidden');
  document.querySelector?.('.workspace')?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  $('english-file').focus?.({ preventScroll: true });
  $('start-button').textContent = 'Çalışmaya dön';
});

$('dock-prev').addEventListener('click', () => moveLine(-1));
$('next-button').addEventListener('click', () => moveLine(1));
$('previous-word').addEventListener('click', () => moveWord(-1));
$('next-word').addEventListener('click', () => moveWord(1));
$('dock-speak').addEventListener('click', speak);
$('dock-slow')?.addEventListener('click', () => {
  const cue = state.english?.[state.current];
  if (cue) speakText(cue.text, $('dock-slow'), 0.7);
});
$('stop-speech').addEventListener('click', stopSpeech);
$('speech-rate').addEventListener('change', () => { stopSpeech(); saveReadingSettings(); });
$('speech-voice').addEventListener('change', () => { stopSpeech(); saveReadingSettings(); });
$('transcript').addEventListener('scroll', positionWordMeaning);
window.addEventListener('scroll', positionWordMeaning, { passive: true });
window.addEventListener('resize', positionWordMeaning);

$('toggle-settings').addEventListener('click', () => {
  const panel = $('settings-panel');
  const closed = panel.classList.toggle('hidden');
  $('toggle-settings').setAttribute('aria-expanded', String(!closed));
  closeStudyMenu();
  if (!closed) $('close-settings').focus?.();
});
function closeSettingsPanel() {
  $('settings-panel').classList.add('hidden');
  $('toggle-settings').setAttribute('aria-expanded', 'false');
  $('study-menu').querySelector('summary')?.focus();
}
$('close-settings')?.addEventListener('click', closeSettingsPanel);

function setLineListVisible(visible) {
  $('study').classList.toggle('show-lines', visible);
  $('quick-line-list').setAttribute('aria-pressed', String(visible));
  $('quick-line-list').textContent = visible ? 'Cümleleri gizle' : 'Cümle listesi';
}

$('quick-line-list').addEventListener('click', () => {
  setLineListVisible(!$('study').classList.contains('show-lines'));
});
$('open-media-picker').addEventListener('click', () => {
  closeStudyMenu();
  $('study-media-file').click?.();
});
$('open-tr-picker')?.addEventListener('click', () => {
  closeStudyMenu();
  $('study-tr-file').click?.();
});
$('open-shadow-recorder')?.addEventListener('click', () => {
  closeStudyMenu();
  toggleShadowBar(true);
  $('shadow-record-btn').focus?.({ preventScroll: true });
  $('shadow-bar').scrollIntoView?.({ block: 'nearest' });
});
$('shadow-record-btn')?.addEventListener('click', toggleShadowRecording);
$('shadow-play-btn')?.addEventListener('click', playShadowRecording);
$('shadow-compare-btn')?.addEventListener('click', compareShadowRecording);
$('shadow-recognize-btn')?.addEventListener('click', toggleShadowSpeechCheck);
$('shadow-close-btn')?.addEventListener('click', () => {
  toggleShadowBar(false);
  $('study-menu').querySelector('summary')?.focus();
});
$('quick-media').addEventListener('click', () => {
  if (hasActiveMedia()) {
    state.mediaCollapsed = !state.mediaCollapsed;
    syncMediaStage();
  } else {
    $('study-media-file').click?.();
  }
});
$('study-youtube-form')?.addEventListener('submit', event => {
  event.preventDefault();
  const input = $('study-youtube-url');
  if (attachYouTubeVideo(input?.value || '', { fromSettings: true }) && input) {
    input.value = '';
  }
});
$('media-prev-cue')?.addEventListener('click', () => moveLine(-1));
$('media-next-cue')?.addEventListener('click', () => moveLine(1));
$('media-play-toggle').addEventListener('click', toggleCueMediaPlayback);
$('media-loop-toggle').addEventListener('click', toggleMediaLoop);
$('media-study-preset')?.addEventListener('click', toggleMediaStudyPreset);
$('media-autopause-toggle').addEventListener('click', () => {
  state.mediaAutoPause = !state.mediaAutoPause;
  syncMediaStage();
});
$('media-follow-toggle').addEventListener('click', () => {
  state.mediaFollow = !state.mediaFollow;
  syncMediaStage();
});
$('media-recall-toggle')?.addEventListener('click', toggleRecallMode);
$('media-reveal-tr')?.addEventListener('click', event => {
  event.stopPropagation();
  revealLineStep(state.current, false);
});
$('media-expand-toggle')?.addEventListener('click', toggleMediaExpanded);
$('media-fullscreen-toggle')?.addEventListener('click', toggleMediaFullscreen);
$('media-fullscreen-corner')?.addEventListener('click', toggleMediaFullscreen);
$('media-offset-minus')?.addEventListener('click', () => adjustMediaOffset(-0.5));
$('media-offset-plus')?.addEventListener('click', () => adjustMediaOffset(0.5));
$('embedded-en-select')?.addEventListener('change', event => switchEmbeddedEnTrack(event.target.value));
$('embedded-tr-select')?.addEventListener('change', event => switchEmbeddedTrTrack(event.target.value));
$('media-remove').addEventListener('click', detachMediaFile);
$('study-media').addEventListener('timeupdate', handleMediaTimeUpdate);
$('study-media').addEventListener('seeked', handleMediaSeeked);
$('study-media').addEventListener('dblclick', toggleMediaFullscreen);
$('study-media').addEventListener('play', syncMediaStage);
$('study-media').addEventListener('pause', syncMediaStage);
$('study-media').addEventListener('ended', syncMediaStage);
$('study-media').addEventListener('webkitbeginfullscreen', handleFullscreenChange);
$('study-media').addEventListener('webkitendfullscreen', handleFullscreenChange);
document.addEventListener('fullscreenchange', handleFullscreenChange);
document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
$('study-media').addEventListener('error', () => {
  if (!state.mediaUrl) return;
  const msg = 'Bu medya biçimi tarayıcıda doğrudan oynatılamadı (MP4, WebM veya MP3 önerilir).';
  $('media-status').textContent = msg;
  $('media-status').classList.remove('hidden');
  if (!state.studying) {
    $('upload-message').textContent = msg;
    showUploadCharacter('error');
  }
});

$('toggle-study-tools').addEventListener('click', () => {
  const controls = $('study-controls');
  const open = controls.classList.toggle('hidden');
  controls.open = !open;
  $('toggle-study-tools').setAttribute('aria-expanded', String(!open));
  if (!open) setLineListVisible(true);
  closeStudyMenu();
});

const cycleTheme = () => {
  const order = ['light', 'sepia', 'dark'];
  const currentTheme = document.documentElement.dataset.theme || readingSettings.theme;
  const next = order[(order.indexOf(currentTheme) + 1) % order.length];
  $('reading-theme').value = next;
  saveReadingSettings();
};
$('quick-theme-toggle').addEventListener('click', cycleTheme);
$('study-theme-toggle')?.addEventListener('click', cycleTheme);

$('popover-close').addEventListener('click', () => {
  state.selectedWord = null;
  state.phraseMode = false;
  renderWordSelection();
});
$('popover-resume-media')?.addEventListener('click', resumeMediaAfterWordLookup);
$('popover-listen').addEventListener('click', () => {
  if (state.selectedWord) speakText(state.selectedWord.text, $('popover-listen'));
});
$('popover-save').addEventListener('click', () => {
  if (!state.selectedWord) return;
  const btn = $('popover-save');
  addVocabulary(state.selectedWord, btn.dataset.meaning, btn.dataset.category || '');
});
$('popover-expand-left').addEventListener('click', () => extendWordSelection(-1));
$('popover-expand-right').addEventListener('click', () => extendWordSelection(1));

$('topbar-vocab-button').addEventListener('click', () => openVocabularyDrawer('list'));
$('open-vocab').addEventListener('click', () => openVocabularyDrawer('list'));
$('open-practice').addEventListener('click', () => openVocabularyDrawer('cards'));
$('open-dictation').addEventListener('click', () => openVocabularyDrawer('dictation'));
$('open-scramble')?.addEventListener('click', () => openVocabularyDrawer('scramble'));
$('quick-review').addEventListener('click', () => openVocabularyDrawer('cards'));
$('finish-practice').addEventListener('click', () => openVocabularyDrawer('cards'));
$('open-insights').addEventListener('click', openInsightsDrawer);
$('print-insights')?.addEventListener('click', printEpisodeSummary);
$('print-vocab')?.addEventListener('click', printVocabularySheet);
$('open-shortcuts').addEventListener('click', openShortcutsModal);
$('share-scene-btn')?.addEventListener('click', shareActiveSceneLink);
const exportActiveSubtitle = format => {
  if (!state.english?.length) return;
  const trMatches = state.turkishMatches || null;
  const content = format === 'vtt'
    ? StudyTools.exportSubtitleVtt(state.english, trMatches)
    : StudyTools.exportSubtitleSrt(state.english, trMatches);
  if (!content) return;
  const baseName = (fileName || 'altsatir-altyazi')
    .replace(/\.(srt|vtt|ass|ssa|txt|zip|mp4|mkv|webm|mov)$/i, '')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .trim() || 'altsatir-altyazi';
  const ext = format === 'vtt' ? 'vtt' : 'srt';
  const mime = format === 'vtt' ? 'text/vtt;charset=utf-8' : 'application/x-subrip;charset=utf-8';
  downloadTextFile(`${baseName}.${ext}`, content, mime);
  closeStudyMenu();
};
$('export-srt-btn')?.addEventListener('click', () => exportActiveSubtitle('srt'));
$('export-vtt-btn')?.addEventListener('click', () => exportActiveSubtitle('vtt'));
$('undo-action')?.addEventListener('click', runUndoToast);
$('undo-close')?.addEventListener('click', hideUndoToast);
$('undo-banner')?.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  event.stopPropagation();
  hideUndoToast();
});
$('clear-all-data')?.addEventListener('click', () => { clearAllLocalData().catch(() => {}); });
$('vocab-add-form')?.addEventListener('submit', event => {
  event.preventDefault();
  const term = ($('manual-vocab-term')?.value || '').trim().slice(0, 120);
  const meaning = ($('manual-vocab-meaning')?.value || '').trim().slice(0, 240);
  const rawSentence = ($('manual-vocab-sentence')?.value || '').trim().slice(0, 500);
  const note = ($('manual-vocab-note')?.value || '').trim().slice(0, 500);
  const statusEl = $('vocabulary-status');
  const res = insertVocabularyEntry({
    term,
    meaning,
    sentence: rawSentence || term,
    start: 0,
    sourceFile: state.english?.length && fileName ? fileName : 'Kişisel liste',
    note
  });
  if (res.status === 'invalid') {
    if (statusEl) statusEl.textContent = 'Lütfen İngilizce kelime/ifade ve Türkçe anlamını gir.';
    return;
  }
  if (res.status === 'duplicate') {
    if (statusEl) statusEl.textContent = `"${term}" zaten listende kayıtlı.`;
    return;
  }
  if (res.status === 'limit') {
    if (statusEl) statusEl.textContent = 'Kelime listesi sınırına (2.000 kayıt) ulaşıldı.';
    return;
  }
  renderVocabulary();
  event.target.reset?.();
  if ($('vocab-add-details')) $('vocab-add-details').open = false;
  if (statusEl) statusEl.textContent = `"${res.entry.term}" listene eklendi.`;
});
$('dismiss-onboarding')?.addEventListener('click', dismissLandingOnboarding);
$('dismiss-coach')?.addEventListener('click', dismissStudyCoach);
$('reopen-onboarding')?.addEventListener('click', reopenOnboarding);
$('start-daily-review')?.addEventListener('click', () => startDailyWorkout('all'));
$('drawer-start-daily')?.addEventListener('click', () => startDailyWorkout('all'));
$('start-episode-prep')?.addEventListener('click', startEpisodePrep);
const handleDailyGoalChange = event => {
  if (typeof StudyTools.setDailyGoal === 'function') {
    StudyTools.setDailyGoal(localStorage, Number(event.target.value));
  }
  updateDailyReviewUi();
};
$('daily-goal-select')?.addEventListener('change', handleDailyGoalChange);
$('landing-daily-goal')?.addEventListener('change', handleDailyGoalChange);
$('pack-level-filter')?.querySelectorAll?.('[data-pack-level]').forEach(btn => {
  btn.addEventListener('click', () => {
    packLevelFilter = btn.dataset.packLevel || 'all';
    $('pack-level-filter').querySelectorAll('[data-pack-level]').forEach(other => {
      other.setAttribute('aria-pressed', String(other === btn));
    });
    renderScenePacks();
  });
});
document.querySelectorAll?.('[data-quick-pack]').forEach(btn => {
  btn.addEventListener('click', () => loadScenePack(btn.dataset.quickPack, true));
});
document.querySelectorAll?.('[data-quick-sample]').forEach(btn => {
  btn.addEventListener('click', () => loadSampleSubtitle(true, btn.dataset.quickSample));
});
$('close-vocab-drawer').addEventListener('click', closeDrawers);
$('close-insights-drawer').addEventListener('click', closeDrawers);
$('close-shortcuts-modal').addEventListener('click', closeDrawers);
$('drawer-backdrop').addEventListener('click', closeDrawers);

const drawerTabEntries = [
  ['vocab-tab-list', 'list'],
  ['vocab-tab-cards', 'cards'],
  ['vocab-tab-cloze', 'cloze'],
  ['vocab-tab-dictation', 'dictation'],
  ['vocab-tab-quiz', 'quiz'],
  ['vocab-tab-scramble', 'scramble']
];
for (let i = 0; i < drawerTabEntries.length; i++) {
  const [btnId, tabName] = drawerTabEntries[i];
  $(btnId).addEventListener('click', () => switchVocabTab(tabName));
  $(btnId).addEventListener('keydown', event => {
    let next;
    if (event.key === 'ArrowRight') next = (i + 1) % drawerTabEntries.length;
    else if (event.key === 'ArrowLeft') next = (i + drawerTabEntries.length - 1) % drawerTabEntries.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = drawerTabEntries.length - 1;
    else return;
    event.preventDefault();
    const [nextId, nextTab] = drawerTabEntries[next];
    switchVocabTab(nextTab);
    $(nextId).focus?.();
  });
}
$('vocabulary-source-filter').addEventListener('change', event => {
  vocabSourceFilter = event.target.value;
  renderVocabulary();
});
$('clear-shelf').addEventListener('click', clearSceneShelf);

for (const [id, filter] of [['vocab-filter-all', 'all'], ['vocab-filter-due', 'due'], ['vocab-filter-learned', 'learned'], ['vocab-filter-weak', 'weak']]) {
  $(id)?.addEventListener('click', () => {
    vocabFilter = filter;
    $('vocab-filter-all').setAttribute('aria-pressed', String(filter === 'all'));
    $('vocab-filter-due').setAttribute('aria-pressed', String(filter === 'due'));
    $('vocab-filter-learned').setAttribute('aria-pressed', String(filter === 'learned'));
    $('vocab-filter-weak')?.setAttribute('aria-pressed', String(filter === 'weak'));
    renderVocabulary();
  });
}

$('export-tsv').addEventListener('click', () => {
  const scoped = getScopedVocabulary();
  if (!scoped.length) {
    $('vocabulary-status').textContent = vocabulary.length ? 'Seçili kapsamda indirilecek kelime yok.' : 'İndirmek için önce listene kelime ekle.';
    return;
  }
  downloadTextFile('altsatir-anki-kelimeler.tsv', StudyTools.exportVocabularyTsv(scoped), 'text/tab-separated-values;charset=utf-8');
  $('vocabulary-status').textContent = `${scoped.length} kayıt Anki uyumlu TSV olarak indirildi.`;
});

$('export-json').addEventListener('click', () => {
  if (!vocabulary.length) { $('vocabulary-status').textContent = 'Yedeklemek için önce listene kelime ekle.'; return; }
  downloadTextFile('altsatir-kelimeler-yedek.json', JSON.stringify(vocabulary, null, 2), 'application/json;charset=utf-8');
  $('vocabulary-status').textContent = 'Kelime JSON yedeği indirildi.';
});

$('export-full-backup')?.addEventListener('click', () => {
  const activeSession = state.english?.length ? buildCurrentSessionPayload() : null;
  const defaults = StudyTools.sanitizeSettingsObject({});
  const hasCustomSettings = Object.keys(defaults).some(k => readingSettings[k] !== defaults[k]);
  if (!vocabulary.length && !sceneShelf.length && !activeSession && !hasCustomSettings && !knownWords.size) {
    $('vocabulary-status').textContent = 'Tam yedek için önce bir sahne aç, kelime kaydet veya ayarlarını düzenle.';
    return;
  }
  const bundle = StudyTools.buildFullBackup({
    vocabulary,
    knownWords: [...knownWords],
    dailyStats: StudyTools.readDailyStats ? StudyTools.readDailyStats(localStorage) : null,
    shelf: sceneShelf,
    session: activeSession,
    settings: readingSettings,
    translations: [...translationCache]
  });
  downloadTextFile('altsatir-tam-yedek.json', JSON.stringify(bundle), 'application/json;charset=utf-8');
  $('vocabulary-status').textContent = `Tam yedek indirildi (${bundle.vocabulary.length} kelime, ${bundle.shelf.length} sahne ve okuma ayarları).`;
});

$('import-json-input').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const maxBytes = StudyTools.limits.backupBytes || StudyTools.limits.fileBytes;
    if (file.size > maxBytes) throw new Error('Yedek dosyası çok büyük.');
    let parsed = null;
    try { parsed = JSON.parse(await file.text()); } catch { /* Okunamayan ya da yarım dosya, aşağıda yedek sayılmaz. */ }
    const backup = StudyTools.parseBackupPayload(parsed);

    let added = 0;
    for (const raw of backup.vocabulary) {
      if (vocabulary.length >= 2000) break;
      const valid = StudyTools.validateVocabularyEntry(raw);
      if (!valid) continue;
      const exists = vocabulary.some(e => e.term.toLowerCase() === valid.term.toLowerCase() && e.sentence === valid.sentence);
      if (!exists) { vocabulary.push(valid); added++; }
    }
    const saved = persistVocabulary();
    renderVocabulary();

    if (backup.kind === 'vocabulary') {
      if (saved) $('vocabulary-status').textContent = `${added} yeni kelime içe aktarıldı.`;
      return;
    }

    if (backup.translations.length) {
      for (const [src, entry] of backup.translations) {
        if (!translationCache.has(src)) cacheTranslation(src, entry);
      }
      try { persistTranslationCache(); } catch { /* Storage quota may be full */ }
    }

    if (backup.settings) {
      readingSettings = backup.settings;
      applyReadingSettings();
      persistReadingSettings();
    }

    if (backup.knownWords?.length) {
      for (const word of backup.knownWords) knownWords.add(word);
      persistKnownWords();
    }

    if (backup.dailyStats) {
      const merged = StudyTools.mergeDailyStats(StudyTools.readDailyStats(localStorage), backup.dailyStats);
      try {
        localStorage.setItem(StudyTools.dailyStatsKey, JSON.stringify(merged));
      } catch { /* Ignore quota errors */ }
      updateDailyReviewUi();
    }

    const incomingScenes = [];
    if (backup.session) incomingScenes.push(backup.session);
    for (const item of backup.shelf) incomingScenes.push(item);

    let importedScenes = 0;
    if (incomingScenes.length) {
      const byId = new Map(sceneShelf.map(item => [item.id, item]));
      for (const scene of incomingScenes) {
        const existing = byId.get(scene.id);
        const incomingAhead = !existing
          || scene.updatedAt > existing.updatedAt
          || (scene.updatedAt === existing.updatedAt && (scene.visited?.length || 0) > (existing.visited?.length || 0));
        if (incomingAhead) {
          byId.set(scene.id, scene);
          importedScenes++;
        }
      }
      sceneShelf = [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, StudyTools.maxShelfItems);
      persistShelf({ restored: incomingScenes.map(scene => scene.id) });
      renderSceneShelf();
    }

    if (!state.english?.length) {
      const restoreTarget = backup.session || sceneShelf[0] || null;
      if (restoreTarget) {
        finishRestoreSession(restoreTarget, null);
        try { localStorage.setItem(StudyTools.sessionKey, JSON.stringify(restoreTarget)); } catch { /* Ignore */ }
        if (AltSatirDB.isAvailable()) AltSatirDB.set(StudyTools.sessionKey, restoreTarget).catch(() => {});
      }
    }

    if (saved) {
      $('vocabulary-status').textContent = `Tam yedek yüklendi: ${added} yeni kelime, ${importedScenes} sahne${backup.settings ? ' ve okuma ayarları' : ''} aktarıldı.`;
    }
  } catch (err) {
    $('vocabulary-status').textContent = StudyTools.errorText(err, 'Dosya içe aktarılamadı.');
  } finally {
    event.target.value = '';
  }
});

$('forget-session').addEventListener('click', forgetActiveStudy);

document.addEventListener('click', event => {
  // Sayfa zaten değişiyor; pencereyi kapatıp geçmişte geri gitmek yeni sayfanın açılmasını kesebilir.
  if (event.target?.closest?.('a[href]:not([target]), #sw-reload-button')) return;
  const menu = $('study-menu');
  if (menu.open && !menu.contains?.(event.target)) menu.open = false;
  const popover = $('word-popover');
  if (popover.classList.contains('hidden')) return;
  if (!popover.contains?.(event.target) && !event.target?.closest?.('.subtitle-word, .pattern-chip, .word-navigation')) {
    state.selectedWord = null;
    state.phraseMode = false;
    renderWordSelection();
  }
});

/** En üstte duran pencereyi kapatır; Escape ve geri tuşu aynı sırayı izler. Açık pencere yoksa false döner. */
function closeTopWindow() {
  const menu = $('study-menu');
  if (activeOverlay) {
    stopSpeech();
    closeDrawers();
  } else if (state.selectedWord) {
    state.selectedWord = null;
    state.phraseMode = false;
    renderWordSelection();
    stopSpeech();
  } else if (state.mediaPseudoFullscreen) {
    state.mediaPseudoFullscreen = false;
    syncMediaStage();
  } else if (menu?.open) {
    menu.open = false;
    menu.querySelector?.('summary')?.focus?.();
  } else {
    return false;
  }
  return true;
}

/**
 * Açılan her pencere tarayıcı geçmişine bir adım ekler; böylece geri tuşu siteden çıkmak yerine pencereyi kapatır.
 * Pencere başka bir yolla kapanınca adımı geri alınır, yoksa geri tuşuna bir kez boşuna basmak gerekirdi.
 */
function initBackButton() {
  if (typeof MutationObserver === 'undefined' || typeof history === 'undefined') return;
  const windows = ['vocabulary-panel', 'insights-drawer', 'shortcuts-modal', 'word-popover'].map($);
  const menu = $('study-menu');
  const stage = $('media-stage');
  const openCount = () => windows.filter(node => !node.classList.contains('hidden')).length +
    Number(menu.open) + Number(stage.classList.contains('is-pseudo-fullscreen'));
  const stepCount = () => history.state?.openWindows || 0;
  // Geri gitmek anlık değildir. Sonucu gelene kadar geçmişe dokunulmaz; hiç gelmezse bir saniye sonra vazgeçilir.
  let returningUntil = 0;

  const matchSteps = () => {
    if (performance.now() < returningUntil) return;
    const open = openCount();
    // Tarayıcı geri giderken sayfayı pencerenin açıldığı yere kaydırmasın.
    history.scrollRestoration = open ? 'manual' : 'auto';
    for (let step = stepCount() + 1; step <= open; step++) history.pushState({ openWindows: step }, '');
    const extra = stepCount() - open;
    if (extra > 0) {
      returningUntil = performance.now() + 1000;
      history.go(-extra);
    }
  };

  window.addEventListener('popstate', () => {
    if (performance.now() < returningUntil) returningUntil = 0;
    else while (openCount() > stepCount() && closeTopWindow());
    matchSteps();
  });
  const observer = new MutationObserver(matchSteps);
  for (const node of [...windows, menu, stage]) observer.observe(node, { attributes: true, attributeFilter: ['class', 'open'] });
  matchSteps();
}

document.addEventListener('keydown', event => {
  const dialog = activeOverlay ? $(activeOverlay) : null;
  const activeTag = document.activeElement?.tagName;
  const inEditable = ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeTag) || document.activeElement?.isContentEditable;
  const hasModifier = event.altKey || event.ctrlKey || event.metaKey;

  if (dialog) {
    if (event.key === 'Tab') {
      const focusable = [...(dialog.querySelectorAll?.('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])') || [])]
        // Sekme sırası dışındaki ve kapalı <details> içindeki öğeler sayılırsa son durak yanlış bulunur, odak panelden çıkar.
        .filter(node => node.tabIndex >= 0 && (node.checkVisibility?.() ?? node.getClientRects().length > 0));
      if (focusable.length) {
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && (document.activeElement === first || !dialog.contains?.(document.activeElement))) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains?.(document.activeElement))) {
          event.preventDefault();
          first.focus();
        }
      }
      return;
    }
    if (event.key === 'Escape' || (!inEditable && !hasModifier && event.key === '?' && activeOverlay === 'shortcuts-modal')) {
      event.preventDefault();
      closeTopWindow();
      return;
    }
    if (!inEditable && !hasModifier && activeOverlay === 'vocabulary-panel' && vocabTab === 'cards' && flashcardIndex < flashcardDeck.length) {
      if (!flashcardFlipped && (event.code === 'Space' || event.key === 'Enter') && activeTag !== 'BUTTON') {
        event.preventDefault();
        flashcardFlipped = true;
        renderFlashcardView();
        return;
      }
      if (flashcardFlipped && ['1', '2', '3', '4'].includes(event.key)) {
        event.preventDefault();
        const ratings = { 1: 'again', 2: 'hard', 3: 'good', 4: 'easy' };
        rateCurrentFlashcard(ratings[event.key]);
        return;
      }
    }
    if (!inEditable && !hasModifier && activeOverlay === 'vocabulary-panel' && vocabTab === 'daily') {
      if (dailyWorkoutMode === 'prep' && dailyIndex < prepDeck.length) {
        if (!dailyStepDone && ['1', '2', '3', '4'].includes(event.key)) {
          event.preventDefault();
          answerPrepQuiz(Number(event.key) - 1);
          return;
        }
        if (dailyStepDone && (event.key === 'Enter' || event.code === 'Space') && activeTag !== 'BUTTON') {
          event.preventDefault();
          advancePrepStep();
          return;
        }
      } else if (dailyWorkoutMode !== 'prep' && dailyIndex < dailyDeck.length) {
        const curDaily = dailyDeck[dailyIndex];
        if (curDaily?.mode === 'quiz') {
          if (!dailyStepDone && ['1', '2', '3', '4'].includes(event.key)) {
            event.preventDefault();
            answerDailyQuiz(Number(event.key) - 1);
            return;
          }
          if (dailyStepDone && (event.key === 'Enter' || event.code === 'Space') && activeTag !== 'BUTTON') {
            event.preventDefault();
            advanceDailyStep();
            return;
          }
        } else if (curDaily?.mode === 'card') {
          if (!dailyCardFlipped && (event.code === 'Space' || event.key === 'Enter') && activeTag !== 'BUTTON') {
            event.preventDefault();
            dailyCardFlipped = true;
            renderDailyWorkoutView();
            return;
          }
          if (dailyCardFlipped && ['1', '2', '3', '4'].includes(event.key)) {
            event.preventDefault();
            const ratings = { 1: 'again', 2: 'hard', 3: 'good', 4: 'easy' };
            rateDailyCard(ratings[event.key]);
            return;
          }
        }
      }
    }
    if (!inEditable && !hasModifier && activeOverlay === 'vocabulary-panel' && vocabTab === 'quiz' && quizIndex < quizDeck.length) {
      if (!quizAnswered && ['1', '2', '3', '4'].includes(event.key)) {
        event.preventDefault();
        answerCurrentQuiz(Number(event.key) - 1);
        return;
      }
      if (quizAnswered && (event.key === 'Enter' || event.code === 'Space') && activeTag !== 'BUTTON') {
        event.preventDefault();
        quizIndex++;
        quizAnswered = false;
        quizSelectedOption = -1;
        renderQuizView();
        return;
      }
    }
    if (!inEditable && !hasModifier && activeOverlay === 'vocabulary-panel' && vocabTab === 'scramble' && scrambleIndex < scrambleDeck.length) {
      if (!scrambleChecked && /^[1-9]$/.test(event.key)) {
        const item = scrambleDeck[scrambleIndex];
        const usedIds = new Set(scramblePlaced.map(p => p.id));
        const available = (item?.shuffled || [])
          .map((chip, shuffledIdx) => ({ chip, shuffledIdx }))
          .filter(entry => !usedIds.has(entry.chip.id));
        const pick = available[Number(event.key) - 1];
        if (pick) {
          event.preventDefault();
          placeScrambleChip(pick.shuffledIdx);
          return;
        }
      }
      if (!scrambleChecked && event.key === 'Backspace' && scramblePlaced.length > 0) {
        event.preventDefault();
        removeScrambleSlot(scramblePlaced.length - 1);
        return;
      }
      if (event.key === 'Enter' && activeTag !== 'BUTTON') {
        if (!scrambleChecked && scramblePlaced.length > 0) {
          event.preventDefault();
          evaluateScramble(false);
          return;
        }
        if (scrambleChecked) {
          event.preventDefault();
          scrambleIndex++;
          resetCurrentScrambleItem();
          renderScrambleView();
          return;
        }
      }
    }
    return;
  }

  if (inEditable || hasModifier) return;

  if (event.key === 'Escape') {
    if (closeTopWindow()) return;
    const settingsPanel = $('settings-panel');
    if (settingsPanel && !settingsPanel.classList.contains('hidden')) {
      closeSettingsPanel();
      return;
    }
    closeDrawers();
    state.selectedWord = null;
    state.phraseMode = false;
    renderWordSelection();
    stopSpeech();
    return;
  }

  if ($('study').classList.contains('hidden')) return;

  if (event.key === '/') {
    event.preventDefault();
    $('study-controls').classList.remove('hidden');
    $('toggle-study-tools').setAttribute('aria-expanded', 'true');
    setLineListVisible(true);
    $('subtitle-search').closest?.('.study-controls')?.setAttribute('open', '');
    $('subtitle-search').focus?.();
    return;
  }
  if (event.key === '?') {
    event.preventDefault();
    if ($('shortcuts-modal').classList.contains('hidden')) openShortcutsModal(); else closeDrawers();
    return;
  }

  const keyLower = event.key.toLowerCase();
  if (event.key === 'ArrowRight') { event.preventDefault(); moveWord(1, event.shiftKey); return; }
  if (event.key === 'ArrowLeft') { event.preventDefault(); moveWord(-1, event.shiftKey); return; }
  if ((event.key === 'ArrowDown' || keyLower === 'j') && !event.repeat) { event.preventDefault(); moveLine(1); return; }
  if ((event.key === 'ArrowUp' || keyLower === 'k') && !event.repeat) { event.preventDefault(); moveLine(-1); return; }

  if (keyLower === 'r' && state.english?.[state.current]) {
    event.preventDefault();
    speakText(state.english[state.current].text, null, 0.7);
    return;
  }
  if (keyLower === 'p' && hasActiveMedia()) {
    event.preventDefault();
    toggleCueMediaPlayback();
    return;
  }
  if (keyLower === 'l' && hasActiveMedia()) {
    event.preventDefault();
    toggleMediaLoop();
    return;
  }
  if (keyLower === 'f' && hasActiveMedia() && !state.mediaIsAudio) {
    event.preventDefault();
    toggleMediaFullscreen();
    return;
  }
  if (keyLower === 't') {
    event.preventDefault();
    if (!state.recallMode && !state.blindListen) {
      state.recallMode = true;
      readingSettings.recallMode = true;
      saveReadingSettings();
      return;
    }
    revealLineStep(state.current, true);
    return;
  }
  if (event.key === 'Enter' && !['BUTTON', 'SUMMARY', 'A'].includes(activeTag) && (state.recallMode || state.blindListen)) {
    event.preventDefault();
    revealLineStep(state.current, true);
    return;
  }
  if (keyLower === 'b') {
    event.preventDefault();
    toggleBookmark(state.current);
    return;
  }
  if (keyLower === 's' && state.selectedWord) {
    event.preventDefault();
    const btn = $('popover-save');
    if (!btn.disabled && btn.dataset.meaning) addVocabulary(state.selectedWord, btn.dataset.meaning, btn.dataset.category || '');
    return;
  }
  if (event.code === 'Space' && !['BUTTON', 'SUMMARY', 'VIDEO'].includes(activeTag)) {
    event.preventDefault();
    if (isMediaEnlarged()) {
      if (isYouTubeMediaActive()) {
        toggleCueMediaPlayback();
      } else {
        const media = $('study-media');
        if (media.paused === false) media.pause?.();
        else media.play?.()?.catch?.(() => {});
        syncMediaStage();
      }
    } else if (isSpeaking) {
      stopSpeech();
    } else {
      speak();
    }
  }
});

window.addEventListener('pagehide', () => saveSession());

let refreshTimer = null;
window.addEventListener('storage', event => {
  if (!event.key?.startsWith(tabStampPrefix)) return;
  forgetIfCleared();
  if (document.visibilityState === 'hidden') return;
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(refreshFromOtherTabs, 150);
});
document.addEventListener('visibilitychange', () => {
  // Telefon arka plandaki sekmeyi haber vermeden kapatabilir; bekleyen kayıt sekmeden çıkarken yazılır.
  if (document.visibilityState === 'hidden') saveSession();
  else refreshFromOtherTabs();
});
window.addEventListener('pageshow', event => {
  if (event.persisted) refreshFromOtherTabs();
});
let vocabSearchTimer = null;
$('vocabulary-search').addEventListener('input', () => {
  clearTimeout(vocabSearchTimer);
  vocabSearchTimer = setTimeout(renderVocabulary, 100);
});
for (const id of ['reading-theme', 'reading-size', 'reading-spacing']) {
  $(id).addEventListener('input', saveReadingSettings);
  $(id).addEventListener('change', saveReadingSettings);
}
$('translation-email')?.addEventListener('change', () => {
  saveReadingSettings();
  if (readingSettings.translationEmail) state.errors.clear();
});
window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
  if (readingSettings.theme === 'system') applyReadingSettings();
});
if ('speechSynthesis' in window) {
  populateVoices();
  speechSynthesis.addEventListener?.('voiceschanged', populateVoices);
}

try {
  const rawVocabulary = localStorage.getItem(StudyTools.vocabularyKey);
  if (rawVocabulary !== null) {
    const entries = JSON.parse(rawVocabulary);
    if (!Array.isArray(entries) || entries.length > 2000 || entries.some(entry => !StudyTools.validateVocabularyEntry(entry))) {
      throw new Error('Kayıtlı kelime listesi doğrulanamadı.');
    }
    vocabulary = entries.map(entry => StudyTools.validateVocabularyEntry(entry));
    synced.vocabulary = JSON.stringify(vocabulary);
  }
  readingSettings = StudyTools.readSettings(localStorage);
  synced.settings = { ...readingSettings };
  synced.knownWords = StudyTools.readKnownWords(localStorage);
  knownWords = new Set(synced.knownWords);
} catch {
  vocabularyStorageProblem = true;
  $('vocabulary-status').textContent = 'Kayıtlı kelime listesi okunamadı. Mevcut kayıt korunuyor; değişiklikler yalnızca bu oturumda.';
}

renderVocabulary();
renderSampleScenes();
if (typeof renderScenePacks === 'function') renderScenePacks();
if (typeof syncOnboardingUi === 'function') syncOnboardingUi();
if (typeof updateDailyReviewUi === 'function') updateDailyReviewUi();
applyReadingSettings();
restoreTranslationCache();
restoreShelf();
restoreSession();
initBackButton();
hydrateFromIndexedDb();
if (typeof initSwipeNavigation === 'function') initSwipeNavigation();

async function consumePendingPwaShare() {
  if (typeof location === 'undefined') return;
  let params;
  try { params = new URLSearchParams(location.search || ''); } catch { return; }
  const isSharedFlag = params.get('shared') === '1';
  const queryText = params.get('shared_text') || '';
  const queryTitle = params.get('shared_title') || '';
  const queryUrl = params.get('shared_url') || '';
  if (!isSharedFlag && !queryText && !queryUrl) return;

  try { globalThis.history?.replaceState?.(null, '', location.pathname || './'); } catch { /* Ignore */ }

  let record = null;
  if (isSharedFlag && AltSatirDB.isAvailable()) {
    record = await AltSatirDB.get('altsatir-pending-share-v1');
    await AltSatirDB.del('altsatir-pending-share-v1').catch(() => {});
    if (record && Date.now() - Number(record.createdAt || 0) > 5 * 60 * 1000) {
      record = null;
    }
  }
  if (!record && (queryText || queryUrl)) {
    record = { title: queryTitle, text: queryText, url: queryUrl, files: [] };
  }
  if (!record) return;

  if (Array.isArray(record.files) && record.files.length) {
    const reconstructed = record.files
      .filter(f => f && f.bytes && f.bytes.byteLength > 0)
      .map(f => {
        const name = String(f.name || 'shared.srt');
        const type = String(f.type || 'text/plain');
        const u8 = f.bytes instanceof Uint8Array ? f.bytes : new Uint8Array(f.bytes);
        if (typeof globalThis.File === 'function') {
          return new globalThis.File([u8], name, { type });
        }
        return {
          name,
          type,
          size: u8.byteLength,
          arrayBuffer: async () => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength),
          text: async () => new TextDecoder().decode(u8)
        };
      });
    if (reconstructed.length) {
      await handleSubtitleFiles(reconstructed);
      return;
    }
  }

  const sharedUrl = String(record.url || '').trim();
  const sharedText = String(record.text || '').trim();
  const sharedTitle = String(record.title || '').trim();
  const ytFromUrl = StudyTools.extractYouTubeVideoId ? StudyTools.extractYouTubeVideoId(sharedUrl) : '';
  const ytFromText = !ytFromUrl && StudyTools.extractYouTubeVideoId ? StudyTools.extractYouTubeVideoId(sharedText) : '';
  const textIsOnlyUrl = Boolean(sharedText && ytFromText && !sharedText.includes('\n') && sharedText.trim().split(/\s+/).length === 1);

  if (sharedText && !textIsOnlyUrl) {
    // Metin açılamazsa kullanıcı onu ve açıklamasını burada görür, düzeltip yeniden başlar.
    switchSourceTab('tab-paste');
    $('paste-input').value = sharedText;
    $('paste-title').value = sharedTitle;
    if (ytFromUrl) $('paste-youtube-url').value = sharedUrl;
    await handlePastedText(sharedText, sharedTitle || 'Paylaşılan sahne', '', ytFromUrl ? sharedUrl : '');
    return;
  }
  if (ytFromUrl || ytFromText) {
    switchSourceTab('tab-paste');
    if ($('paste-youtube-url')) $('paste-youtube-url').value = sharedUrl || sharedText;
    if ($('paste-title') && sharedTitle) $('paste-title').value = sharedTitle;
    $('paste-message').textContent = 'YouTube bağlantısı eklendi. Şimdi videonun transkriptini veya altyazısını aşağıya yapıştırıp senkron çalışmaya başlayabilirsin.';
  }
}

function initPwaLaunchAndShareHandlers() {
  const queue = globalThis.launchQueue || (typeof window !== 'undefined' ? window.launchQueue : null);
  if (queue && typeof queue.setConsumer === 'function') {
    queue.setConsumer(async launchParams => {
      const handles = launchParams?.files;
      if (!Array.isArray(handles) || !handles.length) return;
      const files = [];
      for (const handle of handles) {
        if (handle && typeof handle.getFile === 'function') {
          try {
            const file = await handle.getFile();
            if (file) files.push(file);
          } catch { /* Ignore unreadable file handle */ }
        }
      }
      if (files.length) await handleSubtitleFiles(files);
    });
  }
  consumePendingPwaShare();
  consumeSharedSceneHash();
  window.addEventListener?.('hashchange', consumeSharedSceneHash);
}

async function shareActiveSceneLink() {
  if (!state.english?.length || typeof StudyTools.encodeSharedScene !== 'function') return;
  closeStudyMenu();
  try {
    const trList = state.english.map((cue, idx) => state.turkishMatches?.[idx] || state.translations.get(cue.text)?.text || '');
    const encoded = await StudyTools.encodeSharedScene({
      title: fileName || 'Paylaşılan sahne',
      enCues: state.english,
      trMatches: trList,
      currentIndex: state.current,
      youtubeVideoId: state.youtubeVideoId || '',
      syntheticTime: state.syntheticTime
    });
    if (!encoded?.token) throw new Error('Paylaşım bağlantısı oluşturulamadı.');
    const base = typeof location !== 'undefined' && location.origin && location.origin !== 'null'
      ? `${location.origin}${location.pathname || '/'}`
      : 'https://altsatir.vercel.app/';
    const shareUrl = `${base}#s=${encoded.token}`;
    let copied = false;
    if (globalThis.navigator?.clipboard?.writeText) {
      try {
        await globalThis.navigator.clipboard.writeText(shareUrl);
        copied = true;
      } catch { copied = false; }
    }
    const scope = encoded.clipped
      ? `Bulunduğun yerin çevresindeki ${encoded.cueCount} cümlenin bağlantısı`
      : `${encoded.cueCount} cümlelik sahnenin bağlantısı`;
    if (copied) showNotice(`${scope} kopyalandı.`);
    else showNotice(`${scope} hazır. Buradan kopyalayabilirsin:`, { link: shareUrl });
    return shareUrl;
  } catch {
    showNotice('Paylaşım bağlantısı oluşturulamadı.');
    return '';
  }
}

async function consumeSharedSceneHash() {
  if (typeof location === 'undefined' || typeof location.hash !== 'string') return;
  if (!location.hash.startsWith('#s=')) return;
  // Mesajda bağlantının sonuna yapışan nokta ya da parantez sahneyi bozmasın.
  const [token] = location.hash.slice(3).match(/^[A-Za-z0-9_-]*/);
  const before = loadVersion;
  const decoded = await StudyTools.decodeSharedScene(token);
  try { globalThis.history?.replaceState?.(null, '', `${location.pathname || '/'}${location.search || ''}`); } catch { /* Ignore */ }
  if (!decoded) {
    showNotice(typeof globalThis.DecompressionStream === 'function'
      ? 'Paylaşılan sahne açılamadı. Bağlantı eksik kopyalanmış olabilir; yeniden kopyalayıp dene.'
      : 'Bu tarayıcı paylaşılan sahneyi açamıyor. Bağlantıyı güncel bir Chrome, Edge, Firefox ya da Safari ile aç.', { stay: true });
    return;
  }
  if (before !== loadVersion) return;
  const loading = ++loadVersion;
  if (state.mediaUrl || state.youtubeVideoId) detachMediaFile({ silent: true, skipSave: true });
  await loadStudyDataset({
    name: decoded.title,
    enCues: decoded.enCues,
    trCues: decoded.trCues,
    trName: decoded.trCues ? `${decoded.title} (TR)` : '',
    syntheticTime: decoded.syntheticTime,
    explicitTr: true,
    youtubeVideoId: decoded.youtubeVideoId || '',
    combineOverride: false
  }, loading);
  if (loading === loadVersion && Array.isArray(decoded.translations) && decoded.translations.length) {
    for (const [enText, trText] of decoded.translations) {
      if (!enText || !trText) continue;
      const entry = { text: trText, source: 'online' };
      state.translations.set(enText, entry);
      cacheTranslation(enText, entry);
    }
    if (state.expandedIndex !== null) renderInlineTranslation(state.expandedIndex);
    scheduleSave();
  }
}
initPwaLaunchAndShareHandlers();

(() => {
  const installBtn = $('install-pwa-button');
  const hintBar = $('pwa-install-hint');
  const closeHint = $('close-pwa-hint');
  const isStandalone = Boolean(window.matchMedia?.('(display-mode: standalone)').matches || globalThis.navigator?.standalone === true);
  const ua = globalThis.navigator?.userAgent || '';
  const isIos = /\b(iPad|iPhone|iPod)\b/i.test(ua) || (globalThis.navigator?.platform === 'MacIntel' && (globalThis.navigator?.maxTouchPoints || 0) > 1);

  if (installBtn && isIos && !isStandalone) {
    installBtn.classList.remove('hidden');
  }
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault?.();
    deferredInstallPrompt = event;
    if (installBtn && !isStandalone) installBtn.classList.remove('hidden');
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    installBtn?.classList.add('hidden');
    hintBar?.classList.add('hidden');
  });
  installBtn?.addEventListener('click', async () => {
    if (deferredInstallPrompt && typeof deferredInstallPrompt.prompt === 'function') {
      const promptEvent = deferredInstallPrompt;
      deferredInstallPrompt = null;
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice?.catch?.(() => null);
      if (choice?.outcome === 'accepted') {
        installBtn.classList.add('hidden');
      } else {
        deferredInstallPrompt = promptEvent;
      }
      return;
    }
    if (hintBar) hintBar.classList.toggle('hidden');
  });
  closeHint?.addEventListener('click', () => hintBar?.classList.add('hidden'));
})();

window.addEventListener('message', event => {
  if ((event.origin === 'https://www.youtube-nocookie.com' || event.origin === 'https://www.youtube.com') &&
      typeof handleYouTubeMessage === 'function') {
    handleYouTubeMessage(event);
    return;
  }
  const expectedOrigin = typeof location !== 'undefined' ? location.origin : '';
  if (expectedOrigin && event.origin !== expectedOrigin) return;
  if (event.source && event.source !== window) return;
  const data = event.data;
  if (!data || data.source !== 'altsatir-extension' || data.type !== 'import-subtitles') return;
  const valid = StudyTools.validateExtensionPayload?.(data.payload);
  if (!valid) return;
  if (state.mediaUrl) detachMediaFile({ silent: true, keepYouTube: true });
  loadStudyDataset({
    name: valid.title,
    enCues: valid.enCues,
    trCues: valid.trCues,
    trName: valid.trCues ? `${valid.title} (TR)` : '',
    syntheticTime: valid.syntheticTime,
    explicitTr: true,
    youtubeVideoId: valid.youtubeVideoId || ''
  });
  if (!valid.syntheticTime && valid.trCues) autoAlignTurkishIfNeeded();
  const importId = typeof data.importId === 'string' ? data.importId.slice(0, 64) : '';
  window.postMessage?.({ source: 'altsatir-web', type: 'altsatir-import-ack', ...(importId ? { importId } : {}) }, expectedOrigin || '*');
});

if (typeof location !== 'undefined' && typeof window.postMessage === 'function' && location.search?.includes('ext=import')) {
  window.postMessage({ source: 'altsatir-web', type: 'altsatir-web-ready' }, location.origin || '*');
}

const syncOfflineBanner = () => {
  const notice = $('offline-notice');
  if (!notice) return;
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  notice.classList.toggle('hidden', !offline);
};
window.addEventListener('online', syncOfflineBanner);
window.addEventListener('offline', syncOfflineBanner);
syncOfflineBanner();

if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof location !== 'undefined' &&
    (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  let userRequestedSwReload = false;
  let waitingWorker = null;
  const swBanner = $('sw-update-banner');
  const showSwUpdate = worker => {
    waitingWorker = worker || waitingWorker;
    swBanner?.classList.remove('hidden');
  };
  $('sw-dismiss-button')?.addEventListener('click', () => {
    swBanner?.classList.add('hidden');
  });
  $('sw-reload-button')?.addEventListener('click', () => {
    userRequestedSwReload = true;
    // Sürüm başka bir sekmede devreye girdiyse beklenecek worker kalmaz; sayfayı yenilemek yeterlidir.
    if (waitingWorker?.state === 'installed') waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    else location.reload();
  });
  navigator.serviceWorker.addEventListener?.('controllerchange', () => {
    if (userRequestedSwReload && typeof location.reload === 'function') {
      location.reload();
    }
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then(reg => {
      if (!reg) return;
      if (reg.waiting && navigator.serviceWorker.controller) showSwUpdate(reg.waiting);
      reg.addEventListener?.('updatefound', () => {
        const nextWorker = reg.installing;
        nextWorker?.addEventListener?.('statechange', () => {
          if (nextWorker.state === 'installed' && navigator.serviceWorker.controller) {
            showSwUpdate(nextWorker);
          }
        });
      });
    }).catch(() => {});
  });
}
