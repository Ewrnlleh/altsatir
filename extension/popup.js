(() => {
  const core = globalThis.AltSatirCaptureCore;
  const ORIGIN_STORAGE_KEY = 'altsatirTargetOrigin';
  const IMPORT_STORAGE_KEY = 'altsatirPendingImport';
  const BASKET_STORAGE_KEY = 'altsatirClipBasket';
  const $ = id => document.getElementById(id);

  let captured = null;
  let clipBasket = [];
  let targetOrigin = core.DEFAULT_ORIGIN;

  function setFeedback(text, isError = false) {
    const node = $('feedback');
    if (!text) {
      node.classList.add('hidden');
      node.textContent = '';
      return;
    }
    node.textContent = text;
    node.classList.toggle('is-error', isError);
    node.classList.remove('hidden');
  }

  function setButtonsEnabled(enabled) {
    $('send-full').disabled = !enabled;
    $('send-clip').disabled = !enabled;
    if ($('basket-add')) $('basket-add').disabled = !enabled;
    $('copy-srt').disabled = !enabled;
    $('download-srt').disabled = !enabled;
  }

  function renderBasketBar() {
    const bar = $('basket-bar');
    const countEl = $('basket-count');
    if (!bar || !countEl) return;
    countEl.textContent = String(clipBasket.length);
    bar.classList.toggle('hidden', clipBasket.length === 0);
  }

  function loadBasket() {
    chrome.storage.local.get(BASKET_STORAGE_KEY, result => {
      clipBasket = Array.isArray(result?.[BASKET_STORAGE_KEY]) ? result[BASKET_STORAGE_KEY] : [];
      renderBasketBar();
    });
  }

  function addCurrentCueToBasket() {
    if (!captured?.ok) return;
    const before = clipBasket.length;
    clipBasket = core.appendToClipBasket(clipBasket, captured);
    chrome.storage.local.set({ [BASKET_STORAGE_KEY]: clipBasket });
    renderBasketBar();
    if (clipBasket.length > before) {
      setFeedback(`✓ Replik sepete eklendi (${clipBasket.length} kayıt). İzlemeye devam edebilirsin.`);
    } else {
      setFeedback('Bu replik zaten sepetinde kayıtlı.');
    }
  }

  function sourceLabel(source) {
    const map = {
      'youtube-track': 'YouTube Altyazı',
      'youtube-asr': 'YouTube Oto',
      'youtube-transcript-panel': 'YT Transkript',
      'html5-texttrack': 'HTML5 Video',
      'live-caption': 'Canlı Altyazı'
    };
    return map[source] || '';
  }

  function renderCaptured(result) {
    captured = result;
    const badge = $('source-badge');
    const preview = $('active-preview');

    if (!result || !result.ok || !Array.isArray(result.enCues) || !result.enCues.length) {
      $('video-title').textContent = result?.title || 'Altyazı bulunamadı';
      $('cue-summary').textContent = result?.reason === 'no-english'
        ? 'Bu videoda İngilizce altyazı yok. Başka bir video deneyebilirsin.'
        : 'Bu sekmede okunabilir altyazı izi yok. YouTube videosunda altyazıları (CC) veya "Transkripti göster" panelini açıp Yenile tuşuna basabilirsin.';
      badge.classList.add('hidden');
      preview.classList.add('hidden');
      setButtonsEnabled(false);
      return;
    }

    $('video-title').textContent = result.title;
    const label = sourceLabel(result.source);
    if (label) {
      badge.textContent = label;
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }

    const trNote = result.trCues?.length ? ` · ${result.trCues.length} TR satır eşleşti` : '';
    $('cue-summary').textContent = `${result.enCues.length} İngilizce satır hazır${trNote}`;

    const around = core.sliceAroundTime(result.enCues, result.currentTime, 0);
    const activeLine = result.activeText || around[0]?.text || '';
    if (activeLine) {
      preview.textContent = `“${activeLine}”`;
      preview.classList.remove('hidden');
    } else {
      preview.classList.add('hidden');
    }

    setButtonsEnabled(true);
    $('send-clip').textContent = result.enCues.length <= 1
      ? '📌 Aktif Cümleyi Gönder'
      : '📌 Aktif Kesiti Gönder (±3 satır)';
  }

  async function scanActiveTab() {
    setFeedback('');
    setButtonsEnabled(false);
    $('video-title').textContent = 'Sekme taranıyor…';
    $('cue-summary').textContent = 'Video ve altyazı izleri kontrol ediliyor.';
    $('source-badge').classList.add('hidden');
    $('active-preview').classList.add('hidden');

    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id || !tab.url || /^(chrome|edge|about|chrome-extension):/i.test(tab.url)) {
        renderCaptured({ ok: false, title: 'Bu sayfada çalışmaz', enCues: [] });
        $('cue-summary').textContent = 'Önce bir YouTube videosu veya HTML5 video sayfası aç, sonra tekrar dene.';
        return;
      }

      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['capture-core.js', 'page-extractor.js']
      });
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => (typeof globalThis.__altsatirExtractSubtitles === 'function'
          ? globalThis.__altsatirExtractSubtitles()
          : { ok: false, enCues: [] })
      });
      renderCaptured(result);
    } catch {
      renderCaptured({ ok: false, title: 'Sayfa okunamadı', enCues: [] });
      $('cue-summary').textContent = 'Tarayıcı bu sekmede içerik okuma izni vermedi. YouTube veya desteklenen bir video sayfasında tekrar dene.';
    }
  }

  async function deliverPayloadToAltSatir(payload) {
    try {
      const importId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const parsedOrigin = new URL(targetOrigin);
      const matchPattern = `${parsedOrigin.protocol}//${parsedOrigin.hostname}/*`;
      const candidateTabs = await chrome.tabs.query({ url: matchPattern }).catch(() => []);
      const existingTab = candidateTabs.find(t => typeof t?.url === 'string' && t.url.startsWith(targetOrigin));

      await chrome.storage.local.set({
        [IMPORT_STORAGE_KEY]: {
          importId,
          createdAt: Date.now(),
          payload
        }
      });

      if (existingTab?.id) {
        await chrome.tabs.update(existingTab.id, { active: true });
        if (existingTab.windowId) {
          await chrome.windows.update(existingTab.windowId, { focused: true }).catch(() => {});
        }
        await chrome.scripting.executeScript({
          target: { tabId: existingTab.id },
          files: ['altsatir-bridge.js']
        }).catch(() => {});
        setFeedback('Açık AltSatır sekmesine odaklanıldı ve altyazı aktarılıyor…');
      } else {
        const url = `${targetOrigin}/?ext=import`;
        await chrome.tabs.create({ url });
        setFeedback('AltSatır açılıyor ve altyazı aktarılıyor…');
      }
      return true;
    } catch {
      setFeedback('AltSatır sekmesi açılamadı. Tekrar dene.', true);
      return false;
    }
  }

  async function sendToAltSatir(clipOnly) {
    if (!captured?.enCues?.length) return;
    let enCues = captured.enCues;
    let trCues = captured.trCues || null;
    let title = captured.title;

    if (clipOnly && enCues.length > 1) {
      enCues = core.sliceAroundTime(enCues, captured.currentTime, 3);
      if (trCues?.length && enCues.length) {
        const minT = Math.max(0, enCues[0].start - 2);
        const maxT = enCues[enCues.length - 1].end + 2;
        const slicedTr = trCues.filter(c => c.end >= minT && c.start <= maxT);
        trCues = slicedTr.length ? slicedTr : null;
      }
      title = `${captured.title} (Kesit)`;
    }

    const payload = {
      title,
      enCues,
      trCues,
      syntheticTime: captured.source === 'live-caption',
      youtubeVideoId: captured.source === 'live-caption' ? '' : (captured.youtubeVideoId || '')
    };

    await deliverPayloadToAltSatir(payload);
  }

  async function sendBasketToAltSatir() {
    const payload = core.basketToImportPayload(clipBasket);
    if (!payload) return;
    await deliverPayloadToAltSatir(payload);
  }

  async function copyAsSrt() {
    if (!captured?.enCues?.length) return;
    const srt = core.cuesToSrt(captured.enCues);
    try {
      await navigator.clipboard.writeText(srt);
      setFeedback(`✓ ${captured.enCues.length} satır .srt biçiminde kopyalandı.`);
    } catch {
      setFeedback('Panoya kopyalanamadı. .srt İndir seçeneğini kullanabilirsin.', true);
    }
  }

  function downloadAsSrt() {
    if (!captured?.enCues?.length) return;
    const srt = core.cuesToSrt(captured.enCues);
    const safeName = (captured.title || 'altsatir-sahne')
      .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '')
      .replace(/\s+/g, '-')
      .slice(0, 64) || 'altsatir-sahne';
    const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeName}.srt`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setFeedback(`✓ ${safeName}.srt indirildi.`);
  }

  function loadOriginSetting() {
    chrome.storage.local.get(ORIGIN_STORAGE_KEY, result => {
      targetOrigin = core.sanitizeTargetOrigin(result?.[ORIGIN_STORAGE_KEY] || core.DEFAULT_ORIGIN);
      $('target-origin').value = targetOrigin;
    });
  }

  $('send-full').addEventListener('click', () => sendToAltSatir(false));
  $('send-clip').addEventListener('click', () => sendToAltSatir(true));
  $('basket-add')?.addEventListener('click', addCurrentCueToBasket);
  $('basket-open')?.addEventListener('click', sendBasketToAltSatir);
  $('basket-clear')?.addEventListener('click', () => {
    clipBasket = [];
    chrome.storage.local.remove(BASKET_STORAGE_KEY);
    renderBasketBar();
    setFeedback('Replik sepeti temizlendi.');
  });
  $('copy-srt').addEventListener('click', copyAsSrt);
  $('download-srt').addEventListener('click', downloadAsSrt);
  $('rescan').addEventListener('click', scanActiveTab);
  $('save-origin').addEventListener('click', () => {
    targetOrigin = core.sanitizeTargetOrigin($('target-origin').value);
    $('target-origin').value = targetOrigin;
    chrome.storage.local.set({ [ORIGIN_STORAGE_KEY]: targetOrigin });
    setFeedback(`Hedef adres kaydedildi: ${targetOrigin}`);
  });

  loadOriginSetting();
  loadBasket();
  scanActiveTab();
})();
