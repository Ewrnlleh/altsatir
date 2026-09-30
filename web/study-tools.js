globalThis.StudyTools = {
  sessionKey: 'altsatir-session-v1',
  readSession(storage) {
    try {
      const data = JSON.parse(storage.getItem(this.sessionKey));
      if (!data || !Array.isArray(data.cues) || !data.cues.length || data.cues.length > 30000) return null;
      if (!data.cues.every(c => typeof c.text === 'string' && Number.isFinite(c.start) && Number.isFinite(c.end) && c.end > c.start)) return null;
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
