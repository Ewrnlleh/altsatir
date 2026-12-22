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
  const enHiddenCurrent = state.blindListen && !state.revealedEnIndices.has(state.current);
  const trHiddenCurrent = (state.recallMode || state.blindListen) && !state.revealedIndices.has(state.current);
  for (let i = 0; i < state.english.length; i++) {
    const cue = state.english[i];
    const enText = (i === state.current && enHiddenCurrent) ? '👂 Önce dinle…' : cue.text;
    const tr = (i === state.current && (enHiddenCurrent || trHiddenCurrent)) ? '' : getCueTranslationText(i);
    const body = tr ? `${enText}\n${tr}` : enText;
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

  const enHidden = state.blindListen && !state.revealedEnIndices.has(index);
  const trHidden = (state.recallMode || state.blindListen) && !state.revealedIndices.has(index);
  enEl?.classList?.toggle?.('is-blind-en', enHidden);
  const trWrap = $('media-caption-tr-wrap');
  const trEl = $('media-caption-tr');
  const revealBtn = $('media-reveal-tr');
  const masked = enHidden || trHidden;
  trWrap?.classList.toggle('is-masked', masked);
  if (revealBtn) {
    revealBtn.classList.toggle('hidden', !masked);
    revealBtn.textContent = enHidden ? '👂 İngilizceyi göster (T)' : 'Çeviriyi gör (T)';
  }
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
