const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
function app(initialStorage = {}) {
  const items = new Map();
  const storage = new Map(Object.entries(initialStorage));
  const element = () => ({ textContent: '', value: '', disabled: false, dataset: {}, listeners: {}, style: { setProperty() {} },
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    append() {}, replaceChildren() {}, setAttribute() {}, addEventListener(event, callback) { this.listeners[event] = callback; }, querySelector() { return null; }, querySelectorAll() { return []; } });
  const context = vm.createContext({ console, setTimeout, clearTimeout, TextEncoder, TextDecoder, AbortController, URL,
    document: { body: element(), documentElement: element(), listeners: {}, createElement: element, createElementNS: element, addEventListener(event, callback) { this.listeners[event] = callback; }, getElementById(id) { if (!items.has(id)) items.set(id, element()); return items.get(id); } },
    window: { addEventListener() {} }, localStorage: {
      getItem(key) { return storage.get(key) || null; }, setItem(key, value) { storage.set(key, value); }, removeItem(key) { storage.delete(key); }
    } });
  for (const file of ['idioms.js', 'study-tools.js', 'subtitle-codec.js', 'session.js', 'subtitles.js', 'reader.js', 'library.js', 'app.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web', file), 'utf8'), context);
  return context;
}
test('panel yüksekliği değişince cümle konumu korunur; bilinçli ilerleme engellenmez', () => {
  const c = app();
  vm.runInContext(`
    const list = $('transcript');
    list.scrollTop = 100;
    let sentenceTop = 240;
    list.querySelector = () => ({ getBoundingClientRect: () => ({ top: sentenceTop - list.scrollTop }) });
    preserveSentencePosition(0, () => { sentenceTop += 80; });
    globalThis.anchoredTop = sentenceTop - list.scrollTop;
    globalThis.anchoredScroll = list.scrollTop;
    updateSelectedLine = () => { list.scrollTop = 400; };
    selectLine(1, true);
    globalThis.navigationScroll = list.scrollTop;
  `, c);
  assert.equal(c.anchoredTop, 140);
  assert.equal(c.anchoredScroll, 180);
  assert.equal(c.navigationScroll, 400);
});
test('başlangıç sekmeleri klavyeyle dolaşılır ve yalnız seçili sekme odak sırasındadır', () => {
  const c = app();
  vm.runInContext(`
    $('tab-paste').focus = () => { globalThis.focusedTab = 'paste'; };
    globalThis.prevented = false;
    $('tab-upload').listeners.keydown({ key: 'ArrowRight', preventDefault() { prevented = true; } });
  `, c);
  assert.equal(c.prevented, true);
  assert.equal(c.focusedTab, 'paste');
  assert.equal(vm.runInContext('$("tab-upload").tabIndex', c), -1);
  assert.equal(vm.runInContext('$("tab-paste").tabIndex', c), 0);
});
test('hızlı örnek sahne Türkçe altyazıyla başlar', () => {
  const c = app();
  vm.runInContext(`
    loadSampleSubtitle = withTurkish => { globalThis.sampleTurkish = withTurkish; };
    $('quick-sample').listeners.click();
  `, c);
  assert.equal(c.sampleTurkish, true);
});
test('çalışma ekranındaki tekrar düğmeleri kartları açar', () => {
  const c = app();
  vm.runInContext(`
    globalThis.openedTabs = [];
    openVocabularyDrawer = tab => openedTabs.push(tab);
    $('quick-review').listeners.click();
    $('finish-practice').listeners.click();
  `, c);
  assert.deepEqual(Array.from(c.openedTabs), ['cards', 'cards']);
});
test('kelime gezinme düğmeleri seçimleri açar ve dış tıklama işlemi kapatmaz', () => {
  const c = app();
  vm.runInContext(`
    globalThis.directions = [];
    moveWord = direction => directions.push(direction);
    $('previous-word').listeners.click();
    $('next-word').listeners.click();
    state.selectedWord = { text: 'hello' };
    document.listeners.click({ target: { closest: selector => selector.includes('.word-navigation') ? {} : null } });
  `, c);
  assert.deepEqual(Array.from(c.directions), [-1, 1]);
  assert.equal(vm.runInContext('state.selectedWord.text', c), 'hello');
});
test('bölüm analizi aynı cümlede tekrarlanan kalıpların indekslerini tekilleştirir', () => {
  const c = app();
  const result = vm.runInContext(`StudyTools.analyzeEpisode(
    [{start:0,end:1,text:'gonna gonna give up give up'}, {start:1,end:2,text:'gonna give up'}],
    findIdiomMatches
  )`, c);
  for (const expression of result.expressions) assert.deepEqual(Array.from(expression.indices), [0, 1]);
});
test('parçalı hazırlık aynı analizi üretir ve iptal edilebilir', async () => {
  const c = app();
  vm.runInContext(`
    globalThis.cues = Array.from({length: 250}, (_, i) => ({start:i*2,end:i*2+1,text:i%2 ? 'I gave up.' : 'I am gonna try.'}));
    globalThis.expected = StudyTools.analyzeEpisode(StudyTools.groupCues(cues, true), findIdiomMatches);
  `, c);
  const prepared = await vm.runInContext('prepareEnglishCues(cues, true, () => false)', c);
  assert.deepEqual(JSON.parse(JSON.stringify(prepared.analysis)), JSON.parse(JSON.stringify(c.expected)));
  vm.runInContext('globalThis.cancelled = false; yieldToBrowser = () => { cancelled = true; return Promise.resolve(); };', c);
  assert.equal(await vm.runInContext('prepareEnglishCues(cues, true, () => cancelled)', c), null);
});
test('deyim çekimleri bulunur, cümle sınırı geçilmez', () => {
  const c = app();
  for (const phrase of ['gave up', 'giving up', 'spilled the beans', 'broke the ice', 'no pain, no gain']) {
    assert.equal(vm.runInContext(`findIdiomMatches(${JSON.stringify(phrase)}).length`, c), 1, phrase);
  }
  assert.equal(vm.runInContext('findIdiomMatches("give. Up").length', c), 0);
});
test('çeviri önbelleği yeniden açılışta ve dosyalar arasında ağ isteğini önler; silme temizler', async () => {
  const c = app();
  vm.runInContext(`
    cacheTranslation('Hello',{text:'Merhaba',source:'online'});
    persistTranslationCache();translationCache.clear();restoreTranslationCache();
    state.english=[{text:'Hello',start:0,end:1}];
    translateSentence=()=>{throw new Error('ağ kullanılmamalı')};
  `, c);
  assert.equal((await vm.runInContext('ensureTranslation("Hello")', c)).text, 'Merhaba');
  vm.runInContext('state.translations.clear()', c);
  assert.equal((await vm.runInContext('ensureTranslation("Hello")', c)).text, 'Merhaba');
  vm.runInContext('$("forget-session").listeners.click()', c);
  assert.equal(vm.runInContext('translationCache.size', c), 0);
  assert.equal(vm.runInContext('localStorage.getItem(translationCacheKey)', c), null);
});
test('ses hızı uygulanır; önceki sesin bitişi yeni sesin durdurma kontrolünü bozmaz', () => {
  const c = app();
  vm.runInContext(`
    globalThis.utterances=[];
    globalThis.speechSynthesis={cancel(){},getVoices(){return []},speak(u){utterances.push(u)}};
    window.speechSynthesis=speechSynthesis;
    globalThis.SpeechSynthesisUtterance=function(text){this.text=text};
    $('speech-rate').value='1.15';
    speakText('Hello');speakText('World');utterances[0].onend();
  `, c);
  assert.equal(c.utterances[1].rate, 1.15);
  assert.equal(vm.runInContext('$("stop-speech").disabled', c), false);
  vm.runInContext('stopSpeech()', c);
  assert.equal(vm.runInContext('$("stop-speech").disabled', c), true);
});
test('çeviri yeniden denenir; oturum değişince eski yanıt ekranı güncellemez', async () => {
  const c = app();
  vm.runInContext(`
    state.english = [{text:'Hello',start:0,end:2}];
    state.errors.set('Hello',new Error('timeout'));
    globalThis.refreshes = 0;
    translateSentence = () => new Promise(resolve => { globalThis.finishRetry = resolve; });
    const retry = createTranslationRetry('Hello', () => { refreshes++; });
    retry.listeners.click();
  `, c);
  assert.equal(vm.runInContext('state.errors.has("Hello")', c), false);
  assert.equal(c.refreshes, 1);
  vm.runInContext('sessionVersion++;finishRetry({text:"Merhaba",source:"test"})', c);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(c.refreshes, 1);
});
test('kayıt geri okunur, hatalı konum ve kayıtlar temizlenir', () => {
  const c = app();
  vm.runInContext('state.english=[{start:0,end:2,text:"Hello"}]; state.current=0; state.visited.add(0); saveSession();', c);
  assert.equal(vm.runInContext('StudyTools.readSession(localStorage).cues[0].text', c), 'Hello');
  assert.equal(vm.runInContext('StudyTools.readSession(localStorage).visited[0]', c), 0);
  vm.runInContext('localStorage.setItem(StudyTools.sessionKey,"bad json")', c);
  assert.equal(vm.runInContext('StudyTools.readSession(localStorage)', c), null);
});
test('aynı çeviri isteği paylaşılır, eski dosyanın yanıtı yeni dosyaya yazılmaz', async () => {
  const c = app();
  vm.runInContext('globalThis.calls=0; translateSentence=()=>{calls++;return new Promise(resolve=>{globalThis.finish=resolve})};', c);
  const first = vm.runInContext('ensureTranslation("hello")', c);
  const second = vm.runInContext('ensureTranslation("hello")', c);
  assert.equal(first, second);
  assert.equal(c.calls, 1);
  vm.runInContext('sessionVersion++;state.inFlight.clear(); finish({text:"merhaba",source:"test"})', c);
  await first;
  assert.equal(vm.runInContext('state.translations.size', c), 0);
});
test('kelime için cümledeki ipuçları kullanılır; belirsizde anlam uydurulmaz', () => {
  const c = app();
  assert.equal(c.StudyTools.contextMeaning('bank', 'We sat on the river bank.'), 'nehir kıyısı');
  assert.equal(c.StudyTools.contextMeaning('bank', 'I opened a bank account.'), 'banka');
  assert.equal(c.StudyTools.contextMeaning('bank', 'Look at that bank.'), null);
});
test('sonraki iki cümle hazırlanır ve hazır çeviriler tekrar istenmez', async () => {
  const c = app();
  vm.runInContext('state.english=[{text:"first",start:0,end:1},{text:"second",start:1,end:2},{text:"third",start:2,end:3},{text:"fourth",start:3,end:4}]; globalThis.calls=[];translateSentence=async text=>{calls.push(text);return {text:"TR "+text,source:"test"}};schedulePrefetch();', c);
  await new Promise(resolve => setTimeout(resolve, 850));
  assert.deepEqual(Array.from(c.calls), ['second', 'third']);
  await vm.runInContext('ensureTranslation("second")', c);
  assert.equal(c.calls.length, 2);
  vm.runInContext('clearTimeout(saveTimer);clearTimeout(prefetchTimer);state.combined=false;state.current=2;state.visited.add(2);saveSession();state.english=null;state.current=0;restoreSession();', c);
  assert.equal(vm.runInContext('state.current', c), 2);
  assert.equal(vm.runInContext('state.english.length', c), 4);
  assert.match(vm.runInContext('$("resume-position").textContent', c), /3 \/ 4/);
});
test('bölünmüş cümle birleşir; konuşmacı ve zaman boşluğu korunur', () => {
  const c = app();
  const cues = [
    {start:0,end:1,text:'I would like'}, {start:1.2,end:2,text:'to go home.'},
    {start:2.2,end:3,text:'- No, wait'}, {start:3.2,end:4,text:'please.'},
    {start:5,end:6,text:'I wanted'}, {start:10,end:11,text:'to ask you.'}
  ];
  const grouped = c.StudyTools.groupCues(cues);
  assert.equal(grouped.length, 5);
  assert.equal(grouped[0].text, 'I would like to go home.');
  assert.deepEqual(Array.from(grouped[0].sourceIndices), [0, 1]);
  assert.equal(c.StudyTools.groupCues(cues, false).length, 6);
});
test('işaretler birleşik cümlede filtrelenir ve kayıttan geri gelir', () => {
  const c = app();
  vm.runInContext('state.rawCues=[{start:0,end:1,text:"I wanted"},{start:1,end:2,text:"to go."},{start:3,end:4,text:"Hello."}];state.english=StudyTools.groupCues(state.rawCues,true);state.bookmarks.add(1);state.onlyBookmarks=true;state.current=1;saveSession();', c);
  assert.deepEqual(Array.from(vm.runInContext('visibleIndices()', c)), [0]);
  vm.runInContext('state.bookmarks.clear();restoreSession();', c);
  assert.equal(vm.runInContext('state.bookmarks.has(1)', c), true);
  assert.equal(vm.runInContext('state.english[0].sourceIndices.length', c), 2);
  assert.equal(vm.runInContext('state.current', c), 1);
});
test('kelime listesi çalışma kaydından bağımsız saklanır; ayarlar doğrulanır', () => {
  const c = app();
  vm.runInContext('vocabulary=[{term:"bank",meaning:"nehir kıyısı",sentence:"We sat on the river bank.",start:2,fileName:"film.srt"}];persistVocabulary();localStorage.removeItem(StudyTools.sessionKey);localStorage.setItem(StudyTools.settingsKey,JSON.stringify({theme:"bad",fontSize:100,lineHeight:99}));', c);
  assert.equal(vm.runInContext('StudyTools.readVocabulary(localStorage)[0].meaning', c), 'nehir kıyısı');
  const settings = vm.runInContext('StudyTools.readSettings(localStorage)', c);
  assert.equal(settings.theme, 'light');
  assert.equal(settings.fontSize, 24);
  assert.equal(settings.lineHeight, 1.8);
});
test('önceki sürümün çalışma, ayar, çeviri ve kelime yedeği korunur', async () => {
  const c = app();
  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'legacy-v1.json'), 'utf8'));
  c.legacy = fixture;
  vm.runInContext(`
    for (const [key, value] of Object.entries(legacy.storage)) localStorage.setItem(key, value);
    vocabulary = StudyTools.readVocabulary(localStorage);
    readingSettings = StudyTools.readSettings(localStorage);
    restoreTranslationCache();
    restoreSession();
  `, c);
  assert.equal(vm.runInContext('state.current', c), 1);
  assert.equal(vm.runInContext('state.turkishRaw[0].text', c), 'Merhaba.');
  assert.equal(vm.runInContext('vocabulary[0].nextReview', c), 456);
  assert.equal(vm.runInContext('readingSettings.theme', c), 'sepia');
  assert.equal(vm.runInContext('translationCache.get("Hello there.").text', c), 'Merhaba.');
  vm.runInContext('vocabulary=[]', c);
  c.backupFile = { size: Buffer.byteLength(fixture.backup), text: async () => fixture.backup };
  await vm.runInContext('$("import-json-input").listeners.change({target:{files:[backupFile],value:"backup.json"}})', c);
  assert.equal(vm.runInContext('vocabulary[0].term', c), 'hello');
  assert.equal(vm.runInContext('vocabulary[0].reps', c), 2);
  assert.match(vm.runInContext('StudyTools.exportVocabularyTsv(vocabulary)', c), /hello\tmerhaba/);
});
test('bozuk kelime kaydı üzerine yazılmaz ve içe aktarma kalıcıymış gibi gösterilmez', async () => {
  const raw = '[{"term":"eski"}]';
  const c = app({ 'altsatir-vocabulary-v1': raw });
  c.backupFile = { size: 100, text: async () => JSON.stringify([{ term: 'hello', meaning: 'merhaba', sentence: 'Hello.', start: 0, fileName: 'a.srt' }]) };
  await vm.runInContext('$("import-json-input").listeners.change({target:{files:[backupFile],value:"backup.json"}})', c);
  assert.equal(vm.runInContext('localStorage.getItem(StudyTools.vocabularyKey)', c), raw);
  assert.match(vm.runInContext('$("vocabulary-status").textContent', c), /korunuyor.*oturumda/);
});
test('ileri geri yalnızca filtrede kalan cümlelerde ilerler', () => {
  const c = app();
  vm.runInContext('state.english=[{text:"one",sourceIndices:[0]},{text:"two",sourceIndices:[1]},{text:"three",sourceIndices:[2]},{text:"four",sourceIndices:[3]}];state.bookmarks=new Set([1,3]);state.onlyBookmarks=true;state.current=1;selectLine=index=>{globalThis.chosen=index};moveLine(1);', c);
  assert.equal(c.chosen, 3);
  vm.runInContext('state.current=3;moveLine(-1)', c);
  assert.equal(c.chosen, 1);
  vm.runInContext('state.onlyBookmarks=false;document.getElementById("subtitle-search").value="three";state.current=1;moveLine(1)', c);
  assert.equal(c.chosen, 2);
});
test('hatalı zaman ve büyük dosyalar reddedilir; dosya okunmadan boyut kontrol edilir', async () => {
  const c = app();
  assert.equal(vm.runInContext('parseTimestamp("00:99:99,000")', c), null);
  assert.equal(vm.runInContext('parseTimestamp("00:02:03,004")', c), 123.004);
  assert.throws(() => vm.runInContext('parseSubtitles("x".repeat(StudyTools.limits.fileBytes+1))', c), /çok büyük/);
  await vm.runInContext('handleFile({name:"big.srt",size:3000000,text:()=>{throw new Error("must not read")}})', c);
  assert.match(vm.runInContext('document.getElementById("upload-message").textContent', c), /çok büyük/);
  assert.equal(c.StudyTools.validCues([{start:-1,end:1,text:'text'}]), false);
  assert.equal(c.StudyTools.validCues([{start:0,end:1,text:'x'.repeat(1001)}]), false);
});
test('altyazı kodlaması UTF-8, Türkçe Windows-1254 ve UTF-16 dosyalarını korur', () => {
  const c = app();
  const text = 'Şimdi görüşürüz, ığdır.';
  const utf8 = Buffer.from(text, 'utf8');
  const windows1254 = Uint8Array.from([0xde, 0x69, 0x6d, 0x64, 0x69, 0x20, 0x67, 0xf6, 0x72, 0xfc, 0xfe, 0xfc, 0x72, 0xfc, 0x7a, 0x2c, 0x20, 0xfd, 0xf0, 0x64, 0xfd, 0x72, 0x2e]);
  const utf16le = Buffer.from(text, 'utf16le');
  const utf16be = Buffer.from(utf16le).swap16();
  for (const bytes of [utf8, windows1254, Buffer.concat([Buffer.from([0xff, 0xfe]), utf16le]), Buffer.concat([Buffer.from([0xfe, 0xff]), utf16be])]) {
    assert.equal(c.SubtitleCodec.decode(bytes), text);
  }
  const subtitle = Buffer.from('1\r\n00:00:01,000 --> 00:00:02,000\r\nHello.\r\n', 'utf16le');
  assert.equal(c.SubtitleCodec.decode(subtitle), '1\r\n00:00:01,000 --> 00:00:02,000\r\nHello.\r\n');
});
test('kaydı silme, okunmakta olan dosyanın sonradan geri gelmesini engeller', async () => {
  const c = app();
  const loading = vm.runInContext('handleFile({name:"film.srt",size:100,arrayBuffer:()=>new Promise(resolve=>{globalThis.finishRead=resolve})})', c);
  vm.runInContext('document.getElementById("forget-session").listeners.click(); finishRead(new TextEncoder().encode("1\\n00:00:00,000 --> 00:00:01,000\\nHello.").buffer)', c);
  await loading;
  assert.equal(vm.runInContext('state.english', c), null);
  assert.doesNotThrow(() => vm.runInContext('renderInlineTranslation(0)', c));
});
test('çeviri yanıtı tür ve boyut kontrolünden geçer; HTML metin olarak kalır', async () => {
  const c = app();
  vm.runInContext('globalThis.fetch=async()=>({ok:true,text:async()=>JSON.stringify({responseStatus:200,responseData:{translatedText:{bad:true}}})})', c);
  await assert.rejects(vm.runInContext('translateOnline("hello")', c), /yanıt veremiyor/);
  c.response = { text: async () => 'x'.repeat(65537) };
  await assert.rejects(vm.runInContext('readTranslationResponse(response)', c), /büyük/);
  assert.equal(c.StudyTools.decodeEntities('&lt;img src=x onerror=alert(1)&gt; &amp; &#39;'), "<img src=x onerror=alert(1)> & '");
});
test('eşzamanlı çeviri sayısı ikiyle sınırlıdır', async () => {
  const c = app();
  vm.runInContext('globalThis.finishers=[];translateSentence=text=>new Promise(resolve=>finishers.push(()=>resolve({text,source:"test"})))', c);
  const requests = ['one', 'two', 'three', 'four'].map(text => vm.runInContext(`ensureTranslation(${JSON.stringify(text)})`, c));
  assert.equal(c.finishers.length, 2);
  c.finishers[0](); c.finishers[1]();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(c.finishers.length, 4);
  c.finishers[2](); c.finishers[3]();
  await Promise.all(requests);
  vm.runInContext('clearTimeout(saveTimer)', c);
});
test('büyük listede yalnız 200 satır çizilir; sonraki parça seçili konumu içerir', () => {
  const c = app();
  const create = c.document.createElement;
  const nodes = [];
  c.document.createElement = tag => { const node = create(tag); nodes.push(node); return node; };
  c.document.createTextNode = create;
  c.document.createDocumentFragment = create;
  vm.runInContext('state.english=Array.from({length:450},(_,i)=>({start:i,end:i+1,text:"Hello",sourceIndices:[i],idioms:[]}));renderTranscript()', c);
  assert.equal(nodes.filter(n => n.className === 'transcript-entry').length, 200);
  nodes.length = 0;
  vm.runInContext('state.current=200;renderTranscript()', c);
  const rows = nodes.filter(n => n.className === 'transcript-entry');
  assert.equal(rows.length, 200);
  assert.equal(rows[0].dataset.index, 200);
});
test('aşırı büyük yanıt akışı durdurulur ve okuyucu serbest bırakılır', async () => {
  const c = app();
  let cancelled = false;
  let released = false;
  c.response = { body: { getReader: () => ({ read: async () => ({done:false,value:new Uint8Array(65537)}),
    cancel: async () => { cancelled=true; }, releaseLock: () => { released=true; } }) } };
  await assert.rejects(vm.runInContext('readTranslationResponse(response)', c), /büyük/);
  assert.equal(cancelled, true);
  assert.equal(released, true);
});
test('çift altyazı eşleştirme örtüşme, orta nokta yedeği ve senkron kaydırmayı destekler', () => {
  const c = app();
  const enCues = [
    { start: 1, end: 4, text: 'First line.' },
    { start: 5, end: 7, text: 'Second line.' },
    { start: 12, end: 14, text: 'No match.' }
  ];
  const trCues = [
    { start: 1.5, end: 3.5, text: 'İlk satır.' },
    { start: 5.2, end: 6.2, text: 'İkinci satır parça 1.' },
    { start: 6.3, end: 7.4, text: 'İkinci satır parça 2.' },
    { start: 20, end: 22, text: 'Uzak satır.' }
  ];
  const matched = c.StudyTools.matchTurkishCues(enCues, trCues, 0);
  assert.equal(matched[0], 'İlk satır.');
  assert.equal(matched[1], 'İkinci satır parça 1. İkinci satır parça 2.');
  assert.equal(matched[2], null);

  const shiftedEn = [{ start: 10, end: 12, text: 'Shifted line.' }];
  const shiftedTr = [{ start: 12.5, end: 14.5, text: 'Kaydırılmış satır.' }];
  assert.equal(c.StudyTools.matchTurkishCues(shiftedEn, shiftedTr, 0)[0], null);
  assert.equal(c.StudyTools.matchTurkishCues(shiftedEn, shiftedTr, -2.0)[0], 'Kaydırılmış satır.');
});
test('hızlı eşleme uzun ve iç içe sahnelerde eski eşleme sonuçlarını korur', () => {
  const c = app();
  let seed = 7;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 0x100000000; };
  const cues = count => Array.from({ length: count }, (_, i) => {
    const start = Math.floor(random() * 100) / 2;
    return { start, end: start + 0.1 + random() * 8, text: `satır ${i % 5}` };
  }).sort((a, b) => a.start - b.start);
  const original = (enCues, trCues, offset) => {
    const tr = trCues.map(cue => ({ ...cue, start: cue.start + offset, end: cue.end + offset }));
    return enCues.map(en => {
      const overlap = [];
      const duration = Math.max(0.1, en.end - en.start);
      for (const cue of tr) {
        if (cue.end <= en.start) continue;
        if (cue.start >= en.end) break;
        const shared = Math.min(en.end, cue.end) - Math.max(en.start, cue.start);
        if ((shared > 0.25 || shared > 0.15 * Math.min(duration, Math.max(0.1, cue.end - cue.start))) && overlap.at(-1) !== cue.text) overlap.push(cue.text);
      }
      if (overlap.length) return overlap.join(' ');
      let result = null, best = 0.85;
      for (const cue of tr) {
        const distance = Math.abs((en.start + en.end) / 2 - (cue.start + cue.end) / 2);
        if (distance <= best) { best = distance; result = cue.text; }
      }
      return result;
    });
  };
  for (let i = 0; i < 50; i++) {
    const english = cues(25), turkish = cues(30), offset = i % 3 - 1;
    assert.deepEqual(Array.from(c.StudyTools.matchTurkishCues(english, turkish, offset)), original(english, turkish, offset));
  }
});
test('düz metin ayrıştırıcı uzun satırları cümlelere böler ve sentetik zaman üretir', () => {
  const c = app();
  const longParagraph = 'This is the first fairly long English sentence designed to make sure the paragraph exceeds one hundred and sixty characters easily. And this is the second clear sentence right after it!';
  const cues = c.StudyTools.parsePlainText(`\n${longParagraph}\n\nShort line.\n`);
  assert.equal(cues.length, 3);
  assert.match(cues[0].text, /first fairly long English sentence/);
  assert.match(cues[1].text, /second clear sentence/);
  assert.equal(cues[2].text, 'Short line.');
  assert.equal(cues[0].start, 0);
  assert.equal(cues[1].start, 4);
  assert.throws(() => c.StudyTools.parsePlainText('   \n\n  '), /okunabilir satır/);
});
test('iyelik zamirli deyimler, yeni fiil kalıpları ve konuşma kısaltmaları algılanır', () => {
  const c = app();
  assert.equal(vm.runInContext('findIdiomMatches("I finally made up my mind.").length', c), 1);
  assert.equal(vm.runInContext('findIdiomMatches("Hold their horses!").length', c), 1);
  assert.equal(vm.runInContext('findIdiomMatches("She came up with a plan and never ran out of ideas.").length', c), 2);
  assert.equal(c.SPOKEN_FORMS.gonna.slang, true);
  assert.equal(c.SPOKEN_FORMS.gonna.expanded, 'going to');
  assert.equal(c.SPOKEN_FORMS["i'd"].slang, false);
});
test('genişletilmiş bağlam kuralları çalışır; belirsiz cümlede null döner', () => {
  const c = app();
  assert.equal(c.StudyTools.contextMeaning('run', 'She has been running a business for years.'), 'yönetmek / işletmek');
  assert.equal(c.StudyTools.contextMeaning('mind', 'Do you mind if I sit here?'), 'aldırmak / sorun etmek');
  assert.equal(c.StudyTools.contextMeaning('deal', 'We have to deal with this problem.'), 'başa çıkmak / ilgilenmek');
  assert.equal(c.StudyTools.contextMeaning('run', 'It was a run.'), null);
});
test('bölüm analizi kalıpları tekilleştirir, stop-word eler ve istatistik üretir', () => {
  const c = app();
  const cues = [
    { start: 0, end: 5, text: 'We are gonna figure out this problem together.' },
    { start: 6, end: 12, text: 'Seriously, figure out the problem and calm down.' },
    { start: 13, end: 18, text: 'There is no problem at all, just calm down.' }
  ];
  const analysis = c.StudyTools.analyzeEpisode(cues, t => c.findIdiomMatches(t));
  assert.equal(analysis.cueCount, 3);
  assert.ok(analysis.wordCount >= 20);
  assert.ok(analysis.expressions.some(e => e.phrase.toLowerCase() === 'figure out' && e.count === 2));
  assert.ok(analysis.expressions.some(e => e.phrase.toLowerCase() === 'gonna' && e.category === 'slang'));
  assert.equal(analysis.topWords[0].word, 'problem');
  assert.equal(analysis.topWords[0].count, 3);
  assert.equal(analysis.topWords.some(w => w.word === 'there' || w.word === 'just'), false);
});
test('SRS aralıklı tekrar, cloze oluşturma ve Anki TSV dışa aktarımı çalışır', () => {
  const c = app();
  const now = 1000000;
  const base = { term: 'give up', meaning: 'pes etmek', sentence: 'Never give up on your dreams.', start: 14, fileName: 'film.srt' };
  const afterGood = c.StudyTools.reviewVocabularyItem(base, 'good', now);
  assert.equal(afterGood.reps, 1);
  assert.equal(afterGood.interval, 1);
  assert.equal(c.StudyTools.isDue(afterGood, now + 1000), false);
  assert.equal(c.StudyTools.isDue(afterGood, now + 86400000), true);

  const afterAgain = c.StudyTools.reviewVocabularyItem(afterGood, 'again', now);
  assert.equal(afterAgain.reps, 0);
  assert.equal(afterAgain.interval, 0);

  const cloze = c.StudyTools.buildClozeSentence('Give Up', 'Never give up on your dreams.');
  assert.equal(cloze.masked, 'Never _____ on your dreams.');
  assert.equal(cloze.answer, 'give up');
  assert.equal(c.StudyTools.buildClozeSentence('missing', 'Never give up.'), null);

  const tsv = c.StudyTools.exportVocabularyTsv([base]);
  assert.equal(tsv, 'give up\tpes etmek\tNever give up on your dreams.\tfilm.srt (0:14)');
});
test('sepia teması ve yeni okuma ayarları doğrulanır', () => {
  const c = app();
  vm.runInContext('localStorage.setItem(StudyTools.settingsKey, JSON.stringify({theme:"sepia",fontSize:19,lineHeight:2.2,speechRate:1.15,recallMode:true,autoSpeak:true}))', c);
  const s = vm.runInContext('StudyTools.readSettings(localStorage)', c);
  assert.equal(s.theme, 'sepia');
  assert.equal(s.fontSize, 19);
  assert.equal(s.lineHeight, 2.2);
  assert.equal(s.speechRate, 1.15);
  assert.equal(s.recallMode, true);
  assert.equal(s.autoSpeak, true);
});
