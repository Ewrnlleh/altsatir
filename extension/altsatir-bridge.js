(() => {
  const STORAGE_KEY = 'altsatirPendingImport';
  const MAX_AGE_MS = 5 * 60 * 1000;
  let lastDeliveredAt = 0;

  function deliverIfPending() {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
    chrome.storage.local.get(STORAGE_KEY, result => {
      const record = result?.[STORAGE_KEY];
      if (!record || !record.payload) return;
      const createdAt = Number(record.createdAt) || 0;
      if (!createdAt || Date.now() - createdAt > MAX_AGE_MS) {
        chrome.storage.local.remove(STORAGE_KEY);
        return;
      }
      if (createdAt <= lastDeliveredAt) return;
      lastDeliveredAt = createdAt;
      window.postMessage({
        source: 'altsatir-extension',
        type: 'import-subtitles',
        payload: record.payload
      }, window.location.origin);
    });
  }

  window.addEventListener('message', event => {
    if (event.origin !== window.location.origin || event.source !== window) return;
    const data = event.data;
    if (!data || data.source !== 'altsatir-web') return;
    if (data.type === 'altsatir-web-ready') {
      lastDeliveredAt = 0;
      deliverIfPending();
    } else if (data.type === 'altsatir-import-ack') {
      chrome.storage?.local?.remove?.(STORAGE_KEY);
    }
  });

  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[STORAGE_KEY]?.newValue) {
        deliverIfPending();
      }
    });
  }

  deliverIfPending();
})();
