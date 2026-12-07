const STOP_WORDS = new Set([
  'that', 'this', 'with', 'have', 'from', 'they', 'will', 'would', 'there', 'their',
  'what', 'about', 'which', 'when', 'make', 'like', 'time', 'just', 'know', 'take',
  'people', 'into', 'year', 'your', 'good', 'some', 'could', 'them', 'than', 'then',
  'look', 'only', 'come', 'over', 'think', 'also', 'back', 'after', 'work', 'first',
  'well', 'even', 'want', 'because', 'these', 'give', 'most', 'very', 'much', 'more',
  'been', 'were', 'said', 'each', 'tell', 'does', 'need', 'should', 'where', 'here',
  'really', 'right', 'going', 'never', 'still', 'being', 'before', 'must', 'through',
  'mean', 'something', 'anything', 'nothing', 'everything', 'someone', 'anyone',
  'everyone', 'maybe', 'always', 'actually', 'probably', 'didn', 'doesn', 'don',
  'isn', 'aren', 'wasn', 'weren', 'won', 'can', 'couldn', 'wouldn', 'shouldn',
  'haven', 'hasn', 'hadn', 'let', 'she', 'him', 'her', 'his', 'our', 'ours',
  'yours', 'theirs', 'myself', 'yourself', 'himself', 'herself', 'itself', 'while',
  'until', 'since', 'though', 'although', 'unless', 'around', 'every', 'other',
  'another', 'such', 'same', 'both', 'many', 'those', 'sure', 'okay', 'yeah', 'wait',
  'please', 'sorry', 'thank', 'thanks', 'hello', 'hey', 'well', 'might', 'already',
  'away', 'down', 'getting', 'making', 'doing', 'saying', 'telling', 'looking',
  'going', 'coming', 'having', 'trying', 'asking', 'little', 'great', 'long', 'thing',
  'things', 'place', 'feel', 'keep', 'find', 'here', 'there', 'again', 'ever', 'never',
  'told', 'said', 'made', 'took', 'gave', 'went', 'came', 'knew', 'thought', 'wanted'
]);

const CONTEXT_RULES = {
  // Original 12 words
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
  break: [[/take a|lunch|coffee/i, 'mola'], [/glass|window|bone/i, 'kırmak']],

  // Extended polysemous TV/movie words
  run: [[/\b(run|running|ran) (a )?(business|company|shop|store|show|operation)\b/i, 'yönetmek / işletmek'], [/\b(mile|marathon|track|fast|away)\b/i, 'koşmak']],
  fair: [[/\b(county|state|book|job|science) fair\b/i, 'fuar / panayır'], [/\b(that's|is|not|play|seems) fair\b|\bfair enough\b/i, 'adil / makul']],
  mind: [[/\b(do you|would you|never|don't) mind\b/i, 'aldırmak / sorun etmek'], [/\b(in my|on my|lose my|out of my|make up my|change my) mind\b/i, 'akıl / zihin']],
  miss: [[/\b(miss|missed) (the )?(bus|train|flight|plane|shot|chance|deadline|boat)\b/i, 'kaçırmak'], [/\b(i|we|really) miss (you|him|her|them|home)\b/i, 'özlemek']],
  stand: [[/\b(can't|couldn't) stand\b/i, 'katlanmak / tahammül etmek'], [/\b(stand up|stand here|stand still|stand by)\b/i, 'ayakta durmak / kalkmak']],
  leave: [[/\b(sick|maternity|annual|paid|on) leave\b/i, 'izin'], [/\b(leave me|leave the|about to leave|had to leave|left the)\b/i, 'ayrılmak / bırakmak']],
  hard: [[/\b(hard time|hard work|working hard|trying hard|hard to)\b/i, 'zor / sıkı'], [/\b(rock|stone|surface|ground) is hard\b|\bhard floor\b/i, 'sert']],
  still: [[/\b(sit|stand|stay|hold|keep) still\b/i, 'hareketsiz / kıpırdamadan'], [/\b(still here|still waiting|still love|still haven't|still don't)\b/i, 'hâlâ']],
  deal: [[/\b(make a|it's a|good|big|no big|done) deal\b/i, 'anlaşma / mesele'], [/\bdeal with\b/i, 'başa çıkmak / ilgilenmek']],
  shot: [[/\b(take a|nice|great|best|one more|give it a) shot\b/i, 'deneme / şans / şut'], [/\b(gun|fired a|was|got) shot\b/i, 'ateş etmek / vurulmak'], [/\b(flu|vaccine|tetanus|tequila|espresso) shot\b/i, 'aşı / tek içimlik']],
  suit: [[/\b(wear|wearing|new|black|business|tailored) suit\b/i, 'takım elbise'], [/\b(suit yourself|suits you|doesn't suit)\b/i, 'uymak / yakışmak']],
  ring: [[/\b(wedding|engagement|diamond|gold) ring\b/i, 'yüzük'], [/\b(phone|bell|doorbell|give me a) ring\b|\bring a bell\b/i, 'çalmak / telefon etmek']],
  park: [[/\b(national|central|public|amusement|theme) park\b|\bwalk in the park\b/i, 'park'], [/\b(park|parked|parking) (the )?(car|truck|van|here|outside)\b/i, 'park etmek']],
  rock: [[/\b(rock and roll|rock music|rock band|rock star)\b/i, 'rock müzik'], [/\b(throw a|climbing|heavy|big) rock\b/i, 'kaya / taş']],
  fall: [[/\b(in the|this|last|next) fall\b/i, 'sonbahar'], [/\b(fall down|fall over|fell off|afraid to fall)\b/i, 'düşmek']],
  trip: [[/\b(road|business|school|round|day) trip\b|\btake a trip\b/i, 'yolculuk / gezi'], [/\b(trip over|tripped on)\b/i, 'ayağı takılmak']],
  close: [[/\b(close the|close your|please close) (door|window|eyes|book)\b/i, 'kapatmak'], [/\b(very|too|so|pretty|get) close\b|\bclose friend\b/i, 'yakın']],
  well: [[/\b(feeling|doing|sleep|went|worked) well\b|\bget well\b/i, 'iyi / sağlıklı'], [/\b(water|oil|deep|wishing) well\b/i, 'kuyu']],
  left: [[/\b(turn|on the|to the|my|your) left\b/i, 'sol'], [/\b(left behind|nothing left|anyone left|minutes left|she left|he left)\b/i, 'kalmış / ayrıldı']],
  save: [[/\b(save money|save time|save up|save my)\b/i, 'biriktirmek / tasarruf etmek'], [/\b(save the|save me|save us|save his|save her) life\b|\bsave you\b/i, 'kurtarmak']],
  check: [[/\b(pay the|ask for the|write a|blank) check\b/i, 'hesap / çek'], [/\b(check out|check in|check on|double check|let me check)\b/i, 'kontrol etmek / bakmak']],
  pass: [[/\b(boarding|hall|bus|free|vip) pass\b/i, 'geçiş kartı / izin'], [/\b(pass the|pass out|pass away|let it pass)\b/i, 'uzatmak / geçmek']],
  turn: [[/\b(your|my|next|take a) turn\b/i, 'sıra'], [/\b(turn around|turn left|turn right|turn off|turn on)\b/i, 'dönmek / çevirmek']],
  beat: [[/\b(heart|music|drum|off) beat\b/i, 'ritim / atış'], [/\b(beat the|beat me|beat you|dead beat)\b/i, 'yenmek / çok yorgun']],
  fire: [[/\b(camp|forest|house|on|catch|set) fire\b/i, 'yangın / ateş'], [/\b(you're fired|going to fire|got fired)\b/i, 'işten kovmak']],
  drop: [[/\b(rain|tear|eye|last|a) drop\b/i, 'damla'], [/\b(drop the|dropped|drop off|drop by|prices drop)\b/i, 'düşürmek / uğramak']],
  stick: [[/\b(walking|hockey|drum|wooden) stick\b/i, 'sopa / çubuk'], [/\b(stick around|stick with|stick to|stick together)\b/i, 'sadık kalmak / beklemek']],
  matter: [[/\b(doesn't|does it|no|what's the) matter\b/i, 'önemli olmak / sorun'], [/\b(dark|gray|subject|printed) matter\b/i, 'madde / konu']],
  point: [[/\b(good|valid|great|main|miss the|get to the) point\b/i, 'asıl nokta / fikir'], [/\b(point out|point at|pointing)\b/i, 'işaret etmek']],
  play: [[/\b(stage|school|broadway|written a) play\b/i, 'tiyatro oyunu'], [/\b(play the|play a|playing|fair play)\b/i, 'oynamak / çalmak']],
  kid: [[/\b(just|no|don't|only) kid(ding)?\b/i, 'şaka yapmak'], [/\b(little|smart|new|the) kid\b/i, 'çocuk']]
};

globalThis.StudyTools = {
  sessionKey: 'altsatir-session-v1',
  vocabularyKey: 'altsatir-vocabulary-v1',
  settingsKey: 'altsatir-reading-v1',
  limits: { fileBytes: 2 * 1024 * 1024, cues: 6000, cueText: 1000, totalText: 500000, maxTime: 7 * 24 * 3600 },
  decodeEntities(text) {
    const named = {
      amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
      ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘',
      rdquo: '”', ldquo: '“', iexcl: '¡', iquest: '¿'
    };
    return text.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp|ndash|mdash|hellip|rsquo|lsquo|rdquo|ldquo|iexcl|iquest);/gi, (entity, key) => {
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
  parsePlainText(content) {
    if (typeof content !== 'string') throw new Error('Metin okunamadı.');
    if (content.length > this.limits.fileBytes) throw new Error('Metin çok büyük. En fazla 2 MB destekleniyor.');
    const rawLines = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
    const chunks = [];
    for (const rawLine of rawLines) {
      const cleaned = rawLine.replace(/\s+/g, ' ').trim();
      if (!cleaned) continue;
      if (cleaned.length <= 160) {
        chunks.push(cleaned);
      } else {
        const splitSentences = cleaned.split(/(?<=[.!?…]["'”)]*)\s+/);
        for (const piece of splitSentences) {
          const trimmed = piece.trim();
          if (!trimmed) continue;
          if (trimmed.length > this.limits.cueText) {
            throw new Error('Satırlardan biri çok uzun (en fazla 1000 karakter).');
          }
          chunks.push(trimmed);
        }
      }
    }
    if (!chunks.length) throw new Error('Metinde okunabilir satır bulunamadı.');
    if (chunks.length > this.limits.cues) throw new Error('Satır sınırı aşıldı: en fazla 6000 satır.');
    const cues = chunks.map((text, index) => ({
      start: index * 4,
      end: index * 4 + 3.5,
      text
    }));
    if (!this.validCues(cues)) throw new Error('Metin sınırı aşıldı veya içerik geçersiz.');
    return cues;
  },
  matchTurkishCues(enCues, trCues, offsetSeconds = 0) {
    if (!Array.isArray(enCues) || !enCues.length) return [];
    if (!Array.isArray(trCues) || !trCues.length) return enCues.map(() => null);
    const offset = Number.isFinite(offsetSeconds) ? offsetSeconds : 0;
    const shiftedTr = trCues.map(tr => ({
      start: tr.start + offset,
      end: tr.end + offset,
      text: tr.text.trim()
    })).filter(tr => tr.text);
    const maxEnds = [];
    let maxEnd = -Infinity;
    shiftedTr.forEach(tr => { maxEnd = Math.max(maxEnd, tr.end); maxEnds.push(maxEnd); });
    const midpoints = shiftedTr.map((tr, index) => ({ mid: (tr.start + tr.end) / 2, index, text: tr.text }))
      .sort((a, b) => a.mid - b.mid || a.index - b.index);
    const uniqueMidpoints = [];
    for (const candidate of midpoints) {
      if (uniqueMidpoints.length && uniqueMidpoints[uniqueMidpoints.length - 1].mid === candidate.mid) {
        uniqueMidpoints[uniqueMidpoints.length - 1] = candidate;
      } else uniqueMidpoints.push(candidate);
    }
    const lowerBound = (length, predicate) => {
      let low = 0, high = length;
      while (low < high) {
        const mid = Math.floor((low + high) / 2);
        if (predicate(mid)) high = mid;
        else low = mid + 1;
      }
      return low;
    };

    return enCues.map(en => {
      const enDur = Math.max(0.1, en.end - en.start);
      const overlapped = [];
      const first = lowerBound(maxEnds.length, i => maxEnds[i] > en.start);
      for (let i = first; i < shiftedTr.length; i++) {
        const tr = shiftedTr[i];
        if (tr.end <= en.start) continue;
        if (tr.start >= en.end) break;
        const overlap = Math.min(en.end, tr.end) - Math.max(en.start, tr.start);
        const trDur = Math.max(0.1, tr.end - tr.start);
        if (overlap > 0.25 || overlap > 0.15 * Math.min(enDur, trDur)) {
          if (!overlapped.length || overlapped[overlapped.length - 1] !== tr.text) {
            overlapped.push(tr.text);
          }
        }
      }
      if (overlapped.length) return overlapped.join(' ');

      const enMid = (en.start + en.end) / 2;
      let bestText = null;
      let bestDist = 0.85;
      let bestIndex = -1;
      const midIndex = lowerBound(uniqueMidpoints.length, i => uniqueMidpoints[i].mid >= enMid);
      for (const tr of [uniqueMidpoints[midIndex - 1], uniqueMidpoints[midIndex]]) {
        if (!tr) continue;
        const dist = Math.abs(enMid - tr.mid);
        if (dist < bestDist || (dist === bestDist && tr.index > bestIndex)) {
          bestDist = dist;
          bestIndex = tr.index;
          bestText = tr.text;
        }
      }
      return bestText;
    });
  },
  validateVocabularyEntry(e) {
    if (!e || typeof e.term !== 'string' || typeof e.meaning !== 'string' ||
        typeof e.sentence !== 'string' || typeof e.fileName !== 'string' ||
        !Number.isFinite(e.start) || e.start < 0 ||
        !e.term.trim() || !e.meaning.trim() ||
        e.term.length > 1000 || e.meaning.length > 10000 ||
        e.sentence.length > this.limits.cueText || e.fileName.length > 512) {
      return null;
    }
    const clean = {
      term: e.term.trim(),
      meaning: e.meaning.trim(),
      sentence: e.sentence,
      start: e.start,
      fileName: e.fileName
    };
    if (Number.isFinite(e.addedAt) && e.addedAt >= 0) clean.addedAt = e.addedAt;
    if (Number.isInteger(e.reps) && e.reps >= 0) clean.reps = e.reps;
    if (Number.isFinite(e.interval) && e.interval >= 0) clean.interval = e.interval;
    if (Number.isFinite(e.ease)) clean.ease = Math.max(1.3, Math.min(3.0, e.ease));
    if (Number.isFinite(e.nextReview) && e.nextReview >= 0) clean.nextReview = e.nextReview;
    if (typeof e.note === 'string' && e.note.trim()) clean.note = e.note.trim().slice(0, 500);
    if (typeof e.category === 'string' && e.category.trim()) clean.category = e.category.trim().slice(0, 32);
    return clean;
  },
  readVocabulary(storage) {
    try {
      const entries = JSON.parse(storage.getItem(this.vocabularyKey));
      if (!Array.isArray(entries)) return [];
      const result = [];
      for (const item of entries) {
        const valid = this.validateVocabularyEntry(item);
        if (valid) result.push(valid);
      }
      return result.slice(-2000);
    } catch { return []; }
  },
  readSettings(storage) {
    const defaults = {
      theme: 'light',
      fontSize: 17,
      lineHeight: 1.8,
      speechRate: 0.85,
      voiceUri: '',
      recallMode: false,
      autoSpeak: false
    };
    try {
      const saved = JSON.parse(storage.getItem(this.settingsKey)) || {};
      return {
        theme: ['light', 'sepia', 'dark', 'system'].includes(saved.theme) ? saved.theme : defaults.theme,
        fontSize: Number.isFinite(saved.fontSize) ? Math.max(14, Math.min(24, saved.fontSize)) : defaults.fontSize,
        lineHeight: [1.6, 1.8, 2.2].includes(saved.lineHeight) ? saved.lineHeight : defaults.lineHeight,
        speechRate: [0.65, 0.85, 1, 1.15].includes(saved.speechRate) ? saved.speechRate : defaults.speechRate,
        voiceUri: typeof saved.voiceUri === 'string' && saved.voiceUri.length <= 300 ? saved.voiceUri : defaults.voiceUri,
        recallMode: Boolean(saved.recallMode),
        autoSpeak: Boolean(saved.autoSpeak)
      };
    } catch { return defaults; }
  },
  readSession(storage) {
    try {
      const data = JSON.parse(storage.getItem(this.sessionKey));
      if (!data || !this.validCues(data.cues)) return null;
      if (data.rawCues && !this.validCues(data.rawCues)) return null;
      if (data.turkishRaw && !this.validCues(data.turkishRaw)) return null;
      return {
        ...data,
        current: Math.max(0, Math.min(Number.isInteger(data.current) ? data.current : 0, data.cues.length - 1)),
        visited: (Array.isArray(data.visited) ? data.visited : []).filter(i => Number.isInteger(i) && i >= 0 && i < data.cues.length)
      };
    } catch { return null; }
  },
  contextMeaning(word, sentence) {
    if (!word || !sentence) return null;
    const w = String(word).toLowerCase().replace(/[’‘`]/g, "'").trim();
    if (!w) return null;
    const candidates = new Set([w]);
    for (const group of globalThis.VERB_FORMS || []) {
      if (group.includes(w)) candidates.add(group[0]);
    }
    if (w.endsWith('ing') && w.length > 4) {
      candidates.add(w.slice(0, -3));
      candidates.add(`${w.slice(0, -3)}e`);
      if (w.at(-4) === w.at(-5)) candidates.add(w.slice(0, -4));
    }
    if (w.endsWith('ed') && w.length > 3) {
      candidates.add(w.slice(0, -2));
      candidates.add(w.slice(0, -1));
      if (w.at(-3) === w.at(-4)) candidates.add(w.slice(0, -3));
      if (w.endsWith('ied')) candidates.add(`${w.slice(0, -3)}y`);
    }
    if (w.endsWith('es') && w.length > 3) {
      candidates.add(w.slice(0, -2));
      if (w.endsWith('ies')) candidates.add(`${w.slice(0, -3)}y`);
    }
    if (w.endsWith('s') && !w.endsWith('ss') && w.length > 3) {
      candidates.add(w.slice(0, -1));
    }
    for (const key of candidates) {
      if (!Object.hasOwn(CONTEXT_RULES, key)) continue;
      const matched = CONTEXT_RULES[key].find(([pattern]) => pattern.test(sentence))?.[1];
      if (matched) return matched;
    }
    return null;
  },
  analyzeEpisode(cues, findMatchesFn) {
    const steps = this.analyzeEpisodeSteps(cues, findMatchesFn);
    let result;
    do { result = steps.next(); } while (!result.done);
    return result.value;
  },
  *analyzeEpisodeSteps(cues, findMatchesFn) {
    const empty = { cueCount: 0, wordCount: 0, uniqueWords: 0, durationSeconds: 0, wordsPerMinute: 0, expressions: [], topWords: [] };
    if (!Array.isArray(cues) || !cues.length) return empty;

    const wordPattern = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g;
    const allTokens = new Set();
    const wordCounts = new Map();
    const expressionMap = new Map();
    const spokenForms = globalThis.SPOKEN_FORMS || {};
    let wordCount = 0;

    for (let index = 0; index < cues.length; index++) {
      const cue = cues[index];
      const text = cue.text || '';
      const words = [...text.matchAll(wordPattern)];
      wordCount += words.length;
      const seenWordsInCue = new Set();

      for (const match of words) {
        const normalized = match[0].toLowerCase().replace(/’/g, "'");
        allTokens.add(normalized);

        const spoken = spokenForms[normalized];
        if (spoken && spoken.slang) {
          const existing = expressionMap.get(`slang:${normalized}`);
          if (existing) {
            if (existing.indices.at(-1) !== index) existing.indices.push(index);
            existing.count++;
          } else {
            expressionMap.set(`slang:${normalized}`, {
              phrase: match[0],
              meaning: `${spoken.expanded} → ${spoken.meaning}`,
              category: 'slang',
              count: 1,
              firstIndex: index,
              indices: [index]
            });
          }
        }

        const baseWord = normalized.replace(/'(s|t|re|ve|ll|d|m)$/i, '');
        if (baseWord.length >= 4 && !STOP_WORDS.has(baseWord) && /^[a-z]+$/.test(baseWord)) {
          const entry = wordCounts.get(baseWord) || { word: baseWord, count: 0, firstIndex: index, indices: [] };
          entry.count++;
          if (!seenWordsInCue.has(baseWord)) {
            entry.indices.push(index);
            seenWordsInCue.add(baseWord);
          }
          wordCounts.set(baseWord, entry);
        }
      }

      if (typeof findMatchesFn === 'function') {
        const matches = findMatchesFn(text, index) || [];
        for (const m of matches) {
          const rawPhrase = text.slice(m.startOffset, m.end);
          const key = (m.canonical || rawPhrase).toLowerCase().replace(/’/g, "'");
          const existing = expressionMap.get(key);
          if (existing) {
            existing.count++;
            if (existing.indices.at(-1) !== index) existing.indices.push(index);
          } else {
            expressionMap.set(key, {
              phrase: rawPhrase,
              meaning: m.meaning,
              category: m.category || 'idiom',
              count: 1,
              firstIndex: index,
              indices: [index]
            });
          }
        }
      }
      if (index % 100 === 99) yield;
    }

    const durationSeconds = Math.max(0, cues[cues.length - 1].end - cues[0].start);
    const wordsPerMinute = durationSeconds >= 10 ? Math.round((wordCount / durationSeconds) * 60) : 0;
    const expressions = [...expressionMap.values()].sort((a, b) => b.count - a.count || a.firstIndex - b.firstIndex);
    const topWords = [...wordCounts.values()]
      .filter(entry => entry.count >= 2)
      .sort((a, b) => b.count - a.count || a.firstIndex - b.firstIndex)
      .slice(0, 30);

    return {
      cueCount: cues.length,
      wordCount,
      uniqueWords: allTokens.size,
      durationSeconds,
      wordsPerMinute,
      expressions,
      topWords
    };
  },
  reviewVocabularyItem(entry, rating, now = Date.now()) {
    const reps = Number.isInteger(entry.reps) && entry.reps >= 0 ? entry.reps : 0;
    const interval = Number.isFinite(entry.interval) && entry.interval >= 0 ? entry.interval : 0;
    const ease = Number.isFinite(entry.ease) ? Math.max(1.3, Math.min(3.0, entry.ease)) : 2.5;
    const dayMs = 86400000;

    if (rating === 'again') {
      return {
        ...entry,
        reps: 0,
        interval: 0,
        ease: Math.max(1.3, Number((ease - 0.2).toFixed(2))),
        nextReview: now + 5 * 60 * 1000
      };
    }
    if (rating === 'easy') {
      const nextInterval = reps === 0 ? 3 : reps === 1 ? 7 : Math.max(1, Math.round(interval * ease * 1.3));
      return {
        ...entry,
        reps: reps + 1,
        interval: nextInterval,
        ease: Math.min(3.0, Number((ease + 0.15).toFixed(2))),
        nextReview: now + nextInterval * dayMs
      };
    }
    const nextInterval = reps === 0 ? 1 : reps === 1 ? 3 : Math.max(1, Math.round(interval * ease));
    return {
      ...entry,
      reps: reps + 1,
      interval: nextInterval,
      ease,
      nextReview: now + nextInterval * dayMs
    };
  },
  isDue(entry, now = Date.now()) {
    return !entry?.nextReview || entry.nextReview <= now;
  },
  buildClozeSentence(term, sentence) {
    if (!term || !sentence) return null;
    const trimmed = term.trim();
    if (!trimmed) return null;
    const escaped = trimmed
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/['’‘`]/g, "['’‘`]")
      .replace(/\s+/g, '\\s+');
    const regex = new RegExp(`(?<![A-Za-z])${escaped}(?![A-Za-z])`, 'i');
    const match = sentence.match(regex);
    if (!match) return null;
    const masked = sentence.slice(0, match.index) + '_____' + sentence.slice(match.index + match[0].length);
    return { masked, answer: match[0] };
  },
  exportVocabularyTsv(entries) {
    if (!Array.isArray(entries) || !entries.length) return '';
    const clean = value => String(value ?? '').replace(/[\t\r\n]+/g, ' ').trim();
    return entries.map(entry => {
      const source = `${clean(entry.fileName)}${Number.isFinite(entry.start) ? ` (${Math.floor(entry.start / 60)}:${String(Math.floor(entry.start % 60)).padStart(2, '0')})` : ''}`;
      return [clean(entry.term), clean(entry.meaning), clean(entry.sentence), source].join('\t');
    }).join('\n');
  }
};
