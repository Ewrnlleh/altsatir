globalThis.SubtitleCodec = {
  decode(buffer) {
    const bytes = new Uint8Array(buffer);
    let encoding;
    if (bytes[0] === 0xff && bytes[1] === 0xfe) encoding = 'utf-16le';
    else if (bytes[0] === 0xfe && bytes[1] === 0xff) encoding = 'utf-16be';
    else {
      let evenZeros = 0;
      let oddZeros = 0;
      const sampleLength = Math.min(bytes.length, 4096);
      for (let i = 0; i < sampleLength; i++) {
        if (bytes[i] === 0) {
          if (i % 2) oddZeros++;
          else evenZeros++;
        }
      }
      if (sampleLength >= 8 && oddZeros > sampleLength * 0.2 && evenZeros < sampleLength * 0.05) encoding = 'utf-16le';
      else if (sampleLength >= 8 && evenZeros > sampleLength * 0.2 && oddZeros < sampleLength * 0.05) encoding = 'utf-16be';
    }

    if (encoding) return new TextDecoder(encoding, { fatal: true }).decode(bytes);
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch (error) {
      if (error.name !== 'TypeError') throw error;
      // Birkaç baytı bozulmuş UTF-8 dosyası Windows-1254 sanılırsa sağlam harfler de bozulur ("donâ€™t").
      const text = new TextDecoder('utf-8').decode(bytes);
      const count = pattern => (text.match(pattern) || []).length;
      if (count(/[^\x00-\x7f\ufffd]/g) > count(/\ufffd/g)) return text;
      try {
        return new TextDecoder('windows-1254', { fatal: true }).decode(bytes);
      } catch (winError) {
        if (winError.name !== 'TypeError') throw winError;
        return new TextDecoder('windows-1254').decode(bytes);
      }
    }
  },

  async read(file) {
    return this.decode(await file.arrayBuffer());
  }
};

(() => {
  const MAX_ZIP_BYTES = 12 * 1024 * 1024;
  const MAX_SCAN_ENTRIES = 120;
  const SUBTITLE_EXT_RE = /\.(srt|vtt|ass|ssa)$/i;

  function u16LE(bytes, offset) {
    return bytes[offset] | (bytes[offset + 1] << 8);
  }

  function u32LE(bytes, offset) {
    return (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;
  }

  function decodeEntryName(bytes, utf8Flag) {
    if (utf8Flag) return new TextDecoder('utf-8').decode(bytes);
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      try { return new TextDecoder('windows-1254').decode(bytes); }
      catch { return new TextDecoder('utf-8').decode(bytes); }
    }
  }

  function isZipFile(file) {
    if (!file) return false;
    return /\.zip$/i.test(file.name || '') || /^application\/(?:x-)?zip(?:-compressed)?$/i.test(file.type || '');
  }

  function hasZipMagic(bytes) {
    return Boolean(
      bytes && bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b &&
      ((bytes[2] === 0x03 && bytes[3] === 0x04) || (bytes[2] === 0x05 && bytes[3] === 0x06))
    );
  }

  async function inflateRawBounded(compBytes, maxBytes) {
    if (typeof DecompressionStream !== 'function' || typeof Blob !== 'function') {
      throw new Error('Bu tarayıcı sıkıştırılmış ZIP açmayı desteklemiyor; .srt/.vtt/.ass dosyasını doğrudan yükle.');
    }
    const stream = new Blob([compBytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const reader = stream.getReader();
    const chunks = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          throw new Error('ZIP içindeki altyazı dosyası çok büyük (en fazla 2 MB destekleniyor).');
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    const out = new Uint8Array(total);
    let pos = 0;
    for (const chunk of chunks) {
      out.set(chunk, pos);
      pos += chunk.byteLength;
    }
    return out;
  }

  function collectZipEntries(bytes) {
    const entries = [];
    // Locate End of Central Directory (0x06054b50) from the tail
    let eocdPos = -1;
    const minPos = Math.max(0, bytes.length - 65557);
    for (let i = bytes.length - 22; i >= minPos; i--) {
      if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x05 && bytes[i + 3] === 0x06) {
        eocdPos = i;
        break;
      }
    }

    if (eocdPos >= 0) {
      const entryCount = Math.min(u16LE(bytes, eocdPos + 10), MAX_SCAN_ENTRIES);
      const cdOffset = u32LE(bytes, eocdPos + 16);
      let pos = cdOffset;
      for (let i = 0; i < entryCount && pos + 46 <= bytes.length; i++) {
        if (u32LE(bytes, pos) !== 0x02014b50) break;
        const flags = u16LE(bytes, pos + 8);
        const method = u16LE(bytes, pos + 10);
        const compSize = u32LE(bytes, pos + 20);
        const uncompSize = u32LE(bytes, pos + 24);
        const nameLen = u16LE(bytes, pos + 28);
        const extraLen = u16LE(bytes, pos + 30);
        const commentLen = u16LE(bytes, pos + 32);
        const localOffset = u32LE(bytes, pos + 42);
        if (pos + 46 + nameLen > bytes.length) break;
        const rawPath = decodeEntryName(bytes.subarray(pos + 46, pos + 46 + nameLen), Boolean(flags & 0x0800));
        if (localOffset + 30 <= bytes.length && u32LE(bytes, localOffset) === 0x04034b50) {
          const lfNameLen = u16LE(bytes, localOffset + 26);
          const lfExtraLen = u16LE(bytes, localOffset + 28);
          const dataStart = localOffset + 30 + lfNameLen + lfExtraLen;
          entries.push({ rawPath, flags, method, compSize, uncompSize, dataStart });
        }
        pos += 46 + nameLen + extraLen + commentLen;
      }
      return entries;
    }

    // Fallback: walk Local File Headers from start
    let pos = 0;
    while (pos + 30 <= bytes.length && entries.length < MAX_SCAN_ENTRIES) {
      if (u32LE(bytes, pos) !== 0x04034b50) break;
      const flags = u16LE(bytes, pos + 8);
      const method = u16LE(bytes, pos + 10);
      const compSize = u32LE(bytes, pos + 18);
      const uncompSize = u32LE(bytes, pos + 22);
      const nameLen = u16LE(bytes, pos + 26);
      const extraLen = u16LE(bytes, pos + 28);
      const dataStart = pos + 30 + nameLen + extraLen;
      if (dataStart + compSize > bytes.length) break;
      const rawPath = decodeEntryName(bytes.subarray(pos + 30, pos + 30 + nameLen), Boolean(flags & 0x0800));
      entries.push({ rawPath, flags, method, compSize, uncompSize, dataStart });
      pos = dataStart + compSize;
    }
    return entries;
  }

  async function extractFiles(file) {
    if (!file) throw new Error('ZIP dosyası okunamadı.');
    if (Number.isFinite(file.size) && file.size > MAX_ZIP_BYTES) {
      throw new Error('ZIP arşivi çok büyük. En fazla 12 MB destekleniyor.');
    }
    const buffer = await file.arrayBuffer();
    if (buffer.byteLength > MAX_ZIP_BYTES) {
      throw new Error('ZIP arşivi çok büyük. En fazla 12 MB destekleniyor.');
    }
    const bytes = new Uint8Array(buffer);
    if (!hasZipMagic(bytes)) {
      throw new Error('Geçerli bir ZIP arşivi okunamadı.');
    }

    const maxEntryBytes = globalThis.StudyTools?.limits?.fileBytes || (2 * 1024 * 1024);
    const maxFiles = (globalThis.StudyTools?.maxShelfItems || 10) * 2;
    const rawEntries = collectZipEntries(bytes);

    const candidates = [];
    const baseCounts = new Map();
    for (const entry of rawEntries) {
      const normalizedPath = String(entry.rawPath || '').replace(/\\/g, '/');
      if (!normalizedPath || normalizedPath.endsWith('/')) continue;
      if (/(?:^|\/)__MACOSX\//i.test(normalizedPath)) continue;
      const segments = normalizedPath.split('/').filter(Boolean);
      const baseName = segments.pop();
      if (!baseName || baseName.startsWith('.') || !SUBTITLE_EXT_RE.test(baseName)) continue;
      if (entry.flags & 0x0001) {
        throw new Error('Şifreli ZIP arşivleri desteklenmiyor.');
      }
      if (entry.uncompSize > maxEntryBytes || entry.compSize > maxEntryBytes * 2) {
        throw new Error('ZIP içindeki altyazı dosyası çok büyük (en fazla 2 MB destekleniyor).');
      }
      if (entry.dataStart < 0 || entry.dataStart + entry.compSize > bytes.length) continue;
      const parentDir = segments.length ? segments[segments.length - 1] : '';
      const lowerBase = baseName.toLowerCase();
      baseCounts.set(lowerBase, (baseCounts.get(lowerBase) || 0) + 1);
      candidates.push({ ...entry, baseName, parentDir });
    }

    for (const item of candidates) {
      const dup = (baseCounts.get(item.baseName.toLowerCase()) || 0) > 1;
      item.displayName = dup && item.parentDir ? `${item.parentDir}/${item.baseName}` : item.baseName;
    }

    candidates.sort((a, b) => a.displayName.localeCompare(b.displayName, undefined, { numeric: true, sensitivity: 'base' }));

    const extracted = [];
    let unsupportedMethodSeen = false;
    for (const item of candidates.slice(0, maxFiles)) {
      const compSlice = bytes.subarray(item.dataStart, item.dataStart + item.compSize);
      let rawBytes;
      if (item.method === 0) {
        if (compSlice.byteLength > maxEntryBytes) {
          throw new Error('ZIP içindeki altyazı dosyası çok büyük (en fazla 2 MB destekleniyor).');
        }
        rawBytes = compSlice.slice();
      } else if (item.method === 8) {
        rawBytes = await inflateRawBounded(compSlice, maxEntryBytes);
      } else {
        unsupportedMethodSeen = true;
        continue;
      }
      extracted.push({
        name: item.displayName,
        size: rawBytes.byteLength,
        arrayBuffer: async () => rawBytes.buffer.slice(rawBytes.byteOffset, rawBytes.byteOffset + rawBytes.byteLength)
      });
    }

    if (!extracted.length) {
      if (unsupportedMethodSeen) {
        throw new Error('ZIP sıkıştırma biçimi desteklenmiyor; standart ZIP veya doğrudan .srt/.vtt/.ass yükle.');
      }
      throw new Error('ZIP arşivinde okunabilir altyazı (.srt, .vtt veya .ass) bulunamadı.');
    }
    return extracted;
  }

  globalThis.ZipSubtitles = {
    isZipFile,
    hasZipMagic,
    extractFiles,
    maxArchiveBytes: MAX_ZIP_BYTES
  };
})();
