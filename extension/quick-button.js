(() => {
  const BASKET_STORAGE_KEY = 'altsatirClipBasket';
  const BUTTON_ID = 'altsatir-yt-quick-add';
  const core = globalThis.AltSatirCaptureCore;
  if (!core || !/(^|\.)youtube\.com$/i.test(location.hostname)) return;

  let resetTimer = null;
  let mountTimer = null;
  let observer = null;
  let observedRoot = null;
  let lastCheckAt = 0;

  function ensureObserver() {
    if (typeof MutationObserver !== 'function') return;
    const root = document.querySelector('#movie_player, ytd-player, ytd-app') || document.body;
    if (!root || root === observedRoot) return;
    observer?.disconnect();
    observedRoot = root;
    observer = new MutationObserver(() => {
      const now = Date.now();
      if (now - lastCheckAt < 400) return;
      lastCheckAt = now;
      if (!document.getElementById(BUTTON_ID) && document.querySelector('.ytp-right-controls')) {
        scheduleMount();
      }
    });
    observer.observe(root, { childList: true, subtree: true });
  }

  function cleanTitle() {
    return (document.title || '')
      .replace(/^\(\d+\)\s*/, '')
      .replace(/\s*-\s*YouTube$/i, '')
      .replace(/\s+/g, ' ')
      .trim() || 'YouTube';
  }

  function getActiveVideoTime() {
    const videos = [...document.querySelectorAll('video')];
    const playing = videos.find(v => !v.paused && Number.isFinite(v.currentTime));
    const chosen = playing || videos[0];
    return chosen && Number.isFinite(chosen.currentTime) ? Number(chosen.currentTime.toFixed(3)) : 0;
  }

  let lastTranscripts = { videoId: '', enCues: [], trCues: null, noEnglish: false };

  async function readActiveYouTubeCaption() {
    const currentTime = getActiveVideoTime();
    const live = [...document.querySelectorAll('.ytp-caption-segment')]
      .map(node => (node.textContent || '').trim())
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    // Ekrandaki altyazı Türkçeyse İngilizcesi videonun altyazı metninden bulunur.
    if (live && core.textLanguage(live) === 'en') return { activeText: live, enCues: [], trCues: null, currentTime };

    const videoId = core.extractYouTubeVideoId(location.href);
    const known = lastTranscripts.videoId === videoId && (lastTranscripts.enCues.length || lastTranscripts.noEnglish);
    if (!known) lastTranscripts = { videoId, ...await core.readYouTubeTranscripts(videoId) };
    const { enCues, trCues, noEnglish } = lastTranscripts;
    if (enCues.length || noEnglish) return { activeText: '', enCues, trCues, currentTime, noEnglish };
    return { activeText: '', enCues: core.englishOnly(core.readTranscriptPanel(document)), trCues: null, currentTime };
  }

  function setTempLabel(btn, label, bg) {
    btn.textContent = label;
    btn.style.background = bg || 'rgba(255, 249, 223, 0.92)';
    clearTimeout(resetTimer);
    resetTimer = setTimeout(() => {
      btn.textContent = '+ AltSatır';
      btn.style.background = 'rgba(255, 249, 223, 0.92)';
    }, 1500);
  }

  async function handleQuickAddClick(event) {
    event.preventDefault();
    event.stopPropagation();
    const btn = event.currentTarget;
    if (!chrome?.storage?.local) return;
    const capture = await readActiveYouTubeCaption();
    if (!capture.activeText && !capture.enCues.length) {
      setTempLabel(btn, capture.noEnglish ? 'İngilizcesi yok' : 'Altyazı aç', 'rgba(254, 243, 199, 0.96)');
      return;
    }
    try {
      const stored = await chrome.storage.local.get(BASKET_STORAGE_KEY);
      const prev = Array.isArray(stored?.[BASKET_STORAGE_KEY]) ? stored[BASKET_STORAGE_KEY] : [];
      const next = core.appendToClipBasket(prev, {
        title: cleanTitle(),
        activeText: capture.activeText,
        enCues: capture.enCues,
        trCues: capture.trCues,
        currentTime: capture.currentTime
      });
      if (next.length > prev.length) {
        await chrome.storage.local.set({ [BASKET_STORAGE_KEY]: next });
        setTempLabel(btn, '✓ Eklendi', 'rgba(204, 251, 241, 0.96)');
      } else {
        setTempLabel(btn, '✓ Sepette', 'rgba(224, 242, 254, 0.96)');
      }
    } catch {
      setTempLabel(btn, '! Hata', 'rgba(254, 226, 226, 0.96)');
    }
  }

  function mountButton() {
    if (document.getElementById(BUTTON_ID)) return;
    const controls = document.querySelector('.ytp-right-controls');
    if (!controls) return;
    const btn = document.createElement('button');
    btn.id = BUTTON_ID;
    btn.type = 'button';
    btn.className = 'ytp-button';
    btn.title = 'Aktif repliği AltSatır Replik Sepetine ekle (Alt+Shift+C)';
    btn.setAttribute('aria-label', 'Aktif repliği AltSatır Replik Sepetine ekle');
    btn.textContent = '+ AltSatır';
    btn.style.cssText = [
      'width:auto',
      'height:28px',
      'margin:10px 6px 0 0',
      'padding:0 9px',
      'border:1.5px solid #18283e',
      'border-radius:999px',
      'background:rgba(255,249,223,0.92)',
      'color:#18283e',
      'font-size:11px',
      'font-weight:800',
      'line-height:26px',
      'vertical-align:top',
      'cursor:pointer',
      'white-space:nowrap',
      'text-shadow:none'
    ].join(';');
    btn.addEventListener('click', handleQuickAddClick);
    controls.prepend(btn);
  }

  function scheduleMount() {
    clearTimeout(mountTimer);
    mountTimer = setTimeout(mountButton, 250);
  }

  mountButton();
  ensureObserver();
  window.addEventListener('yt-navigate-finish', () => {
    scheduleMount();
    ensureObserver();
  });
})();
