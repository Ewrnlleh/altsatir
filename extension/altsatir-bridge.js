(() => {
  const STORAGE_KEY = 'altsatirPendingImport';
  const MAX_AGE_MS = 5 * 60 * 1000;
  let lastDeliveredKey = '';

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
      const deliveryKey = String(record.importId || createdAt);
      if (deliveryKey === lastDeliveredKey) return;
      lastDeliveredKey = deliveryKey;
      window.postMessage({
        source: 'altsatir-extension',
        type: 'import-subtitles',
        importId: typeof record.importId === 'string' ? record.importId : '',
        payload: record.payload
      }, window.location.origin);
    });
  }

  window.addEventListener('message', event => {
    if (event.origin !== window.location.origin || event.source !== window) return;
    const data = event.data;
    if (!data || data.source !== 'altsatir-web') return;
    if (data.type === 'altsatir-web-ready') {
      lastDeliveredKey = '';
      deliverIfPending();
    } else if (data.type === 'altsatir-import-ack') {
      if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
      const ackId = typeof data.importId === 'string' ? data.importId : '';
      chrome.storage.local.get(STORAGE_KEY, result => {
        const current = result?.[STORAGE_KEY];
        if (!current) return;
        if (!current.importId || !ackId || current.importId === ackId) {
          chrome.storage.local.remove(STORAGE_KEY);
        }
      });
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
