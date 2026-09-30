globalThis.StudyTools = {
  sessionKey: 'altsatir-session-v1',
  vocabularyKey: 'altsatir-vocabulary-v1',
  settingsKey: 'altsatir-reading-v1',
  limits: { fileBytes: 2 * 1024 * 1024, cues: 6000, cueText: 1000, totalText: 500000, maxTime: 7 * 24 * 3600 },
  decodeEntities(text) {
    const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
    return text.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (entity, key) => {
      if (!key.startsWith('#')) return named[key.toLowerCase()];
      const value = key[1].toLowerCase() === 'x' ? parseInt(key.slice(2), 16) : Number(key.slice(1));
      return value > 0 && value <= 0x10ffff && !(value >= 0xd800 && value <= 0xdfff) ? String.fromCodePoint(value) : entity;
    });
  },
  validCues(cues) {
    if (!Array.isArray(cues) || !cues.length || cues.length > this.limits.cues) return false;
    let total = 0;
    return cues.every((c, index) => {
      if (!c || typeof c.text !== 'string' || !c.text.trim() || c.text.length > this.limits.cueText ||
          !Number.isFinite(c.start) || !Number.isFinite(c.end) || c.start < 0 || c.end <= c.start ||
          c.end > this.limits.maxTime || (index && c.start < cues[index - 1].start)) return false;
      total += c.text.length;
      return total <= this.limits.totalText;
    });
  },
  groupCues(cues, enabled = true) {
    const result = [];
    cues.forEach((cue, index) => {
      const previous = result[result.length - 1];
      const unfinished = previous && !/[.!?…]["'’”)]*$/.test(previous.text.trim());
      const continues = /^[a-z]/.test(cue.text) || /\b(and|or|but|because|that|which|to|of|in|at|with|a|an|the)$/i.test(previous?.text || '');
      const sameSpeaker = previous && !/^\s*[-–—]|^\s*[A-Z][A-Z ]{1,20}:/.test(cue.text) && !/^\s*[-–—]/.test(previous.text);
      if (enabled && previous && unfinished && continues && sameSpeaker && cue.start - previous.end <= 2 &&
          cue.start >= previous.start && previous.sourceIndices.length < 4 && previous.text.length + cue.text.length < 280) {
        previous.text += ` ${cue.text}`;
        previous.end = Math.max(previous.end, cue.end);
        previous.sourceIndices.push(index);
      } else result.push({ start: cue.start, end: cue.end, text: cue.text, sourceIndices: [index] });
    });
    return result;
  },
  readVocabulary(storage) {
    try {
      const entries = JSON.parse(storage.getItem(this.vocabularyKey));
      return Array.isArray(entries) ? entries.filter(e => e && typeof e.term === 'string' && typeof e.meaning === 'string' &&
        typeof e.sentence === 'string' && typeof e.fileName === 'string' && Number.isFinite(e.start) && e.start >= 0 &&
        e.term.length <= 1000 && e.meaning.length <= 10000 && e.sentence.length <= this.limits.cueText && e.fileName.length <= 512).slice(-2000) : [];
    } catch { return []; }
  },
  readSettings(storage) {
    const defaults = { theme: 'light', fontSize: 17, lineHeight: 1.8 };
    try {
      const saved = JSON.parse(storage.getItem(this.settingsKey)) || {};
      return { theme: ['light', 'dark', 'system'].includes(saved.theme) ? saved.theme : defaults.theme,
        fontSize: Number.isFinite(saved.fontSize) ? Math.max(14, Math.min(24, saved.fontSize)) : defaults.fontSize,
        lineHeight: [1.6, 1.8, 2.2].includes(saved.lineHeight) ? saved.lineHeight : defaults.lineHeight };
    } catch { return defaults; }
  },
  readSession(storage) {
    try {
      const data = JSON.parse(storage.getItem(this.sessionKey));
      if (!data || !this.validCues(data.cues)) return null;
      if (data.rawCues && !this.validCues(data.rawCues)) return null;
      return { ...data, current: Math.max(0, Math.min(Number.isInteger(data.current) ? data.current : 0, data.cues.length - 1)),
        visited: (Array.isArray(data.visited) ? data.visited : []).filter(i => Number.isInteger(i) && i >= 0 && i < data.cues.length) };
    } catch { return null; }
  },
  contextMeaning(word, sentence) {
    const rules = {
      bank: [[/\b(river|stream) bank\b|\bbank of (the )?(river|stream)\b/i, 'nehir kıyısı'], [/money|account|deposit|loan/i, 'banka']],
      fine: [[/\b(i am|i'm|feel|feeling|doing) fine\b/i, 'iyi'], [/\b(pay|paid|parking|speeding) (a )?fine\b/i, 'para cezası']],
      right: [[/turn|left|direction/i, 'sağ'], [/\b(you are|you're|that's|that is|was) right\b/i, 'haklı / doğru']],
      light: [[/switch|lamp|room|bulb/i, 'ışık'], [/bag|weight|heavy/i, 'hafif']],
      match: [[/football|tennis|game|team/i, 'maç'], [/fire|candle|strike/i, 'kibrit']],
      cold: [[/catch|caught|have a|got a/i, 'soğuk algınlığı'], [/weather|outside|freezing|water/i, 'soğuk']],
      mean: [[/\b(what|does|do|did|meaning|i mean)\b/i, 'anlamına gelmek / kastetmek'], [/cruel|unkind|being mean/i, 'kaba / kötü davranan']],
      book: [[/flight|hotel|room|table|ticket/i, 'rezervasyon yapmak'], [/read|page|author/i, 'kitap']],
      charge: [[/phone|battery|charger/i, 'şarj etmek'], [/fee|cost|price/i, 'ücret almak']],
      date: [[/romantic|dinner|going on a|first date/i, 'buluşma / randevu'], [/calendar|today|month/i, 'tarih']],
      watch: [[/wrist|wear|time on/i, 'kol saati'], [/movie|film|show|television/i, 'izlemek']],
      break: [[/take a|lunch|coffee/i, 'mola'], [/glass|window|bone/i, 'kırmak']]
    };
    return rules[word.toLowerCase()]?.find(([pattern]) => pattern.test(sentence))?.[1] || null;
  }
};
