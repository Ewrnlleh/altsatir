(() => {
  const DEFAULT_ORIGIN = 'https://altsatir.vercel.app';
  const MAX_CUES = 10000;
  const MAX_CUE_TEXT = 2000;

  function decodeHtmlEntities(input) {
    if (typeof input !== 'string') return '';
    return input
      .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
        const cp = parseInt(hex, 16);
        return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
      })
      .replace(/&#(\d+);/g, (_, dec) => {
        const cp = parseInt(dec, 10);
        return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
      })
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&');
  }

  function cleanCueText(raw) {
    return decodeHtmlEntities(String(raw || ''))
      .replace(/<[^>]+>/g, ' ')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_CUE_TEXT);
  }

  function parseTimestampToSeconds(raw) {
    const text = String(raw || '').trim();
    const match = text.match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?$/);
    if (!match) return NaN;
    const hours = match[1] ? Number(match[1]) : 0;
    const mins = Number(match[2]);
    const secs = Number(match[3]);
    const ms = match[4] ? Number(match[4].padEnd(3, '0')) : 0;
    if (mins >= 60 && match[1]) return NaN;
    if (secs >= 60) return NaN;
    return Number((hours * 3600 + mins * 60 + secs + ms / 1000).toFixed(3));
  }

  function finalizeCues(list) {
    if (!Array.isArray(list) || !list.length) return [];
    const sorted = list
      .filter(c => c && typeof c.text === 'string' && c.text.trim() && Number.isFinite(c.start) && c.start >= 0)
      .map(c => ({
        start: Number(c.start.toFixed(3)),
        end: Number((Number.isFinite(c.end) && c.end > c.start ? c.end : c.start + 2.5).toFixed(3)),
        text: c.text.trim().slice(0, MAX_CUE_TEXT)
      }))
      .sort((a, b) => a.start - b.start)
      .slice(0, MAX_CUES);

    const merged = [];
    for (const cue of sorted) {
      const prev = merged[merged.length - 1];
      if (prev && Math.abs(prev.start - cue.start) < 0.05 && prev.text === cue.text) {
        prev.end = Math.max(prev.end, cue.end);
        continue;
      }
      if (prev && prev.end > cue.start && cue.start - prev.start >= 0.2) {
        prev.end = Number(cue.start.toFixed(3));
      }
      merged.push(cue);
    }
    return merged;
  }

  function parseYouTubeJson3(data) {
    if (!data || !Array.isArray(data.events)) return [];
    const raw = [];
    for (const ev of data.events) {
      if (!ev || !Array.isArray(ev.segs) || !Number.isFinite(Number(ev.tStartMs))) continue;
      const joined = ev.segs.map(seg => (seg && typeof seg.utf8 === 'string' ? seg.utf8 : '')).join('');
      const text = cleanCueText(joined);
      if (!text) continue;
      const start = Math.max(0, Number(ev.tStartMs) / 1000);
      const durMs = Number(ev.dDurationMs);
      const end = Number.isFinite(durMs) && durMs > 100 ? start + durMs / 1000 : start + 2.5;
      raw.push({ start, end, text });
    }
    return finalizeCues(raw);
  }

  function parseYouTubeXml(xml) {
    if (typeof xml !== 'string' || !xml.trim()) return [];
    const raw = [];
    const textTagRe = /<text\b([^>]*)>([\s\S]*?)<\/text>/gi;
    let m;
    while ((m = textTagRe.exec(xml)) !== null) {
      const attrs = m[1];
      const startMatch = attrs.match(/\bstart="([^"]+)"/i);
      const durMatch = attrs.match(/\bdur="([^"]+)"/i);
      const start = Number(startMatch?.[1]);
      const dur = Number(durMatch?.[1]);
      const text = cleanCueText(m[2]);
      if (!text || !Number.isFinite(start) || start < 0) continue;
      const end = Number.isFinite(dur) && dur > 0.1 ? start + dur : start + 2.5;
      raw.push({ start, end, text });
    }
    if (raw.length) return finalizeCues(raw);

    const pTagRe = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
    while ((m = pTagRe.exec(xml)) !== null) {
      const attrs = m[1];
      const tMatch = attrs.match(/\bt="(\d+)"/i);
      const dMatch = attrs.match(/\bd="(\d+)"/i);
      const tMs = Number(tMatch?.[1]);
      const dMs = Number(dMatch?.[1]);
      const text = cleanCueText(m[2]);
      if (!text || !Number.isFinite(tMs) || tMs < 0) continue;
      const start = tMs / 1000;
      const end = Number.isFinite(dMs) && dMs > 100 ? start + dMs / 1000 : start + 2.5;
      raw.push({ start, end, text });
    }
    return finalizeCues(raw);
  }

  function parseTranscriptSegments(items) {
    if (!Array.isArray(items) || !items.length) return [];
    const parsed = [];
    for (const item of items) {
      if (!item) continue;
      const start = typeof item.start === 'number' && Number.isFinite(item.start)
        ? item.start
        : parseTimestampToSeconds(item.timeText);
      const text = cleanCueText(item.text);
      if (!text || !Number.isFinite(start) || start < 0) continue;
      parsed.push({ start, text });
    }
    parsed.sort((a, b) => a.start - b.start);
    const cues = parsed.map((entry, idx) => {
      const next = parsed[idx + 1];
      // YouTube satırları 15 saniyeyi bulabiliyor. Kısa bir satırdan sonra gelen uzun sessizlik ise satıra katılmaz.
      const end = next && next.start > entry.start
        ? Math.min(next.start, entry.start + Math.max(6, entry.text.length * 0.12))
        : entry.start + Math.max(3, entry.text.length * 0.08);
      return {
        start: Number(entry.start.toFixed(3)),
        end: Number(Math.max(entry.start + 0.5, end).toFixed(3)),
        text: entry.text
      };
    });
    return finalizeCues(cues);
  }

  /** Türkçe harflerden Türkçeyi, Latin olmayan yazıdan başka dilleri ayırır; kalanı İngilizce sayar. */
  function textLanguage(text) {
    const count = pattern => (String(text).match(pattern) || []).length;
    const letters = count(/\p{L}/gu);
    if (count(/[ğĞşŞıİ]/g) > letters * 0.02) return 'tr';
    return count(/\p{Script=Latin}/gu) * 2 >= letters ? 'en' : 'other';
  }

  function cuesLanguage(cues) {
    return textLanguage(cues.slice(0, 200).map(cue => cue.text).join(' '));
  }

  /** Türkçe altyazı "İngilizce" diye aktarılmasın: Türkçeyse boş liste. */
  function englishOnly(cues) {
    return Array.isArray(cues) && cuesLanguage(cues) !== 'tr' ? cues : [];
  }

  /** "Transkripti göster" panelini dolduran cevaptaki satırlar. Kesin saniye, satıra dokununca gidilen yerden okunur. */
  function parseTranscriptPanelResponse(data) {
    const items = [];
    const visit = node => {
      if (!node || typeof node !== 'object') return;
      const row = node.macroMarkersPanelItemViewModel;
      const segment = row?.item?.timelineItemViewModel?.contentItems?.map(item => item?.transcriptSegmentViewModel).find(Boolean);
      if (segment) {
        items.push({
          start: row.onTap?.innertubeCommand?.watchEndpoint?.startTimeSeconds,
          timeText: segment.timestamp,
          text: segment.simpleText
        });
        return;
      }
      for (const child of Object.values(node)) visit(child);
    };
    visit(data);
    return parseTranscriptSegments(items);
  }

  /** YouTube, istenen dilde altyazı yoksa videonun kendi dilindekini verir. */
  async function requestYouTubeTranscript(videoId, language) {
    try {
      const response = await fetch('/youtubei/v1/get_panel?prettyPrint=false', {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          context: { client: { clientName: 'WEB', clientVersion: '2.20261222.00.00', hl: language } },
          panelId: 'PAmodern_transcript_view',
          params: btoa(`\xaa\x09\x0f\x0a\x0b${videoId}\x18\x01`)
        })
      });
      return response.ok ? parseTranscriptPanelResponse(await response.json()) : [];
    } catch {
      return [];
    }
  }

  /**
   * Videonun İngilizce ve Türkçe altyazısı. Panelin açık, altyazının (CC) görünür olması gerekmez.
   * noEnglish: video altyazılı ama İngilizcesi yok. Cevap alınamadıysa false kalır, çünkü o zaman bilinmiyor.
   */
  async function readYouTubeTranscripts(videoId) {
    if (!videoId) return { enCues: [], trCues: null, noEnglish: false };
    const answers = await Promise.all(['en', 'tr'].map(language => requestYouTubeTranscript(videoId, language)));
    const inLanguage = language => answers.find(cues => cues.length && cuesLanguage(cues) === language);
    const enCues = inLanguage('en') || [];
    return { enCues, trCues: inLanguage('tr') || null, noEnglish: answers[0].length > 0 && !enCues.length };
  }

  /** Sayfada açık duran transkript paneli; YouTube'un hem yeni hem eski düzeni. */
  function readTranscriptPanel(root) {
    const rows = [...root.querySelectorAll('transcript-segment-view-model, ytd-transcript-segment-renderer')];
    const textOf = (row, selector) => (row.querySelector(selector)?.textContent || '').trim();
    return parseTranscriptSegments(rows.map(row => ({
      timeText: textOf(row, '.ytwTranscriptSegmentViewModelTimestamp, .segment-timestamp'),
      text: textOf(row, '[role="text"], .segment-text')
    })));
  }

  function sliceAroundTime(cues, currentTime, radiusCount = 3) {
    if (!Array.isArray(cues) || !cues.length) return [];
    const t = Number.isFinite(Number(currentTime)) ? Number(currentTime) : 0;
    const radius = Math.max(0, Math.min(20, Math.floor(Number(radiusCount) || 0)));
    let activeIdx = cues.findIndex(c => t >= c.start && t <= c.end);
    if (activeIdx < 0) {
      activeIdx = 0;
      for (let i = 0; i < cues.length; i++) {
        if (cues[i].start <= t) activeIdx = i;
        else break;
      }
    }
    const from = Math.max(0, activeIdx - radius);
    const to = Math.min(cues.length, activeIdx + radius + 1);
    return cues.slice(from, to);
  }

  function formatSrtTime(seconds) {
    const safe = Math.max(0, Number(seconds) || 0);
    const totalMs = Math.round(safe * 1000);
    const ms = totalMs % 1000;
    const totalSecs = Math.floor(totalMs / 1000);
    const s = totalSecs % 60;
    const totalMins = Math.floor(totalSecs / 60);
    const m = totalMins % 60;
    const h = Math.floor(totalMins / 60);
    const pad = (n, len = 2) => String(n).padStart(len, '0');
    return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
  }

  function cuesToSrt(cues) {
    if (!Array.isArray(cues) || !cues.length) return '';
    return cues
      .map((cue, idx) => `${idx + 1}\n${formatSrtTime(cue.start)} --> ${formatSrtTime(cue.end)}\n${cue.text}`)
      .join('\n\n') + '\n';
  }

  function extractYouTubeVideoId(rawUrl) {
    try {
      const parsed = new URL(String(rawUrl || '').trim());
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
      const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
      let candidate = '';
      if (host === 'youtu.be') {
        candidate = parsed.pathname.split('/').filter(Boolean)[0] || '';
      } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
        candidate = parsed.searchParams.get('v') || '';
        if (!candidate) {
          const match = parsed.pathname.match(/^\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{11})(?:[/?#]|$)/);
          if (match) candidate = match[1];
        }
      }
      return /^[A-Za-z0-9_-]{11}$/.test(candidate) ? candidate : '';
    } catch {
      return '';
    }
  }

  function sanitizeTargetOrigin(rawUrl) {
    try {
      const parsed = new URL(String(rawUrl || '').trim());
      if (parsed.protocol === 'https:' && parsed.hostname === 'altsatir.vercel.app') {
        return parsed.origin;
      }
      if (parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
        return parsed.origin;
      }
    } catch {
      // fall back to default
    }
    return DEFAULT_ORIGIN;
  }

  function appendToClipBasket(existingList, capture) {
    const list = Array.isArray(existingList) ? existingList.slice(-199) : [];
    if (!capture) return list;
    const around = Array.isArray(capture.enCues) && capture.enCues.length
      ? sliceAroundTime(capture.enCues, capture.currentTime, 0)
      : [];
    const activeCue = around[0] || null;
    const text = cleanCueText(activeCue?.text || capture.activeText || '');
    if (!text) return list;
    const norm = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
    if (list.some(item => norm(item?.text) === norm(text))) return list;

    let trText = '';
    if (activeCue && Array.isArray(capture.trCues) && capture.trCues.length) {
      const mid = (activeCue.start + activeCue.end) / 2;
      const trHit = sliceAroundTime(capture.trCues, mid, 0)[0];
      if (trHit && Math.abs(((trHit.start + trHit.end) / 2) - mid) <= 4) {
        trText = cleanCueText(trHit.text);
      }
    }
    list.push({
      title: String(capture.title || 'Video').trim().slice(0, 140),
      text,
      trText,
      addedAt: Date.now()
    });
    return list.slice(-200);
  }

  function basketToImportPayload(items) {
    const clean = (Array.isArray(items) ? items : [])
      .filter(item => item && typeof item.text === 'string' && item.text.trim())
      .slice(0, 200);
    if (!clean.length) return null;
    const enCues = clean.map((item, idx) => ({
      start: idx * 10,
      end: idx * 10 + 3.5,
      text: cleanCueText(item.text)
    }));
    const hasTr = clean.some(item => typeof item.trText === 'string' && item.trText.trim());
    const trCues = hasTr
      ? clean.map((item, idx) => ({
          start: idx * 10,
          end: idx * 10 + 3.5,
          text: cleanCueText(item.trText || '')
        })).filter(c => c.text)
      : null;
    return {
      title: `Replik Sepeti (${enCues.length} cümle)`,
      enCues,
      trCues: trCues?.length ? trCues : null,
      syntheticTime: true,
      youtubeVideoId: ''
    };
  }

  const api = {
    DEFAULT_ORIGIN,
    decodeHtmlEntities,
    cleanCueText,
    parseTimestampToSeconds,
    parseYouTubeJson3,
    parseYouTubeXml,
    parseTranscriptSegments,
    textLanguage,
    englishOnly,
    readYouTubeTranscripts,
    readTranscriptPanel,
    sliceAroundTime,
    formatSrtTime,
    cuesToSrt,
    extractYouTubeVideoId,
    sanitizeTargetOrigin,
    appendToClipBasket,
    basketToImportPayload
  };

  globalThis.AltSatirCaptureCore = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})();
