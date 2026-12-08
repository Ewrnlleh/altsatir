(() => {
  const MAX_META_BYTES = 32 * 1024 * 1024;
  const MAX_TRACKS_BYTES = 16 * 1024 * 1024;
  const MAX_SAMPLE_BYTES = 2 * 1024 * 1024;
  const MAX_DECOMPRESSED_BYTES = 64 * 1024;
  const CHUNK_SIZE = 2 * 1024 * 1024;
  const YIELD_STEP_BYTES = 16 * 1024 * 1024;
  const COALESCE_GAP = 32 * 1024;
  const COALESCE_MAX = 256 * 1024;

  const utf8Decoder = new TextDecoder('utf-8');

  const OTHER_LANG_RE = /^(?:es|spa|fr|fre|fra|de|ger|deu|it|ita|pt|por|ru|rus|ar|ara|ja|jpn|ko|kor|zh|chi|zho|nl|dut|nld|pl|pol|sv|swe|no|nor|nob|nno|da|dan|fi|fin|el|gre|ell|he|heb|hi|hin|hu|hun|cs|cze|ces|ro|rum|ron|uk|ukr|vi|vie|th|tha|id|ind|bg|bul|hr|hrv|sr|srp|sk|slo|slk|sl|slv|fa|per|fas|ms|may|msa|et|est|lv|lav|lt|lit|ca|cat|eu|eus|baq|gl|glg|is|isl|ice|mk|mkd|mac|sq|sqi|alb|bs|bos|az|aze|tl|tgl|fil|bn|ben|ta|tam|te|tel|ml|mal|ur|urd)(?:$|[-_])/i;
  const OTHER_TRACK_NAME_RE = /(?:^|[\s._\-\[\]()/:])(spanish|español|espanol|french|français|francais|german|deutsch|portuguese|português|portugues|brazil(?:ian)?|italian|italiano|russian|русский|arabic|japanese|korean|chinese|mandarin|cantonese|dutch|nederlands|polish|polski|swedish|svenska|norwegian|norsk|bokmål|danish|dansk|finnish|suomi|hungarian|magyar|czech|čeština|romanian|română|romana|greek|hebrew|hindi|indonesian|malay|vietnamese|thai|ukrainian|croatian|serbian|bulgarian|slovak|slovenian|estonian|latvian|lithuanian|catalan|basque|galician|icelandic|persian|farsi|tagalog|filipino)(?:$|[\s._\-\[\]()/:])/i;
  const EN_LANG_RE = /^(?:en|eng|english)(?:$|[-_])/i;
  const TR_LANG_RE = /^(?:tr|tur|turkish|turkce|türkçe)(?:$|[-_])/i;
  const FOREIGN_SCRIPT_OR_ACCENT_RE = /[\u0400-\u04FF\u0600-\u06FF\u0370-\u03FF\u0590-\u05FF\u0E00-\u0E7F\u0900-\u097F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AFáéíóúàèìòùäëïÿñãõßæøåąćęłńśźżčďěňřšťůžăț¿¡]/g;

  const MKV_TEXT_CODECS = {
    'S_TEXT/UTF8': 'srt',
    'S_UTF8': 'srt',
    'S_TEXT/ASCII': 'srt',
    'S_TEXT/ASS': 'ass',
    'S_TEXT/SSA': 'ass',
    'S_ASS': 'ass',
    'S_SSA': 'ass',
    'S_TEXT/WEBVTT': 'vtt',
    'S_WEBVTT': 'vtt'
  };
  const MKV_BITMAP_CODECS = new Set(['S_HDMV/PGS', 'S_VOBSUB', 'S_DVBSUB', 'S_HDMV/TEXTST']);
  const MP4_TEXT_CODECS = new Set(['tx3g', 'text', 'wvtt', 'stpp']);
  const MP4_BITMAP_CODECS = new Set(['mp4s', 'c608', 'c708']);
  const MP4_TOP_BOXES = new Set(['ftyp', 'moov', 'mdat', 'free', 'skip', 'wide', 'pnot', 'styp', 'uuid']);
  const MKV_SEGMENT_CHILDREN = new Set([0x1f43b675, 0x1c53bb6b, 0x1254c367, 0x1043a770, 0x1941a469, 0x1654ae6b, 0x1549a966, 0x114d9b74]);

  function classifyMkvAudioCodec(codecId) {
    const c = String(codecId || '').toUpperCase().trim();
    if (!c) return { supported: true, label: '' };
    if (c === 'A_AC3') return { supported: false, label: 'Dolby AC3' };
    if (c === 'A_EAC3') return { supported: false, label: 'Dolby E-AC3' };
    if (c === 'A_DTS' || c.startsWith('A_DTS/')) return { supported: false, label: 'DTS' };
    if (c === 'A_TRUEHD') return { supported: false, label: 'Dolby TrueHD' };
    if (c === 'A_MLP') return { supported: false, label: 'MLP' };
    if (/^A_(?:AAC|OPUS|VORBIS|MPEG\/L|FLAC|PCM\/|ALAC)/.test(c)) return { supported: true, label: '' };
    return { supported: true, label: '' };
  }

  function classifyMp4AudioCodec(fourcc) {
    const c = String(fourcc || '').toLowerCase().trim();
    if (!c) return { supported: true, label: '' };
    if (c === 'ac-3') return { supported: false, label: 'Dolby AC3' };
    if (c === 'ec-3') return { supported: false, label: 'Dolby E-AC3' };
    if (c === 'dtsc' || c === 'dtsh' || c === 'dtsl' || c === 'dtse') return { supported: false, label: 'DTS' };
    if (c === 'mlpa') return { supported: false, label: 'Dolby TrueHD' };
    return { supported: true, label: '' };
  }

  function yieldStep() {
    if (typeof yieldToBrowser === 'function') return yieldToBrowser();
    if (globalThis.scheduler?.yield) return globalThis.scheduler.yield();
    return new Promise(resolve => setTimeout(resolve, 0));
  }

  function createReader(file) {
    let cachedBuffer = null;
    let knownSize = Number.isFinite(file?.size) && file.size >= 0 ? file.size : null;

    async function ensureBuffer() {
      if (!cachedBuffer) {
        if (typeof file?.arrayBuffer !== 'function') return new Uint8Array(0);
        cachedBuffer = new Uint8Array(await file.arrayBuffer());
        knownSize = cachedBuffer.byteLength;
      }
      return cachedBuffer;
    }

    return {
      async size() {
        if (knownSize !== null) return knownSize;
        const buf = await ensureBuffer();
        return buf.byteLength;
      },
      async read(start, length) {
        if (length <= 0 || start < 0) return new Uint8Array(0);
        const total = await this.size();
        if (start >= total) return new Uint8Array(0);
        const end = Math.min(total, start + length);
        if (typeof file?.slice === 'function') {
          const slice = file.slice(start, end);
          if (slice && typeof slice.arrayBuffer === 'function') {
            return new Uint8Array(await slice.arrayBuffer());
          }
        }
        const buf = await ensureBuffer();
        return buf.subarray(start, end);
      }
    };
  }

  function readAscii(bytes, offset, length) {
    let out = '';
    const end = Math.min(bytes.length, offset + length);
    for (let i = offset; i < end; i++) {
      const code = bytes[i];
      if (code === 0) break;
      out += String.fromCharCode(code);
    }
    return out;
  }

  function readFourCC(bytes, offset) {
    if (offset + 4 > bytes.length) return '';
    return String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
  }

  function readU16BE(bytes, offset) {
    return (bytes[offset] << 8) | bytes[offset + 1];
  }

  function readI16BE(bytes, offset) {
    const v = (bytes[offset] << 8) | bytes[offset + 1];
    return v & 0x8000 ? v - 0x10000 : v;
  }

  function readU32BE(bytes, offset) {
    return (
      bytes[offset] * 0x1000000 +
      ((bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3])
    );
  }

  function readI32BE(bytes, offset) {
    const u = readU32BE(bytes, offset);
    return u >= 0x80000000 ? u - 0x100000000 : u;
  }

  function readU64BE(bytes, offset) {
    const hi = readU32BE(bytes, offset);
    const lo = readU32BE(bytes, offset + 4);
    return hi * 4294967296 + lo;
  }

  function readI64BE(bytes, offset) {
    const hi = readI32BE(bytes, offset);
    const lo = readU32BE(bytes, offset + 4);
    return hi * 4294967296 + lo;
  }

  function readUint(bytes, offset, length) {
    let value = 0;
    const end = Math.min(bytes.length, offset + length);
    for (let i = offset; i < end; i++) {
      value = value * 256 + bytes[i];
    }
    return value;
  }

  function readEbmlId(bytes, pos) {
    if (pos >= bytes.length) return null;
    const b0 = bytes[pos];
    if (b0 === 0) return null;
    let length = 0;
    if (b0 & 0x80) length = 1;
    else if (b0 & 0x40) length = 2;
    else if (b0 & 0x20) length = 3;
    else if (b0 & 0x10) length = 4;
    else return null;
    if (pos + length > bytes.length) return null;
    let id = 0;
    for (let i = 0; i < length; i++) id = id * 256 + bytes[pos + i];
    return { id, length };
  }

  function readEbmlSize(bytes, pos) {
    if (pos >= bytes.length) return null;
    const b0 = bytes[pos];
    if (b0 === 0) return null;
    let length = 0;
    for (let bit = 7; bit >= 0; bit--) {
      if (b0 & (1 << bit)) {
        length = 8 - bit;
        break;
      }
    }
    if (!length || pos + length > bytes.length) return null;
    const mask = (1 << (8 - length)) - 1;
    let value = BigInt(b0 & mask);
    let allOnes = (b0 & mask) === mask;
    for (let i = 1; i < length; i++) {
      const byte = bytes[pos + i];
      value = (value << 8n) | BigInt(byte);
      if (byte !== 0xff) allOnes = false;
    }
    return { size: allOnes ? -1 : Number(value), length, unknown: allOnes };
  }

  function readEbmlElementHeader(bytes, pos) {
    const idInfo = readEbmlId(bytes, pos);
    if (!idInfo) return null;
    const sizeInfo = readEbmlSize(bytes, pos + idInfo.length);
    if (!sizeInfo) return null;
    return {
      id: idInfo.id,
      size: sizeInfo.size,
      unknown: sizeInfo.unknown,
      headerLength: idInfo.length + sizeInfo.length
    };
  }

  function decodeUtf8Text(bytes) {
    if (!bytes?.length) return '';
    if (bytes.length >= 2) {
      if (bytes[0] === 0xfe && bytes[1] === 0xff) {
        try { return new TextDecoder('utf-16be').decode(bytes); } catch { /* fall through */ }
      }
      if (bytes[0] === 0xff && bytes[1] === 0xfe) {
        try { return new TextDecoder('utf-16le').decode(bytes); } catch { /* fall through */ }
      }
    }
    if (typeof globalThis.SubtitleCodec?.decode === 'function') {
      try { return globalThis.SubtitleCodec.decode(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)); }
      catch { /* fall through */ }
    }
    return utf8Decoder.decode(bytes);
  }

  async function decompressZlib(bytes) {
    if (typeof DecompressionStream !== 'function' || typeof Blob !== 'function' || typeof Response !== 'function') {
      return null;
    }
    try {
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
      const reader = stream.getReader();
      const chunks = [];
      let total = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > MAX_DECOMPRESSED_BYTES) {
            await reader.cancel();
            return null;
          }
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }
      const merged = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      return merged;
    } catch {
      return null;
    }
  }

  async function decodeTrackBytes(bytes, track) {
    let payload = bytes;
    if (track?.compAlgo === 3 && track.compSettings?.length) {
      const merged = new Uint8Array(track.compSettings.length + bytes.length);
      merged.set(track.compSettings, 0);
      merged.set(bytes, track.compSettings.length);
      payload = merged;
    } else if (track?.compAlgo === 0) {
      const inflated = await decompressZlib(bytes);
      if (!inflated) return '';
      payload = inflated;
    }
    return decodeUtf8Text(payload);
  }

  function decodeEntities(text) {
    if (typeof globalThis.StudyTools?.decodeEntities === 'function') {
      return globalThis.StudyTools.decodeEntities(text);
    }
    return text;
  }

  function extractAssBlockText(line, assTextCol) {
    const trimmed = String(line || '').trim();
    if (!trimmed) return '';
    let body = trimmed;
    let commaCount = assTextCol;
    if (/^Dialogue:/i.test(trimmed)) {
      body = trimmed.slice(9).trim();
      commaCount = 9;
    }
    let pos = 0;
    let found = 0;
    while (found < commaCount) {
      const comma = body.indexOf(',', pos);
      if (comma < 0) break;
      pos = comma + 1;
      found++;
    }
    return found === commaCount ? body.slice(pos) : body;
  }

  function cleanCueText(raw, format, assTextCol = 8) {
    const limits = globalThis.StudyTools?.limits || { cueText: 1000 };
    const textLimit = limits.cueText || 1000;
    const rawStr = String(raw || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
    if (!rawStr) return '';

    let working = rawStr;
    if (format === 'ass') {
      const pieces = rawStr.split('\n').map(line => extractAssBlockText(line, assTextCol)).filter(Boolean);
      working = pieces.join(' ');
      if (working.length > textLimit * 4) working = working.slice(0, textLimit * 4);
      working = working
        .replace(/\{[^}]*\\p[1-9][^}]*\}[^{]*(?:\{[^}]*\\p0[^}]*\})?/g, ' ')
        .replace(/\{[^{}]*\}/g, '')
        .replace(/<[^<>]*>/g, '')
        .replace(/\\[NnHh]/g, ' ');
    } else {
      if (working.length > textLimit * 4) working = working.slice(0, textLimit * 4);
      working = working
        .replace(/<[^<>]*>/g, '')
        .replace(/\{\\[^{}]*\}/g, '')
        .replace(/\\[NnHh]/g, ' ');
    }

    const cleaned = decodeEntities(working).replace(/\s+/g, ' ').trim();
    if (!cleaned) return '';
    return cleaned.length > textLimit ? cleaned.slice(0, textLimit).trim() : cleaned;
  }

  function parseAssTextColFromPrivate(codecPrivateBytes) {
    if (!codecPrivateBytes?.length) return 8;
    const header = decodeUtf8Text(codecPrivateBytes);
    const lines = header.replace(/\r\n?/g, '\n').split('\n');
    let inEvents = false;
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (/^\[.+\]$/.test(line)) {
        inEvents = /^\[Events\]$/i.test(line);
        continue;
      }
      if (inEvents && /^Format:/i.test(line)) {
        const fields = line.slice(7).split(',').map(f => f.trim().toLowerCase());
        const textIdx = fields.indexOf('text');
        if (textIdx >= 0) {
          if (fields[0] === 'readorder') return textIdx;
          const hasStart = fields.includes('start');
          const hasEnd = fields.includes('end');
          if (hasStart && hasEnd) return Math.max(0, textIdx - 1);
          return textIdx;
        }
      }
    }
    return 8;
  }

  function parseMatroskaBlockFrames(blockBytes) {
    if (!blockBytes || blockBytes.length < 4) return null;
    const trackVint = readEbmlSize(blockBytes, 0);
    if (!trackVint || trackVint.unknown) return null;
    const headerLen = trackVint.length + 3;
    if (headerLen > blockBytes.length) return null;
    const relTime = readI16BE(blockBytes, trackVint.length);
    const flags = blockBytes[trackVint.length + 2];
    const lacing = (flags >> 1) & 0x03;

    if (lacing === 0) {
      return { trackNumber: trackVint.size, relTime, frames: [blockBytes.subarray(headerLen)] };
    }
    if (headerLen >= blockBytes.length) return null;
    const frameCount = blockBytes[headerLen] + 1;
    let pos = headerLen + 1;
    const sizes = [];

    if (lacing === 1) {
      // Xiph lacing
      for (let i = 0; i < frameCount - 1; i++) {
        let size = 0;
        while (pos < blockBytes.length) {
          const v = blockBytes[pos++];
          size += v;
          if (v !== 255) break;
        }
        sizes.push(size);
      }
    } else if (lacing === 3) {
      // Fixed-size lacing
      const remaining = blockBytes.length - pos;
      const each = Math.floor(remaining / frameCount);
      for (let i = 0; i < frameCount - 1; i++) sizes.push(each);
    } else if (lacing === 2) {
      // EBML lacing
      let prev = 0;
      for (let i = 0; i < frameCount - 1; i++) {
        const vint = readEbmlSize(blockBytes, pos);
        if (!vint || vint.unknown) return null;
        pos += vint.length;
        if (i === 0) {
          prev = vint.size;
        } else {
          const bias = Math.pow(2, 7 * vint.length - 1) - 1;
          prev += vint.size - bias;
        }
        if (prev < 0) return null;
        sizes.push(prev);
      }
    }

    const frames = [];
    for (const sz of sizes) {
      if (pos + sz > blockBytes.length) break;
      frames.push(blockBytes.subarray(pos, pos + sz));
      pos += sz;
    }
    if (pos < blockBytes.length) frames.push(blockBytes.subarray(pos));
    return { trackNumber: trackVint.size, relTime, frames };
  }

  function parseMatroskaSeekHead(bytes, segmentDataStart, seekTargets) {
    let pos = 0;
    while (pos < bytes.length) {
      const head = readEbmlElementHeader(bytes, pos);
      if (!head || head.unknown) break;
      const dataStart = pos + head.headerLength;
      const end = Math.min(bytes.length, dataStart + head.size);
      if (end <= pos) break;
      if (head.id === 0x4dbb) {
        let seekId = null;
        let seekPos = null;
        let inner = dataStart;
        while (inner < end) {
          const sub = readEbmlElementHeader(bytes, inner);
          if (!sub || sub.unknown) break;
          const sStart = inner + sub.headerLength;
          const sEnd = Math.min(end, sStart + sub.size);
          if (sEnd <= inner) break;
          if (sub.id === 0x53ab && sub.size >= 1 && sub.size <= 4) {
            seekId = readUint(bytes, sStart, sub.size);
          } else if (sub.id === 0x53ac && sub.size >= 1 && sub.size <= 8) {
            seekPos = readUint(bytes, sStart, sub.size);
          }
          inner = sEnd;
        }
        if (seekId !== null && seekPos !== null && !seekTargets.has(seekId)) {
          seekTargets.set(seekId, segmentDataStart + seekPos);
        }
      }
      pos = end;
    }
  }

  function parseMatroskaInfo(bytes) {
    let timestampScale = 1000000;
    let pos = 0;
    while (pos < bytes.length) {
      const head = readEbmlElementHeader(bytes, pos);
      if (!head || head.unknown) break;
      const dataStart = pos + head.headerLength;
      const end = Math.min(bytes.length, dataStart + head.size);
      if (end <= pos) break;
      if (head.id === 0x2ad7b1 && head.size >= 1 && head.size <= 8) {
        const val = readUint(bytes, dataStart, head.size);
        if (val > 0) timestampScale = val;
      }
      pos = end;
    }
    return timestampScale;
  }

  function parseContentEncodings(bytes) {
    let encrypted = false;
    let compAlgo = null;
    let compSettings = null;
    let pos = 0;
    while (pos < bytes.length) {
      const enc = readEbmlElementHeader(bytes, pos);
      if (!enc || enc.unknown) break;
      const eStart = pos + enc.headerLength;
      const eEnd = Math.min(bytes.length, eStart + enc.size);
      if (eEnd <= pos) break;
      if (enc.id === 0x6240) {
        let inner = eStart;
        while (inner < eEnd) {
          const sub = readEbmlElementHeader(bytes, inner);
          if (!sub || sub.unknown) break;
          const sStart = inner + sub.headerLength;
          const sEnd = Math.min(eEnd, sStart + sub.size);
          if (sEnd <= inner) break;
          if (sub.id === 0x5035) {
            encrypted = true;
          } else if (sub.id === 0x5034) {
            compAlgo = 0;
            let cPos = sStart;
            while (cPos < sEnd) {
              const cSub = readEbmlElementHeader(bytes, cPos);
              if (!cSub || cSub.unknown) break;
              const cData = cPos + cSub.headerLength;
              const cEnd = Math.min(sEnd, cData + cSub.size);
              if (cEnd <= cPos) break;
              if (cSub.id === 0x4254) compAlgo = readUint(bytes, cData, cSub.size);
              else if (cSub.id === 0x4255) compSettings = bytes.slice(cData, cEnd);
              cPos = cEnd;
            }
          }
          inner = sEnd;
        }
      }
      pos = eEnd;
    }
    return { encrypted, compAlgo, compSettings };
  }

  function parseMatroskaTracks(bytes) {
    const textTracks = new Map();
    let sawBitmap = false;
    let audioCount = 0;
    let supportedAudioCount = 0;
    const unsupportedAudio = new Set();
    let pos = 0;
    while (pos < bytes.length) {
      const head = readEbmlElementHeader(bytes, pos);
      if (!head || head.unknown) break;
      const dataStart = pos + head.headerLength;
      const end = Math.min(bytes.length, dataStart + head.size);
      if (end <= pos) break;
      if (head.id === 0xae) {
        const entry = {
          trackNumber: 0,
          trackType: 0,
          codecId: '',
          language: 'eng',
          languageBcp47: '',
          name: '',
          isDefault: false,
          forced: false,
          codecPrivate: null,
          encrypted: false,
          compAlgo: null,
          compSettings: null
        };
        let inner = dataStart;
        while (inner < end) {
          const sub = readEbmlElementHeader(bytes, inner);
          if (!sub || sub.unknown) break;
          const sStart = inner + sub.headerLength;
          const sEnd = Math.min(end, sStart + sub.size);
          if (sEnd <= inner) break;
          switch (sub.id) {
            case 0xd7: entry.trackNumber = readUint(bytes, sStart, sub.size); break;
            case 0x83: entry.trackType = readUint(bytes, sStart, sub.size); break;
            case 0x86: entry.codecId = readAscii(bytes, sStart, sub.size).trim(); break;
            case 0x22b59c: entry.language = readAscii(bytes, sStart, sub.size).trim(); break;
            case 0x22b59d: entry.languageBcp47 = readAscii(bytes, sStart, sub.size).trim(); break;
            case 0x536e: entry.name = utf8Decoder.decode(bytes.subarray(sStart, sEnd)).replace(/\0+$/, '').trim(); break;
            case 0x88: entry.isDefault = readUint(bytes, sStart, sub.size) !== 0; break;
            case 0x55aa: entry.forced = readUint(bytes, sStart, sub.size) !== 0; break;
            case 0x63a2: entry.codecPrivate = bytes.slice(sStart, sEnd); break;
            case 0x6d80: {
              const enc = parseContentEncodings(bytes.subarray(sStart, sEnd));
              entry.encrypted = enc.encrypted;
              entry.compAlgo = enc.compAlgo;
              entry.compSettings = enc.compSettings;
              break;
            }
          }
          inner = sEnd;
        }
        if (entry.trackType === 0x02) {
          audioCount++;
          const info = classifyMkvAudioCodec(entry.codecId);
          if (info.supported) supportedAudioCount++;
          else if (info.label) unsupportedAudio.add(info.label);
        } else if (entry.trackType === 0x11 && entry.trackNumber > 0) {
          const codecUpper = entry.codecId.toUpperCase();
          if (MKV_BITMAP_CODECS.has(codecUpper)) {
            sawBitmap = true;
          } else if (MKV_TEXT_CODECS[codecUpper] && !entry.encrypted && (entry.compAlgo === null || entry.compAlgo === 0 || entry.compAlgo === 3)) {
            const format = MKV_TEXT_CODECS[codecUpper];
            textTracks.set(entry.trackNumber, {
              ...entry,
              format,
              assTextCol: format === 'ass' ? parseAssTextColFromPrivate(entry.codecPrivate) : 0,
              rawItems: []
            });
          }
        }
      }
      pos = end;
    }
    const unsupportedAudioCodec = audioCount > 0 && supportedAudioCount === 0 && unsupportedAudio.size
      ? [...unsupportedAudio].join(' / ')
      : '';
    return { textTracks, sawBitmap, unsupportedAudioCodec };
  }

  async function extractMatroska(reader, fileSize, options = {}) {
    const { cancelled, onProgress, audioOnly = false } = options;
    const initLen = Math.min(fileSize, 256 * 1024);
    const initBuf = await reader.read(0, initLen);
    if (initBuf.length < 8) return { enTrack: null, trTrack: null, tracks: [], onlyTurkish: false, hasBitmapOnly: false };

    const ebmlHead = readEbmlElementHeader(initBuf, 0);
    if (!ebmlHead || ebmlHead.id !== 0x1a45dfa3 || ebmlHead.unknown) {
      return { enTrack: null, trTrack: null, tracks: [], onlyTurkish: false, hasBitmapOnly: false };
    }
    const segPos = ebmlHead.headerLength + ebmlHead.size;
    if (segPos >= fileSize) return { enTrack: null, trTrack: null, tracks: [], onlyTurkish: false, hasBitmapOnly: false };

    const segHdrBytes = segPos + 16 <= initBuf.length ? initBuf.subarray(segPos, segPos + 16) : await reader.read(segPos, 16);
    const segHead = readEbmlElementHeader(segHdrBytes, 0);
    if (!segHead || segHead.id !== 0x18538067) {
      return { enTrack: null, trTrack: null, tracks: [], onlyTurkish: false, hasBitmapOnly: false };
    }
    const segmentDataStart = segPos + segHead.headerLength;
    const segmentEnd = segHead.unknown ? fileSize : Math.min(fileSize, segmentDataStart + segHead.size);

    let timestampScale = 1000000;
    let infoParsed = false;
    let tracksResult = null;
    let firstClusterOffset = -1;
    const seekTargets = new Map();

    // Step 1: Walk top-level elements before first Cluster to inspect SeekHead / Info / Tracks.
    let metaCursor = segmentDataStart;
    while (metaCursor < segmentEnd) {
      if (cancelled?.()) return null;
      const hdrBytes = await reader.read(metaCursor, 16);
      const head = readEbmlElementHeader(hdrBytes, 0);
      if (!head) break;
      const dataStart = metaCursor + head.headerLength;
      if (head.id === 0x1f43b675) {
        firstClusterOffset = metaCursor;
        break;
      }
      if (head.unknown) break;
      const end = Math.min(segmentEnd, dataStart + head.size);
      if (end <= metaCursor) break;

      if (head.id === 0x114d9b74 && head.size <= 1024 * 1024) {
        const payload = await reader.read(dataStart, head.size);
        parseMatroskaSeekHead(payload, segmentDataStart, seekTargets);
      } else if (head.id === 0x1549a966 && head.size <= 1024 * 1024) {
        const payload = await reader.read(dataStart, head.size);
        timestampScale = parseMatroskaInfo(payload);
        infoParsed = true;
      } else if (head.id === 0x1654ae6b && head.size <= MAX_TRACKS_BYTES) {
        const payload = await reader.read(dataStart, head.size);
        tracksResult = parseMatroskaTracks(payload);
      }
      metaCursor = end;
    }

    if (!infoParsed && seekTargets.has(0x1549a966)) {
      const target = seekTargets.get(0x1549a966);
      if (target >= segmentDataStart && target < segmentEnd) {
        const head = readEbmlElementHeader(await reader.read(target, 16), 0);
        if (head && head.id === 0x1549a966 && !head.unknown && head.size <= 1024 * 1024) {
          timestampScale = parseMatroskaInfo(await reader.read(target + head.headerLength, head.size));
        }
      }
    }

    if (!tracksResult && seekTargets.has(0x1654ae6b)) {
      const target = seekTargets.get(0x1654ae6b);
      if (target >= segmentDataStart && target < segmentEnd) {
        const head = readEbmlElementHeader(await reader.read(target, 16), 0);
        if (head && head.id === 0x1654ae6b && !head.unknown && head.size <= MAX_TRACKS_BYTES) {
          tracksResult = parseMatroskaTracks(await reader.read(target + head.headerLength, head.size));
        }
      }
    }

    const unsupportedAudioCodec = tracksResult?.unsupportedAudioCodec || '';
    if (audioOnly) {
      return { unsupportedAudioCodec };
    }
    if (!tracksResult || !tracksResult.textTracks.size) {
      return {
        enTrack: null,
        trTrack: null,
        tracks: [],
        onlyTurkish: false,
        hasBitmapOnly: Boolean(tracksResult?.sawBitmap),
        unsupportedAudioCodec
      };
    }

    const { textTracks, sawBitmap } = tracksResult;
    const tickSeconds = timestampScale / 1e9;
    const maxRawItems = (globalThis.StudyTools?.limits?.cues || 6000) * 4;

    // Step 2: Scan Clusters using a 2 MiB sliding window, skipping video/audio payloads without reading them.
    let winStart = 0;
    let winEnd = 0;
    let winBuf = new Uint8Array(0);

    async function ensureWindow(pos, minBytes) {
      const need = Math.max(1, minBytes);
      if (pos >= winStart && pos + need <= winEnd) return winBuf;
      const readLen = Math.min(segmentEnd - pos, Math.max(CHUNK_SIZE, need));
      if (readLen <= 0) {
        winStart = pos;
        winEnd = pos;
        winBuf = new Uint8Array(0);
        return winBuf;
      }
      winBuf = await reader.read(pos, readLen);
      winStart = pos;
      winEnd = pos + winBuf.length;
      return winBuf;
    }

    async function readExact(pos, length) {
      if (pos >= winStart && pos + length <= winEnd) {
        return winBuf.subarray(pos - winStart, pos - winStart + length);
      }
      return reader.read(pos, length);
    }

    let cursor = firstClusterOffset >= 0 ? firstClusterOffset : segmentDataStart;
    let lastYieldPos = cursor;

    const maybeYield = async pos => {
      if (pos - lastYieldPos >= YIELD_STEP_BYTES) {
        lastYieldPos = pos;
        if (cancelled?.()) return false;
        if (typeof onProgress === 'function' && segmentEnd > segmentDataStart) {
          const pct = Math.min(99, Math.max(1, Math.round(((pos - segmentDataStart) / (segmentEnd - segmentDataStart)) * 100)));
          onProgress(pct);
        }
        await yieldStep();
      }
      return !cancelled?.();
    };

    while (cursor < segmentEnd) {
      if (!(await maybeYield(cursor))) return null;
      await ensureWindow(cursor, Math.min(16, segmentEnd - cursor));
      if (cursor >= winEnd) break;
      const head = readEbmlElementHeader(winBuf, cursor - winStart);
      if (!head) break;
      const dataStart = cursor + head.headerLength;

      if (head.id === 0x1f43b675) {
        const clusterUnknown = head.unknown;
        const clusterEnd = clusterUnknown ? segmentEnd : Math.min(segmentEnd, dataStart + head.size);
        let clusterTimestamp = 0;
        cursor = dataStart;

        while (cursor < clusterEnd) {
          if (!(await maybeYield(cursor))) return null;
          await ensureWindow(cursor, Math.min(16, clusterEnd - cursor));
          if (cursor >= winEnd) break;
          const child = readEbmlElementHeader(winBuf, cursor - winStart);
          if (!child) {
            cursor = clusterEnd;
            break;
          }
          if (clusterUnknown && MKV_SEGMENT_CHILDREN.has(child.id)) {
            break;
          }
          const cStart = cursor + child.headerLength;
          const cEnd = child.unknown ? clusterEnd : Math.min(clusterEnd, cStart + child.size);
          if (cEnd <= cursor) {
            cursor = clusterEnd;
            break;
          }

          if (child.id === 0xe7 && !child.unknown && child.size <= 8) {
            const tsBytes = await readExact(cStart, child.size);
            clusterTimestamp = readUint(tsBytes, 0, tsBytes.length);
            cursor = cEnd;
          } else if (child.id === 0xa3 && !child.unknown) {
            const peekLen = Math.min(12, child.size);
            if (peekLen >= 4) {
              const peek = await readExact(cStart, peekLen);
              const tVint = readEbmlSize(peek, 0);
              const track = tVint && !tVint.unknown ? textTracks.get(tVint.size) : null;
              if (track && child.size <= MAX_SAMPLE_BYTES && track.rawItems.length < maxRawItems) {
                const blockBytes = await readExact(cStart, child.size);
                const parsed = parseMatroskaBlockFrames(blockBytes);
                if (parsed) {
                  const startSec = (clusterTimestamp + parsed.relTime) * tickSeconds;
                  for (const frame of parsed.frames) {
                    if (track.rawItems.length >= maxRawItems) break;
                    track.rawItems.push({ start: startSec, end: null, bytes: frame.slice() });
                  }
                }
              }
            }
            cursor = cEnd;
          } else if (child.id === 0xa0 && !child.unknown) {
            let gPos = cStart;
            let blockTrack = null;
            let blockStartSec = 0;
            let blockFrames = null;
            let durationTicks = null;
            let skipGroup = false;

            while (gPos < cEnd) {
              await ensureWindow(gPos, Math.min(16, cEnd - gPos));
              if (gPos >= winEnd) break;
              const gHead = readEbmlElementHeader(winBuf, gPos - winStart);
              if (!gHead || gHead.unknown) break;
              const gStart = gPos + gHead.headerLength;
              const gEnd = Math.min(cEnd, gStart + gHead.size);
              if (gEnd <= gPos) break;

              if (gHead.id === 0x9b && gHead.size <= 8) {
                const dBytes = await readExact(gStart, gHead.size);
                durationTicks = readUint(dBytes, 0, dBytes.length);
              } else if (gHead.id === 0xa1) {
                const peekLen = Math.min(12, gHead.size);
                if (peekLen < 4) {
                  skipGroup = true;
                  break;
                }
                const peek = await readExact(gStart, peekLen);
                const tVint = readEbmlSize(peek, 0);
                const track = tVint && !tVint.unknown ? textTracks.get(tVint.size) : null;
                if (!track) {
                  skipGroup = true;
                  break;
                }
                if (gHead.size <= MAX_SAMPLE_BYTES && track.rawItems.length < maxRawItems) {
                  const blockBytes = await readExact(gStart, gHead.size);
                  const parsed = parseMatroskaBlockFrames(blockBytes);
                  if (parsed) {
                    blockTrack = track;
                    blockStartSec = (clusterTimestamp + parsed.relTime) * tickSeconds;
                    blockFrames = parsed.frames;
                  }
                }
              }
              gPos = gEnd;
            }

            if (!skipGroup && blockTrack && blockFrames) {
              const endSec = durationTicks !== null && durationTicks > 0 ? blockStartSec + durationTicks * tickSeconds : null;
              for (const frame of blockFrames) {
                if (blockTrack.rawItems.length >= maxRawItems) break;
                blockTrack.rawItems.push({ start: blockStartSec, end: endSec, bytes: frame.slice() });
              }
            }
            cursor = cEnd;
          } else {
            cursor = cEnd;
          }
        }
        if (!clusterUnknown && cursor < clusterEnd) cursor = clusterEnd;
      } else {
        if (head.unknown) break;
        const next = Math.min(segmentEnd, dataStart + head.size);
        if (next <= cursor) break;
        cursor = next;
      }
    }

    if (cancelled?.()) return null;

    const finalizedTracks = [];
    for (const track of textTracks.values()) {
      if (cancelled?.()) return null;
      const decodedItems = [];
      for (const item of track.rawItems) {
        const rawText = await decodeTrackBytes(item.bytes, track);
        const text = cleanCueText(rawText, track.format, track.assTextCol);
        if (text) decodedItems.push({ start: item.start, end: item.end, text });
      }
      const cues = finalizeTrackCues(decodedItems);
      if (cues.length) {
        finalizedTracks.push({
          id: track.trackNumber,
          codec: track.codecId,
          language: track.languageBcp47 || track.language || '',
          name: track.name || '',
          isDefault: track.isDefault,
          forced: track.forced,
          cues
        });
      }
    }

    return pickBestTracks(finalizedTracks, sawBitmap, unsupportedAudioCodec);
  }

  // --- MP4 / M4V / MOV (ISOBMFF) ---

  function decodeIso639Packed(code) {
    const c1 = ((code >> 10) & 0x1f) + 0x60;
    const c2 = ((code >> 5) & 0x1f) + 0x60;
    const c3 = (code & 0x1f) + 0x60;
    if (c1 < 0x61 || c1 > 0x7a || c2 < 0x61 || c2 > 0x7a || c3 < 0x61 || c3 > 0x7a) return '';
    return String.fromCharCode(c1, c2, c3);
  }

  function iterMp4Boxes(bytes, start, end) {
    const boxes = [];
    let pos = start;
    while (pos + 8 <= end) {
      const size32 = readU32BE(bytes, pos);
      const type = readFourCC(bytes, pos + 4);
      let headerSize = 8;
      let size = size32;
      if (size32 === 1) {
        if (pos + 16 > end) break;
        size = readU64BE(bytes, pos + 8);
        headerSize = 16;
      } else if (size32 === 0) {
        size = end - pos;
      }
      if (!Number.isFinite(size) || size < headerSize || pos + size > end) break;
      boxes.push({ type, start: pos, dataStart: pos + headerSize, end: pos + size });
      pos += size;
    }
    return boxes;
  }

  function findMp4Box(bytes, start, end, type) {
    return iterMp4Boxes(bytes, start, end).find(b => b.type === type) || null;
  }

  function parseMp4Track(bytes, trakBox, movieTimescale) {
    const mdia = findMp4Box(bytes, trakBox.dataStart, trakBox.end, 'mdia');
    if (!mdia) return null;
    const mdhd = findMp4Box(bytes, mdia.dataStart, mdia.end, 'mdhd');
    const hdlr = findMp4Box(bytes, mdia.dataStart, mdia.end, 'hdlr');
    const minf = findMp4Box(bytes, mdia.dataStart, mdia.end, 'minf');
    if (!mdhd || !hdlr || !minf) return null;

    const handlerType = hdlr.dataStart + 12 <= hdlr.end ? readFourCC(bytes, hdlr.dataStart + 8) : '';
    const stbl = findMp4Box(bytes, minf.dataStart, minf.end, 'stbl');
    if (!stbl) return null;
    const stsd = findMp4Box(bytes, stbl.dataStart, stbl.end, 'stsd');
    if (!stsd || stsd.dataStart + 16 > stsd.end) return null;

    const codec = readFourCC(bytes, stsd.dataStart + 12).toLowerCase();
    if (handlerType === 'soun') {
      return { audio: true, codec };
    }
    const isSubHandler = handlerType === 'sbtl' || handlerType === 'text' || handlerType === 'subt';
    if (!isSubHandler && !MP4_TEXT_CODECS.has(codec) && !MP4_BITMAP_CODECS.has(codec)) {
      return null;
    }
    if (MP4_BITMAP_CODECS.has(codec)) {
      return { bitmap: true };
    }
    if (!MP4_TEXT_CODECS.has(codec)) {
      return null;
    }

    // mdhd: version 0 or 1
    const mdhdVer = bytes[mdhd.dataStart];
    let timescale = 1000;
    let langCode = 0;
    if (mdhdVer === 1 && mdhd.dataStart + 30 <= mdhd.end) {
      timescale = readU32BE(bytes, mdhd.dataStart + 20) || 1000;
      langCode = readU16BE(bytes, mdhd.dataStart + 28);
    } else if (mdhd.dataStart + 22 <= mdhd.end) {
      timescale = readU32BE(bytes, mdhd.dataStart + 12) || 1000;
      langCode = readU16BE(bytes, mdhd.dataStart + 20);
    }
    const language = decodeIso639Packed(langCode);

    // Track title from udta/name or hdlr name
    let name = '';
    const udta = findMp4Box(bytes, trakBox.dataStart, trakBox.end, 'udta');
    if (udta) {
      const nameBox = findMp4Box(bytes, udta.dataStart, udta.end, 'name');
      if (nameBox && nameBox.end > nameBox.dataStart) {
        name = utf8Decoder.decode(bytes.subarray(nameBox.dataStart, nameBox.end)).replace(/\0+$/, '').trim();
      }
    }
    if (!name && hdlr.dataStart + 24 < hdlr.end) {
      let nStart = hdlr.dataStart + 24;
      // QuickTime hdlr uses Pascal string length prefix if first byte matches remaining length - 1
      if (bytes[nStart] === hdlr.end - nStart - 1) nStart += 1;
      const hdlrName = utf8Decoder.decode(bytes.subarray(nStart, hdlr.end)).replace(/\0+$/, '').trim();
      if (hdlrName && !/^(?:subtitlehandler|text|gpac|subtitle)$/i.test(hdlrName)) name = hdlrName;
    }

    // Optional edit list (edts -> elst) time offset
    let editOffsetSec = 0;
    const edts = findMp4Box(bytes, trakBox.dataStart, trakBox.end, 'edts');
    if (edts) {
      const elst = findMp4Box(bytes, edts.dataStart, edts.end, 'elst');
      if (elst && elst.dataStart + 8 <= elst.end) {
        const ver = bytes[elst.dataStart];
        const count = readU32BE(bytes, elst.dataStart + 4);
        let pos = elst.dataStart + 8;
        const entrySize = ver === 1 ? 20 : 12;
        for (let i = 0; i < count && pos + entrySize <= elst.end; i++) {
          const segDur = ver === 1 ? readU64BE(bytes, pos) : readU32BE(bytes, pos);
          const mediaTime = ver === 1 ? readI64BE(bytes, pos + 8) : readI32BE(bytes, pos + 8);
          if (mediaTime < 0) {
            editOffsetSec += segDur / (movieTimescale || 1000);
          } else {
            editOffsetSec -= mediaTime / timescale;
            break;
          }
          pos += entrySize;
        }
      }
    }

    // Sample tables: stts, stsc, stsz, stco / co64
    const stts = findMp4Box(bytes, stbl.dataStart, stbl.end, 'stts');
    const stsc = findMp4Box(bytes, stbl.dataStart, stbl.end, 'stsc');
    const stsz = findMp4Box(bytes, stbl.dataStart, stbl.end, 'stsz');
    const stco = findMp4Box(bytes, stbl.dataStart, stbl.end, 'stco');
    const co64 = findMp4Box(bytes, stbl.dataStart, stbl.end, 'co64');
    if (!stts || !stsc || !stsz || (!stco && !co64)) return null;

    // stsz
    if (stsz.dataStart + 12 > stsz.end) return null;
    const fixedSize = readU32BE(bytes, stsz.dataStart + 4);
    const totalSamples = readU32BE(bytes, stsz.dataStart + 8);
    if (!totalSamples) return null;
    const maxRawSamples = (globalThis.StudyTools?.limits?.cues || 6000) * 4;
    const sampleLimit = Math.min(totalSamples, maxRawSamples);

    const sampleSizes = new Uint32Array(sampleLimit);
    if (fixedSize > 0) {
      sampleSizes.fill(fixedSize);
    } else {
      for (let i = 0; i < sampleLimit; i++) {
        const off = stsz.dataStart + 12 + i * 4;
        if (off + 4 > stsz.end) break;
        sampleSizes[i] = readU32BE(bytes, off);
      }
    }

    // stco / co64
    const chunkOffsets = [];
    if (co64 && co64.dataStart + 8 <= co64.end) {
      const count = readU32BE(bytes, co64.dataStart + 4);
      for (let i = 0; i < count; i++) {
        const off = co64.dataStart + 8 + i * 8;
        if (off + 8 > co64.end) break;
        chunkOffsets.push(readU64BE(bytes, off));
      }
    } else if (stco && stco.dataStart + 8 <= stco.end) {
      const count = readU32BE(bytes, stco.dataStart + 4);
      for (let i = 0; i < count; i++) {
        const off = stco.dataStart + 8 + i * 4;
        if (off + 4 > stco.end) break;
        chunkOffsets.push(readU32BE(bytes, off));
      }
    }
    if (!chunkOffsets.length) return null;

    // stsc (1-based firstChunk)
    const stscEntries = [];
    if (stsc.dataStart + 8 <= stsc.end) {
      const count = readU32BE(bytes, stsc.dataStart + 4);
      for (let i = 0; i < count; i++) {
        const off = stsc.dataStart + 8 + i * 12;
        if (off + 12 > stsc.end) break;
        stscEntries.push({
          firstChunk: readU32BE(bytes, off),
          samplesPerChunk: readU32BE(bytes, off + 4)
        });
      }
    }
    if (!stscEntries.length) return null;

    // stts
    const sttsEntries = [];
    if (stts.dataStart + 8 <= stts.end) {
      const count = readU32BE(bytes, stts.dataStart + 4);
      for (let i = 0; i < count; i++) {
        const off = stts.dataStart + 8 + i * 8;
        if (off + 8 > stts.end) break;
        sttsEntries.push({
          count: readU32BE(bytes, off),
          delta: readU32BE(bytes, off + 4)
        });
      }
    }

    // Map each sample index -> fileOffset
    const sampleOffsets = new Array(sampleLimit);
    let sampleIdx = 0;
    for (let e = 0; e < stscEntries.length && sampleIdx < sampleLimit; e++) {
      const firstChunk = Math.max(1, stscEntries[e].firstChunk);
      const nextChunk = e + 1 < stscEntries.length ? stscEntries[e + 1].firstChunk : chunkOffsets.length + 1;
      const spc = stscEntries[e].samplesPerChunk;
      for (let chunk = firstChunk; chunk < nextChunk && chunk <= chunkOffsets.length && sampleIdx < sampleLimit; chunk++) {
        let curOffset = chunkOffsets[chunk - 1];
        for (let k = 0; k < spc && sampleIdx < sampleLimit; k++) {
          sampleOffsets[sampleIdx] = curOffset;
          curOffset += sampleSizes[sampleIdx];
          sampleIdx++;
        }
      }
    }

    // Build timed sample descriptors
    const samples = [];
    let sttsIdx = 0;
    let sttsRem = sttsEntries[0]?.count || 0;
    let pts = 0;
    for (let i = 0; i < sampleIdx; i++) {
      while (sttsIdx < sttsEntries.length && sttsRem <= 0) {
        sttsIdx++;
        sttsRem = sttsEntries[sttsIdx]?.count || 0;
      }
      const delta = sttsIdx < sttsEntries.length ? sttsEntries[sttsIdx].delta : timescale;
      if (sttsRem > 0) sttsRem--;
      const start = Math.max(0, pts / timescale + editOffsetSec);
      pts += delta;
      const end = Math.max(start, pts / timescale + editOffsetSec);
      const size = sampleSizes[i];
      const offset = sampleOffsets[i];
      if (Number.isFinite(offset) && size > 0 && size <= MAX_SAMPLE_BYTES) {
        samples.push({ offset, size, start, end });
      }
    }

    return {
      bitmap: false,
      codec,
      language,
      name,
      isDefault: false,
      forced: /\b(forced|signs)\b/i.test(name),
      samples
    };
  }

  function parseTtmlTime(val) {
    const str = String(val || '').trim();
    const hms = str.match(/^(\d+):(\d{2}):(\d{2})(?:[.,](\d+))?$/);
    if (hms) {
      const frac = hms[4] ? Number(`0.${hms[4]}`) : 0;
      return Number(hms[1]) * 3600 + Number(hms[2]) * 60 + Number(hms[3]) + frac;
    }
    const sec = str.match(/^(\d+(?:\.\d+)?)s$/i);
    if (sec) return Number(sec[1]);
    const ms = str.match(/^(\d+(?:\.\d+)?)ms$/i);
    if (ms) return Number(ms[1]) / 1000;
    return null;
  }

  function decodeMp4Sample(bytes, codec, sampleStart, sampleEnd) {
    if (!bytes?.length) return [];
    if (codec === 'tx3g' || codec === 'text') {
      if (bytes.length < 2) return [];
      const textLen = readU16BE(bytes, 0);
      if (textLen === 0 || 2 + textLen > bytes.length) return [];
      const text = cleanCueText(decodeUtf8Text(bytes.subarray(2, 2 + textLen)), 'srt');
      return text ? [{ start: sampleStart, end: sampleEnd, text }] : [];
    }
    if (codec === 'wvtt') {
      const payloads = [];
      for (const box of iterMp4Boxes(bytes, 0, bytes.length)) {
        if (box.type !== 'vttc') continue;
        for (const sub of iterMp4Boxes(bytes, box.dataStart, box.end)) {
          if (sub.type === 'payl' && sub.end > sub.dataStart) {
            const cleaned = cleanCueText(decodeUtf8Text(bytes.subarray(sub.dataStart, sub.end)), 'vtt');
            if (cleaned) payloads.push(cleaned);
          }
        }
      }
      if (!payloads.length) return [];
      return [{ start: sampleStart, end: sampleEnd, text: payloads.join(' ') }];
    }
    if (codec === 'stpp') {
      const xml = decodeUtf8Text(bytes);
      const results = [];
      const pRegex = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
      let match;
      while ((match = pRegex.exec(xml)) !== null) {
        const attrs = match[1] || '';
        const body = match[2].replace(/<br\s*\/?>/gi, ' ');
        const text = cleanCueText(body, 'vtt');
        if (!text) continue;
        const beginMatch = attrs.match(/\bbegin\s*=\s*["']([^"']+)["']/i);
        const endMatch = attrs.match(/\bend\s*=\s*["']([^"']+)["']/i);
        const durMatch = attrs.match(/\bdur\s*=\s*["']([^"']+)["']/i);
        const b = beginMatch ? parseTtmlTime(beginMatch[1]) : null;
        const e = endMatch ? parseTtmlTime(endMatch[1]) : null;
        const d = durMatch ? parseTtmlTime(durMatch[1]) : null;
        const start = b !== null ? b : sampleStart;
        const end = e !== null ? e : (d !== null ? start + d : sampleEnd);
        results.push({ start, end, text });
      }
      return results;
    }
    return [];
  }

  async function extractMp4(reader, fileSize, options = {}) {
    const { cancelled, onProgress, audioOnly = false } = options;
    let offset = 0;
    let moovOffset = -1;
    let moovDataStart = -1;
    let moovSize = 0;

    while (offset + 8 <= fileSize) {
      if (cancelled?.()) return null;
      const hdr = await reader.read(offset, 16);
      if (hdr.length < 8) break;
      const size32 = readU32BE(hdr, 0);
      const type = readFourCC(hdr, 4);
      let headerSize = 8;
      let boxSize = size32;
      if (size32 === 1) {
        if (hdr.length < 16) break;
        boxSize = readU64BE(hdr, 8);
        headerSize = 16;
      } else if (size32 === 0) {
        boxSize = fileSize - offset;
      }
      if (!Number.isFinite(boxSize) || boxSize < headerSize || offset + boxSize > fileSize) break;
      if (type === 'moov') {
        moovOffset = offset;
        moovDataStart = offset + headerSize;
        moovSize = boxSize - headerSize;
        break;
      }
      offset += boxSize;
    }

    if (moovOffset < 0 || moovSize <= 0 || moovSize > MAX_META_BYTES) {
      return { enTrack: null, trTrack: null, tracks: [], onlyTurkish: false, hasBitmapOnly: false };
    }

    const moovBytes = await reader.read(moovDataStart, moovSize);
    let movieTimescale = 1000;
    const mvhd = findMp4Box(moovBytes, 0, moovBytes.length, 'mvhd');
    if (mvhd && mvhd.dataStart + 16 <= mvhd.end) {
      const ver = moovBytes[mvhd.dataStart];
      if (ver === 1 && mvhd.dataStart + 24 <= mvhd.end) {
        movieTimescale = readU32BE(moovBytes, mvhd.dataStart + 20) || 1000;
      } else {
        movieTimescale = readU32BE(moovBytes, mvhd.dataStart + 12) || 1000;
      }
    }

    let sawBitmap = false;
    let audioCount = 0;
    let supportedAudioCount = 0;
    const unsupportedAudio = new Set();
    const candidateTracks = [];
    for (const box of iterMp4Boxes(moovBytes, 0, moovBytes.length)) {
      if (box.type !== 'trak') continue;
      const parsed = parseMp4Track(moovBytes, box, movieTimescale);
      if (!parsed) continue;
      if (parsed.audio) {
        audioCount++;
        const info = classifyMp4AudioCodec(parsed.codec);
        if (info.supported) supportedAudioCount++;
        else if (info.label) unsupportedAudio.add(info.label);
      } else if (parsed.bitmap) {
        sawBitmap = true;
      } else if (parsed.samples.length) {
        candidateTracks.push(parsed);
      }
    }

    const unsupportedAudioCodec = audioCount > 0 && supportedAudioCount === 0 && unsupportedAudio.size
      ? [...unsupportedAudio].join(' / ')
      : '';
    if (audioOnly) {
      return { unsupportedAudioCodec };
    }
    if (!candidateTracks.length) {
      return { enTrack: null, trTrack: null, tracks: [], onlyTurkish: false, hasBitmapOnly: sawBitmap, unsupportedAudioCodec };
    }

    const totalSamplesAll = candidateTracks.reduce((sum, t) => sum + t.samples.length, 0);
    let processedSamples = 0;
    const finalizedTracks = [];

    for (let tIdx = 0; tIdx < candidateTracks.length; tIdx++) {
      const track = candidateTracks[tIdx];
      if (cancelled?.()) return null;

      // Coalesce nearby samples (within 32 KiB, max 256 KiB batch) to minimize slice reads
      const sorted = [...track.samples].sort((a, b) => a.offset - b.offset);
      const batches = [];
      for (const s of sorted) {
        const last = batches[batches.length - 1];
        const sEnd = s.offset + s.size;
        if (last && s.offset - last.end <= COALESCE_GAP && sEnd - last.start <= COALESCE_MAX) {
          last.end = Math.max(last.end, sEnd);
          last.items.push(s);
        } else {
          batches.push({ start: s.offset, end: sEnd, items: [s] });
        }
      }

      const rawCues = [];
      for (let bIdx = 0; bIdx < batches.length; bIdx++) {
        if (cancelled?.()) return null;
        const batch = batches[bIdx];
        const chunk = await reader.read(batch.start, batch.end - batch.start);
        for (const s of batch.items) {
          const rel = s.offset - batch.start;
          if (rel < 0 || rel + s.size > chunk.length) continue;
          const decoded = decodeMp4Sample(chunk.subarray(rel, rel + s.size), track.codec, s.start, s.end);
          for (const cue of decoded) rawCues.push(cue);
        }
        processedSamples += batch.items.length;
        if (bIdx % 32 === 31) {
          if (typeof onProgress === 'function' && totalSamplesAll > 0) {
            onProgress(Math.min(99, Math.max(1, Math.round((processedSamples / totalSamplesAll) * 100))));
          }
          await yieldStep();
        }
      }

      const cues = finalizeTrackCues(rawCues);
      if (cues.length) {
        finalizedTracks.push({
          id: tIdx + 1,
          codec: track.codec,
          language: track.language || '',
          name: track.name || '',
          isDefault: track.isDefault,
          forced: track.forced,
          cues
        });
      }
    }

    return pickBestTracks(finalizedTracks, sawBitmap, unsupportedAudioCodec);
  }

  // --- Post-processing & Track Selection ---

  function finalizeTrackCues(items) {
    if (!Array.isArray(items) || !items.length) return [];
    const limits = globalThis.StudyTools?.limits || { cues: 6000, cueText: 1000, totalText: 500000, maxTime: 7 * 24 * 3600 };

    const validRaw = items
      .filter(item => item && typeof item.text === 'string' && item.text.trim() && Number.isFinite(item.start))
      .map(item => ({
        start: Math.max(0, Math.min(limits.maxTime - 0.5, Number(item.start))),
        end: Number.isFinite(item.end) ? Math.min(limits.maxTime, Number(item.end)) : null,
        text: item.text.trim().slice(0, limits.cueText)
      }))
      .sort((a, b) => a.start - b.start);

    if (!validRaw.length) return [];

    // Fill missing or non-positive durations using reading speed bounded by next cue start
    for (let i = 0; i < validRaw.length; i++) {
      const cue = validRaw[i];
      if (cue.end === null || cue.end <= cue.start) {
        const est = Math.max(1.4, Math.min(6.0, cue.text.length * 0.065));
        const nextStart = validRaw[i + 1]?.start;
        let computedEnd = cue.start + est;
        if (Number.isFinite(nextStart) && nextStart > cue.start + 0.25) {
          computedEnd = Math.min(computedEnd, nextStart);
        }
        cue.end = Math.min(limits.maxTime, Math.max(cue.start + 0.2, computedEnd));
      }
      cue.start = Number(cue.start.toFixed(3));
      cue.end = Number(Math.max(cue.start + 0.05, cue.end).toFixed(3));
    }

    // Deduplicate identical consecutive/overlapping cues (e.g. ASS dual-layer shadows or fade frames)
    const merged = [];
    for (const cue of validRaw) {
      const prev = merged[merged.length - 1];
      if (prev && prev.text === cue.text && cue.start <= prev.end + 0.15) {
        prev.end = Math.max(prev.end, cue.end);
      } else {
        merged.push({ start: cue.start, end: cue.end, text: cue.text });
      }
    }

    // Enforce StudyTools limits (max cues and totalText)
    const bounded = [];
    let totalChars = 0;
    for (const cue of merged) {
      if (bounded.length >= limits.cues) break;
      if (totalChars + cue.text.length > limits.totalText) break;
      bounded.push(cue);
      totalChars += cue.text.length;
    }

    if (typeof globalThis.StudyTools?.validCues === 'function' && !globalThis.StudyTools.validCues(bounded)) {
      return [];
    }
    return bounded;
  }

  function looksForeignText(cues) {
    const sample = (Array.isArray(cues) ? cues.slice(0, 60) : []).map(c => c.text || '').join(' ');
    if (!sample) return false;
    const foreignChars = (sample.match(FOREIGN_SCRIPT_OR_ACCENT_RE) || []).length;
    if (foreignChars >= 4) return true;
    const foreignStopwords = (sample.match(/(?<![A-Za-zÀ-ž])(que|los|las|una|para|como|pero|está|les|des|dans|avec|vous|nous|pas|ich|nicht|sie|und|wir|das|ist|não|uma|você|che|non|sono|della|het|een|van|niet|och|att|det|som|jag|ikke|nie|jest)(?![A-Za-zÀ-ž])/gi) || []).length;
    return foreignStopwords >= 3;
  }

  function classifyTrackLanguage(track) {
    const langTag = String(track.language || '').trim();
    const trackName = String(track.name || '').trim();
    const label = `${langTag} ${trackName}`.trim();
    const contentLang = typeof globalThis.StudyTools?.detectSubtitleLanguage === 'function'
      ? globalThis.StudyTools.detectSubtitleLanguage(track.cues, trackName)
      : 'unknown';

    if (TR_LANG_RE.test(langTag) || /(?:^|[\s._\-\[\]()/:])(turkish|türkçe|turkce)(?:$|[\s._\-\[\]()/:])/i.test(trackName)) {
      return contentLang === 'en' ? 'en' : 'tr';
    }
    if (OTHER_LANG_RE.test(langTag) || OTHER_TRACK_NAME_RE.test(trackName)) {
      return 'other';
    }
    if (contentLang === 'tr') return 'tr';
    if (contentLang === 'en') return 'en';
    if (looksForeignText(track.cues)) return 'other';
    if (EN_LANG_RE.test(langTag) || /(?:^|[\s._\-\[\]()/:])(english|ingilizce)(?:$|[\s._\-\[\]()/:])/i.test(label)) {
      return 'en';
    }
    return 'unknown';
  }

  function scoreTrackCandidate(track, maxCuesInLang) {
    let score = track.cues.length;
    const isForced = Boolean(track.forced) || /\b(forced|signs|songs)\b/i.test(track.name || '');
    const isSdh = /\b(sdh|cc|hearing|hi)\b/i.test(track.name || '');
    if (isForced) score -= maxCuesInLang * 2 + 10000;
    if (maxCuesInLang >= 20 && track.cues.length < maxCuesInLang * 0.25) score -= maxCuesInLang + 5000;
    if (track.isDefault && !isForced) score += 40;
    if (!isSdh && !isForced) score += 25;
    return score;
  }

  function pickBestTracks(tracks, sawBitmap = false, unsupportedAudioCodec = '') {
    const annotated = tracks.map(track => ({
      ...track,
      detectedLang: classifyTrackLanguage(track),
      label: track.name || track.language || ''
    }));

    const pickForLang = lang => {
      const list = annotated.filter(t => t.detectedLang === lang);
      if (!list.length) return null;
      const maxCues = Math.max(...list.map(t => t.cues.length));
      return [...list].sort((a, b) => scoreTrackCandidate(b, maxCues) - scoreTrackCandidate(a, maxCues))[0];
    };

    let enTrack = pickForLang('en');
    const trTrack = pickForLang('tr');

    // Fallback: if no explicit EN track and no TR track, accept an 'unknown' track only if no other-lang tag excluded it
    if (!enTrack && !trTrack) {
      enTrack = pickForLang('unknown');
    }

    return {
      enTrack,
      trTrack,
      tracks: annotated,
      onlyTurkish: Boolean(!enTrack && trTrack),
      hasBitmapOnly: Boolean(!annotated.length && sawBitmap),
      unsupportedAudioCodec: unsupportedAudioCodec || ''
    };
  }

  async function extract(file, options = {}) {
    const empty = { enTrack: null, trTrack: null, tracks: [], onlyTurkish: false, hasBitmapOnly: false, unsupportedAudioCodec: '' };
    if (!file) return empty;
    const reader = createReader(file);
    const fileSize = await reader.size();
    if (fileSize < 16) return empty;

    const head = await reader.read(0, Math.min(32, fileSize));
    if (head.length >= 4 && head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) {
      return extractMatroska(reader, fileSize, options);
    }
    if (head.length >= 8 && MP4_TOP_BOXES.has(readFourCC(head, 4))) {
      return extractMp4(reader, fileSize, options);
    }
    return empty;
  }

  async function probeAudio(file) {
    const empty = { unsupportedAudioCodec: '' };
    if (!file) return empty;
    try {
      const reader = createReader(file);
      const fileSize = await reader.size();
      if (fileSize < 16) return empty;
      const head = await reader.read(0, Math.min(32, fileSize));
      if (head.length >= 4 && head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) {
        return (await extractMatroska(reader, fileSize, { audioOnly: true })) || empty;
      }
      if (head.length >= 8 && MP4_TOP_BOXES.has(readFourCC(head, 4))) {
        return (await extractMp4(reader, fileSize, { audioOnly: true })) || empty;
      }
    } catch { /* ignore probe failure */ }
    return empty;
  }

  globalThis.MediaSubtitles = {
    extract,
    probeAudio,
    finalizeTrackCues,
    cleanCueText
  };
})();
