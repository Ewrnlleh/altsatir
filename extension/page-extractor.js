(() => {
  const core = globalThis.AltSatirCaptureCore;

  function cleanPageTitle() {
    const raw = (document.title || '')
      .replace(/^\(\d+\)\s*/, '')
      .replace(/\s*-\s*YouTube$/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    return raw || 'Video Sahnesi';
  }

  function getActiveVideoTime() {
    const videos = [...document.querySelectorAll('video')];
    const playing = videos.find(v => !v.paused && Number.isFinite(v.currentTime));
    const chosen = playing || videos[0];
    return chosen && Number.isFinite(chosen.currentTime) ? Number(chosen.currentTime.toFixed(3)) : 0;
  }

  function extractLiveCaptionText() {
    const ytSegments = [...document.querySelectorAll('.ytp-caption-segment')]
      .map(node => (node.textContent || '').trim())
      .filter(Boolean);
    if (ytSegments.length) return ytSegments.join(' ').replace(/\s+/g, ' ').trim();

    const generic = document.querySelector('[data-uia="player-timedtext"], .vjs-text-track-display, .shaka-text-container');
    const text = (generic?.textContent || '').replace(/\s+/g, ' ').trim();
    return text;
  }

  function extractJsonArrayAfterMarker(source, marker) {
    const idx = source.indexOf(marker);
    if (idx < 0) return null;
    const start = source.indexOf('[', idx + marker.length);
    if (start < 0) return null;
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < source.length && i - start < 200000; i++) {
      const ch = source[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === '[') {
        depth++;
      } else if (ch === ']') {
        depth--;
        if (depth === 0) {
          try {
            return JSON.parse(source.slice(start, i + 1));
          } catch {
            return null;
          }
        }
      }
    }
    return null;
  }

  function isAllowedCaptionUrl(rawUrl) {
    try {
      const parsed = new URL(rawUrl, location.origin);
      return parsed.protocol === 'https:' &&
        (parsed.hostname === 'www.youtube.com' || parsed.hostname === 'm.youtube.com' || parsed.origin === location.origin);
    } catch {
      return false;
    }
  }

  async function fetchYouTubeTrackCues(baseUrl, extraParams = {}) {
    if (!core || !isAllowedCaptionUrl(baseUrl)) return [];
    try {
      const url = new URL(baseUrl, location.origin);
      url.searchParams.set('fmt', 'json3');
      for (const [key, val] of Object.entries(extraParams)) {
        if (val) url.searchParams.set(key, val);
      }
      const res = await fetch(url.toString(), { credentials: 'same-origin' });
      if (res.ok) {
        const text = await res.text();
        if (text.trim().startsWith('{')) {
          const cues = core.parseYouTubeJson3(JSON.parse(text));
          if (cues.length) return cues;
        } else if (text.includes('<text') || text.includes('<p')) {
          const cues = core.parseYouTubeXml(text);
          if (cues.length) return cues;
        }
      }
    } catch {
      // fall through to XML
    }
    try {
      const url = new URL(baseUrl, location.origin);
      url.searchParams.delete('fmt');
      for (const [key, val] of Object.entries(extraParams)) {
        if (val) url.searchParams.set(key, val);
      }
      const res = await fetch(url.toString(), { credentials: 'same-origin' });
      if (res.ok) {
        const xml = await res.text();
        return core.parseYouTubeXml(xml);
      }
    } catch {
      return [];
    }
    return [];
  }

  function pickTrackByLang(tracks, prefix) {
    const matching = tracks.filter(t => typeof t?.languageCode === 'string' && t.languageCode.toLowerCase().startsWith(prefix));
    if (!matching.length) return null;
    const manual = matching.find(t => t.kind !== 'asr');
    return manual || matching[0];
  }

  async function extractYouTubeCaptionTracks() {
    if (!/(^|\.)youtube\.com$/i.test(location.hostname)) return null;
    const videoId = core && typeof core.extractYouTubeVideoId === 'function'
      ? core.extractYouTubeVideoId(location.href)
      : (new URL(location.href).searchParams.get('v') || '');
    let tracks = null;

    const scripts = [...document.querySelectorAll('script')];
    for (const s of scripts) {
      const txt = s.textContent || '';
      if (!txt.includes('"captionTracks"')) continue;
      if (videoId && !txt.includes(`"videoId":"${videoId}"`)) continue;
      const parsed = extractJsonArrayAfterMarker(txt, '"captionTracks":');
      if (Array.isArray(parsed) && parsed.length) {
        tracks = parsed;
        break;
      }
    }

    if (!tracks && videoId) {
      try {
        const watchUrl = `${location.origin}/watch?v=${encodeURIComponent(videoId)}`;
        const html = await fetch(watchUrl, { credentials: 'same-origin' }).then(r => (r.ok ? r.text() : ''));
        if (html) {
          const parsed = extractJsonArrayAfterMarker(html, '"captionTracks":');
          if (Array.isArray(parsed) && parsed.length) tracks = parsed;
        }
      } catch {
        tracks = null;
      }
    }

    if (!Array.isArray(tracks) || !tracks.length) return null;
    const enTrack = pickTrackByLang(tracks, 'en') || tracks[0];
    const trTrack = pickTrackByLang(tracks, 'tr');
    const enCues = enTrack?.baseUrl ? await fetchYouTubeTrackCues(enTrack.baseUrl) : [];
    let trCues = null;
    if (trTrack?.baseUrl && trTrack !== enTrack) {
      const fetchedTr = await fetchYouTubeTrackCues(trTrack.baseUrl);
      if (fetchedTr.length) trCues = fetchedTr;
    } else if (enTrack?.baseUrl && enTrack.isTranslatable && enTrack.languageCode?.toLowerCase().startsWith('en')) {
      const translatedTr = await fetchYouTubeTrackCues(enTrack.baseUrl, { tlang: 'tr' });
      if (translatedTr.length) trCues = translatedTr;
    }

    if (!enCues.length) return null;
    return {
      enCues,
      trCues,
      source: enTrack.kind === 'asr' ? 'youtube-asr' : 'youtube-track'
    };
  }

  function extractHtml5TextTracks() {
    const videos = [...document.querySelectorAll('video')];
    if (!videos.length || !core) return null;
    const toCues = track => {
      const raw = [];
      const cues = track?.cues ? [...track.cues] : [];
      for (const cue of cues) {
        const text = core.cleanCueText(cue.text || '');
        if (!text || !Number.isFinite(cue.startTime)) continue;
        const start = Number(cue.startTime);
        const end = Number.isFinite(cue.endTime) && cue.endTime > start ? Number(cue.endTime) : start + 2.5;
        raw.push({ start, end, text });
      }
      return raw;
    };

    let enCues = [];
    let trCues = null;
    for (const video of videos) {
      const list = video.textTracks ? [...video.textTracks] : [];
      for (const track of list) {
        const lang = (track.language || '').toLowerCase();
        if (track.mode === 'disabled') {
          try { track.mode = 'hidden'; } catch { /* ignore */ }
        }
        const cues = toCues(track);
        if (!cues.length) continue;
        if (lang.startsWith('tr') && !trCues) {
          trCues = cues;
        } else if (lang.startsWith('en') && !enCues.length) {
          enCues = cues;
        } else if (!enCues.length) {
          enCues = cues;
        }
      }
    }
    if (!enCues.length) return null;
    return { enCues, trCues, source: 'html5-texttrack' };
  }

  globalThis.__altsatirExtractSubtitles = async function extractSubtitlesFromPage() {
    const title = cleanPageTitle();
    const currentTime = getActiveVideoTime();
    const liveText = extractLiveCaptionText();
    const activeText = core.textLanguage(liveText) === 'tr' ? '' : liveText;
    const youtubeVideoId = core && typeof core.extractYouTubeVideoId === 'function'
      ? core.extractYouTubeVideoId(location.href)
      : '';

    const onYouTube = /(^|\.)youtube\.com$/i.test(location.hostname);
    if (onYouTube) {
      const { enCues, trCues, noEnglish } = await core.readYouTubeTranscripts(youtubeVideoId);
      if (enCues.length) {
        return { ok: true, title, currentTime, enCues, trCues, activeText, youtubeVideoId, source: 'youtube-track' };
      }
      if (noEnglish) {
        return { ok: false, reason: 'no-english', title, currentTime, enCues: [], trCues: null, activeText: '', youtubeVideoId: '', source: 'none' };
      }
    }

    const ytTracks = await extractYouTubeCaptionTracks();
    if (core.englishOnly(ytTracks?.enCues).length) {
      return {
        ok: true,
        title,
        currentTime,
        enCues: ytTracks.enCues,
        trCues: ytTracks.trCues,
        activeText,
        youtubeVideoId,
        source: ytTracks.source
      };
    }

    const panelCues = core.englishOnly(core.readTranscriptPanel(document));
    if (panelCues.length) {
      return {
        ok: true,
        title,
        currentTime,
        enCues: panelCues,
        trCues: null,
        activeText,
        youtubeVideoId,
        source: 'youtube-transcript-panel'
      };
    }

    const html5 = extractHtml5TextTracks();
    if (core.englishOnly(html5?.enCues).length) {
      return {
        ok: true,
        title,
        currentTime,
        enCues: html5.enCues,
        trCues: html5.trCues,
        activeText,
        youtubeVideoId,
        source: html5.source
      };
    }

    if (activeText) {
      return {
        ok: true,
        title,
        currentTime,
        enCues: [{ start: currentTime, end: currentTime + 3.5, text: activeText }],
        trCues: null,
        activeText,
        youtubeVideoId,
        source: 'live-caption'
      };
    }

    return {
      ok: false,
      title,
      currentTime,
      enCues: [],
      trCues: null,
      activeText: '',
      youtubeVideoId: '',
      source: 'none'
    };
  };
})();
