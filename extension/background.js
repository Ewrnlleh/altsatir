importScripts('capture-core.js');

(() => {
  const BASKET_STORAGE_KEY = 'altsatirClipBasket';
  const core = globalThis.AltSatirCaptureCore;
  let badgeClearTimer = null;

  function flashBadge(text, color) {
    try {
      chrome.action.setBadgeBackgroundColor({ color });
      chrome.action.setBadgeText({ text });
      clearTimeout(badgeClearTimer);
      badgeClearTimer = setTimeout(() => {
        try { chrome.action.setBadgeText({ text: '' }); } catch { /* ignore */ }
      }, 1800);
    } catch { /* ignore */ }
  }

  async function quickAddActiveCueToBasket() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id || !/^https?:/i.test(tab.url || '')) {
        flashBadge('!', '#c62828');
        return;
      }

      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['capture-core.js', 'page-extractor.js']
      });

      const [{ result: captured } = {}] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: async () => {
          if (typeof globalThis.__altsatirExtractSubtitles !== 'function') return null;
          return await globalThis.__altsatirExtractSubtitles();
        }
      });

      if (!captured?.ok) {
        flashBadge('?', '#b45309');
        return;
      }

      const stored = await chrome.storage.local.get(BASKET_STORAGE_KEY);
      const prev = Array.isArray(stored?.[BASKET_STORAGE_KEY]) ? stored[BASKET_STORAGE_KEY] : [];
      const next = core.appendToClipBasket(prev, captured);
      if (next.length > prev.length) {
        await chrome.storage.local.set({ [BASKET_STORAGE_KEY]: next });
        flashBadge('+1', '#0f766e');
      } else if (next.length === prev.length && prev.length > 0) {
        flashBadge('=', '#205e73');
      } else {
        flashBadge('?', '#b45309');
      }
    } catch {
      flashBadge('!', '#c62828');
    }
  }

  chrome.commands.onCommand.addListener(command => {
    if (command === 'quick-add-basket') {
      quickAddActiveCueToBasket();
    }
  });
})();
