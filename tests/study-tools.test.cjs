const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const zlib = require('node:zlib');
/** Tarayıcının kayıt alanı: değerler metindir, yer kalmadığında yazma hata verir. */
function fakeStorage(data, { fits = () => true, onChange = () => {} } = {}) {
  return {
    get length() { return data.size; },
    key: index => [...data.keys()][index] ?? null,
    getItem: key => data.get(key) ?? null,
    setItem(key, value) {
      if (!fits(key, String(value))) throw new Error('QuotaExceededError');
      data.set(key, String(value));
      onChange(key, String(value));
    },
    removeItem(key) { if (data.delete(key)) onChange(key, null); }
  };
}
function app(initialStorage = {}, extraGlobals = {}) {
  const items = new Map();
  const storage = new Map(Object.entries(initialStorage));
  const element = () => ({ textContent: '', value: '', disabled: false, dataset: {}, listeners: {}, style: { setProperty() {} },
    get parentElement() { return this._parent || (this._parent = element()); }, set parentElement(v) { this._parent = v; },
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    append() {}, replaceChildren() {}, setAttribute() {}, addEventListener(event, callback) { this.listeners[event] = callback; }, querySelector() { return null; }, querySelectorAll() { return []; } });
  const context = vm.createContext({ console, setTimeout, clearTimeout, TextEncoder, TextDecoder, AbortController, URL, URLSearchParams,
    Blob: globalThis.Blob, Response: globalThis.Response, DecompressionStream: globalThis.DecompressionStream, CompressionStream: globalThis.CompressionStream,
    document: { body: element(), documentElement: element(), listeners: {}, createElement: element, createElementNS: element, createTextNode: text => ({ textContent: String(text ?? '') }), createDocumentFragment: element, addEventListener(event, callback) { this.listeners[event] = callback; }, getElementById(id) { if (!items.has(id)) items.set(id, element()); return items.get(id); } },
    window: { addEventListener() {} }, localStorage: fakeStorage(storage), ...extraGlobals });
  for (const file of ['theme.js', 'dictionary.js', 'idioms.js', 'study-tools.js', 'subtitle-codec.js', 'media-subtitles.js', 'session.js', 'subtitles.js', 'media-player.js', 'reader.js', 'library.js', 'practice.js', 'app.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web', file), 'utf8'), context);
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
test('boş satırsız SRT, ASS satır sonu, tipografik HTML entity ve tanımsız Windows-1254 baytları çözülür', () => {
  const c = app();
  const compactSrt = [
    '1',
    '00:00:01,000 --> 00:00:03,000',
    'Wait&hellip; don&rsquo;t go\\Nright now &mdash; please.',
    '2',
    '00:00:03,500 --> 00:00:05,000',
    'Okay, fine.'
  ].join('\n');
  const { cues } = vm.runInContext(`parseSubtitles(${JSON.stringify(compactSrt)})`, c);
  assert.equal(cues.length, 2);
  assert.equal(cues[0].text, 'Wait… don’t go right now — please.');
  assert.equal(cues[1].text, 'Okay, fine.');

  const dirtyWin1254 = Uint8Array.from([0x81, 0x20, 0xfe, 0x65, 0x79]);
  const decoded = c.SubtitleCodec.decode(dirtyWin1254);
  assert.match(decoded, /şey$/);
});
function withDom(c) {
  const create = c.document.createElement;
  c.document.createTextNode = text => ({ textContent: text });
  c.document.createDocumentFragment = () => create('fragment');
  c.document.getElementById('progress-bar').parentElement = create('div');
  return c;
}
test('örnek sahne ve yeni Türkçe altyazı seçimi eski kayıt tarafından ezilmez; bekleyen Türkçe sıfırlanır', async () => {
  const c = withDom(app());
  vm.runInContext(`
    loadSampleSubtitle(true);
    saveSession();
    loadSampleSubtitle(false);
  `, c);
  assert.equal(vm.runInContext('state.turkishRaw', c), null);
  assert.equal(vm.runInContext('state.turkishMatches', c), null);

  const enSrt = '1\n00:00:01,000 --> 00:00:03,000\nHello there.\n';
  const trSrt = '1\n00:00:01,000 --> 00:00:03,000\nSelam.\n';
  c.enFile1 = { name: 'ep1.en.srt', size: enSrt.length, arrayBuffer: async () => new TextEncoder().encode(enSrt).buffer };
  c.trFile1 = { name: 'ep1.tr.srt', size: trSrt.length, arrayBuffer: async () => new TextEncoder().encode(trSrt).buffer };
  await vm.runInContext('handleFile(enFile1);', c);
  vm.runInContext('saveSession();', c);
  assert.equal(vm.runInContext('state.turkishRaw', c), null);
  await vm.runInContext('handleTurkishFile(trFile1, false);', c);
  await vm.runInContext('handleFile(enFile1);', c);
  assert.equal(vm.runInContext('state.turkishMatches[0]', c), 'Selam.');
  assert.equal(vm.runInContext('pendingTurkishRaw', c), null);
});
test('Cloze kıvrık kesme işaretini eşler, SRS tekrarını tek kez sayar ve ikinci Enter ile ilerler', () => {
  const c = app();
  const cloze = c.StudyTools.buildClozeSentence("don't", 'I don’t know.');
  assert.equal(cloze.masked, 'I _____ know.');
  assert.equal(cloze.answer, 'don’t');

  const create = c.document.createElement;
  const created = [];
  c.document.createElement = tag => { const node = create(tag); node.tagName = tag.toUpperCase(); created.push(node); return node; };
  vm.runInContext(`
    vocabulary = [
      { term: "don't", meaning: 'yapma', sentence: 'I don’t know.', start: 1, fileName: 'a.srt', reps: 0, interval: 0, ease: 2.5, nextReview: 0 },
      { term: 'bank', meaning: 'banka', sentence: 'Go to the bank.', start: 5, fileName: 'a.srt', reps: 0, interval: 0, ease: 2.5, nextReview: 0 }
    ];
    buildClozeDeck();
  `, c);
  const input = created.find(n => n.tagName === 'INPUT');
  const form = created.find(n => n.tagName === 'FORM');
  input.value = "don't";
  form.listeners.submit({ preventDefault() {} });
  assert.equal(vm.runInContext('vocabulary[0].reps', c), 1);
  assert.equal(vm.runInContext('clozeIndex', c), 0);
  form.listeners.submit({ preventDefault() {} });
  assert.equal(vm.runInContext('vocabulary[0].reps', c), 1);
  assert.equal(vm.runInContext('clozeIndex', c), 1);
});
test('ifade genişletme yerleşik deyimi çevrimdışı tanır ve ağ isteği atmaz', () => {
  const c = withDom(app());
  vm.runInContext(`
    state.rawCues = [{ start: 0, end: 3, text: 'Never give up today.' }];
    rebuildEnglishCues(false);
    state.current = 0;
    translateSentence = () => { throw new Error('ağ kullanılmamalı'); };
    selectWord(0, 6, 'give', 5000, false);
    clearTimeout(wordTranslationTimer);
    extendWordSelection(1);
  `, c);
  assert.equal(vm.runInContext('state.selectedWord.text', c), 'give up');
  assert.equal(vm.runInContext('state.selectedWord.idiom.category', c), 'phrasal');
  assert.equal(vm.runInContext('$("popover-meaning").textContent', c), 'pes etmek / vazgeçmek');
});
test('çekmece açıkken arka plan kısayolları engellenir; kart tekrarında klavye kısayolları çalışır', () => {
  const c = app();
  vm.runInContext(`
    state.rawCues = [{ start: 0, end: 2, text: 'First line.' }, { start: 3, end: 5, text: 'Second line.' }];
    rebuildEnglishCues(false);
    state.current = 0;
    vocabulary = [{ term: 'first', meaning: 'ilk', sentence: 'First line.', start: 0, fileName: 'a.srt', reps: 0, interval: 0, ease: 2.5, nextReview: 0 }];
    openVocabularyDrawer('cards');
    document.activeElement = { tagName: 'DIV' };
    document.listeners.keydown({ key: 'ArrowDown', code: 'ArrowDown', preventDefault() {} });
    document.listeners.keydown({ key: 'b', code: 'KeyB', preventDefault() {} });
  `, c);
  assert.equal(vm.runInContext('state.current', c), 0);
  assert.equal(vm.runInContext('state.bookmarks.size', c), 0);

  vm.runInContext(`
    document.listeners.keydown({ key: ' ', code: 'Space', preventDefault() {} });
  `, c);
  assert.equal(vm.runInContext('flashcardFlipped', c), true);

  vm.runInContext(`
    document.listeners.keydown({ key: '2', code: 'Digit2', preventDefault() {} });
  `, c);
  assert.equal(vm.runInContext('vocabulary[0].reps', c), 1);
  assert.equal(vm.runInContext('flashcardIndex', c), 1);

  vm.runInContext(`
    document.listeners.keydown({ key: 'Escape', code: 'Escape', preventDefault() {} });
  `, c);
  assert.equal(vm.runInContext('activeOverlay', c), null);
});
test('odak düğmedeyken T kısayolu Kendini dene modunu açar ve çeviriyi açıp gizler', () => {
  const c = app();
  vm.runInContext(`
    state.rawCues = [{ start: 0, end: 2, text: 'Hello world.' }];
    rebuildEnglishCues(false);
    state.current = 0;
    state.recallMode = false;
    document.activeElement = { tagName: 'BUTTON' };
    document.listeners.keydown({ key: 't', code: 'KeyT', preventDefault() {} });
  `, c);
  assert.equal(vm.runInContext('state.recallMode', c), true);
  vm.runInContext(`document.listeners.keydown({ key: 't', code: 'KeyT', preventDefault() {} });`, c);
  assert.equal(vm.runInContext('state.revealedIndices.has(0)', c), true);
  vm.runInContext(`document.listeners.keydown({ key: 't', code: 'KeyT', preventDefault() {} });`, c);
  assert.equal(vm.runInContext('state.revealedIndices.has(0)', c), false);
});
test('bölüm özeti sık kelime tıklaması arama panelini ve cümle listesini açar; sentetik zamanda sahte hız gösterilmez', () => {
  const c = withDom(app());
  const create = c.document.createElement;
  const created = [];
  c.document.createElement = tag => {
    const node = create(tag);
    node.children = [];
    node.append = (...args) => { node.children.push(...args); };
    created.push(node);
    return node;
  };
  vm.runInContext(`
    const cues = StudyTools.parsePlainText('We need to solve this problem and give up nothing.\\nThis problem is tricky.');
    loadStudyDataset({ name: 'Makale', enCues: cues, syntheticTime: true, explicitTr: true });
    state.onlyBookmarks = true;
    openInsightsDrawer();
  `, c);
  const statLabels = created.filter(n => n.className === 'stat-card').map(card => card.children[0]?.textContent);
  assert.ok(statLabels.includes('Toplam kelime'));
  assert.equal(statLabels.includes('Konuşma hızı'), false);

  const chip = created.find(n => n.className === 'word-freq-chip');
  assert.ok(chip, 'sık kelime düğmesi oluşmalı');
  chip.listeners.click();
  assert.equal(vm.runInContext('state.onlyBookmarks', c), false);
  assert.equal(vm.runInContext('$("subtitle-search").value', c), 'problem');
  assert.equal(vm.runInContext('$("study-controls").open', c), true);
  assert.equal(vm.runInContext('$("quick-line-list").textContent', c), 'Cümleleri gizle');
});
test('Türkçe altyazı içeriğinde de arama yapılır ve satır numarasıyla atlanabilir', () => {
  const c = withDom(app());
  vm.runInContext(`
    state.rawCues = [{ start: 0, end: 2, text: 'Hello world.' }, { start: 3, end: 5, text: 'Second line.' }];
    state.turkishRaw = [{ start: 0, end: 2, text: 'Merhaba dünya.' }, { start: 3, end: 5, text: 'İkinci satır.' }];
    rebuildEnglishCues(false);
    $('subtitle-search').value = 'merhaba';
  `, c);
  assert.deepEqual(Array.from(vm.runInContext('visibleIndices()', c)), [0]);
  assert.equal(vm.runInContext('parseJumpLine("#2")', c), 2);
  vm.runInContext('jumpToLineNumber(2);', c);
  assert.equal(vm.runInContext('state.current', c), 1);
});
test('WebVTT NOTE ve STYLE blokları altyazı satırı olarak ayrıştırılmaz', () => {
  const c = app();
  const vtt = [
    'WEBVTT',
    '',
    'STYLE',
    '::cue { color: white; }',
    '',
    'NOTE',
    '00:00:01.000 --> 00:00:03.000',
    'Bu bir yorum satırıdır.',
    '',
    '00:00:04.000 --> 00:00:06.000',
    'Actual line.'
  ].join('\n');
  const { cues } = vm.runInContext(`parseSubtitles(${JSON.stringify(vtt)})`, c);
  assert.equal(cues.length, 1);
  assert.equal(cues[0].text, 'Actual line.');
});
test('kısaltmalı kalıplar ve ayrılabilen fiil kalıpları yakalanır; ayrılmayanlar yanlış eşleşmez', () => {
  const c = app();
  for (const sample of ["I'm supposed to leave.", "I'd rather stay.", "You'd better run.", 'We can figure it out.', 'Never let me down.', 'We talked this through.']) {
    assert.equal(vm.runInContext(`findIdiomMatches(${JSON.stringify(sample)}).length`, c), 1, sample);
  }
  assert.equal(vm.runInContext('findIdiomMatches("Do not count me on this.").length', c), 0);
});
test('bağlam anlamı çekimli fiil ve sıfatlarda kök bularak çalışır', () => {
  const c = app();
  assert.equal(c.StudyTools.contextMeaning('running', 'She has been running a business for years.'), 'yönetmek / işletmek');
  assert.equal(c.StudyTools.contextMeaning('kidding', 'Relax, just kidding!'), 'şaka yapmak');
  assert.equal(c.StudyTools.contextMeaning('parked', 'He parked the car outside.'), 'park etmek');
  assert.equal(c.StudyTools.contextMeaning('left', 'Turn to your left.'), 'sol');
});
test('kelime listesi aramasında İngilizce büyük I ile Türkçe İ/ı çakışmaz', () => {
  const c = app();
  const rendered = [];
  c.document.getElementById('vocabulary-list').replaceChildren = (...nodes) => { rendered.length = 0; rendered.push(...nodes); };
  vm.runInContext(`
    vocabulary = [
      { term: "I'd", meaning: 'isterdim', sentence: "I'd rather stay.", start: 1, fileName: 'a.srt' },
      { term: 'Ice', meaning: 'buz', sentence: 'Break the Ice.', start: 2, fileName: 'a.srt' },
      { term: 'light', meaning: 'Işık', sentence: 'Turn on the light.', start: 3, fileName: 'a.srt' }
    ];
    $('vocabulary-search').value = 'ice';
    renderVocabulary();
  `, c);
  assert.equal(rendered.filter(n => n.className === 'vocabulary-entry').length, 1);
  vm.runInContext(`$('vocabulary-search').value = "i'd"; renderVocabulary();`, c);
  assert.equal(rendered.filter(n => n.className === 'vocabulary-entry').length, 1);
  vm.runInContext(`$('vocabulary-search').value = 'ışık'; renderVocabulary();`, c);
  assert.equal(rendered.filter(n => n.className === 'vocabulary-entry').length, 1);
});
test('klavyeyle kelime gezintisi çok kelimeli deyimi tek adımda geçer', () => {
  const c = app();
  vm.runInContext(`
    state.rawCues = [{ start: 0, end: 4, text: 'We must break the ice now.' }];
    rebuildEnglishCues(false);
    state.current = 0;
    translateSentence = async () => ({ text: 'çeviri', source: 'test' });
    selectIdiom(0, 8, state.english[0].idioms[0]);
    moveWord(1, false);
  `, c);
  assert.equal(vm.runInContext('state.selectedWord.text', c), 'now');
  vm.runInContext('selectIdiom(0, 8, state.english[0].idioms[0]); moveWord(-1, false);', c);
  assert.equal(vm.runInContext('state.selectedWord.text', c), 'must');
});
test('MyMemory kota uyarısı çeviri olarak kabul edilmez ve önbelleğe yazılmaz', async () => {
  const c = app();
  vm.runInContext('globalThis.fetch = async () => ({ ok: true, text: async () => JSON.stringify({ responseStatus: 200, quotaFinished: true, responseData: { translatedText: "MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS" } }) });', c);
  await assert.rejects(vm.runInContext('translateOnline("hello")', c), /yanıt veremiyor/);
});
test('MyMemory günlük hakkı dolunca tekrar denemesi değil, kotanın dolduğu ve ne yapabileceği söylenir', async () => {
  const c = app();
  // Servisin hak dolduğunda gönderdiği gerçek yanıt
  c.fetch = async () => ({ ok: false, status: 429, text: async () => JSON.stringify({
    responseData: { translatedText: 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY. NEXT AVAILABLE IN  24 HOURS 00 MINUTES 00 SECONDS VISIT HTTPS://MYMEMORY.TRANSLATED.NET/DOC/USAGELIMITS.PHP TO TRANSLATE MORE' },
    quotaFinished: null,
    responseStatus: 429
  }) });
  await assert.rejects(vm.runInContext('translateOnline("hello")', c), /günlük kota doldu\)\. Ayarlar’dan e-posta ekleyerek/);
  c.fetch = async () => ({ ok: false, status: 503, text: async () => 'Service Unavailable' });
  await assert.rejects(vm.runInContext('translateOnline("hello")', c), /yanıt vermedi \(503\)/);
});
test('Paket 1: Sahne Rafı 10 bölüme kadar ilerleme ve işaretleri saklar, kayıpsız geçiş yapar', () => {
  const c = withDom(app());
  vm.runInContext(`
    const ep1 = [
      { start: 0, end: 2, text: 'First episode line one.' },
      { start: 3, end: 5, text: 'First episode line two.' },
      { start: 6, end: 8, text: 'First episode line three.' }
    ];
    const ep2 = [
      { start: 0, end: 2, text: 'Second episode opening.' },
      { start: 3, end: 5, text: 'Second episode closing.' }
    ];
    loadStudyDataset({ name: 'ep1.srt', enCues: ep1, explicitTr: true });
    selectLine(1, false);
    toggleBookmark(1);
    saveSession();
    globalThis.ep1Id = StudyTools.sceneId('ep1.srt', ep1);

    loadStudyDataset({ name: 'ep2.srt', enCues: ep2, explicitTr: true });
    saveSession();
    globalThis.shelfCountAfterTwo = sceneShelf.length;
    globalThis.ep1StillInShelf = sceneShelf.some(item => item.id === ep1Id);

    openShelfScene(ep1Id);
  `, c);
  assert.equal(c.shelfCountAfterTwo, 2);
  assert.equal(c.ep1StillInShelf, true);
  assert.equal(vm.runInContext('fileName', c), 'ep1.srt');
  assert.equal(vm.runInContext('state.current', c), 1);
  assert.equal(vm.runInContext('state.bookmarks.has(1)', c), true);

  vm.runInContext(`
    for (let i = 3; i <= 14; i++) {
      const cues = [{ start: 0, end: 2, text: 'Episode ' + i + ' line.' }];
      upsertShelfSession({
        id: StudyTools.sceneId('ep' + i + '.srt', cues),
        fileName: 'ep' + i + '.srt',
        updatedAt: Date.now() + i,
        current: 0,
        visited: [0],
        cues,
        rawCues: cues,
        bookmarks: [],
        combined: false
      });
    }
  `, c);
  assert.equal(vm.runInContext('sceneShelf.length', c), 10);
  assert.equal(vm.runInContext('StudyTools.readShelf(localStorage).length', c), 10);
  vm.runInContext('const victim = sceneShelf[1].id; removeShelfScene(victim);', c);
  assert.equal(vm.runInContext('sceneShelf.length', c), 9);
});
test('Paket 2: çevrimdışı çekirdek sözlük çekimli kelimeleri ağsız çözer; PWA dosyaları geçerlidir', () => {
  const c = withDom(app());
  assert.ok(vm.runInContext('CORE_DICTIONARY.size', c) >= 5000);
  const knives = vm.runInContext('StudyTools.dictionaryLookup("knives")', c);
  assert.equal(knives.lemma, 'knife');
  assert.equal(knives.meaning, 'bıçak');
  assert.equal(knives.level, 'A1');
  const whispering = vm.runInContext('StudyTools.dictionaryLookup("whispering")', c);
  assert.equal(whispering.lemma, 'whisper');
  assert.match(whispering.meaning, /fısılda/);
  const exhausted = vm.runInContext('StudyTools.dictionaryLookup("exhausted")', c);
  assert.equal(exhausted.lemma, 'exhausted');
  assert.equal(exhausted.level, 'B1');

  vm.runInContext(`
    state.rawCues = [{ start: 0, end: 3, text: 'Why are they whispering here?' }];
    rebuildEnglishCues(false);
    state.current = 0;
    translateSentence = () => { throw new Error('çevrimdışı sözlük varken ağ çağrılmamalı'); };
    selectWord(0, 13, 'whispering', 0, false);
  `, c);
  assert.match(vm.runInContext('$("popover-meaning").textContent', c), /fısılda/);
  assert.equal(vm.runInContext('$("popover-badge").textContent', c), 'Sözlük, A1');
  assert.equal(vm.runInContext('$("popover-expanded").textContent', c), 'Kök: whisper');

  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'web', 'manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length > 0);
  const swSource = fs.readFileSync(path.join(__dirname, '..', 'web', 'sw.js'), 'utf8');
  assert.match(swSource, /\.\/dictionary\.js/);
});
test('Paket 3a: Dinle ve Yaz dikte LCS değerlendirmesi, ipucu aşamaları ve iki aşamalı ilerleme çalışır', () => {
  const c = withDom(app());
  const exact = c.StudyTools.gradeDictation('I don’t know why!', "i don't know why");
  assert.equal(exact.exact, true);
  assert.equal(exact.accuracy, 100);
  const partial = c.StudyTools.gradeDictation('We need to figure it out', 'We need figure out');
  assert.equal(partial.exact, false);
  assert.equal(partial.matchedCount, 4);
  assert.equal(partial.expectedCount, 6);
  assert.equal(partial.accuracy, 67);

  assert.equal(vm.runInContext('buildDictationHint("Hello world!", 1)', c), '_____  _____');
  assert.equal(vm.runInContext('buildDictationHint("Hello world!", 2)', c), 'H____  w____');

  const create = c.document.createElement;
  const created = [];
  c.document.createElement = tag => { const node = create(tag); node.tagName = tag.toUpperCase(); created.push(node); return node; };
  vm.runInContext(`
    state.rawCues = [
      { start: 0, end: 2, text: 'We should go now.' },
      { start: 3, end: 5, text: 'Take care of yourself.' }
    ];
    rebuildEnglishCues(false);
    fileName = 'scene.srt';
    openVocabularyDrawer('dictation');
  `, c);
  const form = created.find(n => n.tagName === 'FORM');
  const input = created.find(n => n.tagName === 'INPUT');
  input.value = 'we should go now';
  form.listeners.submit({ preventDefault() {} });
  assert.equal(vm.runInContext('dictationChecked', c), true);
  assert.equal(vm.runInContext('dictationIndex', c), 0);
  form.listeners.submit({ preventDefault() {} });
  assert.equal(vm.runInContext('dictationIndex', c), 1);
  assert.equal(vm.runInContext('dictationChecked', c), false);
});
test('Paket 3b: bölüm filtresi kart/boşluk destelerini sınırlar; cümle içi vurgulama ve not saklanır', () => {
  const c = withDom(app());
  const create = c.document.createElement;
  const created = [];
  c.document.createElement = tag => {
    const node = create(tag);
    node.tagName = tag.toUpperCase();
    node.children = [];
    node.append = (...args) => { node.children.push(...args); };
    created.push(node);
    return node;
  };
  vm.runInContext(`
    state.rawCues = [{ start: 0, end: 3, text: 'I don’t care about money.' }];
    rebuildEnglishCues(false);
    fileName = 'ep1.srt';
    vocabulary = [
      { term: "don't", meaning: 'yapma', note: 'kısa konuşma formu', sentence: 'I don’t care about money.', start: 1, fileName: 'ep1.srt', reps: 0, interval: 0, ease: 2.5, nextReview: 0 },
      { term: 'bridge', meaning: 'köprü', sentence: 'Cross the bridge now.', start: 4, fileName: 'ep2.srt', reps: 0, interval: 0, ease: 2.5, nextReview: 0 }
    ];
    vocabSourceFilter = '__current__';
    renderVocabulary();
    buildFlashcardDeck();
    buildClozeDeck();
  `, c);
  assert.equal(vm.runInContext('getScopedVocabulary().length', c), 1);
  assert.equal(vm.runInContext('flashcardDeck.length', c), 1);
  assert.equal(vm.runInContext('clozeDeck.length', c), 1);
  assert.equal(vm.runInContext('flashcardDeck[0].fileName', c), 'ep1.srt');
  const mark = created.find(n => n.tagName === 'MARK' && n.className === 'term-highlight');
  assert.ok(mark, 'hedef kelime <mark> ile vurgulanmalı');
  assert.equal(mark.textContent, 'don’t');
  const noteNode = created.find(n => n.className === 'vocab-note');
  assert.ok(noteNode, 'kişisel not görünmeli');
  assert.match(noteNode.textContent, /kısa konuşma formu/);

  const validated = c.StudyTools.validateVocabularyEntry({
    term: 'whisper', meaning: 'fısıldamak', sentence: 'Do not whisper.', start: 2, fileName: 'ep1.srt', note: 'x'.repeat(600)
  });
  assert.equal(validated.note.length, 500);
});
test('Paket 4a: çift dosya EN+TR sıradan bağımsız algılanır ve ASS/SSA altyazı ayrıştırılır', async () => {
  const c = withDom(app());
  const assContent = [
    '[Script Info]',
    'Title: Sample',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    'Dialogue: 0,0:00:01.50,0:00:03.75,Default,,0,0,0,,{\\an8}{\\i1}Hello\\Nworld{\\i0}',
    'Dialogue: 0,0:00:04.00,0:00:05.00,Default,,0,0,0,,{\\p1}m 0 0 l 100 0{\\p0}',
    'Dialogue: 0,0:00:05.00,0:00:07.25,Default,,0,0,0,,Second, with comma.'
  ].join('\n');
  const { cues: assCues } = vm.runInContext(`parseSubtitles(${JSON.stringify(assContent)})`, c);
  assert.equal(assCues.length, 2);
  assert.equal(assCues[0].start, 1.5);
  assert.equal(assCues[0].end, 3.75);
  assert.equal(assCues[0].text, 'Hello world');
  assert.equal(assCues[1].text, 'Second, with comma.');

  const trSrt = '1\n00:00:01,000 --> 00:00:03,000\nŞimdi değil, daha sonra görüşürüz.\n\n2\n00:00:04,000 --> 00:00:06,000\nBu çok güzel bir fikir.\n';
  const enSrt = '1\n00:00:01,000 --> 00:00:03,000\nNot right now, we will see you later.\n\n2\n00:00:04,000 --> 00:00:06,000\nThat is a very good idea.\n';
  c.fileA = { name: 'subtitle_a.srt', size: trSrt.length, arrayBuffer: async () => new TextEncoder().encode(trSrt).buffer };
  c.fileB = { name: 'subtitle_b.srt', size: enSrt.length, arrayBuffer: async () => new TextEncoder().encode(enSrt).buffer };
  await vm.runInContext('handleSubtitleFiles([fileA, fileB])', c);
  assert.equal(vm.runInContext('fileName', c), 'subtitle_b.srt');
  assert.equal(vm.runInContext('state.turkishFileName', c), 'subtitle_a.srt');
  assert.equal(vm.runInContext('state.turkishMatches[0]', c), 'Şimdi değil, daha sonra görüşürüz.');
});
test('Paket 4b: SDH temizleme işaretleri korur, seslendirmede efektleri atar ve oto-senkron kaymayı bulur', () => {
  const c = withDom(app());
  const raw = [
    { start: 0, end: 1.5, text: '♪ Soft music playing ♪' },
    { start: 2, end: 4, text: '[sighs] JOHN: Wait a minute! (DOOR SLAMS)' },
    { start: 5, end: 7, text: 'We are fine.' }
  ];
  const cleaned = c.StudyTools.cleanCuesSdh(raw, true);
  assert.equal(cleaned.length, 2);
  assert.equal(cleaned[0].text, 'Wait a minute!');
  assert.equal(cleaned[0].rawIndex, 1);
  assert.deepEqual(Array.from(c.StudyTools.groupCues(cleaned, false)[0].sourceIndices), [1]);

  vm.runInContext(`
    globalThis.spoken = [];
    globalThis.speechSynthesis = { cancel(){}, getVoices(){return []}, speak(u){ spoken.push(u.text); } };
    window.speechSynthesis = speechSynthesis;
    globalThis.SpeechSynthesisUtterance = function(text){ this.text = text; };
    speakText('[sighs] Hello there! ♪');
  `, c);
  assert.equal(c.spoken[0], 'Hello there!');

  const enCues = [
    { start: 5, end: 7, text: 'One.' },
    { start: 10, end: 12.5, text: 'Two.' },
    { start: 18, end: 20, text: 'Three.' },
    { start: 26, end: 29, text: 'Four.' }
  ];
  const trDelayed = enCues.map(q => ({ start: q.start + 3.0, end: q.end + 3.0, text: 'TR ' + q.text }));
  const resNeg = c.StudyTools.estimateTurkishOffset(enCues, trDelayed);
  assert.ok(Math.abs(resNeg.offset - (-3.0)) <= 0.1, `beklenen -3.0, gelen ${resNeg.offset}`);
  assert.equal(resNeg.matchedCount, 4);

  const trEarly = enCues.map(q => ({ start: q.start - 2.5, end: q.end - 2.5, text: 'TR ' + q.text }));
  const resPos = c.StudyTools.estimateTurkishOffset(enCues, trEarly);
  assert.ok(Math.abs(resPos.offset - 2.5) <= 0.1, `beklenen +2.5, gelen ${resPos.offset}`);
  assert.equal(resPos.matchedCount, 4);
});
test('Paket 5: yerel video/ses shadowing döngü, sonda duraklatma ve otomatik takibi senkronlar', () => {
  const c = withDom(app());
  vm.runInContext(`
    globalThis.revokedUrls = [];
    globalThis.URL = { createObjectURL: () => 'blob:local-episode', revokeObjectURL: url => revokedUrls.push(url) };
    const media = $('study-media');
    media.paused = false;
    media.currentTime = 0;
    globalThis.pauseCalls = 0;
    media.pause = () => { pauseCalls++; media.paused = true; };
    media.play = () => { media.paused = false; return Promise.resolve(); };
    media.load = () => {};
    media.removeAttribute = () => {};

    state.rawCues = [
      { start: 1, end: 3, text: 'First cue.' },
      { start: 4, end: 7, text: 'Second cue.' }
    ];
    rebuildEnglishCues(false);
    state.current = 0;
    attachMediaFile({ name: 'episode.mp4', type: 'video/mp4' });

    state.mediaLoop = true;
    media.currentTime = 3.2;
    handleMediaTimeUpdate();
    globalThis.afterLoopTime = media.currentTime;

    state.mediaLoop = false;
    state.mediaAutoPause = true;
    media.paused = false;
    media.currentTime = 3.1;
    handleMediaTimeUpdate();
    globalThis.pausedAfterEnd = media.paused;

    state.mediaAutoPause = false;
    state.mediaFollow = true;
    media.paused = false;
    media.currentTime = 5.2;
    handleMediaTimeUpdate();
    globalThis.followedIndex = state.current;
    globalThis.timeAfterFollow = media.currentTime;

    detachMediaFile();
  `, c);
  assert.ok(c.afterLoopTime >= 0.9 && c.afterLoopTime <= 1.0);
  assert.equal(c.pausedAfterEnd, true);
  assert.equal(c.pauseCalls >= 1, true);
  assert.equal(c.followedIndex, 1);
  assert.equal(c.timeAfterFollow, 5.2);
  assert.deepEqual(Array.from(c.revokedUrls), ['blob:local-episode']);
  assert.equal(vm.runInContext('state.mediaUrl', c), '');
});
test('kelime kartı çekimli kelimede doğru kökü bulur: hated şapka, hoping zıplamak, doing geyik değildir', () => {
  const c = app();
  const beklenen = {
    // Kökü -e ile biten fiiller, kısa ve başka anlamlı kelimeyle karışmamalı
    hate: ['hates', 'hated', 'hating'], hope: ['hopes', 'hoped', 'hoping'], care: ['cares', 'cared', 'caring'],
    use: ['uses', 'using'], note: ['notes', 'noted', 'noting'], rate: ['rates', 'rated'], ride: ['rides', 'riding'],
    tape: ['tapes', 'taped', 'taping'], scare: ['scares', 'scaring'], stare: ['stares', 'stared', 'staring'],
    scrape: ['scrapes', 'scraped'], cope: ['copes', 'coped'], cure: ['cures', 'cured', 'curing'], save: ['saves', 'saved', 'saving'],
    believe: ['believes', 'believed'], breathe: ['breathes', 'breathed', 'breathing'], paste: ['pastes', 'pasted'],
    dine: ['dines', 'dined'], bite: ['bites', 'biting'],
    // İsim ve sıfatlar
    plane: ['planes'], site: ['sites'], wine: ['wines'], code: ['codes'], cave: ['caves'], robe: ['robes'], envelope: ['envelopes'],
    fare: ['fares'], fate: ['fates'], dude: ['dudes'], toe: ['toes'], cute: ['cuter', 'cutest'], fine: ['finer', 'finest'], pale: ['paler'],
    // Son harfi ikizleyen kısa kökler yine kısa kalmalı
    hop: ['hopped', 'hopping'], plan: ['planned', 'planning'], star: ['starring'], scar: ['scarred'], tap: ['tapped', 'tapping'],
    win: ['winning'], big: ['bigger', 'biggest'], scrap: ['scrapped'],
    // İki kök de yazıma uyuyorsa fiil olan seçilir
    envelop: ['enveloped', 'enveloping'], suit: ['suited'], sing: ['sings', 'singing'],
    // Düzensiz ve ön ekli biçimler
    do: ['does', 'did', 'done', 'doing'], be: ['am', 'is', 'are', 'was', 'were', 'been'], understand: ['understands', 'understood'],
    misunderstand: ['misunderstood'], overcome: ['overcame'], undertake: ['undertook', 'undertaken'], undergo: ['underwent', 'undergone'],
    overhear: ['overheard'], forget: ['forgot', 'forgotten'], become: ['became'], ski: ['skied', 'skiing'],
    // -ves çoğulları ile -ve fiilleri
    shelf: ['shelves'], wolf: ['wolves'], thief: ['thieves'], knife: ['knives'], scarf: ['scarves'],
    // Öteden beri doğru çalışanlar
    box: ['boxes'], wish: ['wishes', 'wished'], try: ['tries', 'tried'], die: ['dies', 'died', 'dying'], pass: ['passes', 'passed'],
    make: ['making'], happy: ['happier'], clumsy: ['clumsily'], movie: ['movies'], quiz: ['quizzes']
  };
  const yanlis = [];
  for (const [kok, bicimler] of Object.entries(beklenen)) {
    for (const bicim of bicimler) {
      const bulunan = c.StudyTools.dictionaryLookup(bicim);
      if (bulunan?.lemma !== kok) yanlis.push(`${bicim} → ${bulunan ? `${bulunan.lemma} (${bulunan.meaning})` : 'yok'}, beklenen ${kok}`);
    }
  }
  assert.deepEqual(yanlis, []);
});
test('kelime kartı ön eke benzeyen kelimeyi bölmez: pretend "ön eğilim", reverse "yeniden dize" değildir', () => {
  const c = app();
  const beklenen = {
    pretend: /gibi yapmak/, reverse: /ters/, poker: /poker/, tender: /yumuşak|şefkatli/, retire: /emekli/, resolve: /çözmek/,
    underestimate: /küçümsemek/, repetition: /tekrar/, prerequisite: /ön koşul/, preamble: /giriş/, kite: /uçurtma/, pope: /papa/,
    solely: /yalnızca/, slammer: /hapishane/, stainless: /paslanmaz/
  };
  for (const [kelime, anlam] of Object.entries(beklenen)) {
    const bulunan = c.StudyTools.dictionaryLookup(kelime);
    assert.equal(bulunan?.lemma, kelime, `${kelime} kendi anlamıyla bulunmalı`);
    assert.match(bulunan.meaning, anlam, kelime);
  }
  // Aynı yazımda iki kelime varsa kart ikisini de söyler.
  assert.match(c.StudyTools.dictionaryLookup('leaves').meaning, /yaprak/);
  assert.match(c.StudyTools.dictionaryLookup('leaves').meaning, /ayrıl/);
  assert.match(c.StudyTools.dictionaryLookup('lives').meaning, /hayat/);
  assert.match(c.StudyTools.dictionaryLookup('lives').meaning, /yaşı/);
});
test('kelime kartı yazımı tutmayan köke gitmez: sines günah, crapes çöp, rearrest arka değildir', () => {
  const c = app();
  const bul = kelime => c.StudyTools.dictionaryLookup(kelime);
  // -es yalnız s, x, z, ch, sh, o ve i harfinden sonra gelir; kısa kök -er ve -ed alırken son harfini ikizler, başka kök ikizlemez.
  const yanlisKokler = {
    sines: 'sin', crapes: 'crap', chines: 'chin', thanes: 'than', tines: 'tin', pates: 'pat', bates: 'bat', rubes: 'rub', rimes: 'rim', amides: 'amid',
    colones: 'colon', gourdes: 'gourd', cartes: 'cart', barres: 'bar', banquettes: 'banquet', shoppes: 'shop', withes: 'with', fores: 'for', loges: 'log',
    testes: 'test', singes: 'sing', singed: 'sing', franchisees: 'franchise', licensees: 'license', hies: 'hi', lades: 'lad', bating: 'bat', laded: 'lad', rimed: 'rim', jared: 'jar',
    meed: 'me', privateer: 'private', gazetteer: 'gazette', posttest: 'post', rearrest: 'rear', reviewers: 'viewer', reformers: 'former', underwriters: 'writer', skier: 'sky',
    easterly: 'easter', decrement: 'decree', doneness: 'donee', hominess: 'homie', recursive: 'cursive', reside: 'side', regeneration: 'generation'
  };
  const yanlis = Object.entries(yanlisKokler).filter(([kelime, kok]) => bul(kelime)?.lemma === kok).map(([kelime, kok]) => `${kelime} → ${kok}`);
  assert.deepEqual(yanlis, []);
  const dogruKokler = {
    boxes: 'box', matches: 'match', heroes: 'hero', goes: 'go', taxies: 'taxi', chilies: 'chili', buses: 'bus', busses: 'bus', gases: 'gas', quizzes: 'quiz', whizzes: 'whiz',
    travelled: 'travel', kidnapped: 'kidnap', layered: 'layer', seeing: 'see', canoeing: 'canoe', ageing: 'age', bingeing: 'binge', agreed: 'agree', freest: 'free', fryer: 'fry', overrode: 'override',
    reviewers: 'review', recruiters: 'recruit', rearrest: 'arrest', untying: 'untie', singing: 'sing', bused: 'bus', chicest: 'chic', quitting: 'quit', equipped: 'equip'
  };
  assert.deepEqual(Object.entries(dogruKokler).filter(([kelime, kok]) => bul(kelime)?.lemma !== kok).map(([kelime, kok]) => `${kelime} → ${bul(kelime)?.lemma}, beklenen ${kok}`), []);
});
test('kelime kartı ekli kelimeye kendi anlamını verir: recognition "yeniden biliş", unmanned "olumsuz adam" değildir', () => {
  const c = app();
  const beklenen = {
    recognition: /tanıma/, representation: /temsil/, reside: /ikamet|oturmak/, reaction: /tepki/, reflux: /reflü/, relocation: /taşınma/, regeneration: /yenilenme/, revocation: /iptal/,
    unmanned: /insansız/, unmarked: /işaretsiz/, untrained: /eğitimsiz/, unstable: /dengesiz|istikrarsız/, unsound: /sağlam olmayan|çürük/, unfinished: /bitmemiş|yarım/, uninvited: /davetsiz/,
    mismatch: /uyumsuzluk/, predate: /önce/, disjoint: /ayrık/, seamless: /kusursuz|pürüzsüz/, faceless: /kimliği belirsiz|yüzsüz|yüzü/, management: /yönetim/, internment: /gözaltı|enterne/,
    browser: /tarayıcı/, programmer: /programcı|yazılımcı/, interpreter: /tercüman/, recorder: /kayıt cihazı/, liner: /astar|gemi/, beginner: /yeni başlayan|acemi/, skier: /kayakçı/, wiper: /silecek/,
    patiently: /sabırla/, evenly: /eşit/, sorely: /fena/, largely: /büyük ölçüde/, presently: /şu anda/, poorly: /kötü/, jointly: /birlikte|ortaklaşa/, privately: /özel olarak|baş başa/, easterly: /doğu/,
    cooler: /daha serin/, lower: /daha düşük/, shot: /vur/
  };
  const yanlis = Object.entries(beklenen).map(([kelime, anlam]) => [kelime, anlam, c.StudyTools.dictionaryLookup(kelime)?.meaning]).filter(([, anlam, bulunan]) => !anlam.test(bulunan || '')).map(([kelime, , bulunan]) => `${kelime}: ${bulunan}`);
  assert.deepEqual(yanlis, []);
});
test('kelime kartı "daha" ve "en" biçimlerini doğru anlamdan kurar: closer "kapatmak", kindest "tür" değildir', () => {
  const c = app();
  const anlam = kelime => c.StudyTools.dictionaryLookup(kelime);
  const beklenen = {
    closer: 'daha yakın', closest: 'en yakın', bigger: 'daha büyük', longest: 'en uzun', kindest: 'en nazik', meaner: 'daha kaba, daha kötü', meanest: 'en kaba, en kötü', lightest: 'en hafif, en açık (renk)', coldest: 'en soğuk',
    fairer: 'daha adil', finest: 'en iyi, en ince', safest: 'en güvenli', happier: 'daha mutlu', prettiest: 'en güzel', oldest: 'en eski, en yaşlı', fewer: 'daha az', gravest: 'en ciddi', hippest: 'en havalı'
  };
  assert.deepEqual(Object.entries(beklenen).filter(([kelime, metin]) => anlam(kelime)?.meaning !== metin).map(([kelime, metin]) => `${kelime}: ${anlam(kelime)?.meaning}, beklenen ${metin}`), []);
  assert.equal(anlam('closer').lemma, 'close', 'kök yine gösterilir');
  // İşi yapan kişi ya da araç, işin kendisi değildir.
  assert.equal(anlam('betrayer').meaning, 'ihanet etmek (yapan kişi ya da araç)');
  assert.equal(anlam('recruiters').meaning, 'işe almak (yapan kişi ya da araç)');
  assert.doesNotMatch(anlam('papers').meaning, /yapan/);
  assert.doesNotMatch(anlam('remembers').meaning, /yapan/);
});
test('kişi adı sözlük kelimesi sanılmaz: James reçel, Mark işaret değildir', () => {
  const c = app();
  const anlam = (kelime, cumle) => c.StudyTools.contextMeaning(kelime, cumle);
  // Yalnız ad olan kelimeler her yerde, küçük harfli otomatik altyazıda da addır.
  for (const [kelime, cumle] of [['James', 'James, come here.'], ['Peter', 'I saw Peter yesterday.'], ['peter', 'hey peter how are you'], ["Peter's", "Peter's car is outside."], ['Homer', 'Homer, dinner is ready.'], ['Michael', 'Michael!'], ['Carly', 'Is Carly home?'], ['Parkers', 'The Parkers are here.']]) {
    assert.equal(anlam(kelime, cumle), 'kişi adı', cumle);
  }
  // Hem ad hem kelime olanlarda büyük harfe ve cümledeki yere bakılır; kelimenin kendi anlamı da yazılır.
  const adlar = [
    ['Mark', 'I told Mark the truth.'], ['Mark', 'Mark, wait!'], ['Mark', 'Mark is late again.'], ["Bill's", "Bill's not here."], ['Grace', 'Come on, Grace.'], ['Will', 'I love you, Will.'], ['Rose', "Rose, don't go."], ['Frank', 'This is Frank.'],
    ['Jack', "Jack, I'm flying."], ['Stone', 'Detective Stone is here.'], ['White', 'Mr. White, please sit down.'], ['Harry', "You're a wizard, Harry."], ['Harry', 'Harry thinks so.'], ['Snow', 'You know nothing, Jon Snow.'], ['Hunter', 'Hunter, get down!'], ['May', 'Aunt May made dinner.'], ['Walker', '- Walker! - Yes, sir?']
  ];
  for (const [kelime, cumle] of adlar) assert.match(anlam(kelime, cumle) || '', /^kişi adı \(kelime anlamı: .+\)$/, cumle);
  assert.equal(anlam('Mark', 'I told Mark the truth.'), 'kişi adı (kelime anlamı: işaret, iz, not)');
  // Listede olmayan büyük harfli kelime kişi, yer ya da marka olabilir.
  assert.equal(anlam('Bridge', 'We drove over the Golden Gate Bridge.'), 'özel isim (kelime anlamı: köprü)');
  // Cümle başındaki büyük harf, tümü büyük yazılmış satır, unvan, gün ve aile sözcükleri ad değildir.
  const adOlmayanlar = [
    ['Mark', 'Mark my words.'], ['Will', 'Will you marry me?'], ['Grace', 'Grace under fire is a gift.'], ['Rose', 'Rose petals were everywhere.'], ['Stone', 'He said: "Stone cold."'], ['Close', 'Wait... Close the door.'], ['Go', '- Ready? - Go home.'],
    ['MARK', 'MARK THE SPOT NOW'], ['Mom', "I'll ask Mom."], ['Friday', 'See you on Friday.'], ['Doctor', 'Thank you, Doctor.'], ['Honor', 'Yes, Your Honor.'], ['English', 'Do you speak English?'], ['mark', 'There is a mark on the wall.'], ['God', 'Oh my God!'], ['President', 'Mr. President, we have a problem.']
  ];
  assert.deepEqual(adOlmayanlar.filter(([kelime, cumle]) => /kişi adı|özel isim/.test(anlam(kelime, cumle) || '')).map(([, cumle]) => cumle), []);
});
test('kişi adları ne ipucu listesine ne bölümün zor kelimelerine girer', () => {
  const c = app();
  const ipuclari = [...c.StudyTools.offlineSentenceGlossary('I told Mark and Peter to bury the evidence near the river.')].map(item => item.term);
  assert.deepEqual(ipuclari, ['told', 'bury', 'evidence', 'near', 'river']);
  const ozet = c.StudyTools.analyzeEpisode([
    { start: 0, end: 2, text: "You're a wizard, Harry." }, { start: 3, end: 5, text: 'Harry, where is Dolores?' }, { start: 6, end: 8, text: 'Do not harry the witness, James.' }
  ]);
  const zorlar = [...ozet.advancedWords].map(item => `${item.word} ${item.count}`);
  assert.deepEqual(zorlar.filter(satir => /^(?:harry|dolor|jam) /.test(satir)), ['harry 1'], 'yalnız küçük harfli "harry" kelimedir');
});
test('büyük harfli ve noktalı kısaltmalar küçük harfli kelimeyle karışmaz: US "bizi", a.m. "bir" değildir', () => {
  const c = withDom(app());
  const kelimeler = metin => [...vm.runInContext(`getLineWords(${JSON.stringify(metin)}).map(m => m[0])`, c)];
  assert.deepEqual(kelimeler("It's 3 a.m. in the U.S. now."), ["It's", 'a.m.', 'in', 'the', 'U.S.', 'now']);
  assert.deepEqual(kelimeler('Go home. A man waits.'), ['Go', 'home', 'A', 'man', 'waits']);
  const beklenen = [
    ['US', 'I moved to the US last year.', /ABD/], ['U.S.', 'He left the U.S. in May.', /ABD/], ['IT', 'He works in IT.', /bilgi işlem/], ['AM', "It's 3 AM.", /öğleden önce/], ['a.m.', 'Meet me at 5 a.m. sharp.', /öğleden önce/], ['p.m.', 'It was 9 p.m.', /öğleden sonra/],
    ['ER', 'Get him to the ER!', /acil servis/], ['OR', "She's in the OR.", /ameliyathane/], ['ID', 'Show me your ID.', /kimlik/], ['AIDS', 'He died of AIDS.', /AIDS/], ['DNA', 'The DNA is a match.', /DNA/], ['FBI', 'FBI! Open up!', /FBI/]
  ];
  assert.deepEqual(beklenen.filter(([kelime, cumle, anlam]) => !anlam.test(c.StudyTools.contextMeaning(kelime, cumle) || '')).map(([kelime, cumle]) => `${kelime}: ${c.StudyTools.contextMeaning(kelime, cumle)} (${cumle})`), []);
  // Bağırılan satırda her kelime büyük yazılır.
  assert.equal(c.StudyTools.contextMeaning('US', 'LET US GO!'), null);
  assert.equal(c.StudyTools.contextMeaning('us', 'Let us go.'), null);
});
test('konuşma dilinde kısalan, uzayan ve İngiliz yazımıyla yazılan kelimeler çevrimdışı çözülür: would\'ve, goin\', sooo, favourite', () => {
  const c = app();
  // Kelime kartının sırası: konuşma biçimi, bağlam, sözlük
  const kart = (kelime, cumle = `Well, ${kelime} now.`) => c.SPOKEN_FORMS[c.StudyTools.plainWord(kelime)]?.meaning || c.StudyTools.contextMeaning(kelime, cumle) || c.StudyTools.dictionaryLookup(kelime)?.meaning || '';
  const kok = kelime => c.StudyTools.dictionaryLookup(kelime)?.lemma;
  const kisaltmalar = {
    "would've": /yapardı/, "could've": /yapabilirdi/, "should've": /yapmalıydı/, "must've": /yapmış olmalı/, "might've": /yapmış olabilir/, "who've": /kim/, "how'd": /nasıl/, "what'd": /ne/, "where'd": /nere/, "why'd": /neden/,
    "there'd": /olurdu/, "this'll": /bu/, "how're": /nasıl/, "d'you": /mısın|misin/, "y'know": /biliyorsun/, "needn't": /gerek/, "shan't": /-meyece/, "s'posed": /gereken|beklenen/, whaddya: /ne/
  };
  for (const [kelime, anlam] of Object.entries(kisaltmalar)) assert.match(kart(kelime), anlam, kelime);
  // Her kelimeye eklenebilen 'll, 've, 're, 'd
  assert.match(kart("everything'll"), /her şey.*gelecek/);
  assert.match(kart("nobody'd"), /hiç kimse/);
  // Düşen "g"
  assert.deepEqual(['goin', 'doin', 'talkin', 'nothin', 'somethin', 'mornin', 'darlin', 'makin', 'gettin'].map(kok), ['go', 'do', 'talk', 'nothing', 'something', 'morning', 'darling', 'make', 'get']);
  assert.equal(kok('Marin'), undefined, 'özel ada "g" eklenmez');
  assert.equal(kok('cousin'), 'cousin');
  // Uzatılan harfler: önce çift harf denenir, "goood" tanrı değildir.
  assert.deepEqual(['sooo', 'nooo', 'ohhh', 'goood', 'helllo', 'pleeease', 'yesss', 'hmmm', 'waaait', 'Heyyy'].map(kok), ['so', 'no', 'oh', 'good', 'hello', 'please', 'yes', 'hmm', 'wait', 'hey']);
  // İngiliz yazımı
  const ingiliz = {
    favourite: 'favorite', colour: 'color', neighbours: 'neighbor', behaviour: 'behavior', honourable: 'honorable', realise: 'realize', apologised: 'apologize', recognising: 'recognize', organisation: 'organization', paralysed: 'paralyzed',
    theatre: 'theater', centre: 'center', metres: 'meter', defence: 'defense', licence: 'license', counsellor: 'counselor', marvellous: 'marvelous', anaesthetic: 'anesthetic', pyjamas: 'pajamas', moustache: 'mustache', tyres: 'tire', programme: 'program', sceptical: 'skeptical', jewellery: 'jewelry'
  };
  assert.deepEqual(Object.keys(ingiliz).filter(kelime => kok(kelime) !== ingiliz[kelime]).map(kelime => `${kelime} → ${kok(kelime)}`), []);
  // Kelimenin kendi karşılığı varsa yazım kuralı onu değiştirmez.
  assert.equal(kok('four'), 'four');
  assert.equal(kok('wise'), 'wise');
});
test('kesmeyle başlayan kısaltma başka kelime sanılmaz: \'cause "neden", \'bout "maç" değildir', () => {
  const c = app();
  const anlam = (kelime, cumle) => c.SPOKEN_FORMS[c.StudyTools.plainWord(kelime)]?.meaning || c.StudyTools.contextMeaning(kelime, cumle) || c.StudyTools.dictionaryLookup(kelime)?.meaning || '';
  const beklenen = [
    ['cause', "I'm here 'cause I love you.", /çünkü/], ['Cause', 'Cause I said so.', /çünkü/], ['cause', "I can't go, cause it's raining.", /çünkü/], ['cause', 'What was the cause of death?', /^neden/], ['cause', "Don't cause any trouble.", /sebep olmak/], ['cause', "It's a good cause.", /neden/],
    ['bout', "What 'bout me?", /hakkında/], ['bout', 'He won the bout last night.', /maç/], ['em', "Go get 'em!", /onlar/], ['til', "Wait 'til tomorrow.", /kadar/], ['kay', "'Kay, let's go.", /tamam/], ['course', "'Course I do.", /elbette/], ['course', 'I took a cooking course.', /kurs/], ['scuse', "'Scuse me.", /affed/]
  ];
  for (const [kelime, cumle, dogru] of beklenen) assert.match(anlam(kelime, cumle), dogru, cumle);
});
test('sayfada ve README dosyasında yazan kelime, kalıp ve çok anlamlı kelime sayıları gerçek sayıları tutar', () => {
  const c = app();
  const gercek = c.CORE_DICTIONARY.size;
  const metinler = { 'web/index.html': webFile('index.html'), 'README.md': fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8') };
  for (const [ad, metin] of Object.entries(metinler)) {
    const yazanlar = [...metin.matchAll(/(\d{1,3}\.\d{3})\+ kelimelik/g)].map(m => Number(m[1].replace('.', '')));
    assert.ok(yazanlar.length > 0, `${ad} kelime sayısını söylemeli`);
    for (const yazan of yazanlar) assert.ok(yazan <= gercek && gercek - yazan < 500, `${ad}: ${yazan} yazıyor, sözlükte ${gercek} kelime var`);
  }
  const readme = metinler['README.md'];
  const sayilar = kalip => [...new Set([...readme.matchAll(kalip)].map(m => Number(m[1])))];
  assert.deepEqual(sayilar(/(\d+) benzersiz (?:dizi\/film )?deyim/g), [c.SUBTITLE_IDIOMS.length], 'README kalıp sayısı');
  assert.deepEqual(sayilar(/(\d+) çok anlamlı kelime/g), [vm.runInContext('Object.keys(CONTEXT_RULES).length', c)], 'README çok anlamlı kelime sayısı');
});
test('kelime kartı tireli sayıları çevrimdışı söyler', () => {
  const c = app();
  const anlam = kelime => c.StudyTools.dictionaryLookup(kelime);
  assert.equal(anlam('thirty-two').meaning, 'otuz iki');
  assert.equal(anlam('ninety-eight').meaning, 'doksan sekiz');
  assert.equal(anlam('Forty-eight').level, 'A1');
  assert.equal(anlam('twenty-second').meaning, 'yirmi ikinci');
  assert.equal(anlam('fifty-first').meaning, 'elli birinci');
  // "pulse is one-twenty" ile "the train leaves at one-twenty" aynı yazılır.
  assert.equal(anlam('one-twenty').meaning, 'yüz yirmi ya da saat 1.20');
  assert.equal(anlam('two-fifty').meaning, 'iki yüz elli ya da saat 2.50');
  assert.equal(anlam('three-sixty').meaning, 'üç yüz altmış');
  assert.equal(anlam('eleven-thirty').meaning, 'saat 11.30');
  assert.equal(anlam('twenty-table'), null);
});
test('aksanlı harf kelimeyi bölmez: "cafés" kelime kartında, diktede ve cümle kurmada tek kelimedir', () => {
  const c = withDom(app());
  const kelimeler = metin => vm.runInContext(`getLineWords(${JSON.stringify(metin)}).map(m => m[0])`, c);
  assert.deepEqual([...kelimeler('My fiancé knows plenty of cafés.')], ['My', 'fiancé', 'knows', 'plenty', 'of', 'cafés']);
  assert.deepEqual([...kelimeler('naïve cafe\u0301 don’t')], ['naïve', 'cafe\u0301', 'don’t']);

  assert.equal(c.StudyTools.dictionaryLookup('cafés').lemma, 'cafe');
  assert.match(c.StudyTools.dictionaryLookup('Fiancé').meaning, /nişanlı/);
  assert.match(c.StudyTools.dictionaryLookup('naïve').meaning, /saf/);

  const dikte = c.StudyTools.gradeDictation('Plenty of cafés here.', 'plenty of cafes here');
  assert.equal(dikte.exact, true, 'aksansız yazım doğru sayılmalı');
  assert.equal(dikte.expectedCount, 4);
  assert.equal(c.normalizePracticeText(' Fiancé '), 'fiance');
  assert.equal(c.StudyTools.gradeDictation("It's mine.", "İt's mıne").exact, true, 'Türkçe klavyeyle yazılan İ ve ı da i sayılmalı');
  assert.equal(vm.runInContext('buildDictationHint("Two cafés", 2)', c), 'T__  c____');

  assert.deepEqual([...c.StudyTools.tokenizeScrambleSentence('We love these cafés.').tokens], ['We', 'love', 'these', 'cafés']);
  const ozet = c.StudyTools.analyzeEpisode([1, 2, 3].map(i => ({ start: i, end: i + 1, text: 'The cafés near the hotel were naïve.' })));
  assert.ok(!ozet.topWords.some(item => item.word === 'caf' || item.word === 'na'));
  assert.equal(ozet.wordCount, 21);
  assert.equal(c.StudyTools.buildClozeSentence('caf', 'Two cafés.'), null);
  assert.equal(c.StudyTools.buildClozeSentence('cafés', 'Two cafés.').masked, 'Two _____.');
});
test('hazır sahnelerde özel adlar dışında her kelimenin çevrimdışı anlamı vardır', () => {
  const c = app();
  const ozelAdlar = new Set(['mercer', 'vance', 'maya', 'clara', 'leo', 'sam', 'deniz', 'kaya']);
  const sahneler = JSON.parse(vm.runInContext('JSON.stringify(SAMPLE_SCENES.map(s => ({ id: s.id, enCues: s.enCues })))', c));
  const paketler = path.join(__dirname, '..', 'web', 'packs');
  for (const dosya of fs.readdirSync(paketler)) sahneler.push({ id: dosya, enCues: JSON.parse(fs.readFileSync(path.join(paketler, dosya), 'utf8')).enCues });
  assert.equal(sahneler.length, 14);
  const anlamsiz = [];
  for (const { id, enCues } of sahneler) {
    for (const { text } of enCues) {
      for (const kelime of vm.runInContext(`getLineWords(${JSON.stringify(text)}).map(m => m[0])`, c)) {
        const yalin = c.StudyTools.plainWord(kelime);
        // Tek harf ('Exhibit B') kelime değildir.
        if (yalin.length < 2 || ozelAdlar.has(yalin) || c.SPOKEN_FORMS[yalin] || c.StudyTools.contextMeaning(kelime, text) || c.StudyTools.dictionaryLookup(kelime)) continue;
        anlamsiz.push(`${id}: ${kelime}`);
      }
    }
  }
  assert.deepEqual(anlamsiz, []);
});
test('çeviri alınamayınca gösterilen kelime ipuçları yardımcı kelimelerle dolmaz', () => {
  const c = app();
  const ipuclari = cumle => [...c.StudyTools.offlineSentenceGlossary(cumle)].map(item => item.term.toLowerCase());
  assert.deepEqual(ipuclari('She could not have been there when they had hidden the necklace under the kitchen floor.'), ['hidden', 'necklace', 'under', 'kitchen', 'floor']);
  assert.deepEqual(ipuclari('If these were mine, I would do what those men did with him: bury the evidence.'), ['men', 'bury', 'evidence']);
  // Çok kısa cümlede yalnız yardımcı kelime varsa yine yardım edilir.
  assert.ok(ipuclari('They had these.').length > 0);
});
test('Düzeltme 1: kısaltmalar, iyelik eki ve -ying/-ly kökleri çevrimdışı doğru çözülür', () => {
  const c = withDom(app());
  for (const contraction of ["i'm", "he's", "she's", "here's", "how's", "ma'am", "o'clock"]) {
    assert.ok(c.SPOKEN_FORMS[contraction], `${contraction} SPOKEN_FORMS içinde olmalı`);
  }
  const motherPos = vm.runInContext('StudyTools.dictionaryLookup("mother\'s")', c);
  assert.equal(motherPos.lemma, 'mother');
  const dying = vm.runInContext('StudyTools.dictionaryLookup("dying")', c);
  assert.equal(dying.lemma, 'die');
  assert.match(dying.meaning, /ölmek/);
  const lying = vm.runInContext('StudyTools.dictionaryLookup("lying")', c);
  assert.equal(lying.lemma, 'lie');
  const lately = vm.runInContext('StudyTools.dictionaryLookup("lately")', c);
  assert.equal(lately.lemma, 'lately');
  assert.match(lately.meaning, /son zamanlarda/);

  vm.runInContext(`
    state.rawCues = [{ start: 0, end: 3, text: "I'm holding my mother's hand." }];
    rebuildEnglishCues(false);
    state.current = 0;
    translateSentence = () => { throw new Error('çevrimdışı çözüm varken ağ çağrılmamalı'); };
    selectWord(0, 0, "I'm", 0, false);
    globalThis.imMeaning = $('popover-meaning').textContent;
    selectWord(0, 15, "mother's", 0, false);
    globalThis.motherMeaning = $('popover-meaning').textContent;
  `, c);
  assert.ok(c.imMeaning.length > 0);
  assert.match(c.motherMeaning, /anne/);
});
test('Düzeltme 2: medya paneli gizlendiğinde sonraki medya olaylarıyla kendiliğinden geri açılmaz', () => {
  const c = withDom(app());
  vm.runInContext(`
    globalThis.URL = { createObjectURL: () => 'blob:clip', revokeObjectURL() {} };
    const classes = new Set(['hidden']);
    const stage = $('media-stage');
    stage.classList = {
      add(cls) { classes.add(cls); },
      remove(cls) { classes.delete(cls); },
      toggle(cls, force) { const on = force === undefined ? !classes.has(cls) : Boolean(force); if (on) classes.add(cls); else classes.delete(cls); return on; },
      contains(cls) { return classes.has(cls); }
    };
    state.rawCues = [{ start: 0, end: 3, text: 'Hello there.' }];
    rebuildEnglishCues(false);
    attachMediaFile({ name: 'clip.mp4', type: 'video/mp4' });
    globalThis.visibleAfterAttach = !stage.classList.contains('hidden');

    $('quick-media').listeners.click();
    syncMediaStage();
    globalThis.hiddenAfterPauseSync = stage.classList.contains('hidden');
    globalThis.collapsedLabel = $('quick-media').textContent;

    $('quick-media').listeners.click();
    globalThis.visibleAfterReopen = !stage.classList.contains('hidden');
  `, c);
  assert.equal(c.visibleAfterAttach, true);
  assert.equal(c.hiddenAfterPauseSync, true);
  assert.equal(c.collapsedLabel, 'Medyayı göster');
  assert.equal(c.visibleAfterReopen, true);
});
test('Düzeltme 3: SDH açıldığında efekt satırındaki konum başa atmaz ve TR efektleri de temizlenir', () => {
  const c = withDom(app());
  vm.runInContext(`
    state.rawCues = [
      { start: 0, end: 2, text: 'Line zero.' },
      { start: 3, end: 5, text: 'Line one.' },
      { start: 6, end: 8, text: '♪ Soft music ♪' },
      { start: 9, end: 11, text: 'Line three after music.' }
    ];
    state.turkishRaw = [
      { start: 0, end: 2, text: 'Sıfırıncı satır.' },
      { start: 3, end: 5, text: '[iç çeker] Birinci satır.' },
      { start: 6, end: 8, text: '♪ Yumuşak müzik ♪' },
      { start: 9, end: 11, text: 'Müzikten sonraki satır.' }
    ];
    rebuildEnglishCues(false);
    state.current = 2;
    changeSdhCleaning(true);
  `, c);
  assert.equal(vm.runInContext('state.english[state.current].text', c), 'Line three after music.');
  assert.equal(vm.runInContext('state.turkishMatches[1]', c), 'Birinci satır.');
});
test('Düzeltme 4 ve 5: iki İngilizce dosya yanlış TR eşleşmez rafa eklenir; ASS yapıştırma zamanlı ayrıştırılır', async () => {
  const c = withDom(app());
  const ep1Srt = '1\n00:00:01,000 --> 00:00:03,000\nWhat are you doing with this?\n\n2\n00:00:04,000 --> 00:00:06,000\nWe have to leave right now.\n';
  const ep2Srt = '1\n00:00:01,000 --> 00:00:03,000\nThat is not what they told us.\n\n2\n00:00:04,000 --> 00:00:06,000\nYou know we will figure it out.\n';
  c.en1 = { name: 'S01E01.srt', size: ep1Srt.length, arrayBuffer: async () => new TextEncoder().encode(ep1Srt).buffer };
  c.en2 = { name: 'S01E02.srt', size: ep2Srt.length, arrayBuffer: async () => new TextEncoder().encode(ep2Srt).buffer };
  await vm.runInContext('handleSubtitleFiles([en1, en2])', c);
  assert.equal(vm.runInContext('fileName', c), 'S01E01.srt');
  assert.equal(vm.runInContext('state.turkishRaw', c), null);
  assert.equal(vm.runInContext('sceneShelf.some(item => item.fileName === "S01E02.srt")', c), true);

  const assPaste = '[Script Info]\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:02.00,0:00:04.50,Default,,0,0,0,,{\\i1}Pasted ASS line.{\\i0}';
  await vm.runInContext(`handlePastedText(${JSON.stringify(assPaste)}, 'ASS Sahne')`, c);
  assert.equal(vm.runInContext('state.syntheticTime', c), false);
  assert.equal(vm.runInContext('state.english[0].start', c), 2);
  assert.equal(vm.runInContext('state.english[0].text', c), 'Pasted ASS line.');
});
test('Eksiklikler: çekmece sekmeleri ok tuşlarıyla gezer; Anki TSV kişisel notu ve bölüm kapsamını uygular', () => {
  const c = withDom(app());
  vm.runInContext(`
    $('vocab-tab-cards').focus = () => { globalThis.focusedDrawerTab = 'cards'; };
    $('vocab-tab-list').listeners.keydown({ key: 'ArrowRight', preventDefault() {} });
  `, c);
  assert.equal(c.focusedDrawerTab, 'cards');
  assert.equal(vm.runInContext('$("vocab-tab-list").tabIndex', c), -1);
  assert.equal(vm.runInContext('$("vocab-tab-cards").tabIndex', c), 0);

  const tsvWithNote = c.StudyTools.exportVocabularyTsv([
    { term: 'give up', meaning: 'pes etmek', note: 'phrasal verb', sentence: 'Never give up.', start: 14, fileName: 'ep1.srt' }
  ]);
  assert.equal(tsvWithNote, 'give up\tpes etmek [Not: phrasal verb]\tNever give up.\tep1.srt (0:14)');

  vm.runInContext(`
    globalThis.exportedContent = '';
    downloadTextFile = (_name, content) => { exportedContent = content; };
    state.rawCues = [{ start: 0, end: 2, text: 'Never give up.' }];
    rebuildEnglishCues(false);
    fileName = 'ep1.srt';
    vocabulary = [
      { term: 'give up', meaning: 'pes etmek', note: 'önemli', sentence: 'Never give up.', start: 1, fileName: 'ep1.srt' },
      { term: 'bridge', meaning: 'köprü', sentence: 'Cross the bridge.', start: 4, fileName: 'ep2.srt' }
    ];
    vocabSourceFilter = '__current__';
    $('export-tsv').listeners.click();
  `, c);
  assert.match(c.exportedContent, /give up\tpes etmek \[Not: önemli\]/);
  assert.doesNotMatch(c.exportedContent, /bridge/);
});
test('Mobil PWA ve yeni ikon seti: SVG, PNG boyutları, manifest, HTML meta ve mobil kart boşluğu geçerlidir', () => {
  const favicon = fs.readFileSync(path.join(__dirname, '..', 'web', 'favicon.svg'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'web', 'styles.css'), 'utf8');
  const green = css.match(/--action:\s*(#[0-9a-f]{6})/i)[1];
  assert.ok(favicon.toLowerCase().includes(green), 'simge açık temanın yeşilini kullanmalı');
  assert.doesNotMatch(favicon, /#F4C84C/i, 'eski marka rengi kalmamalı');

  const expectedIcons = [
    ['apple-touch-icon.png', 180, 180],
    ['icon-192.png', 192, 192],
    ['icon-512.png', 512, 512],
    ['icon-maskable-512.png', 512, 512]
  ];
  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const [file, width, height] of expectedIcons) {
    const buf = fs.readFileSync(path.join(__dirname, '..', 'web', 'icons', file));
    assert.equal(buf.subarray(0, 8).equals(pngSig), true, `${file} geçerli PNG imzası taşımalı`);
    assert.equal(buf.readUInt32BE(16), width, `${file} genişliği ${width} olmalı`);
    assert.equal(buf.readUInt32BE(20), height, `${file} yüksekliği ${height} olmalı`);
  }

  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'web', 'manifest.webmanifest'), 'utf8'));
  assert.ok(manifest.icons.some(i => i.sizes === '192x192' && i.type === 'image/png'));
  assert.ok(manifest.icons.some(i => i.sizes === '512x512' && i.purpose === 'any'));
  assert.ok(manifest.icons.some(i => i.sizes === '512x512' && i.purpose === 'maskable'));

  const html = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');
  assert.match(html, /viewport-fit=cover/);
  assert.match(html, /apple-touch-icon/);
  assert.match(html, /apple-mobile-web-app-capable/);

  const sw = fs.readFileSync(path.join(__dirname, '..', 'web', 'sw.js'), 'utf8');
  assert.match(sw, /icons\/icon-192\.png/);
  assert.match(sw, /icons\/icon-maskable-512\.png/);

  const c = withDom(app());
  vm.runInContext(`
    document.documentElement.clientWidth = 390;
    document.documentElement.clientHeight = 700;
    state.selectedWord = { index: 0, offset: 0 };
    const popover = $('word-popover');
    popover.getBoundingClientRect = () => ({ width: 370, height: 180 });
    const list = $('transcript');
    list.getBoundingClientRect = () => ({ top: 100, bottom: 620 });
    list.querySelector = () => ({
      querySelector: () => ({ getBoundingClientRect: () => ({ left: 220, top: 520, bottom: 550 }) })
    });
    positionWordMeaning();
    globalThis.mobileLeft = parseFloat(popover.style.left);
    globalThis.mobileTop = parseFloat(popover.style.top);
  `, c);
  assert.equal(c.mobileLeft, 10);
  assert.ok(c.mobileTop + 180 <= 700 - 86, `mobil kart alt çubuğun üstünde kalmalı (top=${c.mobileTop})`);
});

// --- Gömülü video altyazı ayıklama ve ilk sayfa yükleme düzeltmeleri ---
function concatBytes(...parts) {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}
function ebmlIdBytes(id) {
  if (id <= 0xff) return Uint8Array.from([id]);
  if (id <= 0xffff) return Uint8Array.from([(id >> 8) & 0xff, id & 0xff]);
  if (id <= 0xffffff) return Uint8Array.from([(id >> 16) & 0xff, (id >> 8) & 0xff, id & 0xff]);
  return Uint8Array.from([(id >>> 24) & 0xff, (id >> 16) & 0xff, (id >> 8) & 0xff, id & 0xff]);
}
function ebmlSizeBytes(size) {
  if (size < 0x7f) return Uint8Array.from([0x80 | size]);
  if (size < 0x3fff) return Uint8Array.from([0x40 | (size >> 8), size & 0xff]);
  if (size < 0x1fffff) return Uint8Array.from([0x20 | (size >> 16), (size >> 8) & 0xff, size & 0xff]);
  return Uint8Array.from([0x10 | (size >> 24), (size >> 16) & 0xff, (size >> 8) & 0xff, size & 0xff]);
}
function ebmlElem(id, payload) {
  return concatBytes(ebmlIdBytes(id), ebmlSizeBytes(payload.length), payload);
}
function ebmlUint(id, value) {
  const bytes = [];
  let v = value;
  do { bytes.unshift(v & 0xff); v = Math.floor(v / 256); } while (v > 0);
  return ebmlElem(id, Uint8Array.from(bytes));
}
function ebmlStr(id, text) {
  return ebmlElem(id, new TextEncoder().encode(text));
}
function mkvBlockBytes(trackNum, relMs, text) {
  const textBytes = new TextEncoder().encode(text);
  const rel = relMs < 0 ? 0x10000 + relMs : relMs;
  const hdr = Uint8Array.from([0x80 | trackNum, (rel >> 8) & 0xff, rel & 0xff, 0x00]);
  return concatBytes(hdr, textBytes);
}
function makeSliceOnlyFile(name, type, bytes) {
  return {
    name,
    type,
    size: bytes.length,
    slice(start = 0, end = bytes.length) {
      const sub = bytes.slice(start, end);
      return { arrayBuffer: async () => sub.buffer.slice(sub.byteOffset, sub.byteOffset + sub.byteLength) };
    }
  };
}
function mp4Box(type, payload) {
  const out = new Uint8Array(8 + payload.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, out.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(payload, 8);
  return out;
}
function mp4FullBox(type, version, flags, payload) {
  const hdr = new Uint8Array(4 + payload.length);
  hdr[0] = version;
  hdr[1] = (flags >> 16) & 0xff;
  hdr[2] = (flags >> 8) & 0xff;
  hdr[3] = flags & 0xff;
  hdr.set(payload, 4);
  return mp4Box(type, hdr);
}
function packIso639(code) {
  return (((code.charCodeAt(0) - 0x60) & 0x1f) << 10) | (((code.charCodeAt(1) - 0x60) & 0x1f) << 5) | ((code.charCodeAt(2) - 0x60) & 0x1f);
}

test('Gömülü MKV altyazıları (SRT + 9 sütunlu ASS, forced eleme, katman tekilleştirme) parça parça ayıklanır ve medyayla başlar', async () => {
  const c = withDom(app());
  vm.runInContext(`
    globalThis.URL = { createObjectURL: () => 'blob:mkv-episode', revokeObjectURL() {} };
  `, c);

  const assHeader = '[Script Info]\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n';
  const trackEntries = concatBytes(
    ebmlElem(0xae, concatBytes(ebmlUint(0xd7, 1), ebmlUint(0x83, 1), ebmlStr(0x86, 'V_MPEG4/ISO/AVC'))),
    ebmlElem(0xae, concatBytes(ebmlUint(0xd7, 2), ebmlUint(0x83, 0x11), ebmlStr(0x86, 'S_TEXT/UTF8'), ebmlStr(0x22b59c, 'eng'), ebmlStr(0x536e, 'English [Forced]'), ebmlUint(0x55aa, 1))),
    ebmlElem(0xae, concatBytes(ebmlUint(0xd7, 3), ebmlUint(0x83, 0x11), ebmlStr(0x86, 'S_TEXT/UTF8'), ebmlStr(0x22b59c, 'eng'), ebmlStr(0x536e, 'English'), ebmlUint(0x88, 1))),
    ebmlElem(0xae, concatBytes(ebmlUint(0xd7, 4), ebmlUint(0x83, 0x11), ebmlStr(0x86, 'S_TEXT/ASS'), ebmlStr(0x22b59c, 'eng'), ebmlStr(0x536e, 'Türkçe'), ebmlElem(0x63a2, new TextEncoder().encode(assHeader))))
  );

  const dummyVideoFrame = concatBytes(Uint8Array.from([0x81, 0x00, 0x00, 0x80]), new Uint8Array(256).fill(0xab));
  const clusterPayload = concatBytes(
    ebmlUint(0xe7, 1000),
    ebmlElem(0xa3, dummyVideoFrame),
    ebmlElem(0xa0, concatBytes(ebmlElem(0xa1, mkvBlockBytes(2, 0, 'SIGN: EXIT')), ebmlUint(0x9b, 1500))),
    ebmlElem(0xa0, concatBytes(ebmlElem(0xa1, mkvBlockBytes(3, 500, 'What are you doing here?')), ebmlUint(0x9b, 2000))),
    ebmlElem(0xa0, concatBytes(ebmlElem(0xa1, mkvBlockBytes(3, 3500, 'We should leave before they arrive.')), ebmlUint(0x9b, 2500))),
    ebmlElem(0xa0, concatBytes(ebmlElem(0xa1, mkvBlockBytes(4, 500, '0,0,Default,,0,0,0,,{\\i1}Burada ne yapıyorsun?{\\i0}')), ebmlUint(0x9b, 2000))),
    ebmlElem(0xa0, concatBytes(ebmlElem(0xa1, mkvBlockBytes(4, 500, '1,1,Default,,0,0,0,,{\\bord2}Burada ne yapıyorsun?')), ebmlUint(0x9b, 2000))),
    ebmlElem(0xa0, concatBytes(ebmlElem(0xa1, mkvBlockBytes(4, 2600, '2,0,Default,,0,0,0,,{\\p1}m 0 0 l 10 10{\\p0}')), ebmlUint(0x9b, 500))),
    ebmlElem(0xa0, concatBytes(ebmlElem(0xa1, mkvBlockBytes(4, 3500, '3,0,Default,,0,0,0,,Onlar gelmeden\\Ngitmeliyiz.')), ebmlUint(0x9b, 2500)))
  );

  const segmentPayload = concatBytes(
    ebmlElem(0x1549a966, ebmlUint(0x2ad7b1, 1000000)),
    ebmlElem(0x1654ae6b, trackEntries),
    ebmlElem(0x1f43b675, clusterPayload)
  );
  const mkvBytes = concatBytes(ebmlElem(0x1a45dfa3, ebmlUint(0x4286, 1)), ebmlElem(0x18538067, segmentPayload));
  c.mkvFile = makeSliceOnlyFile('S01E01.mkv', 'video/x-matroska', mkvBytes);

  await vm.runInContext('handleSubtitleFiles([mkvFile])', c);
  assert.equal(vm.runInContext('fileName', c), 'S01E01.mkv');
  assert.equal(vm.runInContext('state.mediaUrl', c), 'blob:mkv-episode');
  assert.equal(vm.runInContext('state.studying', c), true);
  assert.equal(vm.runInContext('state.english.length', c), 2);
  assert.equal(vm.runInContext('state.english[0].text', c), 'What are you doing here?');
  assert.equal(vm.runInContext('state.english[0].start', c), 1.5);
  assert.equal(vm.runInContext('state.english[0].end', c), 3.5);
  assert.equal(vm.runInContext('state.turkishRaw.length', c), 2);
  assert.equal(vm.runInContext('state.turkishMatches[0]', c), 'Burada ne yapıyorsun?');
  assert.equal(vm.runInContext('state.turkishMatches[1]', c), 'Onlar gelmeden gitmeliyiz.');
});

test('Gömülü MP4 altyazıları (mdat önde, moov sonda; tx3g boş aralıklı + wvtt) doğru zamanlarla ayıklanır', async () => {
  const c = withDom(app());
  vm.runInContext(`
    globalThis.URL = { createObjectURL: () => 'blob:mp4-episode', revokeObjectURL() {} };
  `, c);

  const tx3gSample = text => {
    const t = new TextEncoder().encode(text);
    const styl = text ? mp4Box('styl', new Uint8Array([0, 0])) : new Uint8Array(0);
    const out = new Uint8Array(2 + t.length + styl.length);
    out[0] = (t.length >> 8) & 0xff;
    out[1] = t.length & 0xff;
    out.set(t, 2);
    out.set(styl, 2 + t.length);
    return out;
  };
  const wvttCueSample = text => text ? mp4Box('vttc', mp4Box('payl', new TextEncoder().encode(text))) : mp4Box('vtte', new Uint8Array(0));

  const enSamples = [tx3gSample(''), tx3gSample('I think we can make it.'), tx3gSample(''), tx3gSample('Just hold on a second.')];
  const enDurs = [2000, 3000, 1000, 2500];
  const trSamples = [wvttCueSample(''), wvttCueSample('Bunu başarabiliriz bence.'), wvttCueSample(''), wvttCueSample('Sadece bir saniye bekle.')];
  const trDurs = [2000, 3000, 1000, 2500];

  const ftyp = mp4Box('ftyp', new TextEncoder().encode('isom\0\0\0\0isom'));
  const mdatPayload = concatBytes(...enSamples, ...trSamples);
  const mdat = mp4Box('mdat', mdatPayload);
  const mdatDataOffset = ftyp.length + 8;

  const enChunkOffset = mdatDataOffset;
  const trChunkOffset = mdatDataOffset + enSamples.reduce((s, b) => s + b.length, 0);

  const buildMp4SubTrak = (codec, lang, sampleBufs, durs, chunkOff) => {
    const mdhdPayload = new Uint8Array(20);
    const mdhdDv = new DataView(mdhdPayload.buffer);
    mdhdDv.setUint32(8, 1000);
    mdhdDv.setUint16(16, packIso639(lang));
    const mdhd = mp4FullBox('mdhd', 0, 0, mdhdPayload);

    const hdlrPayload = new Uint8Array(20);
    for (let i = 0; i < 4; i++) hdlrPayload[4 + i] = 'sbtl'.charCodeAt(i);
    const hdlr = mp4FullBox('hdlr', 0, 0, hdlrPayload);

    const stsdEntry = mp4Box(codec, new Uint8Array(8));
    const stsdPayload = new Uint8Array(4 + stsdEntry.length);
    new DataView(stsdPayload.buffer).setUint32(0, 1);
    stsdPayload.set(stsdEntry, 4);
    const stsd = mp4FullBox('stsd', 0, 0, stsdPayload);

    const sttsPayload = new Uint8Array(4 + durs.length * 8);
    const sttsDv = new DataView(sttsPayload.buffer);
    sttsDv.setUint32(0, durs.length);
    durs.forEach((d, i) => { sttsDv.setUint32(4 + i * 8, 1); sttsDv.setUint32(8 + i * 8, d); });
    const stts = mp4FullBox('stts', 0, 0, sttsPayload);

    const stscPayload = new Uint8Array(16);
    const stscDv = new DataView(stscPayload.buffer);
    stscDv.setUint32(0, 1);
    stscDv.setUint32(4, 1);
    stscDv.setUint32(8, sampleBufs.length);
    stscDv.setUint32(12, 1);
    const stsc = mp4FullBox('stsc', 0, 0, stscPayload);

    const stszPayload = new Uint8Array(8 + sampleBufs.length * 4);
    const stszDv = new DataView(stszPayload.buffer);
    stszDv.setUint32(0, 0);
    stszDv.setUint32(4, sampleBufs.length);
    sampleBufs.forEach((b, i) => stszDv.setUint32(8 + i * 4, b.length));
    const stsz = mp4FullBox('stsz', 0, 0, stszPayload);

    const stcoPayload = new Uint8Array(8);
    const stcoDv = new DataView(stcoPayload.buffer);
    stcoDv.setUint32(0, 1);
    stcoDv.setUint32(4, chunkOff);
    const stco = mp4FullBox('stco', 0, 0, stcoPayload);

    const stbl = mp4Box('stbl', concatBytes(stsd, stts, stsc, stsz, stco));
    const minf = mp4Box('minf', stbl);
    return mp4Box('trak', mp4Box('mdia', concatBytes(mdhd, hdlr, minf)));
  };

  const mvhdPayload = new Uint8Array(16);
  new DataView(mvhdPayload.buffer).setUint32(8, 1000);
  const moov = mp4Box('moov', concatBytes(
    mp4FullBox('mvhd', 0, 0, mvhdPayload),
    buildMp4SubTrak('tx3g', 'eng', enSamples, enDurs, enChunkOffset),
    buildMp4SubTrak('wvtt', 'tur', trSamples, trDurs, trChunkOffset)
  ));
  const mp4Bytes = concatBytes(ftyp, mdat, moov);
  c.mp4File = makeSliceOnlyFile('movie.mp4', 'video/mp4', mp4Bytes);

  await vm.runInContext('handleMediaInput(mp4File, { fromStudy: false, fromMainCard: false })', c);
  assert.equal(vm.runInContext('fileName', c), 'movie.mp4');
  assert.equal(vm.runInContext('state.mediaUrl', c), 'blob:mp4-episode');
  assert.equal(vm.runInContext('state.english.length', c), 2);
  assert.equal(vm.runInContext('state.english[0].start', c), 2);
  assert.equal(vm.runInContext('state.english[0].end', c), 5);
  assert.equal(vm.runInContext('state.english[0].text', c), 'I think we can make it.');
  assert.equal(vm.runInContext('state.english[1].start', c), 6);
  assert.equal(vm.runInContext('state.english[1].end', c), 8.5);
  assert.equal(vm.runInContext('state.turkishMatches[0]', c), 'Bunu başarabiliriz bence.');
  assert.equal(vm.runInContext('state.turkishMatches[1]', c), 'Sadece bir saniye bekle.');
});

test('Altyazısız MP4 ve PGS görüntü altyazılı MKV medyayı bağlayıp ilk sayfada net yönlendirme mesajı verir', async () => {
  const c = withDom(app());
  vm.runInContext(`
    globalThis.URL = { createObjectURL: () => 'blob:no-sub', revokeObjectURL() {} };
  `, c);

  // 1) Subtitle-less MP4
  const ftyp = mp4Box('ftyp', new TextEncoder().encode('isom\0\0\0\0isom'));
  const mvhdPayload = new Uint8Array(16);
  new DataView(mvhdPayload.buffer).setUint32(8, 1000);
  const moov = mp4Box('moov', mp4FullBox('mvhd', 0, 0, mvhdPayload));
  c.plainMp4 = makeSliceOnlyFile('no-subs.mp4', 'video/mp4', concatBytes(ftyp, moov));

  await vm.runInContext('handleMediaInput(plainMp4, { fromStudy: false, fromMainCard: false })', c);
  assert.equal(vm.runInContext('state.mediaUrl', c), 'blob:no-sub');
  assert.equal(vm.runInContext('state.english', c), null);
  assert.match(vm.runInContext('$("upload-message").textContent', c), /gömülü altyazı bulunamadı/i);

  // 2) Bitmap-only PGS MKV
  const pgsTracks = ebmlElem(0xae, concatBytes(ebmlUint(0xd7, 2), ebmlUint(0x83, 0x11), ebmlStr(0x86, 'S_HDMV/PGS'), ebmlStr(0x22b59c, 'eng')));
  const pgsMkv = concatBytes(
    ebmlElem(0x1a45dfa3, ebmlUint(0x4286, 1)),
    ebmlElem(0x18538067, ebmlElem(0x1654ae6b, pgsTracks))
  );
  c.pgsFile = makeSliceOnlyFile('bluray.mkv', 'video/x-matroska', pgsMkv);

  await vm.runInContext('handleMediaInput(pgsFile, { fromStudy: false, fromMainCard: true })', c);
  assert.equal(vm.runInContext('state.mediaName', c), 'bluray.mkv');
  assert.match(vm.runInContext('$("upload-message").textContent', c), /PGS\/VobSub/i);
});

test('İlk sayfa 5 yükleme düzeltmesi: medya hataları, bekleyen TR ile devam, sahne değişiminde medya ayrımı, tekil TR uyarısı ve CSS/PWA', async () => {
  const c = withDom(app());
  vm.runInContext(`
    globalThis.URL = { createObjectURL: () => 'blob:first-page', revokeObjectURL() {} };
  `, c);

  // Fix 1: Invalid media and codec error surface on #upload-message on landing
  vm.runInContext('attachMediaFile({ name: "notes.pdf", type: "application/pdf" });', c);
  assert.match(vm.runInContext('$("upload-message").textContent', c), /MP4, WebM, MKV/);

  vm.runInContext('attachMediaFile({ name: "podcast.mp3", type: "audio/mpeg" });', c);
  assert.match(vm.runInContext('$("upload-message").textContent', c), /bağlandı/i);
  assert.equal(vm.runInContext('$("landing-media-details").open', c), true);

  vm.runInContext('$("study-media").listeners.error();', c);
  assert.match(vm.runInContext('$("upload-message").textContent', c), /doğrudan oynatılamadı/i);

  // Fix 3 (part A): Media staged on landing is preserved when English subtitle is picked next
  const enSrt1 = '1\n00:00:01,000 --> 00:00:03,000\nWhat are you doing right now?\n';
  const trSrt1 = '1\n00:00:01,000 --> 00:00:03,000\nŞu an ne yapıyorsun, her şey yolunda mı?\n';
  c.enF1 = { name: 'ep1.srt', size: enSrt1.length, arrayBuffer: async () => new TextEncoder().encode(enSrt1).buffer };
  c.trF1 = { name: 'ep1.tr.srt', size: trSrt1.length, arrayBuffer: async () => new TextEncoder().encode(trSrt1).buffer };
  await vm.runInContext('handleFile(enF1);', c);
  assert.equal(vm.runInContext('state.mediaUrl', c), 'blob:first-page');
  assert.ok(vm.runInContext('state.mediaBoundSceneId.length > 0', c));

  // Fix 2: Return to landing, add Turkish subtitle, click resume/start -> Turkish is applied to active session
  vm.runInContext('$("new-files").listeners.click();', c);
  assert.equal(vm.runInContext('state.studying', c), false);
  await vm.runInContext('handleTurkishFile(trF1, false);', c);
  assert.ok(vm.runInContext('pendingTurkishRaw && pendingTurkishRaw.length === 1', c));
  vm.runInContext('$("resume-button").listeners.click();', c);
  assert.equal(vm.runInContext('state.turkishFileName', c), 'ep1.tr.srt');
  assert.equal(vm.runInContext('state.turkishMatches[0]', c), 'Şu an ne yapıyorsun, her şey yolunda mı?');
  assert.equal(vm.runInContext('pendingTurkishRaw', c), null);

  // Fix 4: Single Turkish SRT uploaded into English box is NOT loaded as English; staged as Turkish with warning
  const trOnly = '1\n00:00:01,000 --> 00:00:03,000\nBugün hava çok güzel ama biraz rüzgar var.\n';
  c.trOnlyFile = { name: 'yanlis_dosya.srt', size: trOnly.length, arrayBuffer: async () => new TextEncoder().encode(trOnly).buffer };
  vm.runInContext('$("new-files").listeners.click();', c);
  await vm.runInContext('handleFile(trOnlyFile);', c);
  assert.equal(vm.runInContext('fileName', c), 'ep1.srt');
  assert.equal(vm.runInContext('pendingTurkishName', c), 'yanlis_dosya.srt');
  assert.equal(vm.runInContext('$("landing-tr-details").open', c), true);
  assert.match(vm.runInContext('$("upload-message").textContent', c), /Türkçe görünüyor/);

  // Fix 3 (part B): Switching to sample, paste, another episode or forget-session detaches stale media
  vm.runInContext('loadSampleSubtitle(true);', c);
  assert.equal(vm.runInContext('state.mediaUrl', c), '');

  vm.runInContext('attachMediaFile({ name: "ep1.mp4", type: "video/mp4" });', c);
  assert.equal(vm.runInContext('state.mediaUrl', c), 'blob:first-page');
  await vm.runInContext('handlePastedText("Hello there. How are you doing?", "Pasted");', c);
  assert.equal(vm.runInContext('state.mediaUrl', c), '');

  vm.runInContext('attachMediaFile({ name: "ep1.mp4", type: "video/mp4" });', c);
  vm.runInContext('$("forget-session").listeners.click();', c);
  assert.equal(vm.runInContext('state.mediaUrl', c), '');
  assert.equal(vm.runInContext('pendingTurkishRaw', c), null);

  // Fix 5 & PWA asset wiring checks
  const css = fs.readFileSync(path.join(__dirname, '..', 'web', 'styles.css'), 'utf8');
  assert.match(css, /\.upload-card\.ready\s+\.upload-plus\s*\{\s*display:\s*none;/);
  assert.match(css, /\.upload-card-wrap\s+\.upload-card\.ready\s*\{\s*padding-right:\s*58px;/);
  const sw = fs.readFileSync(path.join(__dirname, '..', 'web', 'sw.js'), 'utf8');
  assert.match(sw, /media-subtitles\.js/);
  const html = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');
  assert.match(html, /src="\.\/media-subtitles\.js"/);
  assert.match(html, /id="english-file"[^>]*\.mkv/);
});

test('Çok dilli MKV dosyasında Türkçe yoksa yabancı diller (DE/FR/PT/ES) Türkçe sanılmaz ve İngilizce otomatik çevrilir', async () => {
  const c = withDom(app());
  vm.runInContext(`
    globalThis.URL = { createObjectURL: () => 'blob:multi-lang', revokeObjectURL() {} };
    globalThis.translatedCalls = [];
    translateSentence = async text => {
      translatedCalls.push(text);
      return { text: 'OTOMATIK TR: ' + text, source: 'online' };
    };
  `, c);

  const trackEntries = concatBytes(
    ebmlElem(0xae, concatBytes(ebmlUint(0xd7, 1), ebmlUint(0x83, 1), ebmlStr(0x86, 'V_MPEG4/ISO/AVC'))),
    ebmlElem(0xae, concatBytes(ebmlUint(0xd7, 2), ebmlUint(0x83, 0x11), ebmlStr(0x86, 'S_TEXT/UTF8'), ebmlStr(0x22b59c, 'eng'), ebmlStr(0x536e, 'English'))),
    ebmlElem(0xae, concatBytes(ebmlUint(0xd7, 3), ebmlUint(0x83, 0x11), ebmlStr(0x86, 'S_TEXT/UTF8'), ebmlStr(0x22b59c, 'ger'), ebmlStr(0x536e, 'Deutsch'))),
    ebmlElem(0xae, concatBytes(ebmlUint(0xd7, 4), ebmlUint(0x83, 0x11), ebmlStr(0x86, 'S_TEXT/UTF8'), ebmlStr(0x22b59c, 'fre'), ebmlStr(0x536e, 'Français'))),
    ebmlElem(0xae, concatBytes(ebmlUint(0xd7, 5), ebmlUint(0x83, 0x11), ebmlStr(0x86, 'S_TEXT/UTF8'), ebmlStr(0x22b59c, 'por'), ebmlStr(0x536e, 'Português'))),
    ebmlElem(0xae, concatBytes(ebmlUint(0xd7, 6), ebmlUint(0x83, 0x11), ebmlStr(0x86, 'S_TEXT/UTF8'), ebmlStr(0x22b59c, 'eng'), ebmlStr(0x536e, 'Unlabeled Foreign')))
  );

  const clusterPayload = concatBytes(
    ebmlUint(0xe7, 0),
    ebmlElem(0xa0, concatBytes(ebmlElem(0xa1, mkvBlockBytes(2, 1000, 'What are you doing here right now?')), ebmlUint(0x9b, 2000))),
    ebmlElem(0xa0, concatBytes(ebmlElem(0xa1, mkvBlockBytes(2, 4000, 'We have to leave before they arrive.')), ebmlUint(0x9b, 2000))),
    ebmlElem(0xa0, concatBytes(ebmlElem(0xa1, mkvBlockBytes(3, 1000, 'Ich möchte nicht über diese Sache sprechen, wir müssen gehen.')), ebmlUint(0x9b, 2000))),
    ebmlElem(0xa0, concatBytes(ebmlElem(0xa1, mkvBlockBytes(4, 1000, 'Je ne sais pas ce que ça veut dire, garçon.')), ebmlUint(0x9b, 2000))),
    ebmlElem(0xa0, concatBytes(ebmlElem(0xa1, mkvBlockBytes(5, 1000, 'Não sei o que está acontecendo na estação, ela ama você.')), ebmlUint(0x9b, 2000))),
    ebmlElem(0xa0, concatBytes(ebmlElem(0xa1, mkvBlockBytes(6, 1000, '¿Qué pasa? No sé qué ama él, pero tenemos que salir ahora.')), ebmlUint(0x9b, 2000)))
  );

  const mkvBytes = concatBytes(
    ebmlElem(0x1a45dfa3, ebmlUint(0x4286, 1)),
    ebmlElem(0x18538067, concatBytes(
      ebmlElem(0x1549a966, ebmlUint(0x2ad7b1, 1000000)),
      ebmlElem(0x1654ae6b, trackEntries),
      ebmlElem(0x1f43b675, clusterPayload)
    ))
  );
  c.multiMkv = makeSliceOnlyFile('multi-no-tr.mkv', 'video/x-matroska', mkvBytes);

  // Even if an earlier buggy session had saved a foreign language as turkishRaw, re-opening clears it
  vm.runInContext(`
    const bogusSaved = {
      fileName: 'multi-no-tr.mkv',
      current: 0,
      visited: [0],
      cues: [
        { start: 1, end: 3, text: 'What are you doing here right now?' },
        { start: 4, end: 6, text: 'We have to leave before they arrive.' }
      ],
      rawCues: [
        { start: 1, end: 3, text: 'What are you doing here right now?' },
        { start: 4, end: 6, text: 'We have to leave before they arrive.' }
      ],
      turkishRaw: [{ start: 1, end: 3, text: 'Ich möchte nicht über diese Sache sprechen.' }],
      turkishFileName: 'multi-no-tr.mkv (Gömülü TR)',
      combined: false
    };
    localStorage.setItem(StudyTools.sessionKey, JSON.stringify(bogusSaved));
  `, c);

  await vm.runInContext('handleSubtitleFiles([multiMkv])', c);
  await new Promise(resolve => setTimeout(resolve, 10));

  assert.equal(vm.runInContext('state.turkishRaw', c), null);
  assert.equal(vm.runInContext('state.turkishMatches', c), null);
  assert.equal(vm.runInContext('state.english[0].text', c), 'What are you doing here right now?');
  assert.equal(vm.runInContext('state.translations.get("What are you doing here right now?")?.text', c), 'OTOMATIK TR: What are you doing here right now?');
});

test('Video büyütüldüğünde ve tam ekranda altyazı, otomatik çeviri, tıklanabilir kelime, sarma ve VTTCue yedeği çalışır', async () => {
  const c = withDom(app());
  const create = c.document.createElement;
  c.document.createElement = tag => {
    const node = create(tag);
    node.children = [];
    node.append = (...args) => { node.children.push(...args); };
    node.replaceChildren = (...args) => { node.children = [...args]; };
    return node;
  };

  vm.runInContext(`
    globalThis.URL = { createObjectURL: () => 'blob:big-video', revokeObjectURL() {} };
    globalThis.VTTCue = function(start, end, text) { this.startTime = start; this.endTime = end; this.text = text; };
    const trackCues = [];
    const fakeTrack = {
      mode: 'disabled',
      cues: trackCues,
      addCue(cue) { trackCues.push(cue); },
      removeCue(cue) { const i = trackCues.indexOf(cue); if (i >= 0) trackCues.splice(i, 1); }
    };
    const media = $('study-media');
    media.paused = false;
    media.currentTime = 0;
    media.pause = () => { media.paused = true; };
    media.play = () => { media.paused = false; return Promise.resolve(); };
    media.addTextTrack = () => fakeTrack;
    globalThis.fakeTrack = fakeTrack;

    const makeStatefulClassList = initial => {
      const set = new Set(initial);
      return {
        add(...cls) { cls.forEach(x => set.add(x)); },
        remove(...cls) { cls.forEach(x => set.delete(x)); },
        toggle(cls, force) { const on = force === undefined ? !set.has(cls) : Boolean(force); if (on) set.add(cls); else set.delete(cls); return on; },
        contains(cls) { return set.has(cls); }
      };
    };
    $('media-stage').classList = makeStatefulClassList(['hidden']);
    $('media-caption-box').classList = makeStatefulClassList(['hidden']);
    $('study').classList = makeStatefulClassList([]);

    const captionEn = $('media-caption-en');
    captionEn.children = [];
    captionEn.append = (...args) => { captionEn.children.push(...args); };
    captionEn.replaceChildren = (...args) => { captionEn.children = [...args]; };

    translateSentence = async text => ({ text: 'ÇEVİRİ: ' + text, source: 'online' });

    state.rawCues = [
      { start: 1, end: 3, text: 'Never give up.' },
      { start: 5, end: 8, text: 'Cross the bridge.' }
    ];
    rebuildEnglishCues(false);
    fileName = 'demo.mp4';
    attachMediaFile({ name: 'demo.mp4', type: 'video/mp4' });
    startStudy();
  `, c);

  await new Promise(resolve => setTimeout(resolve, 10));

  // Initially compact: caption box hidden
  assert.equal(vm.runInContext('$("media-caption-box").classList.contains("hidden")', c), true);

  // Enlarge in-page (Sinema / Büyüt)
  vm.runInContext('$("media-expand-toggle").listeners.click();', c);
  assert.equal(vm.runInContext('state.mediaExpanded', c), true);
  assert.equal(vm.runInContext('$("media-caption-box").classList.contains("hidden")', c), false);
  assert.equal(vm.runInContext('$("media-caption-tr").textContent', c), 'ÇEVİRİ: Never give up.');

  // Clicking a word on the enlarged caption pauses video and opens word popover
  vm.runInContext(`
    $('study-media').paused = false;
    const giveBtn = $('media-caption-en').children.find(n => n.textContent === 'give');
    giveBtn.listeners.click({ stopPropagation() {}, shiftKey: false });
  `, c);
  assert.equal(vm.runInContext('$("study-media").paused', c), true);
  assert.equal(vm.runInContext('state.selectedWord.fromMediaOverlay', c), true);
  assert.equal(vm.runInContext('state.selectedWord.text', c), 'give up');

  // Scrubbing video manually updates active cue & enlarged translation
  vm.runInContext(`
    programmaticMediaSeek = false;
    $('study-media').currentTime = 6.2;
    $('study-media').listeners.seeked();
  `, c);
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(vm.runInContext('state.current', c), 1);
  assert.equal(vm.runInContext('$("media-caption-tr").textContent', c), 'ÇEVİRİ: Cross the bridge.');

  // Fullscreen fallback (pseudo-fullscreen) via F key and Esc exit
  vm.runInContext(`
    state.selectedWord = null;
    document.activeElement = { tagName: 'DIV' };
    document.listeners.keydown({ key: 'f', code: 'KeyF', preventDefault() {} });
  `, c);
  assert.equal(vm.runInContext('state.mediaPseudoFullscreen', c), true);
  assert.equal(vm.runInContext('$("media-stage").classList.contains("is-pseudo-fullscreen")', c), true);

  vm.runInContext(`document.listeners.keydown({ key: 'Escape', code: 'Escape', preventDefault() {} });`, c);
  assert.equal(vm.runInContext('state.mediaPseudoFullscreen', c), false);

  // Native <video> fullscreen fallback activates VTTCue track with EN + TR text
  vm.runInContext(`
    document.fullscreenElement = $('study-media');
    handleFullscreenChange();
  `, c);
  assert.equal(vm.runInContext('fakeTrack.mode', c), 'showing');
  assert.equal(vm.runInContext('fakeTrack.cues.length', c), 2);
  assert.match(vm.runInContext('fakeTrack.cues[1].text', c), /Cross the bridge\.\nÇEVİRİ: Cross the bridge\./);

  vm.runInContext(`
    document.fullscreenElement = null;
    handleFullscreenChange();
  `, c);
  assert.equal(vm.runInContext('fakeTrack.mode', c), 'disabled');
});

// --- 6 Gerçek Kullanım & Yayın İyileştirmesi Testleri ---
function buildTestZip(entries) {
  const localParts = [];
  const cdParts = [];
  let offset = 0;
  for (const entry of entries) {
    const nameBytes = Buffer.from(entry.name, 'utf8');
    const raw = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(String(entry.data), 'utf8');
    const method = entry.method ?? 8;
    const comp = method === 8 ? zlib.deflateRawSync(raw) : raw;
    const declaredUncomp = entry.fakeUncompSize ?? raw.length;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x0800, 6);
    lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(declaredUncomp, 22);
    lh.writeUInt16LE(nameBytes.length, 26);
    lh.writeUInt16LE(0, 28);
    localParts.push(lh, nameBytes, comp);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(method, 10);
    cd.writeUInt32LE(comp.length, 20);
    cd.writeUInt32LE(declaredUncomp, 24);
    cd.writeUInt16LE(nameBytes.length, 28);
    cd.writeUInt32LE(offset, 42);
    cdParts.push(cd, nameBytes);

    offset += lh.length + nameBytes.length + comp.length;
  }
  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, cdBuf, eocd]);
}

/** Tarayıcıdaki gibi işlemler sırayla yürür: bir işlemin bütün istekleri bitmeden sonraki başlamaz. */
const mockIdbQueues = new WeakMap();
function makeMockIndexedDb(backingMap = new Map()) {
  return {
    open() {
      const req = {
        result: {
          objectStoreNames: { contains: () => true },
          createObjectStore() {},
          transaction() {
            const requests = [];
            const tx = { oncomplete: null, onerror: null, onabort: null };
            const request = work => {
              const r = { result: undefined, onsuccess: null, onerror: null };
              requests.push(() => { r.result = work(); r.onsuccess?.(); });
              return r;
            };
            tx.objectStore = () => ({
              get: key => request(() => structuredClone(backingMap.get(key))),
              put(val, key) {
                const copy = structuredClone(val);
                return request(() => { backingMap.set(key, copy); });
              },
              delete: key => request(() => { backingMap.delete(key); })
            });
            mockIdbQueues.set(backingMap, Promise.resolve(mockIdbQueues.get(backingMap)).then(async () => {
              while (requests.length) {
                requests.shift()();
                await null;
              }
              tx.oncomplete?.();
            }));
            return tx;
          }
        },
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        onblocked: null
      };
      queueMicrotask(() => { req.onupgradeneeded?.(); req.onsuccess?.(); });
      return req;
    }
  };
}

test('ZIP altyazı arşivi (Deflate + __MACOSX temizliği) doğrudan eşleşir ve zip-bomb reddedilir', async () => {
  const c = withDom(app());
  const enSrt = '1\n00:00:01,000 --> 00:00:03,000\nWhat are you doing here right now?\n';
  const trSrt = '1\n00:00:01,000 --> 00:00:03,000\nŞu an burada ne yapıyorsun?\n';
  const zipBuf = buildTestZip([
    { name: '__MACOSX/._episode.en.srt', data: 'garbage macos resource fork', method: 0 },
    { name: 'readme.txt', data: 'downloaded from site', method: 0 },
    { name: 'episode.tr.srt', data: trSrt, method: 8 },
    { name: 'episode.en.srt', data: enSrt, method: 8 }
  ]);
  c.zipFile = { name: 'episode-subs.zip', type: 'application/zip', size: zipBuf.length, arrayBuffer: async () => zipBuf.buffer.slice(zipBuf.byteOffset, zipBuf.byteOffset + zipBuf.byteLength) };

  await vm.runInContext('handleSubtitleFiles([zipFile])', c);
  assert.equal(vm.runInContext('fileName', c), 'episode.en.srt');
  assert.equal(vm.runInContext('state.turkishFileName', c), 'episode.tr.srt');
  assert.equal(vm.runInContext('state.turkishMatches[0]', c), 'Şu an burada ne yapıyorsun?');

  // Zip-bomb: spoofed small header size but actual inflated output > 2 MiB
  const bombData = Buffer.alloc(2 * 1024 * 1024 + 4096, 0x41);
  const bombZip = buildTestZip([{ name: 'bomb.srt', data: bombData, method: 8, fakeUncompSize: 100 }]);
  c.bombFile = { name: 'bomb.zip', type: 'application/zip', size: bombZip.length, arrayBuffer: async () => bombZip.buffer.slice(bombZip.byteOffset, bombZip.byteOffset + bombZip.byteLength) };
  await assert.rejects(vm.runInContext('ZipSubtitles.extractFiles(bombFile)', c), /çok büyük/);
});

test('AC3 sesli ve çoklu altyazılı MKV ses uyarısı verir ve gömülü EN/TR kanalları arasında geçiş yapar', async () => {
  const c = withDom(app());
  vm.runInContext(`
    globalThis.URL = { createObjectURL: () => 'blob:ac3-mkv', revokeObjectURL() {} };
    const statusSet = new Set(['hidden']);
    $('media-status').classList = {
      add(x) { statusSet.add(x); }, remove(x) { statusSet.delete(x); },
      toggle(x, f) { const on = f === undefined ? !statusSet.has(x) : Boolean(f); if (on) statusSet.add(x); else statusSet.delete(x); return on; },
      contains(x) { return statusSet.has(x); }
    };
    const barSet = new Set(['hidden']);
    $('embedded-tracks-bar').classList = {
      add(x) { barSet.add(x); }, remove(x) { barSet.delete(x); },
      toggle(x, f) { const on = f === undefined ? !barSet.has(x) : Boolean(f); if (on) barSet.add(x); else barSet.delete(x); return on; },
      contains(x) { return barSet.has(x); }
    };
  `, c);

  const trackEntries = concatBytes(
    ebmlElem(0xae, concatBytes(ebmlUint(0xd7, 1), ebmlUint(0x83, 1), ebmlStr(0x86, 'V_MPEG4/ISO/AVC'))),
    ebmlElem(0xae, concatBytes(ebmlUint(0xd7, 2), ebmlUint(0x83, 2), ebmlStr(0x86, 'A_AC3'))),
    ebmlElem(0xae, concatBytes(ebmlUint(0xd7, 3), ebmlUint(0x83, 0x11), ebmlStr(0x86, 'S_TEXT/UTF8'), ebmlStr(0x22b59c, 'eng'), ebmlStr(0x536e, 'English'), ebmlUint(0x88, 1))),
    ebmlElem(0xae, concatBytes(ebmlUint(0xd7, 4), ebmlUint(0x83, 0x11), ebmlStr(0x86, 'S_TEXT/UTF8'), ebmlStr(0x22b59c, 'eng'), ebmlStr(0x536e, 'English [SDH]'))),
    ebmlElem(0xae, concatBytes(ebmlUint(0xd7, 5), ebmlUint(0x83, 0x11), ebmlStr(0x86, 'S_TEXT/UTF8'), ebmlStr(0x22b59c, 'tur'), ebmlStr(0x536e, 'Türkçe')))
  );
  const clusterPayload = concatBytes(
    ebmlUint(0xe7, 0),
    ebmlElem(0xa0, concatBytes(ebmlElem(0xa1, mkvBlockBytes(3, 1000, 'We should get going now.')), ebmlUint(0x9b, 2000))),
    ebmlElem(0xa0, concatBytes(ebmlElem(0xa1, mkvBlockBytes(4, 1000, '[sighs] We should get going now.')), ebmlUint(0x9b, 2000))),
    ebmlElem(0xa0, concatBytes(ebmlElem(0xa1, mkvBlockBytes(5, 1000, 'Şimdi gitmeliyiz artık.')), ebmlUint(0x9b, 2000)))
  );
  const mkvBytes = concatBytes(
    ebmlElem(0x1a45dfa3, ebmlUint(0x4286, 1)),
    ebmlElem(0x18538067, concatBytes(ebmlElem(0x1549a966, ebmlUint(0x2ad7b1, 1000000)), ebmlElem(0x1654ae6b, trackEntries), ebmlElem(0x1f43b675, clusterPayload)))
  );
  c.ac3Mkv = makeSliceOnlyFile('movie-ac3.mkv', 'video/x-matroska', mkvBytes);

  await vm.runInContext('handleSubtitleFiles([ac3Mkv])', c);
  assert.equal(vm.runInContext('state.mediaAudioWarning', c), 'Dolby AC3');
  assert.match(vm.runInContext('$("media-status").textContent', c), /Dolby AC3/);
  assert.equal(vm.runInContext('$("media-status").classList.contains("hidden")', c), false);
  assert.equal(vm.runInContext('$("embedded-tracks-bar").classList.contains("hidden")', c), false);
  assert.equal(vm.runInContext('state.english[0].text', c), 'We should get going now.');
  assert.equal(vm.runInContext('state.turkishMatches[0]', c), 'Şimdi gitmeliyiz artık.');

  // Switch EN track to track 4 (SDH) and switch TR track to empty (Auto translation)
  vm.runInContext('switchEmbeddedEnTrack("4"); switchEmbeddedTrTrack("");', c);
  assert.equal(vm.runInContext('state.english[0].text', c), '[sighs] We should get going now.');
  assert.equal(vm.runInContext('state.turkishRaw', c), null);
  assert.equal(vm.runInContext('state.turkishMatches', c), null);
});

test('Medya senkron ofseti (±0.5 sn) seek, döngü, takip ve oturum kaydına uygulanır', () => {
  const c = withDom(app());
  vm.runInContext(`
    globalThis.URL = { createObjectURL: () => 'blob:sync-vid', revokeObjectURL() {} };
    const media = $('study-media');
    media.paused = false;
    media.currentTime = 0;
    media.pause = () => { media.paused = true; };
    media.play = () => { media.paused = false; return Promise.resolve(); };
    state.rawCues = [
      { start: 2, end: 4, text: 'First cue.' },
      { start: 6, end: 8, text: 'Second cue.' }
    ];
    rebuildEnglishCues(false);
    fileName = 'sync.srt';
    attachMediaFile({ name: 'sync.mp4', type: 'video/mp4' });
    startStudy();

    $('media-offset-plus').listeners.click();
    $('media-offset-plus').listeners.click();
    $('media-offset-plus').listeners.click();
  `, c);

  assert.equal(vm.runInContext('state.mediaOffset', c), 1.5);
  assert.equal(vm.runInContext('$("media-offset-value").textContent', c), '+1,5 sn');
  assert.ok(Math.abs(vm.runInContext('$("study-media").currentTime', c) - 3.46) < 0.05);

  // Follow with +1.5s offset: video time 8.0 corresponds to subtitle time 6.5 (cue 1)
  vm.runInContext(`
    $('study-media').paused = false;
    $('study-media').currentTime = 8.0;
    handleMediaTimeUpdate();
    saveSession();
  `, c);
  assert.equal(vm.runInContext('state.current', c), 1);
  assert.equal(vm.runInContext('StudyTools.readSession(localStorage).mediaOffset', c), 1.5);
});

test('MyMemory e-posta parametresi (de=) istek URLsine eklenir; çeviri hatasında çevrimdışı sözlük özeti görünür', async () => {
  const c = withDom(app());
  const create = c.document.createElement;
  c.document.createElement = tag => {
    const node = create(tag);
    node.children = [];
    node.append = (...args) => { node.children.push(...args); };
    node.replaceChildren = (...args) => { node.children = [...args]; };
    return node;
  };

  vm.runInContext(`
    globalThis.capturedUrls = [];
    $('translation-email').value = 'ogrenci@example.com';
    saveReadingSettings();
    globalThis.fetch = async url => {
      capturedUrls.push(String(url));
      return { ok: true, text: async () => JSON.stringify({ responseStatus: 200, quotaFinished: true, responseData: { translatedText: 'MYMEMORY WARNING: QUOTA' } }) };
    };
  `, c);

  assert.equal(vm.runInContext('readingSettings.translationEmail', c), 'ogrenci@example.com');
  await assert.rejects(vm.runInContext('translateOnline("Never give up on the bridge.")', c), /yanıt veremiyor/);
  assert.match(c.capturedUrls[0], /de=ogrenci%40example\.com/);

  // Verify offline glossary summary builds and renders into enlarged media caption on error
  const glossary = vm.runInContext(`
    const cue = { start: 0, end: 3, text: 'Never give up on the bridge.', idioms: findIdiomMatches('Never give up on the bridge.') };
    StudyTools.offlineSentenceGlossary(cue.text, cue.idioms);
  `, c);
  assert.ok(glossary.some(item => item.term.toLowerCase() === 'give up'));
  assert.ok(glossary.some(item => item.term.toLowerCase() === 'bridge'));

  vm.runInContext(`
    globalThis.URL = { createObjectURL: () => 'blob:err-vid', revokeObjectURL() {} };
    state.rawCues = [{ start: 0, end: 3, text: 'Never give up on the bridge.' }];
    rebuildEnglishCues(false);
    state.errors.set('Never give up on the bridge.', new Error('Çeviri servisi şu anda yanıt veremiyor (günlük kota doldu).'));
    attachMediaFile({ name: 'demo.mp4', type: 'video/mp4' });
    state.mediaExpanded = true;
    const trEl = $('media-caption-tr');
    trEl.children = [];
    trEl.append = (...args) => { trEl.children.push(...args); };
    renderMediaCaption();
    globalThis.captionHasGlossary = trEl.children.some(n => n.className === 'offline-glossary-hint');
  `, c);
  assert.equal(c.captionHasGlossary, true);
});

test('IndexedDB yüksek kapasiteli raf kurtarması (localStorage kotası dolduğunda) ve 1200x630 Open Graph kartı geçerlidir', async () => {
  const idbStore = new Map();
  const mockIdb = makeMockIndexedDb(idbStore);

  // First context: localStorage rejects shelf writes > 1000 bytes, simulating 5 MB quota full
  const c1 = withDom(app({}, { indexedDB: mockIdb }));
  vm.runInContext(`
    const origSet = localStorage.setItem;
    localStorage.setItem = (k, v) => {
      if (k === StudyTools.shelfKey && v.length > 900) throw new Error('QuotaExceededError');
      return origSet(k, v);
    };
    for (let i = 1; i <= 10; i++) {
      const cues = [{ start: 0, end: 3, text: 'Episode ' + i + ' dialogue line with extra content.' }];
      upsertShelfSession({
        id: StudyTools.sceneId('ep' + i + '.srt', cues),
        fileName: 'ep' + i + '.srt',
        updatedAt: 1000 + i * 100,
        current: 0,
        visited: [0],
        cues,
        rawCues: cues,
        bookmarks: [],
        combined: false
      });
    }
  `, c1);
  await new Promise(resolve => setTimeout(resolve, 15));

  assert.equal(vm.runInContext('sceneShelf.length', c1), 10);
  assert.ok(vm.runInContext('StudyTools.readShelf(localStorage).length', c1) < 10, 'localStorage kotası nedeniyle daha az kayıt tutmalı');
  assert.equal(idbStore.get('altsatir-shelf-v1').length, 10, 'IndexedDB 10 bölümün tamamını saklamalı');

  // Second fresh context: localStorage is empty, hydrateFromIndexedDb restores all 10 episodes from IndexedDB
  const c2 = withDom(app({}, { indexedDB: mockIdb }));
  await vm.runInContext('hydrateFromIndexedDb()', c2);
  assert.equal(vm.runInContext('sceneShelf.length', c2), 10);

  // Verify Open Graph PNG card (1200x630) and HTML meta tags
  const ogBuf = fs.readFileSync(path.join(__dirname, '..', 'web', 'icons', 'og-card.png'));
  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(ogBuf.subarray(0, 8).equals(pngSig), true);
  assert.equal(ogBuf.readUInt32BE(16), 1200);
  assert.equal(ogBuf.readUInt32BE(20), 630);

  const html = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');
  assert.match(html, /property="og:url"\s+content="https:\/\/altsatir\.vercel\.app\/"/);
  assert.match(html, /property="og:image"\s+content="https:\/\/altsatir\.vercel\.app\/icons\/og-card\.png"/);
  assert.match(html, /name="twitter:image"\s+content="https:\/\/altsatir\.vercel\.app\/icons\/og-card\.png"/);
  assert.match(html, /rel="canonical"\s+href="https:\/\/altsatir\.vercel\.app\/"/);
  assert.match(html, /name="twitter:card"\s+content="summary_large_image"/);
});

test('mobilde cümle kartında ve büyütülmüş video altyazısında parmakla kaydırarak replik değiştirilebilir', () => {
  const c = withDom(app());
  vm.runInContext(`
    fileName = 'swipe-demo.srt';
    state.rawCues = [
      { start: 0, end: 2, text: 'First line.' },
      { start: 2, end: 4, text: 'Second line.' },
      { start: 4, end: 6, text: 'Third line.' }
    ];
    rebuildEnglishCues(false);
    startStudy();

    const currentTarget = { tagName: 'SPAN', closest: sel => sel === '.transcript-entry.is-current' ? {} : null };
    const otherTarget = { tagName: 'SPAN', closest: () => null };
    const inputTarget = { tagName: 'INPUT', closest: sel => sel === '.transcript-entry.is-current' ? {} : null };

    function swipe(surface, startX, endX, startY, endY, target, moveY) {
      surface.listeners.touchstart({ touches: [{ clientX: startX, clientY: startY }], target });
      if (moveY !== undefined) {
        surface.listeners.touchmove({ touches: [{ clientX: (startX + endX) / 2, clientY: moveY }], target });
      } else {
        surface.listeners.touchmove({ touches: [{ clientX: (startX + endX) / 2, clientY: (startY + endY) / 2 }], target });
      }
      surface.listeners.touchend({ changedTouches: [{ clientX: endX, clientY: endY }], target });
    }

    // 1) Sola kaydırma: sonraki repliğe geçer ve hemen ardından gelen hayalet tıklamayı yutar
    swipe($('transcript'), 240, 150, 100, 108, currentTarget);
    globalThis.afterLeftIndex = state.current;
    globalThis.clickSuppressed = { stopped: false, prevented: false };
    $('transcript').listeners.click({
      stopPropagation() { globalThis.clickSuppressed.stopped = true; },
      preventDefault() { globalThis.clickSuppressed.prevented = true; }
    });

    // 2) Büyütülmüş video altyazı kutusunda sağa kaydırma: önceki repliğe döner ve kaydırma sınıfı eklenir
    const capClasses = new Set();
    $('media-caption-box').classList = {
      add(...cs) { cs.forEach(c => capClasses.add(c)); },
      remove(...cs) { cs.forEach(c => capClasses.delete(c)); },
      contains(c) { return capClasses.has(c); },
      toggle(c, force) { if (force === undefined ? !capClasses.has(c) : force) capClasses.add(c); else capClasses.delete(c); }
    };
    swipe($('media-caption-box'), 100, 195, 100, 110, { tagName: 'SPAN', closest: () => null });
    globalThis.afterRightIndex = state.current;
    globalThis.captionHasAnim = $('media-caption-box').classList.contains('swipe-from-left');

    // 3) Yoksayılması gereken hareketler (dikey kaydırma, çoklu dokunuş, kısa dokunma, pasif satır, input, phraseMode)
    swipe($('transcript'), 240, 145, 100, 190, currentTarget, 145);
    globalThis.afterVerticalIndex = state.current;

    $('transcript').listeners.touchstart({
      touches: [{ clientX: 240, clientY: 100 }, { clientX: 260, clientY: 110 }],
      target: currentTarget
    });
    $('transcript').listeners.touchend({ changedTouches: [{ clientX: 120, clientY: 100 }], target: currentTarget });
    globalThis.afterMultiTouchIndex = state.current;

    swipe($('transcript'), 200, 182, 100, 102, currentTarget);
    globalThis.afterShortSwipeIndex = state.current;

    swipe($('transcript'), 240, 140, 100, 102, otherTarget);
    globalThis.afterOtherRowIndex = state.current;

    swipe($('transcript'), 240, 140, 100, 102, inputTarget);
    globalThis.afterInputIndex = state.current;

    state.phraseMode = true;
    swipe($('transcript'), 240, 140, 100, 102, currentTarget);
    globalThis.afterPhraseModeIndex = state.current;
    state.phraseMode = false;
  `, c);

  assert.equal(c.afterLeftIndex, 1);
  assert.equal(c.clickSuppressed.stopped, true);
  assert.equal(c.clickSuppressed.prevented, true);
  assert.equal(c.afterRightIndex, 0);
  assert.equal(c.captionHasAnim, true);
  assert.equal(c.afterVerticalIndex, 0);
  assert.equal(c.afterMultiTouchIndex, 0);
  assert.equal(c.afterShortSwipeIndex, 0);
  assert.equal(c.afterOtherRowIndex, 0);
  assert.equal(c.afterInputIndex, 0);
  assert.equal(c.afterPhraseModeIndex, 0);
});

test('tam yedekleme kelimeleri, sahne kitaplığını, aktif oturumu, ayarları ve çevirileri yeni cihaza eksiksiz aktarır', async () => {
  // 1) Birinci cihaz ("PC"): kelimeler, 3 bölüm (1 aktif + 2 raf), ayarlar ve çeviri önbelleği hazırla ve Tam yedek al
  const pc = withDom(app());
  vm.runInContext(`
    globalThis.downloaded = null;
    downloadTextFile = (name, content, mime) => {
      globalThis.downloaded = { name, content, mime };
    };

    const ep1Cues = [{ start: 0, end: 2, text: 'Episode one line.' }];
    const ep2Cues = [{ start: 0, end: 2, text: 'Episode two line.' }];
    upsertShelfSession({
      id: StudyTools.sceneId('ep1.srt', ep1Cues),
      fileName: 'ep1.srt',
      updatedAt: 1000,
      current: 0,
      visited: [0],
      cues: ep1Cues,
      rawCues: ep1Cues,
      bookmarks: [],
      combined: false
    });
    upsertShelfSession({
      id: StudyTools.sceneId('ep2.srt', ep2Cues),
      fileName: 'ep2.srt',
      updatedAt: 2000,
      current: 0,
      visited: [0],
      cues: ep2Cues,
      rawCues: ep2Cues,
      bookmarks: [],
      combined: false
    });

    fileName = 'ep3-active.srt';
    state.rawCues = [
      { start: 0, end: 2, text: 'Hold on a second.' },
      { start: 2, end: 5, text: 'We should call it a day.' }
    ];
    state.turkishRaw = [
      { start: 0, end: 2, text: 'Bir saniye bekle.' },
      { start: 2, end: 5, text: 'Bugünlük bu kadar yeter.' }
    ];
    state.turkishFileName = 'ep3-active.tr.srt';
    rebuildEnglishCues(false);
    syncTurkishMatches();
    startStudy();
    selectLine(1);
    state.bookmarks.add(1);
    adjustMediaOffset(1.5);
    saveSession();

    vocabulary = [{
      id: 'v-1',
      term: 'call it a day',
      meaning: 'bugünlük paydos etmek',
      sentence: 'We should call it a day.',
      fileName: 'ep3-active.srt',
      start: 2,
      category: 'idiom',
      note: 'Bölüm 3 final repliği',
      savedAt: 5000,
      reps: 2,
      interval: 4,
      ease: 2.6,
      nextReview: 900000
    }];
    persistVocabulary();

    $('reading-theme').value = 'dark';
    $('reading-size').value = '21';
    state.recallMode = true;
    $('translation-email').value = 'can@example.com';
    saveReadingSettings();

    cacheTranslation('Hold on a second.', { text: 'Bir saniye bekle.', source: 'online' });
    persistTranslationCache();

    $('export-full-backup').listeners.click();
  `, pc);

  assert.equal(pc.downloaded.name, 'altsatir-tam-yedek.json');
  const parsedExport = JSON.parse(pc.downloaded.content);
  assert.equal(parsedExport.type, 'altsatir-full-backup');
  assert.equal(parsedExport.version, 2);
  assert.equal(parsedExport.vocabulary.length, 1);
  assert.equal(parsedExport.shelf.length, 3);
  assert.equal(parsedExport.session.fileName, 'ep3-active.srt');
  assert.equal(parsedExport.settings.theme, 'dark');

  // 2) İkinci cihaz ("Telefon", tamamen boş başlar): Tam yedeği içe aktar
  const phone = withDom(app());
  const importEvent = {
    target: {
      value: 'altsatir-tam-yedek.json',
      files: [{ size: pc.downloaded.content.length, text: async () => pc.downloaded.content }]
    }
  };
  await phone.document.getElementById('import-json-input').listeners.change(importEvent);

  assert.equal(vm.runInContext('vocabulary.length', phone), 1);
  assert.equal(vm.runInContext('vocabulary[0].note', phone), 'Bölüm 3 final repliği');
  assert.equal(vm.runInContext('vocabulary[0].reps', phone), 2);
  assert.equal(vm.runInContext('sceneShelf.length', phone), 3);
  assert.equal(vm.runInContext('fileName', phone), 'ep3-active.srt');
  assert.equal(vm.runInContext('state.current', phone), 1);
  assert.equal(vm.runInContext('state.bookmarks.has(1)', phone), true);
  assert.equal(vm.runInContext('state.turkishMatches[1]', phone), 'Bugünlük bu kadar yeter.');
  assert.equal(vm.runInContext('state.mediaOffset', phone), 1.5);
  assert.equal(vm.runInContext('readingSettings.theme', phone), 'dark');
  assert.equal(vm.runInContext('readingSettings.fontSize', phone), 21);
  assert.equal(vm.runInContext('readingSettings.recallMode', phone), true);
  assert.equal(vm.runInContext('readingSettings.translationEmail', phone), 'can@example.com');
  assert.equal(vm.runInContext('StudyTools.readSettings(localStorage).theme', phone), 'dark');
  assert.equal(vm.runInContext('translationCache.get("Hold on a second.")?.text', phone), 'Bir saniye bekle.');
  assert.match(phone.document.getElementById('vocabulary-status').textContent, /Tam yedek yüklendi/);

  // 3) Telefondaki daha güncel bölüm ilerlemesi daha eski bir yedek tarafından ezilmemeli
  const ep1Id = vm.runInContext('StudyTools.sceneId("ep1.srt", [{ start: 0, end: 2, text: "Episode one line." }])', phone);
  vm.runInContext(`
    const item = sceneShelf.find(s => s.id === ${JSON.stringify(ep1Id)});
    item.updatedAt = 9999999999999;
    item.bookmarks = [0];
    persistShelf();
  `, phone);
  await phone.document.getElementById('import-json-input').listeners.change({
    target: {
      value: 'old.json',
      files: [{ size: pc.downloaded.content.length, text: async () => pc.downloaded.content }]
    }
  });
  const preservedEp1 = vm.runInContext(`sceneShelf.find(s => s.id === ${JSON.stringify(ep1Id)})`, phone);
  assert.equal(preservedEp1.updatedAt, 9999999999999);
  assert.deepEqual([...preservedEp1.bookmarks], [0]);

  // 4) Geçersiz tam yedek biçimleri reddedilmeli
  for (const invalidObj of [{ type: 'altsatir-full-backup', vocabulary: 'bad' }, { random: true }]) {
    const raw = JSON.stringify(invalidObj);
    await phone.document.getElementById('import-json-input').listeners.change({
      target: { value: 'bad.json', files: [{ size: raw.length, text: async () => raw }] }
    });
    assert.match(phone.document.getElementById('vocabulary-status').textContent, /AltSatır yedeği değil/);
  }
});

test('kelime listesi ve okuma ayarları localStorage kotası dolduğunda IndexedDB ile saklanıp kurtarılır', async () => {
  const idbStore = new Map();
  const mockIdb = makeMockIndexedDb(idbStore);

  const c1 = withDom(app({}, { indexedDB: mockIdb }));
  vm.runInContext(`
    const origSet = localStorage.setItem;
    localStorage.setItem = (k, v) => {
      if (k === StudyTools.vocabularyKey || k === StudyTools.settingsKey) {
        throw new Error('QuotaExceededError');
      }
      return origSet(k, v);
    };
    vocabulary = [{
      term: 'break the ice',
      meaning: 'buzları eritmek',
      sentence: 'He told a joke to break the ice.',
      start: 12,
      fileName: 'pilot.srt',
      note: 'açılış sahnesi',
      reps: 3,
      interval: 7,
      ease: 2.65,
      nextReview: 999999
    }];
    globalThis.vocabSaved = persistVocabulary();
    $('reading-theme').value = 'dark';
    $('reading-size').value = '20';
    $('reading-spacing').value = '2.2';
    $('translation-email').value = 'can@example.com';
    saveReadingSettings();
  `, c1);
  await new Promise(resolve => setTimeout(resolve, 15));

  assert.equal(c1.vocabSaved, true);
  assert.equal(vm.runInContext('localStorage.getItem(StudyTools.vocabularyKey)', c1), null);
  assert.equal(vm.runInContext('localStorage.getItem(StudyTools.settingsKey)', c1), null);
  assert.equal(idbStore.get('altsatir-vocabulary-v1').length, 1);
  assert.equal(idbStore.get('altsatir-reading-v1').theme, 'dark');

  // Yeni oturumda localStorage boş olsa da IndexedDB kelime listesini ve ayarları eksiksiz kurtarır
  const c2 = withDom(app({}, { indexedDB: mockIdb }));
  await vm.runInContext('hydrateFromIndexedDb()', c2);
  assert.equal(vm.runInContext('vocabulary.length', c2), 1);
  assert.equal(vm.runInContext('vocabulary[0].term', c2), 'break the ice');
  assert.equal(vm.runInContext('vocabulary[0].note', c2), 'açılış sahnesi');
  assert.equal(vm.runInContext('vocabulary[0].reps', c2), 3);
  assert.equal(vm.runInContext('readingSettings.theme', c2), 'dark');
  assert.equal(vm.runInContext('readingSettings.fontSize', c2), 20);
  assert.equal(vm.runInContext('readingSettings.lineHeight', c2), 2.2);
  assert.equal(vm.runInContext('readingSettings.translationEmail', c2), 'can@example.com');
});

test('Service Worker çevrimdışı navigate isteğinde index.html yedeğini ve boş önbellekte geçerli Response.error döndürür', async () => {
  const swSource = fs.readFileSync(path.join(__dirname, '..', 'web', 'sw.js'), 'utf8');
  const listeners = {};
  const cacheMap = new Map();
  const deletedCaches = [];
  const swContext = vm.createContext({
    URL,
    Response,
    self: {
      location: { origin: 'https://altsatir.vercel.app' },
      skipWaiting: () => Promise.resolve(),
      clients: { claim: () => Promise.resolve() },
      addEventListener(type, fn) { listeners[type] = fn; }
    },
    caches: {
      async open() { return { async addAll() {}, async put() {} }; },
      async keys() { return ['altsatir-shell-v26', 'altsatir-shell-v27', 'other-cache']; },
      async delete(key) { deletedCaches.push(key); return true; },
      async match(req) {
        const key = typeof req === 'string' ? req : req.url;
        return cacheMap.get(key);
      }
    },
    indexedDB: makeMockIndexedDb(new Map()),
    fetch: () => Promise.reject(new Error('offline'))
  });
  vm.runInContext(swSource, swContext);

  // 1) Activate olayı yalnızca eski altsatir-shell-* önbelleğini temizler
  let waitPromise = null;
  listeners.activate({ waitUntil(p) { waitPromise = p; } });
  await waitPromise;
  assert.deepEqual(deletedCaches, ['altsatir-shell-v26']);
  assert.match(swSource, /\.\/media-player\.js/);
  assert.match(swSource, /\.\/practice\.js/);
  assert.match(swSource, /\.\/packs\/travel-hotel\.json/);
  assert.match(swSource, /\.\/packs\/scifi-signal\.json/);

  // 2) Önbellek boşken çevrimdışı navigate isteği undefined değil geçerli Response.error() döndürür
  let emptyRespPromise = null;
  listeners.fetch({
    request: { method: 'GET', mode: 'navigate', url: 'https://altsatir.vercel.app/index.html' },
    respondWith(p) { emptyRespPromise = p; }
  });
  const emptyResp = await emptyRespPromise;
  assert.ok(emptyResp instanceof Response, 'boş önbellekte geçerli Response dönmeli');
  assert.equal(emptyResp.type, 'error');

  // 3) Önbellekte ./index.html varsa çevrimdışı navigate onu döndürür
  const indexResp = new Response('<!doctype html><title>AltSatır</title>', { status: 200 });
  cacheMap.set('./index.html', indexResp);
  let fallbackRespPromise = null;
  listeners.fetch({
    request: { method: 'GET', mode: 'navigate', url: 'https://altsatir.vercel.app/sahne' },
    respondWith(p) { fallbackRespPromise = p; }
  });
  const fallbackResp = await fallbackRespPromise;
  assert.equal(fallbackResp, indexResp);

  // 4) Web Share Target POST isteğini yakalar ve 303 ile ./index.html?shared=1 yönlendirmesi döndürür
  let shareRespPromise = null;
  listeners.fetch({
    request: {
      method: 'POST',
      url: 'https://altsatir.vercel.app/index.html?share-target=1',
      async formData() {
        return {
          get(k) { return k === 'title' ? 'Paylaşım' : (k === 'text' ? 'We should have left earlier.' : ''); },
          getAll() { return []; }
        };
      }
    },
    respondWith(p) { shareRespPromise = p; }
  });
  const shareResp = await shareRespPromise;
  assert.equal(shareResp.status, 303);
  assert.equal(shareResp.headers.get('location'), 'https://altsatir.vercel.app/index.html?shared=1');
});

test('sezonluk çift dilli ZIP arşivi bölümleri EN+TR eşleştirip Sahne Kitaplığına ekler ve alt klasör ad çakışmalarını korur', async () => {
  const c = withDom(app());
  const ep1En = '1\n00:00:01,000 --> 00:00:03,000\nWhat are you doing here in episode one?\n\n2\n00:00:04,000 --> 00:00:06,000\nWe have to figure this out together.\n';
  const ep1Tr = '1\n00:00:01,000 --> 00:00:03,000\nBirinci bölümde burada ne yapıyorsun?\n\n2\n00:00:04,000 --> 00:00:06,000\nBunu birlikte çözmek zorundayız.\n';
  const ep2En = '1\n00:00:01,000 --> 00:00:03,000\nSecond episode starts right now with a plan.\n\n2\n00:00:04,000 --> 00:00:06,000\nThey will never find us here.\n';
  const ep2Tr = '1\n00:00:01,000 --> 00:00:03,000\nİkinci bölüm bir planla şimdi başlıyor.\n\n2\n00:00:04,000 --> 00:00:06,000\nBizi burada asla bulamayacaklar.\n';
  const ep3En = '1\n00:00:01,000 --> 00:00:03,000\nThird episode has only English subtitles for now.\n';

  const seasonZip = buildTestZip([
    { name: 'Show.S01E02.tr.srt', data: ep2Tr, method: 8 },
    { name: 'Show.S01E03.en.srt', data: ep3En, method: 8 },
    { name: 'Show.S01E01.tr.srt', data: ep1Tr, method: 8 },
    { name: 'Show.S01E02.en.srt', data: ep2En, method: 8 },
    { name: 'Show.S01E01.en.srt', data: ep1En, method: 8 }
  ]);
  c.seasonZipFile = {
    name: 'Show.Season1.zip',
    type: 'application/zip',
    size: seasonZip.length,
    arrayBuffer: async () => seasonZip.buffer.slice(seasonZip.byteOffset, seasonZip.byteOffset + seasonZip.byteLength)
  };

  await vm.runInContext('handleSubtitleFiles([seasonZipFile])', c);
  assert.equal(vm.runInContext('fileName', c), 'Show.S01E01.en.srt');
  assert.equal(vm.runInContext('state.turkishFileName', c), 'Show.S01E01.tr.srt');
  assert.equal(vm.runInContext('state.turkishMatches[0]', c), 'Birinci bölümde burada ne yapıyorsun?');
  assert.equal(vm.runInContext('sceneShelf.length', c), 3);

  const ep2Shelf = vm.runInContext('sceneShelf.find(item => item.fileName === "Show.S01E02.en.srt")', c);
  const ep3Shelf = vm.runInContext('sceneShelf.find(item => item.fileName === "Show.S01E03.en.srt")', c);
  assert.ok(ep2Shelf && ep2Shelf.turkishRaw && ep2Shelf.turkishRaw.length === 2, '2. bölüm rafta TR eşleşmeli saklanmalı');
  assert.equal(ep2Shelf.turkishFileName, 'Show.S01E02.tr.srt');
  assert.ok(ep3Shelf && !ep3Shelf.turkishRaw, '3. bölüm rafta TR olmadan saklanmalı');
  assert.match(vm.runInContext('$("upload-message").textContent', c), /1 TR eşleşmeli/);

  // Raftan 2. bölüm açıldığında eşleşen Türkçe altyazı anında çevrimdışı gelir
  vm.runInContext(`openShelfScene(${JSON.stringify(ep2Shelf.id)})`, c);
  assert.equal(vm.runInContext('fileName', c), 'Show.S01E02.en.srt');
  assert.equal(vm.runInContext('state.turkishMatches[0]', c), 'İkinci bölüm bir planla şimdi başlıyor.');

  // Alt klasörlerde çakışan dosya adları (S01E01/English.srt vs S01E02/English.srt) üst klasör adıyla ayrıştırılır
  const nestedZip = buildTestZip([
    { name: 'Season1/S01E01/English.srt', data: ep1En, method: 8 },
    { name: 'Season1/S01E01/Turkish.srt', data: ep1Tr, method: 8 },
    { name: 'Season1/S01E02/English.srt', data: ep2En, method: 8 },
    { name: 'Season1/S01E02/Turkish.srt', data: ep2Tr, method: 8 }
  ]);
  c.nestedZipFile = {
    name: 'Nested.Season1.zip',
    type: 'application/zip',
    size: nestedZip.length,
    arrayBuffer: async () => nestedZip.buffer.slice(nestedZip.byteOffset, nestedZip.byteOffset + nestedZip.byteLength)
  };
  await vm.runInContext('handleSubtitleFiles([nestedZipFile])', c);
  assert.equal(vm.runInContext('fileName', c), 'S01E01/English.srt');
  assert.equal(vm.runInContext('state.turkishFileName', c), 'S01E01/Turkish.srt');
  const nestedEp2 = vm.runInContext('sceneShelf.find(item => item.fileName === "S01E02/English.srt")', c);
  assert.ok(nestedEp2 && nestedEp2.turkishFileName === 'S01E02/Turkish.srt');
});

test('CEFR zorluk analizi B2-C1 kelimeleri listeler; Biliyorum elemesi IndexedDB ve Tam Yedekle korunur', async () => {
  const idbStore = new Map();
  const mockIdb = makeMockIndexedDb(idbStore);
  const c = withDom(app({}, { indexedDB: mockIdb }));

  const create = c.document.createElement;
  const advRendered = [];
  c.document.getElementById('insights-advanced').replaceChildren = (...nodes) => {
    advRendered.length = 0;
    advRendered.push(...nodes);
  };
  c.document.createElement = tag => {
    const node = create(tag);
    node.children = [];
    node.append = (...args) => { node.children.push(...args); };
    return node;
  };

  vm.runInContext(`
    loadSampleSubtitle(true, 'detective');
    openInsightsDrawer();
  `, c);

  const analysis = vm.runInContext('episodeAnalysis', c);
  assert.ok(analysis.cefrTotal > 10, 'sözlük eşleşmesi üretilmeli');
  assert.ok(analysis.cefrCounts.B2 >= 2, 'B2 kelimeleri sayılmalı');
  assert.ok(analysis.cefrCounts.C1 >= 2, 'C1 kelimeleri sayılmalı');
  assert.ok(analysis.advancedWords.some(w => w.word === 'alibi' && w.level === 'B2'));
  assert.ok(analysis.advancedWords.some(w => w.word === 'absurd' && w.level === 'C1'));
  const beforeAdvCount = advRendered.length;
  assert.ok(beforeAdvCount >= 4);

  // "alibi" kelimesini Biliyorum olarak işaretle -> özetten gizlenir ve IndexedDB + Tam Yedek içine girer
  vm.runInContext('markWordKnown("alibi");', c);
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(advRendered.length, beforeAdvCount - 1);
  assert.ok(idbStore.get('altsatir-known-words-v1').includes('alibi'));

  const backup = vm.runInContext('StudyTools.buildFullBackup({ knownWords: [...knownWords] })', c);
  assert.equal(backup.version, 2);
  assert.deepEqual(Array.from(backup.knownWords), ['alibi']);
  const parsed = c.StudyTools.parseBackupPayload(JSON.parse(JSON.stringify(backup)));
  assert.deepEqual(Array.from(parsed.knownWords), ['alibi']);

  // Yeni oturumda localStorage boşken IndexedDB knownWords kurtarır
  const c2 = withDom(app({}, { indexedDB: mockIdb }));
  await vm.runInContext('hydrateFromIndexedDb()', c2);
  assert.equal(vm.runInContext('knownWords.has("alibi")', c2), true);
});

test('çoklu hazır sahneler, PWA kurulum düğmesi ve SEO/depo dosyaları eksiksiz çalışır', async () => {
  const winListeners = {};
  const installClasses = new Set(['hidden']);
  const c = withDom(app({}, {
    window: {
      addEventListener(type, fn) { winListeners[type] = fn; },
      matchMedia: () => ({ matches: false })
    }
  }));
  const installBtn = c.document.getElementById('install-pwa-button');
  installBtn.classList = {
    add(x) { installClasses.add(x); },
    remove(x) { installClasses.delete(x); },
    toggle(x, f) { const on = f === undefined ? !installClasses.has(x) : Boolean(f); if (on) installClasses.add(x); else installClasses.delete(x); return on; },
    contains(x) { return installClasses.has(x); }
  };

  // 1) 4 hazır sahnenin tamamı geçerli ve seçilerek açılabiliyor
  assert.equal(vm.runInContext('SAMPLE_SCENES.length', c), 4);
  for (const id of ['coffee', 'airport', 'detective', 'scifi']) {
    const valid = vm.runInContext(`(() => { const s = SAMPLE_SCENES.find(x => x.id === ${JSON.stringify(id)}); return Boolean(s && StudyTools.validCues(s.enCues) && StudyTools.validCues(s.trCues)); })()`, c);
    assert.equal(valid, true, `${id} hazır sahnesi geçerli olmalı`);
  }
  vm.runInContext('loadSampleSubtitle(true, "scifi");', c);
  assert.equal(vm.runInContext('fileName', c), 'Ornek-Sahne-Yorunge-Istasyonu.srt');
  assert.match(vm.runInContext('state.turkishMatches[0]', c), /yörüngemizde/i);

  // 2) PWA beforeinstallprompt yakalanır ve Kur düğmesi prompt() çağırır
  let prompted = false;
  winListeners.beforeinstallprompt({
    preventDefault() {},
    async prompt() { prompted = true; },
    userChoice: Promise.resolve({ outcome: 'accepted' })
  });
  assert.equal(installClasses.has('hidden'), false);
  await installBtn.listeners.click();
  assert.equal(prompted, true);
  assert.equal(installClasses.has('hidden'), true);

  // 3) Statik site ve depo dosyaları
  const robots = fs.readFileSync(path.join(__dirname, '..', 'web', 'robots.txt'), 'utf8');
  assert.match(robots, /Sitemap:\s*https:\/\/altsatir\.vercel\.app\/sitemap\.xml/);
  const sitemap = fs.readFileSync(path.join(__dirname, '..', 'web', 'sitemap.xml'), 'utf8');
  assert.match(sitemap, /<loc>https:\/\/altsatir\.vercel\.app\/<\/loc>/);
  const notFound = fs.readFileSync(path.join(__dirname, '..', 'web', '404.html'), 'utf8');
  assert.match(notFound, /Bu sahne bulunamadı/);
  const html = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');
  assert.match(html, /type="application\/ld\+json"/);
  assert.match(html, /"@type":\s*"WebApplication"/);
  const vercelCfg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'));
  const permHdr = vercelCfg.headers[0].headers.find(h => h.key === 'Permissions-Policy');
  assert.match(permHdr.value, /microphone=\(self\)/);
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.scripts.build, undefined);
  assert.equal(pkg.scripts.test, 'node --test');
  const license = fs.readFileSync(path.join(__dirname, '..', 'LICENSE'), 'utf8');
  assert.match(license, /MIT License/);
  const ci = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'ci.yml'), 'utf8');
  assert.match(ci, /npm run check/);
  assert.match(ci, /npm test/);
});

test('yazdırılabilir çalışma kâğıdı ve cihaz içi Shadowing telaffuz kaydı güvenli yaşam döngüsüyle çalışır', async () => {
  let printedCount = 0;
  let tracksStopped = 0;
  const revokedUrls = [];
  const printNodes = [];

  class FakeMediaRecorder {
    constructor() { this.state = 'inactive'; this.mimeType = 'audio/webm'; }
    start() { this.state = 'recording'; }
    stop() {
      this.state = 'inactive';
      this.ondataavailable?.({ data: new Blob(['fake-audio'], { type: 'audio/webm' }) });
      this.onstop?.();
    }
  }

  const c = withDom(app({}, {
    MediaRecorder: FakeMediaRecorder,
    URL: {
      createObjectURL: () => 'blob:shadow-rec-1',
      revokeObjectURL: u => revokedUrls.push(u)
    },
    navigator: {
      mediaDevices: {
        async getUserMedia() {
          return { getTracks: () => [{ stop() { tracksStopped++; } }] };
        }
      }
    },
    window: {
      addEventListener() {},
      print() { printedCount++; }
    }
  }));

  c.document.getElementById('print-sheet').replaceChildren = (...nodes) => {
    printNodes.length = 0;
    printNodes.push(...nodes);
  };

  vm.runInContext(`
    loadSampleSubtitle(true, 'detective');
    vocabulary = [{
      term: 'alibi',
      meaning: 'suçsuzluk kanıtı',
      sentence: 'Sit down. We need to go over your alibi one more time.',
      start: 1,
      fileName: 'Ornek-Sahne-Gece-Sorgusu.srt',
      note: 'polisiye terimi'
    }];
    printEpisodeSummary();
  `, c);
  assert.equal(printedCount, 1);
  assert.ok(printNodes.length >= 2, 'bölüm özeti yazdırma alanına yazılmalı');

  vm.runInContext('printVocabularySheet();', c);
  assert.equal(printedCount, 2);
  assert.equal(printNodes.length, 2);

  // Shadowing ses kaydı: başlat -> durdur (mikrofon izi kapanır) -> cümle değiştir (blob URL temizlenir)
  vm.runInContext('toggleShadowBar(true);', c);
  assert.equal(vm.runInContext('state.shadowBarOpen', c), true);
  await vm.runInContext('toggleShadowRecording()', c);
  assert.equal(vm.runInContext('state.shadowRecording', c), true);
  await vm.runInContext('toggleShadowRecording()', c);
  assert.equal(vm.runInContext('state.shadowRecording', c), false);
  assert.equal(tracksStopped, 1, 'kayıt bitince mikrofon akışı anında kapatılmalı');
  assert.equal(vm.runInContext('state.shadowAudioUrl', c), 'blob:shadow-rec-1');
  assert.equal(vm.runInContext('$("shadow-play-btn").disabled', c), false);
  assert.equal(vm.runInContext('$("shadow-compare-btn").disabled', c), false);

  vm.runInContext('selectLine(1, false);', c);
  assert.equal(vm.runInContext('state.shadowAudioUrl', c), '');
  assert.deepEqual(revokedUrls, ['blob:shadow-rec-1']);
});

test('YouTube zamanlı transkript ve çift dilli (EN + TR) metin yapıştırma çevrimdışı çalışır', async () => {
  const c = withDom(app());
  const ytTwoLine = [
    'Giriş',
    '0:05',
    'We should have told him earlier.',
    '0:12',
    'If I were you, I would stay quiet.',
    '1:04:22',
    "Let's get this fixed right away."
  ].join('\n');
  const ytParsed = c.StudyTools.parseYouTubeTranscript(ytTwoLine);
  assert.equal(ytParsed.length, 3);
  assert.equal(ytParsed[0].start, 5);
  assert.equal(ytParsed[1].start, 12);
  assert.equal(ytParsed[2].start, 3862);
  assert.equal(ytParsed[0].text, 'We should have told him earlier.');

  const ytInline = '0:02 Hello there.\n0:07 We need to leave now.';
  const inlineParsed = c.StudyTools.parseYouTubeTranscript(ytInline);
  assert.equal(inlineParsed.length, 2);
  assert.equal(inlineParsed[0].start, 2);
  assert.equal(inlineParsed[1].text, 'We need to leave now.');

  // İki kutulu EN (YouTube transkripti) + TR yapıştırma
  const trLines = [
    'Ona daha önce söylemeliydik.',
    'Senin yerinde olsam sessiz kalırdım.',
    'Şunu hemen hallettirelim.'
  ].join('\n');
  c._yt = ytTwoLine;
  c._tr = trLines;
  await vm.runInContext('handlePastedText(_yt, "YouTube Sahne", _tr)', c);
  assert.equal(vm.runInContext('state.syntheticTime', c), false);
  assert.equal(vm.runInContext('state.english.length', c), 3);
  assert.equal(vm.runInContext('state.turkishMatches[0]', c), 'Ona daha önce söylemeliydik.');
  assert.equal(vm.runInContext('state.turkishMatches[2]', c), 'Şunu hemen hallettirelim.');

  // Tek kutuda satır içi EN || TR ve EN \t TR ayrımı
  const bilingual = 'We need a backup plan. || Bir yedek plana ihtiyacımız var.\nStay calm.\tSakin kal.';
  c._bi = bilingual;
  await vm.runInContext('handlePastedText(_bi, "Çift Dilli")', c);
  assert.equal(vm.runInContext('state.english.length', c), 2);
  assert.equal(vm.runInContext('state.english[0].text', c), 'We need a backup plan.');
  assert.equal(vm.runInContext('state.turkishMatches[0]', c), 'Bir yedek plana ihtiyacımız var.');
  assert.equal(vm.runInContext('state.turkishMatches[1]', c), 'Sakin kal.');
});

test('YouTube panelinden kopyalanan transkript gerçek zamanlarla açılır ve videoya bağlanır', async () => {
  const c = withDom(app());
  const rows = lines => Array.from(c.StudyTools.parseYouTubeTranscript(lines.join('\n')) || [], cue => [cue.start, cue.text]);
  const sentences = [
    ['0:01', 1, 'so here we are.'],
    ['0:07', 7, 'Really long trunks.'],
    ['1:00', 60, 'One minute already?'],
    ['1:22', 82, 'seconds matter.'],
    ['1:00:00', 3600, 'An hour later.'],
    ['1:01:01', 3661, 'So that is all.']
  ];
  const expected = sentences.map(([, start, text]) => [start, text]);

  // Panel; saati, ekran okuyucu için yazıyla süreyi ve cümleyi bitişik verir, araya bölüm başlıkları koyar.
  const english = ['1 second', '7 seconds', '1 minute', '1 minute, 22 seconds', '1 hour', '1 hour, 1 minute, 1 second'];
  const turkish = ['1 saniye', '7 saniye', '1 dakika', '1 dakika 22 saniye', '1 saat', '1 saat 1 dakika 1 saniye'];
  for (const [spoken, chapter] of [[english, 'Chapter 2: The cool thing'], [turkish, '2. bölüm: The cool thing']]) {
    const joined = sentences.map(([clock, , text], index) => `${clock}${spoken[index]}${text}`);
    assert.deepEqual(rows(joined.toSpliced(1, 0, chapter)), expected, 'bitişik yazılmış satırlar');
    const separate = sentences.map(([clock, , text], index) => [clock, spoken[index], text]);
    assert.deepEqual(rows(separate.toSpliced(1, 0, [chapter]).flat()), expected, 'ayrı satırlara düşen süre ve başlık');
  }

  c._copied = '0:011 saniyeAll right, here we are.\n0:077 saniyeThat is pretty cool.\n0:1616 saniyeThere is nothing else to say.';
  await vm.runInContext(`handlePastedText(_copied, '', '', 'https://www.youtube.com/watch?v=jNQXAC9IVRw')`, c);
  assert.equal(vm.runInContext('state.syntheticTime', c), false);
  assert.equal(vm.runInContext('state.youtubeVideoId', c), 'jNQXAC9IVRw');
  assert.deepEqual(Array.from(vm.runInContext('state.english', c), cue => [cue.start, cue.text]), [
    [1, 'All right, here we are.'], [7, 'That is pretty cool.'], [16, 'There is nothing else to say.']
  ]);
});

test('YouTube’un uzun satırları cümle bitmeden kesilmez, kısa satır arkasındaki sessizliği içine almaz', () => {
  const c = app();
  const core = require(path.join(__dirname, '..', 'extension', 'capture-core.js'));
  const long = 'And this week I am really excited to talk to you about all the different ways of customizing the player, so let us get started with the basics right away.';
  const [spoken, pause] = c.StudyTools.parseYouTubeTranscript(`0:00 ${long}\n0:11 Hmm.\n0:50 Yes.`);
  assert.equal(spoken.end, 11);
  assert.ok(pause.end < 20);

  const cues = core.parseTranscriptSegments([{ timeText: '0:00', text: long }, { timeText: '0:11', text: 'Hmm.' }, { timeText: '0:50', text: long }]);
  assert.equal(cues[0].end, 11);
  assert.ok(cues[1].end < 20);
  assert.ok(cues[2].end >= 60, 'son satır da okunacak kadar sürmeli');
});

/** YouTube'un transkript panelini dolduran cevap: [saniye, saat yazısı, metin] satırları. */
function transcriptPanel(rows) {
  return { content: { engagementPanelSectionListRenderer: { content: { sectionListRenderer: { contents: [{ itemSectionRenderer: {
    header: { macroMarkersPanelItemViewModel: { item: { timelineChapterViewModel: { title: 'Chapter 1: Intro' } } } },
    contents: rows.map(([startTimeSeconds, timestamp, simpleText]) => ({ macroMarkersPanelItemViewModel: {
      item: { timelineItemViewModel: { timestamp, contentItems: [{ transcriptSegmentViewModel: { simpleText, timestamp } }] } },
      onTap: { innertubeCommand: { watchEndpoint: { startTimeSeconds } } }
    } }))
  } }] } } } } };
}

/** YouTube'un dile göre verdiği cevapları taklit eder; satır verilmeyen dil hatayla döner. */
async function withYouTube(answers, run) {
  const original = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    const rows = answers[body.context.client.hl];
    requests.push({ url, method: init.method, credentials: init.credentials, body });
    return { ok: Boolean(rows), status: rows ? 200 : 400, json: async () => (rows ? transcriptPanel(rows) : { error: { code: 400 } }) };
  };
  try { return await run(requests); } finally { globalThis.fetch = original; }
}

test('eklenti YouTube altyazısını panel açılmadan, iki dilde ve kesin zamanlarla alır', async () => {
  const core = require(path.join(__dirname, '..', 'extension', 'capture-core.js'));
  const english = [[1.2, '0:01', 'All right, so here we are.'], [7.974, '0:07', 'That is pretty cool.']];
  const turkish = [[1.2, '0:01', 'Evet, işte buradayız.'], [7.974, '0:07', 'Bu epey hoş, değil mi?']];

  await withYouTube({ en: english, tr: turkish }, async requests => {
    const { enCues, trCues } = await core.readYouTubeTranscripts('jNQXAC9IVRw');
    assert.deepEqual(enCues.map(cue => [cue.start, cue.text]), [[1.2, 'All right, so here we are.'], [7.974, 'That is pretty cool.']]);
    assert.deepEqual(trCues.map(cue => cue.text), ['Evet, işte buradayız.', 'Bu epey hoş, değil mi?']);
    assert.ok(requests.every(request => request.credentials === 'omit'), 'kullanıcının YouTube oturumu isteğe eklenmemeli');
    assert.ok(requests.every(request => atob(request.body.params).includes('jNQXAC9IVRw')));
  });

  // Türkçesi olmayan videoda YouTube iki dilde de İngilizceyi verir; İngilizcesi olmayanda ikisinde de Türkçeyi.
  await withYouTube({ en: english, tr: english }, async () => {
    const { enCues, trCues } = await core.readYouTubeTranscripts('jNQXAC9IVRw');
    assert.equal(enCues.length, 2);
    assert.equal(trCues, null);
  });
  await withYouTube({ en: turkish, tr: turkish }, async () => {
    const { noEnglish, enCues } = await core.readYouTubeTranscripts('jNQXAC9IVRw');
    assert.equal(noEnglish, true);
    assert.deepEqual(enCues, []);
  });

  // İsteklerden biri düşerse diğeri yine kullanılır; altyazısız video hata vermeden boş döner.
  await withYouTube({ en: english }, async () => {
    const { enCues, trCues } = await core.readYouTubeTranscripts('jNQXAC9IVRw');
    assert.equal(enCues.length, 2);
    assert.equal(trCues, null);
  });
  // İngilizce isteği düştüyse "İngilizcesi yok" denemez; o bilinmiyor.
  await withYouTube({ tr: turkish }, async () => {
    const { noEnglish, enCues } = await core.readYouTubeTranscripts('jNQXAC9IVRw');
    assert.equal(noEnglish, false);
    assert.deepEqual(enCues, []);
  });
  const nothing = { enCues: [], trCues: null, noEnglish: false };
  await withYouTube({ en: [], tr: [] }, async () => assert.deepEqual(await core.readYouTubeTranscripts('jNQXAC9IVRw'), nothing));
  await withYouTube({}, async requests => {
    assert.deepEqual(await core.readYouTubeTranscripts(''), nothing);
    assert.equal(requests.length, 0, 'video kimliği yoksa istek atılmamalı');
  });
});

test('otomatik dilbilgisi kalıbı yakalayıcı cümleleri, popover etiketini ve bölüm özetini besler', async () => {
  const c = withDom(app());
  const samples = [
    'We should have told him the truth.',
    'If I were you, I would call the lawyer.',
    'They have been waiting outside for hours.',
    'The suspect is being watched right now.',
    'We need to get it fixed before dawn.',
    'No matter what happens, stay together.'
  ];
  for (const s of samples) {
    const found = c.StudyTools.findGrammarMatches(s, []);
    assert.ok(found.length >= 1, `Dilbilgisi kalıbı bulunmalı: ${s}`);
    assert.equal(found[0].category, 'grammar');
    assert.ok(found[0].title && found[0].meaning);
  }

  // Mevcut deyimlerle çakışmayı yinelenmeden yönetir
  const usedToText = 'I used to live in Istanbul.';
  const idioms = vm.runInContext(`findIdiomMatches(${JSON.stringify(usedToText)})`, c);
  const overlapGrammar = c.StudyTools.findGrammarMatches(usedToText, idioms);
  assert.equal(overlapGrammar.length, 0, 'idiom ile birebir çakışan kalıp tekrar eklenmemeli');

  // Okuyucu + Popover + Bölüm Özeti entegrasyonu
  c._gText = 'We should have told him earlier.\nIf I were you, I would stay quiet.';
  await vm.runInContext('handlePastedText(_gText, "Dilbilgisi Sahnesi")', c);
  assert.equal(vm.runInContext('state.english[0].grammar.length > 0', c), true);
  assert.equal(vm.runInContext('hasPattern(state.english[0])', c), true);

  vm.runInContext('const g = state.english[0].grammar[0]; selectIdiom(0, g.startOffset, g);', c);
  assert.equal(vm.runInContext('$("popover-badge").textContent', c), 'Dilbilgisi yapısı');
  assert.match(vm.runInContext('$("popover-expanded").textContent', c), /Kalıp:/);

  vm.runInContext('openInsightsDrawer();', c);
  const grammarList = vm.runInContext('episodeAnalysis.grammarPatterns', c);
  assert.ok(grammarList.length >= 2, 'bölüm özetinde dilbilgisi kalıpları toplanmalı');
});

test('tek elle 4 şıklı mobil hızlı test SRS ile çalışır ve klavye 1-4 / Enter kısayollarını destekler', () => {
  const c = withDom(app());
  // Tek kelimeyle bile sözlükten 3 farklı çeldirici ile 4 şık üretir
  const singleEntry = {
    term: 'alibi',
    meaning: 'suçsuzluk kanıtı',
    sentence: 'We need to check your alibi.',
    start: 1,
    fileName: 'Test.srt',
    reps: 0,
    interval: 0,
    ease: 2.5,
    nextReview: 0
  };
  const deckOne = c.StudyTools.buildQuizDeck([singleEntry], [singleEntry], () => 0.25);
  assert.equal(deckOne.length, 1);
  assert.equal(deckOne[0].options.length, 4);
  assert.equal(new Set(deckOne[0].options).size, 4);
  assert.equal(deckOne[0].options[deckOne[0].correctIndex], 'suçsuzluk kanıtı');

  // 2 kayıtlı kelimeyle sekme, SRS ve klavye akışı
  vm.runInContext(`
    vocabulary = [
      { term: 'alibi', meaning: 'suçsuzluk kanıtı', sentence: 'Check your alibi.', start: 1, fileName: 'A.srt', reps: 0, interval: 0, ease: 2.5, nextReview: 0 },
      { term: 'verdict', meaning: 'mahkeme kararı', sentence: 'The jury reached a verdict.', start: 5, fileName: 'A.srt', reps: 1, interval: 1, ease: 2.5, nextReview: 0 }
    ];
    openVocabularyDrawer();
    switchVocabTab('quiz');
  `, c);

  assert.equal(vm.runInContext('vocabTab', c), 'quiz');
  assert.equal(vm.runInContext('quizDeck.length', c), 2);

  // İlk soruyu doğru şıkla (klavye tuşu 1..4) cevapla
  const correctKey = String(vm.runInContext('quizDeck[0].correctIndex + 1', c));
  const firstTerm = vm.runInContext('quizDeck[0].entry.term', c);
  vm.runInContext(`document.listeners.keydown({ key: ${JSON.stringify(correctKey)}, target: { tagName: 'BODY' }, preventDefault() {} });`, c);
  assert.equal(vm.runInContext('quizAnswered', c), true);
  assert.equal(vm.runInContext('quizScore', c), 1);
  const updatedFirst = vm.runInContext(`vocabulary.find(v => v.term === ${JSON.stringify(firstTerm)})`, c);
  assert.ok(updatedFirst.reps >= 1 && updatedFirst.nextReview > 0, 'doğru cevap SRS ilerletmeli');

  // Enter ile 2. soruya geç ve yanlış şıkkı seç
  vm.runInContext(`document.listeners.keydown({ key: 'Enter', target: { tagName: 'BODY' }, preventDefault() {} });`, c);
  assert.equal(vm.runInContext('quizIndex', c), 1);
  assert.equal(vm.runInContext('quizAnswered', c), false);

  const wrongIdx = vm.runInContext('(quizDeck[1].correctIndex + 1) % 4', c);
  const secondTerm = vm.runInContext('quizDeck[1].entry.term', c);
  vm.runInContext(`answerCurrentQuiz(${wrongIdx});`, c);
  assert.equal(vm.runInContext('quizScore', c), 1);
  const updatedSecond = vm.runInContext(`vocabulary.find(v => v.term === ${JSON.stringify(secondTerm)})`, c);
  assert.equal(updatedSecond.reps, 0, 'yanlış cevap SRS tekrarını sıfırlamalı');
});

test('genişletilmiş hastane, hukuk/polisiye ve argo dizi sözlüğü ile deyimleri çevrimdışı çalışır', () => {
  const c = withDom(app());
  for (const word of ['autopsy', 'concussion', 'defibrillator', 'prosecutor', 'verdict', 'subpoena', 'alibi']) {
    const entry = c.StudyTools.dictionaryLookup(word);
    assert.ok(entry && entry.meaning, `Sözlükte bulunmalı: ${word}`);
  }
  const idiomChecks = [
    ['He stayed under the radar for months.', 'under the radar'],
    ['You are off the hook this time.', 'off the hook'],
    ['Are you going to press charges?', 'press charges'],
    ['She decided to plead guilty.', 'plead guilty']
  ];
  for (const [sentence, expected] of idiomChecks) {
    const matches = vm.runInContext(`findIdiomMatches(${JSON.stringify(sentence)})`, c);
    assert.ok(matches.some(m => m.canonical.includes(expected)), `Deyim eşleşmeli: ${expected}`);
  }
  for (const slang of ['lowkey', 'sketchy', 'legit', 'busted', 'ghosted', 'salty', 'shady', 'cringe', 'vibe']) {
    const info = vm.runInContext(`spokenForms[${JSON.stringify(slang)}]`, c);
    assert.ok(info && info.slang && info.meaning, `Argo kaydı bulunmalı: ${slang}`);
  }
});

test('tarayıcı eklentisi çekirdeği, Manifest V3 ve aynı-kaynak postMessage web köprüsü güvenli çalışır', () => {
  // 1) Eklenti çekirdek ayrıştırıcıları ve URL güvenliği
  const core = require(path.join(__dirname, '..', 'extension', 'capture-core.js'));
  const json3Cues = core.parseYouTubeJson3({
    events: [
      { tStartMs: 1200, dDurationMs: 2400, segs: [{ utf8: 'We should ' }, { utf8: 'have told him.' }] },
      { tStartMs: 4000, dDurationMs: 2000, segs: [{ utf8: '\n  ' }] },
      { tStartMs: 5000, dDurationMs: 2200, segs: [{ utf8: 'Stay sharp.' }] }
    ]
  });
  assert.equal(json3Cues.length, 2);
  assert.equal(json3Cues[0].text, 'We should have told him.');
  assert.equal(json3Cues[0].start, 1.2);

  const xmlCues = core.parseYouTubeXml(
    '<transcript><text start="1.5" dur="2.0">Don&#39;t &amp; panic &lt;now&gt;</text><text start="4.0" dur="1.5">All good.</text></transcript>'
  );
  assert.equal(xmlCues.length, 2);
  assert.equal(xmlCues[0].text, "Don't & panic");

  const pXmlCues = core.parseYouTubeXml('<timedtext><body><p t="2500" d="1800">Line one</p></body></timedtext>');
  assert.equal(pXmlCues.length, 1);
  assert.equal(pXmlCues[0].start, 2.5);

  const panelCues = core.parseTranscriptSegments([
    { timeText: '0:02', text: 'First line' },
    { timeText: '0:06', text: 'Second line' },
    { timeText: '0:11', text: 'Third line' }
  ]);
  assert.equal(panelCues.length, 3);
  assert.equal(panelCues[0].end, 6);

  const sliced = core.sliceAroundTime(panelCues, 6.2, 0);
  assert.equal(sliced.length, 1);
  assert.equal(sliced[0].text, 'Second line');

  const srt = core.cuesToSrt(panelCues);
  assert.match(srt, /1\n00:00:02,000 --> 00:00:06,000\nFirst line/);

  assert.equal(core.sanitizeTargetOrigin('https://altsatir.vercel.app/foo'), 'https://altsatir.vercel.app');
  assert.equal(core.sanitizeTargetOrigin('http://127.0.0.1:8765/'), 'http://127.0.0.1:8765');
  assert.equal(core.sanitizeTargetOrigin('https://evil.example'), 'https://altsatir.vercel.app');
  assert.equal(core.sanitizeTargetOrigin('javascript:alert(1)'), 'https://altsatir.vercel.app');

  // 2) Manifest V3 yapı kontrolü
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'extension', 'manifest.json'), 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.ok(!manifest.host_permissions.includes('<all_urls>'));
  assert.equal(manifest.content_scripts[0].js[0], 'altsatir-bridge.js');

  // 3) Web köprüsü doğrulaması ve origin koruması
  const posted = [];
  const winListeners = {};
  const fakeWindow = {
    addEventListener(type, fn) { winListeners[type] = fn; },
    postMessage(msg, targetOrigin) { posted.push({ msg, targetOrigin }); }
  };
  const c = withDom(app({}, {
    location: { origin: 'https://altsatir.vercel.app', protocol: 'https:', hostname: 'altsatir.vercel.app', search: '?ext=import' },
    window: fakeWindow
  }));
  // ?ext=import açılışta altsatir-web-ready bildirimini gönderir
  assert.ok(posted.some(p => p.msg?.type === 'altsatir-web-ready' && p.targetOrigin === 'https://altsatir.vercel.app'));

  // Geçersiz yükleri reddet
  assert.equal(c.StudyTools.validateExtensionPayload(null), null);
  assert.equal(c.StudyTools.validateExtensionPayload({ enCues: [] }), null);
  assert.equal(c.StudyTools.validateExtensionPayload({ enCues: [{ start: -5, end: 2, text: 'bad' }] }), null);

  const validPayload = {
    title: 'YouTube Demo',
    enCues: [
      { start: 1, end: 3, text: 'We should have left earlier.' },
      { start: 4, end: 6, text: 'No matter what, keep moving.' }
    ],
    trCues: [
      { start: 1, end: 3, text: 'Daha erken çıkmalıydık.' },
      { start: 4, end: 6, text: 'Ne olursa olsun ilerlemeye devam et.' }
    ]
  };

  // Farklı veya boş origin'den gelen mesajlar yok sayılır
  winListeners.message({
    origin: 'https://evil.example',
    source: c.window,
    data: { source: 'altsatir-extension', type: 'import-subtitles', payload: validPayload }
  });
  winListeners.message({
    origin: '',
    source: c.window,
    data: { source: 'altsatir-extension', type: 'import-subtitles', payload: validPayload }
  });
  assert.equal(vm.runInContext('state.english', c), null);

  // Aynı origin'den gelen geçerli mesaj sahneyi açar ve ack gönderir
  winListeners.message({
    origin: 'https://altsatir.vercel.app',
    source: c.window,
    data: { source: 'altsatir-extension', type: 'import-subtitles', importId: 'imp-42', payload: { ...validPayload, youtubeVideoId: 'dQw4w9WgXcQ' } }
  });
  assert.equal(vm.runInContext('fileName', c), 'YouTube Demo');
  assert.equal(vm.runInContext('state.english.length', c), 2);
  assert.equal(vm.runInContext('state.turkishMatches[0]', c), 'Daha erken çıkmalıydık.');
  assert.equal(vm.runInContext('state.youtubeVideoId', c), 'dQw4w9WgXcQ');
  assert.ok(posted.some(p => p.msg?.type === 'altsatir-import-ack' && p.msg?.importId === 'imp-42' && p.targetOrigin === 'https://altsatir.vercel.app'));
});

test('eklenti Shorts kimliği, tam mağaza ikon seti ve 404 kök yolları günceldir', () => {
  const core = require(path.join(__dirname, '..', 'extension', 'capture-core.js'));
  assert.equal(core.extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(core.extractYouTubeVideoId('https://www.youtube.com/shorts/AbCdEf12345?feature=share'), 'AbCdEf12345');
  assert.equal(core.extractYouTubeVideoId('https://m.youtube.com/live/XyZ_987-654'), 'XyZ_987-654');
  assert.equal(core.extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=42'), 'dQw4w9WgXcQ');
  assert.equal(core.extractYouTubeVideoId('https://evil.example/watch?v=dQw4w9WgXcQ'), '');
  assert.equal(core.extractYouTubeVideoId('https://www.youtube.com/shorts/short'), '');

  const extManifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'extension', 'manifest.json'), 'utf8'));
  const pngSig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  for (const size of [16, 32, 48, 128, 192, 512]) {
    assert.equal(extManifest.icons[String(size)], `icons/icon-${size}.png`);
    assert.equal(extManifest.action.default_icon[String(size)], `icons/icon-${size}.png`);
    const buf = fs.readFileSync(path.join(__dirname, '..', 'extension', 'icons', `icon-${size}.png`));
    assert.equal(buf.subarray(0, 8).equals(pngSig), true, `extension icon-${size}.png geçerli PNG olmalı`);
    assert.equal(buf.readUInt32BE(16), size);
    assert.equal(buf.readUInt32BE(20), size);
  }

  const popupSource = fs.readFileSync(path.join(__dirname, '..', 'extension', 'popup.js'), 'utf8');
  assert.match(popupSource, /chrome\.tabs\.update\(existingTab\.id/);
  assert.match(popupSource, /importId/);

  const notFound = fs.readFileSync(path.join(__dirname, '..', 'web', '404.html'), 'utf8');
  assert.match(notFound, /href="\/favicon\.svg"/);
  assert.match(notFound, /href="\/styles\.css"/);
  assert.match(notFound, /href="\/"/);
  // Seçili temayı uygulayan tek betik; güvenlik kuralı (CSP) sayfa içine yazılmış betiği zaten çalıştırmaz.
  assert.deepEqual(notFound.match(/<script[^>]*>/gi), ['<script src="/theme.js">']);
  assert.ok(notFound.indexOf('/theme.js') < notFound.indexOf('</head>'), 'tema sayfa çizilmeden uygulanmalı');
});

test('PWA file_handlers, launchQueue ve share_target verilerini çevrimdışı açar', async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'web', 'manifest.webmanifest'), 'utf8'));
  assert.ok(Array.isArray(manifest.file_handlers) && manifest.file_handlers.length >= 1);
  assert.ok(manifest.file_handlers[0].accept['application/x-subrip'].includes('.srt'));
  assert.equal(manifest.share_target.method, 'POST');
  assert.equal(manifest.share_target.enctype, 'multipart/form-data');

  // 1) launchQueue.setConsumer dosya açma
  let launchConsumer = null;
  const c1 = withDom(app({}, {
    launchQueue: { setConsumer(fn) { launchConsumer = fn; } }
  }));
  assert.equal(typeof launchConsumer, 'function');
  const srtBytes = new TextEncoder().encode('1\n00:00:01,000 --> 00:00:03,000\nWe should have left earlier.\n');
  await launchConsumer({
    files: [{
      async getFile() {
        return {
          name: 'launched.srt',
          type: 'text/plain',
          size: srtBytes.byteLength,
          arrayBuffer: async () => srtBytes.buffer.slice(srtBytes.byteOffset, srtBytes.byteOffset + srtBytes.byteLength)
        };
      }
    }]
  });
  assert.equal(vm.runInContext('fileName', c1), 'launched.srt');
  assert.equal(vm.runInContext('state.english[0].text', c1), 'We should have left earlier.');

  // 2) ?shared=1 IndexedDB paylaşım tüketimi
  const idbStore = new Map();
  idbStore.set('altsatir-pending-share-v1', {
    createdAt: Date.now(),
    title: 'Paylaşılan YouTube',
    text: '0:02 We need a backup plan.\n0:06 Stay calm and listen.',
    url: 'https://youtu.be/dQw4w9WgXcQ',
    files: []
  });
  const mockIdb = makeMockIndexedDb(idbStore);
  const c2 = withDom(app({}, {
    indexedDB: mockIdb,
    location: { origin: 'https://altsatir.vercel.app', pathname: '/index.html', search: '?shared=1', protocol: 'https:', hostname: 'altsatir.vercel.app' },
    history: { replaceState() {} }
  }));
  await new Promise(r => setTimeout(r, 30));
  assert.equal(vm.runInContext('fileName', c2), 'Paylaşılan YouTube');
  assert.equal(vm.runInContext('state.youtubeVideoId', c2), 'dQw4w9WgXcQ');
  assert.equal(idbStore.has('altsatir-pending-share-v1'), false, 'tüketilen paylaşım kaydı silinmeli');
});

test('YouTube resmi embed zaman senkronu, A-B döngüsü, oturum kalıcılığı ve CSP sınırları çalışır', async () => {
  const vercelCfg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'));
  const csp = vercelCfg.headers[0].headers.find(h => h.key === 'Content-Security-Policy').value;
  assert.match(csp, /script-src 'self'/);
  assert.match(csp, /frame-src https:\/\/www\.youtube-nocookie\.com https:\/\/www\.youtube\.com/);

  const ytCommands = [];
  const winListeners = {};
  const fakeIframeWin = { postMessage(msg, origin) { ytCommands.push({ msg: JSON.parse(msg), origin }); } };
  const c = withDom(app({}, {
    location: { origin: 'https://altsatir.vercel.app', protocol: 'https:', hostname: 'altsatir.vercel.app', search: '' },
    window: { addEventListener(type, fn) { winListeners[type] = fn; } }
  }));
  c.document.getElementById('youtube-embed').contentWindow = fakeIframeWin;

  // Geçersiz ID reddedilir
  assert.equal(c.StudyTools.sanitizeYouTubeId('../evil'), '');
  assert.equal(c.StudyTools.sanitizeYouTubeId('https://www.youtube.com/shorts/AbCdEf12345'), 'AbCdEf12345');

  // YouTube bağlantısı + zamanlı transkript yapıştırma
  c._ytTranscript = '0:04 We should have told him.\n0:10 Keep moving forward.';
  await vm.runInContext('handlePastedText(_ytTranscript, "YT Sahne", "", "https://www.youtube.com/watch?v=dQw4w9WgXcQ")', c);
  assert.equal(vm.runInContext('state.youtubeVideoId', c), 'dQw4w9WgXcQ');
  assert.match(vm.runInContext('$("youtube-embed").src', c), /^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?enablejsapi=1/);

  // Repliği oynat -> seekTo + playVideo postMessage gider
  ytCommands.length = 0;
  vm.runInContext('playCurrentCueMedia(); toggleMediaLoop();', c);
  assert.ok(ytCommands.some(cmd => cmd.msg.func === 'seekTo' && cmd.origin === 'https://www.youtube-nocookie.com'));
  assert.ok(ytCommands.some(cmd => cmd.msg.func === 'playVideo'));

  // A-B döngüsü: infoDelivery ile replik sonu geçilince başa sarar
  ytCommands.length = 0;
  winListeners.message({
    origin: 'https://www.youtube-nocookie.com',
    source: fakeIframeWin,
    data: JSON.stringify({ event: 'infoDelivery', info: { currentTime: 10.2, playerState: 1 } })
  });
  assert.ok(ytCommands.some(cmd => cmd.msg.func === 'seekTo' && cmd.msg.args[0] < 4.5), 'A-B döngüsü başa sarmalı');

  // Oturum ve rafta youtubeVideoId korunur, detachMediaFile temizler
  vm.runInContext('saveSession();', c);
  assert.equal(vm.runInContext('StudyTools.readSession(localStorage).youtubeVideoId', c), 'dQw4w9WgXcQ');
  vm.runInContext('detachMediaFile();', c);
  assert.equal(vm.runInContext('state.youtubeVideoId', c), '');
});

test('Cümle Dizme (Dizme sekmesi) dilbilgisi önceliği, klavye kısayolları ve SRS ile çalışır', async () => {
  const c = withDom(app());
  const item = c.StudyTools.buildScrambleItem('We should have told him earlier.', {}, () => 0.99);
  assert.ok(item && item.tokens.length === 6);
  assert.notEqual(item.shuffled.map(x => x.norm).join(' '), item.tokens.map(t => t.toLowerCase()).join(' '), 'karışık sıra orijinalle aynı olmamalı');

  c._text = 'Hello.\nI am fine today.\nWe should have told him earlier.';
  await vm.runInContext('handlePastedText(_text, "Dizme Sahne")', c);
  vm.runInContext('openVocabularyDrawer("scramble");', c);

  assert.equal(vm.runInContext('vocabTab', c), 'scramble');
  assert.ok(vm.runInContext('scrambleDeck.length >= 2', c));
  // Dilbilgisi kalıbı içeren cümle ilk sıraya önceliklendirilir
  assert.equal(vm.runInContext('scrambleDeck[0].sentence', c), 'We should have told him earlier.');
  assert.match(vm.runInContext('scrambleDeck[0].patternBadge', c), /Dilbilgisi:/);

  // Klavye '1' ile ilk kelimeyi yerleştir, Backspace ile geri al
  vm.runInContext(`document.listeners.keydown({ key: '1', target: { tagName: 'BODY' }, preventDefault() {} });`, c);
  assert.equal(vm.runInContext('scramblePlaced.length', c), 1);
  vm.runInContext(`document.listeners.keydown({ key: 'Backspace', target: { tagName: 'BODY' }, preventDefault() {} });`, c);
  assert.equal(vm.runInContext('scramblePlaced.length', c), 0);

  // Kelime listesi modunda doğru dizilim SRS tekrarını ilerletir
  vm.runInContext(`
    vocabulary = [{
      term: 'alibi',
      meaning: 'suçsuzluk kanıtı',
      sentence: 'We checked your alibi carefully.',
      start: 2,
      fileName: 'Test.srt',
      reps: 0,
      interval: 0,
      ease: 2.5,
      nextReview: 0
    }];
    scrambleSource = 'vocab';
    buildScrambleDeckView();
    const cur = scrambleDeck[0];
    for (const tok of cur.tokens) {
      const idx = cur.shuffled.findIndex(ch => ch.norm === tok.toLowerCase() && !scramblePlaced.some(p => p.id === ch.id));
      placeScrambleChip(idx);
    }
    document.listeners.keydown({ key: 'Enter', target: { tagName: 'BODY' }, preventDefault() {} });
  `, c);
  assert.equal(vm.runInContext('scrambleChecked', c), true);
  assert.ok(vm.runInContext('vocabulary[0].reps >= 1 && vocabulary[0].nextReview > 0', c), 'doğru dizilim SRS ilerletmeli');

  // 6 çekmece sekmesi ok tuşlarıyla sarar
  vm.runInContext(`$('vocab-tab-list').focus = () => { globalThis.wrappedToList = true; }; $('vocab-tab-scramble').listeners.keydown({ key: 'ArrowRight', preventDefault() {} });`, c);
  assert.equal(c.wrappedToList, true);
  assert.equal(vm.runInContext('vocabTab', c), 'list');
});

test('yükleme slotları (1 Zorunlu, 2 TR, 3 Video) birlikte eşleştiğinde ve temizlendiğinde canlı güncellenir; çalışma menüsünden TR seçici açılır', async () => {
  const c = withDom(app({}, {
    URL: { createObjectURL: () => 'blob:slot-vid', revokeObjectURL() {} }
  }));
  const enSrt = '1\n00:00:01,000 --> 00:00:03,000\nWe should have left earlier.\n';
  const trSrt = '1\n00:00:01,000 --> 00:00:03,000\nDaha erken çıkmalıydık.\n';
  c.slotEn = { name: 'show.en.srt', size: enSrt.length, arrayBuffer: async () => new TextEncoder().encode(enSrt).buffer };
  c.slotTr = { name: 'show.tr.srt', size: trSrt.length, arrayBuffer: async () => new TextEncoder().encode(trSrt).buffer };
  c.slotVid = { name: 'show.mp4', type: 'video/mp4', size: 100 };

  await vm.runInContext('handleSubtitleFiles([slotEn, slotTr, slotVid])', c);
  assert.match(vm.runInContext('$("english-name").textContent', c), /show\.en\.srt/);
  assert.match(vm.runInContext('$("turkish-name").textContent', c), /Eşleşti: show\.tr\.srt/);
  assert.match(vm.runInContext('$("landing-media-name").textContent', c), /Bağlı: show\.mp4/);

  // Açık TR slotundaki X düğmesi eşleşmiş TR altyazıyı kaldırır
  vm.runInContext('$("clear-turkish").listeners.click();', c);
  assert.equal(vm.runInContext('state.turkishRaw', c), null);
  assert.match(vm.runInContext('$("turkish-name").textContent', c), /otomatik çevrilir/);

  // Çalışma menüsündeki TR altyazı ekle düğmesi study-tr-file seçicisini tetikler
  let trPickerClicked = false;
  c.document.getElementById('study-tr-file').click = () => { trPickerClicked = true; };
  vm.runInContext('$("open-tr-picker").listeners.click();', c);
  assert.equal(trPickerClicked, true);
});

test('10 çevrimdışı uzun sahne paketi geçerli çift dilli replikler içerir, gruplama/eşlemede eksiksizdir ve tembel yüklenir', async () => {
  const packsDir = path.join(__dirname, '..', 'web');
  const c = withDom(app({}, {
    fetch: async url => {
      const rel = String(url || '').replace(/^\.\//, '');
      const full = path.join(packsDir, rel);
      const raw = fs.readFileSync(full, 'utf8');
      return { ok: true, status: 200, async json() { return JSON.parse(raw); } };
    }
  }));

  const packs = vm.runInContext('SCENE_PACKS', c);
  assert.equal(packs.length, 10, '10 uzun sahne paketi tanımlı olmalı');
  assert.equal(vm.runInContext('SAMPLE_SCENES.length', c), 4, 'kısa örnek sahneler korunmalı');

  for (const pack of packs) {
    const filePath = path.join(packsDir, pack.path.replace(/^\.\//, ''));
    assert.ok(fs.existsSync(filePath), `paket dosyası bulunmalı: ${pack.path}`);
    const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    assert.ok(data.enCues.length >= 20, `${pack.id} en az 20 EN replik içermeli`);
    assert.equal(data.trCues.length, data.enCues.length, `${pack.id} EN ve TR satır sayısı eşit olmalı`);
    assert.equal(c.StudyTools.validCues(data.enCues), true, `${pack.id} EN validCues geçmeli`);
    assert.equal(c.StudyTools.validCues(data.trCues), true, `${pack.id} TR validCues geçmeli`);
    const grouped = c.StudyTools.groupCues(data.enCues, true);
    assert.equal(grouped.length, data.enCues.length, `${pack.id} cümleleri gereksiz birleşmemeli`);
    const trAligned = c.StudyTools.matchTurkishCues(grouped, data.trCues, 0);
    assert.equal(trAligned.filter(Boolean).length, data.enCues.length, `${pack.id} tüm satırlarda TR eşleşmeli`);
  }

  const loaded = await vm.runInContext('loadScenePack("scifi-signal", true)', c);
  assert.equal(loaded, true);
  assert.equal(vm.runInContext('state.english.length', c), 24);
  assert.ok(vm.runInContext('state.turkishMatches.every(Boolean)', c));
  assert.match(vm.runInContext('fileName', c), /Ilk-Sinyal/i);
});

test('Neden Duyamadım (hızlı konuşma) yakalayıcısı, popover etiketi ve SpeechRecognition telaffuz kontrolü çalışır', async () => {
  let recInstance = null;
  class FakeSpeechRecognition {
    constructor() { recInstance = this; this.lang = ''; }
    start() { this.started = true; }
    abort() { this.aborted = true; }
  }

  const c = withDom(app({}, {
    SpeechRecognition: FakeSpeechRecognition
  }));

  const didYou = c.StudyTools.findConnectedSpeech('Did you tell him what happened?', [], []);
  assert.ok(didYou.some(m => /you/.test(m.title)), 'did you yakalanmalı');
  assert.ok(didYou.some(m => /zamir kaynaşması/i.test(m.title)), 'tell him H-düşmesi yakalanmalı');

  const gonnaVerb = c.StudyTools.findConnectedSpeech('We are going to leave before noon.', [], []);
  assert.ok(gonnaVerb.some(m => /gonna/.test(m.title)), 'going to + fiil yakalanmalı');

  const gonnaPlace = c.StudyTools.findConnectedSpeech('We are going to the bank now.', [], []);
  assert.equal(gonnaPlace.some(m => /gonna/.test(m.title)), false, 'going to + the bank (yer adı) gonna olarak işaretlenmemeli');

  const outOf = c.StudyTools.findConnectedSpeech('We are out of time and could have missed it.', [], []);
  assert.ok(outOf.some(m => /outta/.test(m.title)), 'out of yakalanmalı');
  assert.ok(outOf.some(m => /coulda/.test(m.title)), 'could have yakalanmalı');

  // Okuyucu + Popover + Bölüm Özeti + SpeechRecognition entegrasyonu
  c._csText = 'Did you tell him we are going to leave?\nWe are out of time.';
  await vm.runInContext('handlePastedText(_csText, "Hızlı Konuşma Sahnesi")', c);
  assert.ok(vm.runInContext('state.english[0].connected.length >= 1', c));
  assert.equal(vm.runInContext('hasPattern(state.english[0])', c), true);

  vm.runInContext('const cs = state.english[0].connected[0]; selectIdiom(0, cs.startOffset, cs);', c);
  assert.equal(vm.runInContext('$("popover-badge").textContent', c), 'Hızlı konuşma');
  assert.match(vm.runInContext('$("popover-expanded").textContent', c), /Ses birleşmesi:/);

  vm.runInContext('openInsightsDrawer();', c);
  assert.ok(vm.runInContext('episodeAnalysis.connectedSpeech.length >= 2', c), 'bölüm özetinde hızlı konuşma listelenmeli');

  // SpeechRecognition telaffuz kontrolü
  vm.runInContext('toggleShadowBar(true); toggleShadowSpeechCheck();', c);
  assert.equal(vm.runInContext('state.shadowRecognizing', c), true);
  assert.ok(recInstance && recInstance.started && recInstance.lang === 'en-US');
  recInstance.onresult({ results: [[{ transcript: 'Did you tell him we are going to leave' }]] });
  assert.match(vm.runInContext('$("shadow-status").textContent', c), /%100|eşleşme/);
  recInstance.onend();
  assert.equal(vm.runInContext('state.shadowRecognizing', c), false);
});

test('sunucusuz tek bağlantı sahne paylaşımı (#s=) sıkıştırma, 40+ kesit kırpma ve 64 KiB zip-bomb korumasıyla çalışır', async () => {
  const c = withDom(app());

  const enCues = [
    { start: 1, end: 3.5, text: 'Did you get the file?' },
    { start: 4, end: 6.5, text: 'Yes, I put it on your desk.' }
  ];
  const encoded = await c.StudyTools.encodeSharedScene({
    title: 'Kısa Sahne',
    enCues,
    trMatches: ['Dosyayı aldın mı?', 'Evet, masana bıraktım.'],
    syntheticTime: false,
    youtubeVideoId: 'dQw4w9WgXcQ',
    currentIndex: 0
  });
  assert.ok(encoded && encoded.token.length > 10 && encoded.clipped === false);
  assert.match(encoded.token, /^[A-Za-z0-9_-]+$/);

  const decoded = await c.StudyTools.decodeSharedScene(encoded.token);
  assert.equal(decoded.title, 'Kısa Sahne');
  assert.equal(decoded.enCues.length, 2);
  assert.equal(decoded.trCues[1].text, 'Evet, masana bıraktım.');
  assert.equal(decoded.youtubeVideoId, 'dQw4w9WgXcQ');
  assert.equal(decoded.syntheticTime, false);

  // 40+ cümleli uzun sahne aktif cümle etrafında 15 cümleye otomatik kırpılır
  const longCues = Array.from({ length: 60 }, (_, i) => ({
    start: i * 3,
    end: i * 3 + 2.5,
    text: `Line number ${i + 1} in the episode.`
  }));
  const longEnc = await c.StudyTools.encodeSharedScene({
    title: 'Uzun Bölüm',
    enCues: longCues,
    trMatches: longCues.map((_, i) => `Satır ${i + 1}`),
    currentIndex: 30
  });
  assert.equal(longEnc.clipped, true);
  assert.equal(longEnc.cueCount, 15);
  const longDec = await c.StudyTools.decodeSharedScene(longEnc.token);
  assert.equal(longDec.enCues.length, 15);
  assert.match(longDec.title, /\(Kesit\)/);

  // Geçersiz token ve >64 KiB sıkıştırılmış zip-bomb reddedilir
  assert.equal(await c.StudyTools.decodeSharedScene('!!!invalid!!!'), null);
  assert.equal(await c.StudyTools.decodeSharedScene('a'.repeat(17000)), null);
  const bombBytes = zlib.deflateRawSync(Buffer.alloc(90000, 65));
  const bombToken = bombBytes.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  assert.equal(await c.StudyTools.decodeSharedScene(bombToken), null, '64 KiB üstü açılan paylaşım verisi reddedilmeli');

  // Hash tüketici (#s=...) sahneyi doğrudan yükler ve URL hash'ini temizler
  let replacedUrl = '';
  const cHash = withDom(app({}, {
    location: { origin: 'https://altsatir.vercel.app', pathname: '/', search: '', hash: `#s=${encoded.token}` },
    history: { replaceState(_s, _t, u) { replacedUrl = u; } }
  }));
  await vm.runInContext('consumeSharedSceneHash()', cHash);
  assert.equal(vm.runInContext('state.english.length', cHash), 2);
  assert.equal(vm.runInContext('state.youtubeVideoId', cHash), 'dQw4w9WgXcQ');
  assert.equal(replacedUrl, '/');

  // Kısmi Türkçe çevirili kısa bitişik repliklerde komşu satıra TR sızmaz ve satırlar yeniden birleştirilmez
  const partialEnc = await c.StudyTools.encodeSharedScene({
    title: 'Kısmi TR',
    enCues: [
      { start: 1.0, end: 1.5, text: 'Wait here' },
      { start: 1.6, end: 2.1, text: 'and listen carefully' }
    ],
    trMatches: ['Burada bekle', ''],
    syntheticTime: false
  });
  const partialDec = await c.StudyTools.decodeSharedScene(partialEnc.token);
  assert.equal(partialDec.trCues, null, 'kısmi TR tüm sahneye trCues olarak atanmamalı');
  assert.deepEqual(JSON.parse(JSON.stringify(partialDec.translations)), [['Wait here', 'Burada bekle']]);

  // IndexedDB'deki eski oturumla açılış yarışı yaşansa bile #s= paylaşım bağlantısı kazanır
  const idbStore = new Map([[c.StudyTools.sessionKey, {
    id: 'old::1',
    fileName: 'EskiOturum.srt',
    updatedAt: Date.now() - 5000,
    current: 0,
    visited: [0],
    cues: [{ start: 0, end: 2, text: 'Old session line.' }],
    rawCues: [{ start: 0, end: 2, text: 'Old session line.' }],
    bookmarks: [],
    translations: []
  }]]);
  const cRace = withDom(app({}, {
    indexedDB: makeMockIndexedDb(idbStore),
    location: { origin: 'https://altsatir.vercel.app', pathname: '/', search: '', hash: `#s=${partialEnc.token}` },
    history: { replaceState() {} }
  }));
  await new Promise(r => setTimeout(r, 40));
  assert.equal(vm.runInContext('fileName', cRace), 'Kısmi TR');
  assert.equal(vm.runInContext('state.english.length', cRace), 2, 'paylaşılan satırlar tekrar birleştirilmemeli');
  assert.equal(vm.runInContext('state.turkishMatches', cRace), null);
  assert.equal(vm.runInContext('state.translations.get("Wait here")?.text', cRace), 'Burada bekle');
  assert.equal(vm.runInContext('state.translations.get("and listen carefully")', cRace), undefined, 'çevirisiz satıra komşu TR sızmamalı');
});

test('genişletilmiş çevrimdışı bağlam kuralları, ek-kök sözlük çözümü ve deyim kapsamı çalışır', () => {
  const c = app();
  assert.ok(vm.runInContext('Object.keys(CONTEXT_RULES).length >= 85', c), 'en az 85 bağlam kuralı olmalı');
  assert.ok(vm.runInContext('SUBTITLE_IDIOMS.length >= 335', c), 'en az 335 tekil deyim/öbek olmalı');
  assert.equal(
    vm.runInContext('new Set(SUBTITLE_IDIOMS.map(x => x[0].toLowerCase())).size', c),
    vm.runInContext('SUBTITLE_IDIOMS.length', c),
    'SUBTITLE_IDIOMS içinde mükerrer kalıp olmamalı'
  );

  // Yeni çok anlamlı bağlam kuralları
  assert.match(c.StudyTools.contextMeaning('sharp', "Be here at seven o'clock sharp.") || '', /tam|vaktinde/i);
  assert.match(c.StudyTools.contextMeaning('spare', 'We have a spare key in the car.') || '', /yedek/i);
  assert.match(c.StudyTools.contextMeaning('case', 'The detective closed the murder case.') || '', /dava|dosya/i);

  // Önek / sonek kök çıkarımı (doğrudan sözlükte yoksa güvenli ek çözümlemesi)
  const rewatch = c.StudyTools.dictionaryLookup('rewatch');
  assert.ok(rewatch && rewatch.lemma === 'watch' && /yeniden:/i.test(rewatch.meaning), 'rewatch öneki çözülmeli');
  const washable = c.StudyTools.dictionaryLookup('washable');
  assert.ok(washable && washable.lemma === 'wash' && /-ebilir/i.test(washable.meaning), 'washable soneki çözülmeli');
  const misread = c.StudyTools.dictionaryLookup('misread');
  assert.ok(misread && /yanlış:/i.test(misread.meaning), 'misread öneki çözülmeli');
  // Kısa/uydurma dizelerde yanlış eşleşme üretmez
  assert.equal(c.StudyTools.dictionaryLookup('unzz'), null);
});

test('eklenti Replik Sepeti, Alt+Shift+S komutu ve bağımlılıksız ZIP paketleyici çalışır', async () => {
  const core = require(path.join(__dirname, '..', 'extension', 'capture-core.js'));
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'extension', 'manifest.json'), 'utf8'));

  assert.equal(manifest.commands?._execute_action?.suggested_key?.default, 'Alt+Shift+S');

  let basket = [];
  basket = core.appendToClipBasket(basket, {
    title: 'Dedektif Bölümü',
    currentTime: 5.2,
    enCues: [
      { start: 1, end: 3.5, text: 'Wait outside.' },
      { start: 4.5, end: 7, text: 'Did you check the lock?' }
    ],
    trCues: [
      { start: 1, end: 3.5, text: 'Dışarıda bekle.' },
      { start: 4.5, end: 7, text: 'Kilidi kontrol ettin mi?' }
    ]
  });
  assert.equal(basket.length, 1);
  assert.equal(basket[0].text, 'Did you check the lock?');
  assert.equal(basket[0].trText, 'Kilidi kontrol ettin mi?');

  // Aynı replik tekrar eklenmez (dedup)
  basket = core.appendToClipBasket(basket, {
    title: 'Dedektif Bölümü',
    currentTime: 5.5,
    enCues: [{ start: 4.5, end: 7, text: 'Did you check the lock?' }]
  });
  assert.equal(basket.length, 1);

  basket = core.appendToClipBasket(basket, {
    title: 'İkinci Sahne',
    activeText: 'We need a backup plan.'
  });
  assert.equal(basket.length, 2);

  const payload = core.basketToImportPayload(basket);
  assert.ok(payload);
  assert.equal(payload.syntheticTime, true);
  assert.equal(payload.enCues.length, 2);
  assert.equal(payload.trCues.length, 1);
  assert.match(payload.title, /Replik Sepeti \(2 cümle\)/);

  // Noktalama işaretsiz küçük harfli iki ayrı video klibi birleştirilmez ve TR komşuya sızmaz
  const cStudy = app();
  const unpunctuatedPayload = core.basketToImportPayload([
    { title: 'Video A', text: "i didn't expect", trText: 'beklemiyordum' },
    { title: 'Video B', text: 'what are we gonna do', trText: '' }
  ]);
  const groupedBasket = cStudy.StudyTools.groupCues(unpunctuatedPayload.enCues, true);
  assert.equal(groupedBasket.length, 2, 'ayrı videolardan eklenen replikler birleştirilmemeli');
  const basketTr = cStudy.StudyTools.matchTurkishCues(groupedBasket, unpunctuatedPayload.trCues, 0);
  assert.deepEqual(Array.from(basketTr), ['beklemiyordum', null], 'TR çevirisi komşu klibe sızmamalı');

  // Bölüm özeti yazdırma kâğıdı dilbilgisi ve hızlı konuşma bölümlerini de içerir
  const cPrint = withDom(app({}, { window: { addEventListener() {}, print() {} } }));
  const origCreate = cPrint.document.createElement;
  cPrint.document.createElement = tag => {
    const node = origCreate(tag);
    node.tagName = String(tag || '').toUpperCase();
    node.children = [];
    node.append = (...kids) => { node.children.push(...kids); };
    return node;
  };
  const printedTitles = [];
  const collectText = node => {
    if (!node) return;
    if (node.tagName === 'H2' && node.textContent) printedTitles.push(node.textContent);
    for (const ch of node.children || []) collectText(ch);
  };
  cPrint.document.getElementById('print-sheet').replaceChildren = (...nodes) => {
    printedTitles.length = 0;
    nodes.forEach(collectText);
  };
  cPrint._pText = 'We should have told him earlier.\nDid you tell him we are going to leave?';
  await vm.runInContext('handlePastedText(_pText, "Yazdır Sahne")', cPrint);
  vm.runInContext('printEpisodeSummary();', cPrint);
  assert.ok(printedTitles.includes('Dilbilgisi yapıları'), 'yazdırma özetinde dilbilgisi bölümü olmalı');
  assert.ok(printedTitles.includes('Hızlı konuşma ve ses birleşmeleri'), 'yazdırma özetinde hızlı konuşma bölümü olmalı');

  // Paketleyici ZIP çıktısı geçerli PK\x03\x04 yapısında olmalı ve manifest.json içermeli
  const { execFileSync } = require('node:child_process');
  const scriptPath = path.join(__dirname, '..', 'scripts', 'pack-extension.mjs');
  execFileSync(process.execPath, [scriptPath], { cwd: path.join(__dirname, '..') });
  const zipPath = path.join(__dirname, '..', 'dist', `altsatir-extension-v${manifest.version}.zip`);
  assert.ok(fs.existsSync(zipPath), 'ZIP paketi üretilmeli');
  const zipBuf = fs.readFileSync(zipPath);
  assert.equal(zipBuf.readUInt32LE(0), 0x04034b50, 'geçerli ZIP başlığı (PK\\x03\\x04)');
  assert.ok(zipBuf.includes(Buffer.from('manifest.json')), 'ZIP içinde manifest.json olmalı');
  assert.ok(zipBuf.includes(Buffer.from('capture-core.js')), 'ZIP içinde capture-core.js olmalı');
});

test('günlük tekrar istatistikleri, seri (streak) ve tek tıkla karma tekrar turu çalışır', () => {
  const c = withDom(app());
  const day1 = new Date(2026, 11, 15, 10, 0, 0).getTime();
  const day2 = new Date(2026, 11, 16, 10, 0, 0).getTime();
  const day5 = new Date(2026, 11, 19, 10, 0, 0).getTime();

  let stats = c.StudyTools.recordDailyReview(c.localStorage, 2, day1);
  assert.equal(stats.reviewedToday, 2);
  assert.equal(stats.streak, 1);

  // Ertesi gün seri 2'ye çıkar ve günlük sayaç sıfırlanır
  stats = c.StudyTools.recordDailyReview(c.localStorage, 1, day2);
  assert.equal(stats.reviewedToday, 1);
  assert.equal(stats.streak, 2);

  // 3 gün ara verilince seri sıfırlanır
  const afterGap = c.StudyTools.readDailyStats(c.localStorage, day5);
  assert.equal(afterGap.streak, 0);
  assert.equal(afterGap.reviewedToday, 0);

  // Karma günlük tur: tekrar zamanı gelenleri öne alır ve quiz/cloze/card adımları üretir
  const now = Date.now();
  vm.runInContext(`
    vocabulary = [
      { term: 'alibi', meaning: 'suçsuzluk kanıtı', sentence: 'We checked your alibi twice.', start: 1, fileName: 'A.srt', reps: 0, interval: 0, ease: 2.5, nextReview: ${now - 1000} },
      { term: 'evidence', meaning: 'kanıt', sentence: 'The evidence disappeared overnight.', start: 4, fileName: 'A.srt', reps: 0, interval: 0, ease: 2.5, nextReview: ${now - 1000} },
      { term: 'verdict', meaning: 'hüküm', sentence: 'The jury reached a verdict.', start: 8, fileName: 'A.srt', reps: 2, interval: 3, ease: 2.5, nextReview: ${now + 86400000} }
    ];
    updateVocabBadges();
    startDailyWorkout();
  `, c);

  assert.equal(vm.runInContext('vocabTab', c), 'daily');
  assert.equal(vm.runInContext('dailyDeck.length', c), 3);
  assert.equal(vm.runInContext('dailyDeck[0].mode', c), 'quiz');
  assert.equal(vm.runInContext('dailyDeck[1].mode', c), 'cloze');
  assert.equal(vm.runInContext('dailyDeck[2].mode', c), 'card');
  assert.match(vm.runInContext('$("daily-review-title").textContent', c), /2 kelime tekrar bekliyor/);

  // İlk adım (quiz) doğru yanıtlanınca SRS ve günlük tekrar sayacı güncellenir
  vm.runInContext('answerDailyQuiz(dailyDeck[0].quizItem.correctIndex);', c);
  assert.equal(vm.runInContext('dailyCorrect', c), 1);
  assert.ok(vm.runInContext('vocabulary[0].reps >= 1', c));
  assert.ok(c.StudyTools.readDailyStats(c.localStorage).reviewedToday >= 1);

  // Ayarlanabilir günlük hedef, 7 günlük özet, Zorlandıklarım filtresi + özel tur ve tam yedek aktarımı
  const updatedGoal = c.StudyTools.setDailyGoal(c.localStorage, 15, day2);
  assert.equal(updatedGoal.goal, 15);
  assert.ok(Array.isArray(updatedGoal.history) && updatedGoal.history.length >= 1);

  vm.runInContext(`
    vocabulary = [
      { term: 'alibi', meaning: 'suçsuzluk kanıtı', sentence: 'Check your alibi.', start: 1, fileName: 'A.srt', reps: 0, interval: 0, ease: 2.1, nextReview: ${now - 1000} },
      { term: 'evidence', meaning: 'kanıt', sentence: 'The evidence is clear.', start: 4, fileName: 'A.srt', reps: 1, interval: 1, ease: 2.5, nextReview: ${now + 86400000} },
      { term: 'verdict', meaning: 'hüküm', sentence: 'Final verdict arrived.', start: 8, fileName: 'A.srt', reps: 4, interval: 12, ease: 2.6, nextReview: ${now + 86400000} }
    ];
    updateVocabBadges();
  `, c);
  const progress = c.StudyTools.summarizeLearningProgress(
    vm.runInContext('vocabulary', c),
    c.StudyTools.readDailyStats(c.localStorage),
    now
  );
  assert.equal(progress.total, 3);
  assert.equal(progress.learned, 1);
  assert.equal(progress.learning, 1);
  assert.equal(progress.newCount, 1);
  assert.equal(progress.weakCount, 1);
  assert.equal(progress.last7Days.length, 7);

  // Zorlandıklarım turu yalnızca zorlanılan kelimeleri çalıştırır
  vm.runInContext('startDailyWorkout("weak");', c);
  assert.equal(vm.runInContext('dailyWorkoutMode', c), 'weak');
  assert.equal(vm.runInContext('dailyDeck.length', c), 1);
  assert.equal(vm.runInContext('dailyDeck[0].entry.term', c), 'alibi');

  // Tam yedek günlük istatistik ve hedefi korur
  const bundle = c.StudyTools.buildFullBackup({
    vocabulary: vm.runInContext('vocabulary', c),
    dailyStats: c.StudyTools.readDailyStats(c.localStorage)
  });
  const parsedBackup = c.StudyTools.parseBackupPayload(JSON.parse(JSON.stringify(bundle)));
  assert.equal(parsedBackup.dailyStats?.goal, 15);
});

test('adım adım ilk kullanım koçu, video otomatik duraklat/sürdür ve İzle & Çalış ön ayarı çalışır', async () => {
  const c = withDom(app({}, {
    URL: { createObjectURL: () => 'blob:usability-vid', revokeObjectURL() {} }
  }));

  let playCalls = 0;
  let pauseCalls = 0;
  const media = c.document.getElementById('study-media');
  media.paused = false;
  media.play = () => { media.paused = false; playCalls++; return Promise.resolve(); };
  media.pause = () => { media.paused = true; pauseCalls++; };

  c._uText = 'We checked your alibi carefully.\nKeep moving forward now.';
  await vm.runInContext('handlePastedText(_uText, "Usability Sahne")', c);
  vm.runInContext(`
    state.syntheticTime = false;
    state.mediaUrl = 'blob:usability-vid';
    state.mediaName = 'demo.mp4';
    state.mediaIsAudio = false;
    startStudy();
  `, c);

  // Kelimeye dokununca oynayan video otomatik duraklar ve "tap" koç adımı tamamlanır
  vm.runInContext('selectWord(0, 16, "alibi");', c);
  assert.equal(pauseCalls, 1, 'kelimeye dokununca video otomatik duraklatılmalı');
  assert.equal(vm.runInContext('state.pausedForWord', c), true);
  assert.equal(vm.runInContext('readOnboardingState().tap', c), true);

  // "+ Kaydet" ile "save" adımı tamamlanır
  vm.runInContext('addVocabulary(state.selectedWord, "suçsuzluk kanıtı", "");', c);
  assert.equal(vm.runInContext('readOnboardingState().save', c), true);

  // "▶ Sürdür" ile popover kapanır ve video kaldığı yerden devam eder
  vm.runInContext('$("popover-resume-media").listeners.click();', c);
  assert.equal(playCalls, 1, 'Sürdür düğmesi videoyu devam ettirmeli');
  assert.equal(vm.runInContext('state.selectedWord', c), null);
  assert.equal(vm.runInContext('state.pausedForWord', c), false);

  // Sonraki cümleye geçince "next" adımı tamamlanır; gizle/yeniden aç çalışır
  vm.runInContext('moveLine(1);', c);
  assert.equal(vm.runInContext('readOnboardingState().next', c), true);
  vm.runInContext('$("dismiss-coach").listeners.click();', c);
  assert.equal(vm.runInContext('readOnboardingState().dismissedCoach', c), true);
  vm.runInContext('$("reopen-onboarding").listeners.click();', c);
  assert.equal(vm.runInContext('readOnboardingState().dismissedCoach', c), false);

  // "🎯 İzle & Çalış" tek tıkla büyütme + sonda otomatik duraklatmayı açar/kapatır
  vm.runInContext('$("media-study-preset").listeners.click();', c);
  assert.equal(vm.runInContext('state.mediaExpanded', c), true);
  assert.equal(vm.runInContext('state.mediaAutoPause', c), true);
  vm.runInContext('$("media-study-preset").listeners.click();', c);
  assert.equal(vm.runInContext('state.mediaAutoPause', c), false);
});

test('bölüm ön-hazırlık testi deyim ve B2-C1 kelimeleri karma hazırlar ve bilemediklerini otomatik kaydeder', () => {
  const c = app();
  vm.runInContext(`
    const cues = [
      { start: 0, end: 3, text: 'We should call it a day before the storm.' },
      { start: 4, end: 7, text: 'Your alibi sounds completely unreliable to me.' },
      { start: 8, end: 11, text: 'Please figure out what happened last night.' }
    ];
    state.rawCues = cues;
    fileName = 'prep-demo.srt';
    rebuildEnglishCues(false);
    globalThis.prepDeckOut = StudyTools.buildEpisodePrepDeck(episodeAnalysis, state.english, new Set(['alibi']), 6, () => 0.25);
  `, c);
  const deck = vm.runInContext('globalThis.prepDeckOut', c);
  assert.ok(deck.length >= 1, 'ön-hazırlık destesi en az bir soru üretmeli');
  assert.ok(deck.every(q => q.entry.term.toLowerCase() !== 'alibi'), 'bilinen kelime ön-hazırlığa dahil edilmemeli');
  assert.ok(deck.every(q => Array.isArray(q.options) && q.options.length === 4), 'her soruda 4 şık bulunmalı');

  // startEpisodePrep + yanlış cevap otomatik vocabulary kaydı yapar
  vm.runInContext(`
    startEpisodePrep();
    globalThis.prepMode = dailyWorkoutMode;
    globalThis.firstTerm = prepDeck[0].entry.term;
    const wrongIdx = (prepDeck[0].correctIndex + 1) % prepDeck[0].options.length;
    answerPrepQuiz(wrongIdx);
    globalThis.vocabAfterWrong = vocabulary.map(v => v.term);
    globalThis.savedCountAfterWrong = prepSavedCount;
  `, c);
  assert.equal(vm.runInContext('globalThis.prepMode', c), 'prep');
  assert.equal(vm.runInContext('globalThis.savedCountAfterWrong', c), 1);
  const savedTerms = Array.from(vm.runInContext('globalThis.vocabAfterWrong', c));
  assert.ok(savedTerms.includes(vm.runInContext('globalThis.firstTerm', c)), 'yanlış yanıtlanan ifade kelime listesine otomatik eklenmeli');
});

test('Önce dinle modu İngilizce ve Türkçeyi adım adım açar ve T tuşuyla sıfırlar', () => {
  const c = app();
  vm.runInContext(`
    state.rawCues = [{ start: 0, end: 3, text: 'Wait a second, listen closely.' }];
    state.english = state.rawCues;
    state.turkishMatches = ['Bir saniye, dikkatle dinle.'];
    state.current = 0;
    state.expandedIndex = 0;
    state.blindListen = true;
    state.recallMode = false;
    state.revealedEnIndices.clear();
    state.revealedIndices.clear();
    $('study').classList.contains = () => false;
    globalThis.keyEvt = { key: 't', code: 'KeyT', altKey: false, ctrlKey: false, metaKey: false, preventDefault() {} };
    globalThis.mockRevealBtn = { textContent: '', classList: { toggle() {} } };
    globalThis.mockRowClasses = new Map();
    globalThis.mockWrapClasses = new Map();
    $('transcript').querySelector = () => ({
      classList: { toggle(cls, val) { mockRowClasses.set(cls, Boolean(val)); } },
      querySelector(sel) {
        if (sel === '.inline-translation-wrap') return { classList: { toggle(cls, val) { mockWrapClasses.set(cls, Boolean(val)); } } };
        if (sel === '.inline-translation') return { textContent: '', replaceChildren() {}, append() {} };
        if (sel === '.reveal-translation') return mockRevealBtn;
        if (sel === '.inline-fallback') return { classList: { add() {}, remove() {} }, href: '' };
        if (sel === '.row-patterns') return { classList: { toggle() {} }, childNodes: [] };
        return null;
      }
    });
    updateInlineTranslation(0);
    globalThis.step0 = { enBlind: mockRowClasses.get('is-blind-en'), trMasked: mockWrapClasses.get('is-masked'), label: mockRevealBtn.textContent };
    document.listeners.keydown(keyEvt);
    globalThis.step1 = { enBlind: mockRowClasses.get('is-blind-en'), trMasked: mockWrapClasses.get('is-masked'), label: mockRevealBtn.textContent };
    document.listeners.keydown(keyEvt);
    globalThis.step2 = { enBlind: mockRowClasses.get('is-blind-en'), trMasked: mockWrapClasses.get('is-masked') };
    document.listeners.keydown(keyEvt);
    globalThis.step3 = { enBlind: mockRowClasses.get('is-blind-en'), trMasked: mockWrapClasses.get('is-masked') };
  `, c);
  assert.deepEqual(JSON.parse(JSON.stringify(c.step0)), { enBlind: true, trMasked: true, label: 'İngilizceyi göster (T)' });
  assert.deepEqual(JSON.parse(JSON.stringify(c.step1)), { enBlind: false, trMasked: true, label: 'Çeviriyi gör (T)' });
  assert.deepEqual(JSON.parse(JSON.stringify(c.step2)), { enBlind: false, trMasked: false });
  assert.deepEqual(JSON.parse(JSON.stringify(c.step3)), { enBlind: true, trMasked: true });
});

test('eklenti Alt+Shift+C hızlı Replik Sepeti komutu, service worker ve YouTube hızlı düğmesi güvenlidir', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'extension', 'manifest.json'), 'utf8'));
  assert.equal(manifest.background?.service_worker, 'background.js');
  assert.equal(manifest.commands?.['quick-add-basket']?.suggested_key?.default, 'Alt+Shift+C');
  assert.equal(manifest.content_scripts[0].js[0], 'altsatir-bridge.js');
  assert.equal(manifest.content_scripts[1].js[1], 'quick-button.js');
  assert.deepEqual(manifest.content_scripts[1].matches, ['https://www.youtube.com/*', 'https://m.youtube.com/*']);

  const bgSrc = fs.readFileSync(path.join(__dirname, '..', 'extension', 'background.js'), 'utf8');
  const qbSrc = fs.readFileSync(path.join(__dirname, '..', 'extension', 'quick-button.js'), 'utf8');
  assert.doesNotMatch(bgSrc, /innerHTML|outerHTML|insertAdjacentHTML|\beval\(/);
  assert.doesNotMatch(qbSrc, /innerHTML|outerHTML|insertAdjacentHTML|\beval\(/);
  assert.match(qbSrc, /altsatirClipBasket/);
  assert.match(bgSrc, /quick-add-basket/);
});

test('SRS Zor (hard) puanlaması ve SRT/VTT altyazı dışa aktarımı çalışır', () => {
  const c = app();
  const now = 1000000;
  const base = { term: 'resilient', meaning: 'dirençli', sentence: 'She is resilient.', start: 5, fileName: 'ep.srt' };
  const afterHard = c.StudyTools.reviewVocabularyItem(base, 'hard', now);
  assert.equal(afterHard.reps, 1);
  assert.equal(afterHard.interval, 1);
  assert.equal(afterHard.ease, 2.35);
  assert.equal(afterHard.nextReview, now + 12 * 3600 * 1000);

  const afterSecondHard = c.StudyTools.reviewVocabularyItem({ ...afterHard, interval: 5 }, 'hard', now);
  assert.equal(afterSecondHard.interval, 6);
  assert.equal(afterSecondHard.nextReview, now + 6 * 86400000);

  const cues = [
    { start: 1.25, end: 3.5, text: 'Hello world.' },
    { start: 3661.005, end: 3663.2, text: 'See you later.' }
  ];
  const srt = c.StudyTools.exportSubtitleSrt(cues, ['Merhaba dünya.', '']);
  assert.match(srt, /^1\n00:00:01,250 --> 00:00:03,500\nHello world\.\nMerhaba dünya\.\n\n2\n01:01:01,005 --> 01:01:03,200\nSee you later\.\n$/);
  const vtt = c.StudyTools.exportSubtitleVtt(cues, ['Merhaba dünya.', '']);
  assert.match(vtt, /^WEBVTT\n\n00:00:01\.250 --> 00:00:03\.500\nHello world\.\nMerhaba dünya\.\n\n01:01:01\.005 --> 01:01:03\.200\nSee you later\.\n$/);
});

test('SW v27 güncelleme bildirimi, çevrimdışı şerit, geri al ve manuel kelime ekleme bağlantıları hazırdır', () => {
  const swSrc = fs.readFileSync(path.join(__dirname, '..', 'web', 'sw.js'), 'utf8');
  assert.match(swSrc, /const CACHE_NAME = 'altsatir-shell-v27'/);
  assert.match(swSrc, /SKIP_WAITING/);
  const html = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');
  for (const id of ['sw-update-banner', 'offline-notice', 'undo-banner', 'clear-all-data', 'export-srt-btn', 'export-vtt-btn', 'vocab-add-form']) {
    assert.ok(html.includes(`id="${id}"`), `${id} bulunmalı`);
  }
  assert.equal(html.includes('id="toggle-line-list"'), false);
  assert.equal(html.includes('id="prev-button"'), false);
  assert.equal(html.includes('id="recall-toggle"'), false);
  assert.equal(html.includes('id="autospeak-toggle"'), false);
  assert.match(html, /releases\/latest/);
  const css = fs.readFileSync(path.join(__dirname, '..', 'web', 'styles.css'), 'utf8');
  assert.equal(css.includes('.learning-route'), false);
  assert.equal(css.includes('.study-nav-center'), false);
});

test('Kendini dene ile Önce dinle çakışmaz, aynı kelimeye ikinci dokunuş kartı kapatır ve video üstü kelimede sürdür çalışır', () => {
  const c = withDom(app());
  vm.runInContext(`
    state.rawCues = [{ start: 0, end: 4, text: 'Hold on tight.' }];
    rebuildEnglishCues(false);
    state.studying = true;
    state.mediaUrl = 'blob:demo';
    const media = $('study-media');
    media.paused = false;
    media.pause = () => { media.paused = true; };
    media.play = () => { media.paused = false; return Promise.resolve(); };

    // 1) Recall and Blind Listen are mutually exclusive
    toggleRecallMode();
    globalThis.mode1 = { recall: state.recallMode, blind: state.blindListen };
    toggleBlindListenMode();
    globalThis.mode2 = { recall: state.recallMode, blind: state.blindListen };
    toggleRecallMode();
    globalThis.mode3 = { recall: state.recallMode, blind: state.blindListen };

    // 2) Clicking a word in enlarged video overlay pauses AND sets pausedForWord = true
    const appended = [];
    const cap = { append(...args) { appended.push(...args); } };
    appendSelectableWords(cap, state.english[0].text, 0, true);
    const wordBtns = appended.filter(n => n && typeof n === 'object' && n.className && n.className.includes('subtitle-word'));
    wordBtns[0].listeners.click({ stopPropagation() {}, shiftKey: false });
    globalThis.afterOverlayClick = { paused: media.paused, pausedForWord: state.pausedForWord, selected: Boolean(state.selectedWord) };

    // 3) Second click on the same word toggles popover closed
    wordBtns[0].listeners.click({ stopPropagation() {}, shiftKey: false });
    globalThis.afterSecondClick = { selected: Boolean(state.selectedWord) };
  `, c);
  assert.deepEqual(JSON.parse(JSON.stringify(c.mode1)), { recall: true, blind: false });
  assert.deepEqual(JSON.parse(JSON.stringify(c.mode2)), { recall: false, blind: true });
  assert.deepEqual(JSON.parse(JSON.stringify(c.mode3)), { recall: true, blind: false });
  assert.deepEqual(JSON.parse(JSON.stringify(c.afterOverlayClick)), { paused: true, pausedForWord: true, selected: true });
  assert.deepEqual(JSON.parse(JSON.stringify(c.afterSecondClick)), { selected: false });

  vm.runInContext(`
    state.rawCues = [
      { start: 0, end: 2, text: 'First line.' },
      { start: 2, end: 4, text: 'Second line.' },
      { start: 4, end: 6, text: 'Third line.' }
    ];
    rebuildEnglishCues(false);
    state.current = 0;
    const r1 = insertVocabularyEntry({ term: 'tight', meaning: 'sıkı', sentence: 'First line.' });
    const r2 = insertVocabularyEntry({ term: 'TIGHT', meaning: 'sıkı', sentence: 'First line.' });
    markOnboardingStep('tap');
    moveLine(1);
    globalThis.coachAfterStep3 = readOnboardingState().dismissedCoach;
    moveLine(1);
    globalThis.coachAfterNextMove = readOnboardingState().dismissedCoach;
    globalThis.insertResults = [r1.status, r2.status];
  `, c);
  assert.deepEqual(JSON.parse(JSON.stringify(c.insertResults)), ['added', 'duplicate']);
  assert.equal(c.coachAfterStep3, false, '3. adım tamamlandığı anda tebrik görünür kalmalı');
  assert.equal(c.coachAfterNextMove, true, 'bir sonraki ilerleyişte koç otomatik gizlenmeli');
});

function trackClasses(c, id, initial = []) {
  const classes = new Set(initial);
  c.document.getElementById(id).classList = {
    add(name) { classes.add(name); },
    remove(name) { classes.delete(name); },
    toggle(name, force) {
      const on = force === undefined ? !classes.has(name) : Boolean(force);
      if (on) classes.add(name); else classes.delete(name);
      return on;
    },
    contains(name) { return classes.has(name); }
  };
  return classes;
}

test('tüm verileri sil: açık sahne, raf ve çeviriler sayfadan ayrılırken geri yazılmaz', async () => {
  const windowListeners = {};
  const idb = new Map();
  const c = withDom(app({}, {
    window: { addEventListener(type, fn) { windowListeners[type] = fn; } },
    indexedDB: makeMockIndexedDb(idb)
  }));
  vm.runInContext(`
    loadSampleSubtitle(true);
    cacheTranslation('Hello there.', { text: 'Selam.', source: 'online' });
    saveSession();
  `, c);
  const keys = ['altsatir-session-v1', 'altsatir-shelf-v1', 'altsatir-translations-v1'];
  const stored = () => keys.filter(key => c.localStorage.getItem(key) !== null || idb.has(key));
  assert.deepEqual(stored(), keys, 'silmeden önce üç kayıt da bulunmalı');

  const clearButton = c.document.getElementById('clear-all-data');
  clearButton.listeners.click();
  assert.deepEqual(stored(), keys, 'ilk tıklama yalnızca onay istemeli');
  clearButton.listeners.click();
  await new Promise(resolve => setTimeout(resolve, 20));
  windowListeners.pagehide();
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.deepEqual(stored(), []);
  assert.equal(c.document.getElementById('upload-message').textContent, 'Yeni bir altyazı yükleyebilirsin.');
});

test('yeni Service Worker sürümü kurulunca bekler; yalnız SKIP_WAITING mesajıyla devreye girer', async () => {
  const listeners = {};
  const calls = [];
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'sw.js'), 'utf8'), vm.createContext({
    URL,
    Response,
    self: {
      location: { origin: 'https://altsatir.vercel.app' },
      skipWaiting() { calls.push('devreye gir'); return Promise.resolve(); },
      addEventListener(type, fn) { listeners[type] = fn; }
    },
    caches: { async open() { return { async addAll() { calls.push('önbelleği doldur'); } }; }, async keys() { return []; } }
  }));

  let installed = null;
  listeners.install({ waitUntil(promise) { installed = promise; } });
  await installed;
  assert.deepEqual(calls, ['önbelleği doldur'], 'kurulum kendiliğinden devreye girerse "Yenile" düğmesine bekleyen sürüm kalmaz');

  listeners.message({ data: { type: 'SKIP_WAITING' } });
  assert.deepEqual(calls, ['önbelleği doldur', 'devreye gir']);
});

test('v22 ve öncesinin karışık önbelleği yalnız yeni sürüm tam kurulunca silinir', async () => {
  const install = async complete => {
    const listeners = {};
    const deleted = [];
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'sw.js'), 'utf8'), vm.createContext({
      URL,
      Response,
      self: { location: { origin: 'https://altsatir.vercel.app' }, addEventListener(type, fn) { listeners[type] = fn; } },
      caches: {
        async open() { return { async addAll() { if (!complete) throw new TypeError('bağlantı koptu'); } }; },
        async keys() { return ['altsatir-shell-v9', 'altsatir-shell-v21', 'altsatir-shell-v22', 'altsatir-shell-v26', 'altsatir-shell-v27', 'other-cache']; },
        async delete(key) { deleted.push(key); return true; }
      }
    }));
    let installed = null;
    listeners.install({ waitUntil(promise) { installed = promise; } });
    await installed.catch(() => {});
    return deleted;
  };

  assert.deepEqual(await install(true), ['altsatir-shell-v9', 'altsatir-shell-v21', 'altsatir-shell-v22']);
  assert.deepEqual(await install(false), [], 'kurulum yarım kalırsa eski sürüm çevrimdışı açılmaya devam etmeli');
});

test('her sürüm yalnız kendi önbelleğinden açılır; dosyalar arka planda tek tek yenilenmez', async () => {
  const listeners = {};
  const lookups = [];
  const network = [];
  const cached = new Response('kurulu sürüm');
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'sw.js'), 'utf8'), vm.createContext({
    URL,
    Response,
    self: { location: { origin: 'https://altsatir.vercel.app' }, addEventListener(type, fn) { listeners[type] = fn; } },
    caches: {
      async match(request, options) { lookups.push({ cacheName: options?.cacheName, ignoreSearch: Boolean(options?.ignoreSearch) }); return cached; },
      async open() { return { async put() {} }; }
    },
    fetch: async request => { network.push(request.url); return new Response('yeni sürüm'); }
  }));
  const open = (url, mode) => new Promise(resolve => {
    listeners.fetch({ request: { method: 'GET', mode, url }, respondWith: resolve });
  });

  assert.equal(await open('https://altsatir.vercel.app/app.js', 'no-cors'), cached);
  assert.equal(await open('https://altsatir.vercel.app/?ext=import', 'navigate'), cached);
  assert.deepEqual(network, [], 'kurulu dosya ağdan yenilenirse sonraki açılışta sürümler karışır');
  assert.deepEqual(lookups, [
    { cacheName: 'altsatir-shell-v27', ignoreSearch: false },
    { cacheName: 'altsatir-shell-v27', ignoreSearch: true }
  ], 'eklentiden ve paylaşımdan gelen adresler de kurulu sayfayı açmalı');
});

test('"Yenile" bekleyen sürümü devreye alır; sürüm başka sekmede devreye girdiyse sayfayı hemen yeniler', async () => {
  const pressReload = async workerState => {
    const windowListeners = {};
    const swListeners = {};
    const result = { posted: [], reloads: 0, swListeners };
    const worker = { state: workerState, postMessage(message) { result.posted.push(message.type); } };
    const c = withDom(app({}, {
      window: { addEventListener(type, fn) { windowListeners[type] = fn; } },
      location: {
        protocol: 'https:', hostname: 'altsatir.vercel.app', origin: 'https://altsatir.vercel.app',
        pathname: '/', search: '', hash: '', reload() { result.reloads++; }
      },
      navigator: {
        onLine: true,
        serviceWorker: {
          controller: {},
          addEventListener(type, fn) { swListeners[type] = fn; },
          register: async () => ({ waiting: worker, addEventListener() {} })
        }
      }
    }));
    windowListeners.load();
    await new Promise(resolve => setTimeout(resolve, 0));
    c.document.getElementById('sw-reload-button').listeners.click();
    return result;
  };

  const waiting = await pressReload('installed');
  assert.deepEqual(waiting.posted, ['SKIP_WAITING']);
  assert.equal(waiting.reloads, 0, 'yeni sürüm devreye girmeden sayfa yenilenmemeli');
  waiting.swListeners.controllerchange();
  assert.equal(waiting.reloads, 1);

  const alreadyActive = await pressReload('activated');
  assert.equal(alreadyActive.reloads, 1);
});

test('tam yedek yüklemek cihazdaki günlük ilerlemeyi silmez; iki cihazın serisi birleşir', async () => {
  const key = 'altsatir-daily-stats-v1';
  const dayKey = offset => {
    const d = new Date(Date.now() + offset * 86400000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const today = dayKey(0);
  const yesterday = dayKey(-1);
  const importStats = async (local, incoming, times = 1) => {
    const c = withDom(app(local ? { [key]: JSON.stringify(local) } : {}));
    const raw = JSON.stringify({ app: 'altsatir', type: 'altsatir-full-backup', vocabulary: [], dailyStats: incoming });
    for (let i = 0; i < times; i++) {
      await c.document.getElementById('import-json-input').listeners.change({
        target: { value: 'yedek.json', files: [{ size: raw.length, text: async () => raw }] }
      });
    }
    const { reviewedToday, goal, streak, lastActiveDate, history } = JSON.parse(c.localStorage.getItem(key));
    return { reviewedToday, goal, streak, lastActiveDate, history };
  };
  const blank = { date: today, reviewedToday: 0, goal: 10, streak: 0, lastActiveDate: '', history: [] };
  const busy = { date: today, reviewedToday: 7, goal: 20, streak: 4, lastActiveDate: today, history: [dayKey(-3), dayKey(-2), yesterday, today] };
  const busyResult = { reviewedToday: 7, goal: 20, streak: 4, lastActiveDate: today, history: busy.history };

  assert.deepEqual(await importStats(busy, blank), busyResult, 'boş yedek bugünkü ilerlemeyi ezmemeli');
  assert.deepEqual(await importStats(null, busy), busyResult, 'yeni cihaz yedekteki ilerlemeyi almalı');
  assert.deepEqual(await importStats(busy, busy, 2), busyResult, 'aynı yedek iki kez yüklenince sayılar katlanmamalı');

  // Yeni telefonda bugün 2 tekrar yapıldı; yedekte dün biten 10 günlük seri var.
  const newPhone = { date: today, reviewedToday: 2, goal: 10, streak: 1, lastActiveDate: today, history: [today] };
  const oldPhone = { date: yesterday, reviewedToday: 9, goal: 25, streak: 10, lastActiveDate: yesterday, history: [dayKey(-2), yesterday] };
  assert.deepEqual(await importStats(newPhone, oldPhone), {
    reviewedToday: 2, goal: 25, streak: 11, lastActiveDate: today, history: [dayKey(-2), yesterday, today]
  });
});

test('okunamayan dosya seçilince açık çalışma ve "Kaldığın çalışma" kartı yerinde kalır', async () => {
  const c = withDom(app());
  const resumeCard = trackClasses(c, 'resume-card', ['hidden']);
  const uploadMessage = trackClasses(c, 'upload-message');
  vm.runInContext('loadSampleSubtitle(true); $("new-files").listeners.click();', c);
  assert.equal(resumeCard.has('hidden'), false, 'bozuk dosyadan önce kart görünmeli');
  const sceneName = vm.runInContext('fileName', c);
  const lineCount = vm.runInContext('state.english.length', c);

  await vm.runInContext(`handleFile({
    name: 'bozuk.srt', size: 20, arrayBuffer: async () => new TextEncoder().encode('bu bir altyazı değil').buffer
  })`, c);

  const message = c.document.getElementById('upload-message').textContent;
  assert.match(message, /okunabilir altyazı satırı bulunamadı/);
  assert.match(message, /\.srt/, 'mesaj ne yapılacağını da söylemeli');
  assert.equal(uploadMessage.has('is-error'), true, 'hata olarak vurgulanmalı');
  assert.equal(vm.runInContext('state.english?.length', c), lineCount);
  assert.equal(vm.runInContext('fileName', c), sceneName);
  assert.equal(resumeCard.has('hidden'), false);
  assert.equal(c.document.getElementById('start-button').disabled, false);

  vm.runInContext("showUploadCharacter('happy')", c);
  assert.equal(uploadMessage.has('is-error'), false, 'sonraki iyi durumda vurgu kalkmalı');
});

const webFile = (...parts) => fs.readFileSync(path.join(__dirname, '..', 'web', ...parts), 'utf8');

test('her hazır sahnenin çizimi vardır, çevrimdışı önbelleğe girer ve dosya adından bulunur', () => {
  const c = app();
  const sw = webFile('sw.js');
  const scenes = JSON.parse(vm.runInContext('JSON.stringify([...SAMPLE_SCENES, ...SCENE_PACKS])', c));
  assert.equal(scenes.length, 14);
  for (const { id, title, fileName, path: packPath } of scenes) {
    if (packPath) assert.equal(fileName, JSON.parse(webFile(packPath)).fileName, `${id} dosya adı paketle aynı olmalı`);
    const svg = webFile('stills', `${id}.svg`);
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 320 180"/);
    assert.doesNotMatch(svg, /<script|<foreignObject|href=|url\(|\son\w+=/i);
    assert.ok(sw.includes(`'./stills/${id}.svg'`), `${id} çizimi çevrimdışı da açılmalı`);
    assert.equal(c.builtInScene(fileName)?.title, title);
  }
  assert.equal(c.builtInScene('dizi-s01e01.srt'), null);
});

test('hazır sahne kartları çizimi, başlığı ve seviyeyi birlikte gösterir', () => {
  const c = withDom(app());
  vm.runInContext(`
    const create = document.createElement;
    document.createElement = tag => {
      const node = create(tag);
      Object.assign(node, { tag, children: [], append(...kids) { node.children.push(...kids); } });
      return node;
    };
    globalThis.cards = {};
    for (const id of ['sample-scene-grid', 'scene-pack-grid']) $(id).replaceChildren = (...kids) => { cards[id] = kids; };
    renderSampleScenes();
    renderScenePacks();
  `, c);
  const describe = card => {
    const [still, title, meta] = card.children;
    return [still.src, still.alt, title.textContent, meta.textContent];
  };
  assert.deepEqual(describe(c.cards['sample-scene-grid'][1]), ['./stills/airport.svg', '', 'Kayıp bagaj', 'A2, seyahat, 12 cümle']);
  assert.deepEqual(describe(c.cards['scene-pack-grid'][0]), ['./stills/travel-hotel.svg', '', 'Otel girişi ve şehir rehberi', 'A2, seyahat, 24 cümle']);
});

test('çeviri satırı kaynağını yalnız Türkçe altyazıdan gelmediğinde yazar', () => {
  const c = withDom(app());
  const line = index => vm.runInContext(`(() => {
    const box = { childNodes: [], replaceChildren(...kids) { this.childNodes = kids; }, set textContent(value) { this.childNodes = [{ textContent: value }]; } };
    populateCueTranslationElement(box, ${index}, () => {});
    return box.childNodes.map(node => node.textContent);
  })()`, c);

  vm.runInContext('loadSampleSubtitle(true)', c);
  assert.deepEqual([...line(2)], ['Şimdi iyiyim, sadece sakinleşmek için bir dakikaya ihtiyacım vardı.']);

  // Türkçe altyazıda karşılığı olmayan satır çeviri servisinden gelir; öğrenci bunu bilmeli.
  vm.runInContext("state.turkishMatches[2] = ''; state.translations.set(state.english[2].text, { text: 'Şimdi iyiyim.' });", c);
  assert.deepEqual([...line(2)], ['Otomatik çeviri', 'Şimdi iyiyim.']);

  // Türkçe altyazı hiç yoksa her satır otomatiktir; etiketi tekrarlamak gürültü olur.
  vm.runInContext('state.turkishMatches = null;', c);
  assert.deepEqual([...line(2)], ['Şimdi iyiyim.']);
});

test('çeviri yerine yazılan durum ve hata mesajı çeviri gibi biçimlenmez', () => {
  const c = withDom(app());
  const classes = trackClasses(c, 'deneme-satiri');
  const looksLikeStatus = setup => {
    vm.runInContext(`${setup}; populateCueTranslationElement($('deneme-satiri'), 2, () => {});`, c);
    return classes.has('is-status');
  };
  vm.runInContext('loadSampleSubtitle(true); state.turkishMatches = null;', c);
  assert.equal(looksLikeStatus(''), true, 'çevriliyor');
  assert.equal(looksLikeStatus("state.errors.set(state.english[2].text, new Error('yanıt yok'))"), true, 'hata');
  assert.equal(looksLikeStatus("state.errors.clear(); state.translations.set(state.english[2].text, { text: 'Şimdi iyiyim.' })"), false, 'çeviri');
  assert.equal(looksLikeStatus("state.turkishMatches = ['', '', 'Altyazıdaki satır.']"), false, 'Türkçe altyazı');
});

test('kelime kartında çeviri beklenirken ya da alınamayınca yazı çeviri gibi biçimlenmez', () => {
  const c = withDom(app());
  const classes = trackClasses(c, 'popover-meaning');
  const open = (word, setup = '') => {
    vm.runInContext(`${setup}; state.selectedWord = { index: 0, offset: 0, startOffset: 0, endOffset: 0, text: '${word}' }; renderWordSelection();`, c);
    return [vm.runInContext('$("popover-meaning").textContent', c), classes.has('is-status')];
  };
  vm.runInContext('loadSampleSubtitle(true)', c);
  assert.deepEqual(open('zzyzx'), ['Çevriliyor…', true]);
  assert.deepEqual(open('zzyzx', "state.errors.set('zzyzx', new Error('yanıt yok'))"), ['Çeviri alınamadı.', true]);
  assert.deepEqual(open('today', 'state.errors.clear()'), ['bugün', false]);
});

test('Türkçe altyazının zaman kayması ondalık virgülle yazılır', () => {
  const c = withDom(app());
  vm.runInContext('loadSampleSubtitle(true); $("tr-offset-minus").listeners.click();', c);
  assert.equal(c.document.getElementById('tr-offset-value').textContent, '-0,5 sn');
  vm.runInContext('for (let i = 0; i < 4; i++) $("tr-offset-plus").listeners.click();', c);
  assert.equal(c.document.getElementById('tr-offset-value').textContent, '+1,5 sn');
});

test('"Hazırlan" düğmesi yalnız bulunan kalıp varsa sayı gösterir', () => {
  const c = withDom(app());
  const badge = trackClasses(c, 'insights-count');
  vm.runInContext("loadStudyDataset({ name: 'dizi.srt', enCues: [{ start: 0, end: 2, text: 'The table is blue.' }] })", c);
  assert.equal(badge.has('hidden'), true);
  vm.runInContext('loadSampleSubtitle(true)', c);
  assert.equal(badge.has('hidden'), false);
});

test('kaldığın çalışma kartı son satırı iki dilde ve sahnenin çizimiyle gösterir', () => {
  const c = withDom(app());
  const still = trackClasses(c, 'resume-still', ['hidden']);
  const en = trackClasses(c, 'resume-line-en', ['hidden']);
  const tr = trackClasses(c, 'resume-line-tr', ['hidden']);
  const text = id => c.document.getElementById(id).textContent;

  vm.runInContext('loadSampleSubtitle(true); state.current = 2; updateResumeCard();', c);
  assert.equal(text('resume-filename'), 'Kahve molası');
  assert.equal(c.document.getElementById('resume-still').src, './stills/coffee.svg');
  assert.equal(text('resume-line-en'), "I'm fine now, just needed a moment to calm down.");
  assert.equal(text('resume-line-tr'), 'Şimdi iyiyim, sadece sakinleşmek için bir dakikaya ihtiyacım vardı.');
  assert.deepEqual([still, en, tr].map(classes => classes.has('hidden')), [false, false, false]);

  // Çeviriyi ya da İngilizceyi saklayan modlarda kart cevabı önceden göstermez.
  vm.runInContext('state.recallMode = true; updateResumeCard();', c);
  assert.deepEqual([en, tr].map(classes => classes.has('hidden')), [false, true]);
  vm.runInContext('state.recallMode = false; state.blindListen = true; updateResumeCard();', c);
  assert.deepEqual([en, tr].map(classes => classes.has('hidden')), [true, true]);

  vm.runInContext(`
    state.blindListen = false;
    loadStudyDataset({ name: 'dizi.srt', enCues: [{ start: 0, end: 2, text: 'Never give up.' }] });
    updateResumeCard();
  `, c);
  assert.equal(text('resume-filename'), 'dizi.srt');
  assert.deepEqual([still, en, tr].map(classes => classes.has('hidden')), [true, false, true], 'çevirisi olmayan satır boş yer bırakmamalı');
  vm.runInContext(`state.translations.set('Never give up.', { text: 'Asla pes etme.', source: 'online' }); updateResumeCard();`, c);
  assert.equal(text('resume-line-tr'), 'Asla pes etme.');
  assert.equal(tr.has('hidden'), false);
});

test('çalışma ekranı hazır sahnede çizimi ve başlığı, kendi dosyanda yalnız dosya adını gösterir', () => {
  const c = withDom(app());
  const still = trackClasses(c, 'study-still', ['hidden']);
  vm.runInContext('loadSampleSubtitle(true, "detective")', c);
  assert.equal(c.document.getElementById('study-still').src, './stills/detective.svg');
  assert.equal(c.document.getElementById('study-filename').textContent, 'Gece sorgusu');
  assert.equal(still.has('hidden'), false);

  vm.runInContext(`loadStudyDataset({ name: 'dizi.srt', enCues: [{ start: 0, end: 2, text: 'Never give up.' }] })`, c);
  assert.equal(c.document.getElementById('study-filename').textContent, 'dizi.srt');
  assert.equal(still.has('hidden'), true);
});

test('tema rengi stil dosyası, tarayıcı çubuğu ve manifestte aynıdır; tema düğmesi temanın adını yazar', () => {
  const css = webFile('styles.css');
  const pageColor = selector => {
    const at = css.indexOf(`${selector} {`);
    return css.slice(at, css.indexOf('}', at)).match(/--page:\s*(#[0-9a-f]{6})/i)?.[1];
  };
  const pages = { light: pageColor(':root'), sepia: pageColor(':root[data-theme="sepia"]'), dark: pageColor(':root[data-theme="dark"]') };
  const c = withDom(app());
  const bar = { setAttribute(_name, value) { this.content = value; } };
  c.document.querySelector = selector => (selector === 'meta[name="theme-color"]' ? bar : null);
  const seen = ['light', 'sepia', 'dark'].map(theme => {
    vm.runInContext(`readingSettings.theme = '${theme}'; applyReadingSettings();`, c);
    return [bar.content, c.document.getElementById('quick-theme-toggle').textContent];
  });
  assert.deepEqual(seen, [[pages.light, 'Açık'], [pages.sepia, 'Sepya'], [pages.dark, 'Koyu']]);

  const manifest = JSON.parse(webFile('manifest.webmanifest'));
  assert.deepEqual([manifest.theme_color, manifest.background_color], [pages.light, pages.light]);
  for (const page of ['index.html', '404.html']) assert.ok(webFile(page).includes(`<meta name="theme-color" content="${pages.light}" />`), page);
});

test('alıştırmalar ve yazdırma kâğıtları hazır sahnenin adını yazar, dosya adını değil', () => {
  const c = withDom(app({}, { window: { addEventListener() {}, print() {} } }));
  const create = c.document.createElement;
  let nodes = [];
  c.document.createElement = tag => { const node = create(tag); nodes.push(node); return node; };
  const textsOf = code => { nodes = []; vm.runInContext(code, c); return nodes.map(node => node.textContent).filter(Boolean); };
  vm.runInContext(`
    loadSampleSubtitle(true, 'detective');
    vocabulary = [{ term: 'alibi', meaning: 'suçsuzluk kanıtı', sentence: 'We need to go over your alibi one more time.', start: 1, fileName: fileName, reps: 0, interval: 0, ease: 2.5, nextReview: 0 }];
  `, c);
  for (const [view, code] of [
    ['Boşluk', 'buildClozeDeck();'],
    ['Dikte, kelime listesinden', "dictationSource = 'vocab'; buildDictationDeck();"],
    ['Dizme, sahneden', "scrambleSource = 'scene'; buildScrambleDeckView();"],
    ['Dizme, kelime listesinden', "scrambleSource = 'vocab'; buildScrambleDeckView();"],
    ['Bölüm özeti kâğıdı', 'printEpisodeSummary();'],
    ['Kelime kâğıdı', "vocabSourceFilter = '__current__'; printVocabularySheet();"],
    ['Kelime kâğıdı, seçili bölüm', 'vocabSourceFilter = fileName; printVocabularySheet();']
  ]) {
    const texts = textsOf(code);
    assert.ok(texts.some(text => text.includes('Gece sorgusu')), `${view}: sahne adı yok (${texts.join(' | ')})`);
    assert.deepEqual(texts.filter(text => text.includes('.srt')), [], `${view}: dosya adı görünüyor`);
  }
});

test('hazır sahnenin Türkçe altyazısı dosya adıyla değil sahne adıyla görünür', () => {
  const c = withDom(app());
  const shown = () => vm.runInContext(`[$('turkish-name').textContent, $('tr-sync-filename').textContent]`, c).join(' | ');
  vm.runInContext("loadSampleSubtitle(true, 'detective')", c);
  assert.equal(shown(), `Eşleşti: Gece sorgusu, ${vm.runInContext('state.turkishRaw.length', c)} satır | Gece sorgusu`);
  vm.runInContext("state.turkishFileName = 'benim-cevirim.tr.srt'; updateTrSyncBar()", c);
  assert.match(shown(), /benim-cevirim\.tr\.srt$/, 'kullanıcının kendi dosyası kendi adıyla görünür');
  for (const file of fs.readdirSync(path.join(__dirname, '..', 'web', 'packs'))) {
    const pack = JSON.parse(webFile(`packs/${file}`));
    c.trName = pack.trFileName;
    assert.equal(vm.runInContext('sceneTitle(trName)', c), pack.title, file);
  }
});
test('günlük tekrarın adım etiketleri cümle düzeninde yazılır', () => {
  const c = withDom(app());
  const create = c.document.createElement;
  let nodes = [];
  c.document.createElement = tag => { const node = create(tag); nodes.push(node); return node; };
  vm.runInContext(`
    vocabulary = ['alibi', 'evidence', 'verdict'].map((term, i) => ({ term, meaning: ['suçsuzluk kanıtı', 'kanıt', 'hüküm'][i], sentence: 'We talked about the ' + term + ' today.', start: i, fileName: 'A.srt', reps: 0, interval: 0, ease: 2.1, nextReview: 1 }));
    startDailyWorkout();
  `, c);
  const labels = [];
  for (const mode of ['all', 'weak']) {
    vm.runInContext(`startDailyWorkout('${mode}')`, c);
    for (let step = 0; step < 3; step++) {
      nodes = [];
      vm.runInContext(`dailyIndex = ${step}; renderDailyWorkoutView()`, c);
      labels.push(nodes.map(node => node.textContent).find(text => /tur/i.test(text)));
    }
  }
  assert.deepEqual([...new Set(labels)].sort(), [
    'Karma tur, 4 şıklı test', 'Karma tur, boşluk doldurma', 'Karma tur, tekrar kartı',
    'Zorlandıklarım turu, 4 şıklı test', 'Zorlandıklarım turu, boşluk doldurma', 'Zorlandıklarım turu, tekrar kartı'
  ]);
});
test('arayüz metinleri uzun çizgiyle birleştirilmez', () => {
  const files = ['study-tools.js', 'session.js', 'subtitles.js', 'media-player.js', 'reader.js', 'library.js', 'practice.js', 'app.js'];
  const found = files.flatMap(file => webFile(file).split('\n').flatMap((line, i) => (/ — /.test(line) && !/^\s*(\/\/|\*)/.test(line) ? [`${file}:${i + 1}`] : [])));
  assert.deepEqual(found, []);
});
test('her form alanının ekran okuyucuda bir adı vardır', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');
  const inLabel = new Set([...html.matchAll(/<label\b[^>]*>([\s\S]*?)<\/label>/g)].flatMap(m => [...m[1].matchAll(/<(?:input|select|textarea)\b[^>]*\bid="([^"]+)"/g)].map(x => x[1])));
  const labelled = new Set([...html.matchAll(/<label\b[^>]*\bfor="([^"]+)"/g)].map(m => m[1]));
  const unnamed = [...html.matchAll(/<(?:input|select|textarea)\b[^>]*>/g)].map(m => m[0])
    .filter(tag => !/\baria-label(?:ledby)?="[^"]+"/.test(tag))
    .map(tag => tag.match(/\bid="([^"]+)"/)?.[1] || tag)
    .filter(id => !labelled.has(id) && !inLabel.has(id));
  assert.deepEqual(unnamed, []);
});
test('arayüz etiketlerinde orta nokta ve üç nokta simgesi yoktur', () => {
  const files = ['index.html', '404.html', 'idioms.js', 'study-tools.js', 'session.js', 'subtitles.js', 'media-player.js', 'reader.js', 'library.js', 'practice.js', 'app.js'];
  const found = files.flatMap(file => webFile(file).split('\n').flatMap((line, i) => (/[·⋯]/.test(line) ? [`${file}:${i + 1}`] : [])));
  assert.deepEqual(found, []);
});

test('arayüz metinlerinde emoji yoktur', () => {
  const files = ['index.html', '404.html', 'session.js', 'subtitles.js', 'media-player.js', 'reader.js', 'library.js', 'practice.js', 'app.js'];
  const found = files.flatMap(file => webFile(file).split('\n').flatMap((line, i) =>
    [...line.matchAll(/\p{Extended_Pictographic}/gu)].filter(([sign]) => !'♪♫♬'.includes(sign)).map(([sign]) => `${file}:${i + 1} ${sign}`)));
  assert.deepEqual(found, []);
});

/** Aynı tarayıcıda açık sekmeler: kayıt alanı ortaktır, bir sekmenin yazdığı ötekilere sonradan `storage` olayıyla bildirilir. */
function openTabs(count, { initial = {}, idb = null, fits = () => true } = {}) {
  const data = new Map(Object.entries(initial));
  const tabs = [];
  const announce = (from, key, newValue) => setTimeout(() => {
    for (const tab of tabs) if (tab !== from && !tab.frozen) tab.fire('storage', { key, newValue });
  }, 0);
  tabs.open = () => {
    const listeners = {};
    const tab = { fire: (type, event) => listeners[type]?.(event) };
    const c = withDom(app({}, {
      window: { addEventListener(type, fn) { listeners[type] = fn; } },
      localStorage: fakeStorage(data, { fits, onChange: (key, value) => announce(tab, key, value) }),
      ...(idb ? { indexedDB: makeMockIndexedDb(idb) } : {})
    }));
    tab.c = c;
    tab.run = code => vm.runInContext(code, c);
    tab.get = code => { const value = tab.run(code); return value === undefined ? undefined : JSON.parse(JSON.stringify(value)); };
    const setVisibility = value => { c.document.visibilityState = value; c.document.listeners.visibilitychange?.(); };
    tab.hide = () => setVisibility('hidden');
    tab.show = () => setVisibility('visible');
    tab.close = () => tab.fire('pagehide', {});
    // Tarayıcıda öbür sekmenin yazdığı birkaç milisaniye geç görünür: `code`, `meanwhile` sırasında yazılanları görmeden çalışır.
    tab.runUnaware = (meanwhile, code) => {
      const { getItem, setItem } = c.localStorage;
      const seen = new Map(data);
      meanwhile();
      c.localStorage.getItem = key => seen.get(key) ?? null;
      c.localStorage.setItem = (key, value) => { seen.set(key, String(value)); setItem(key, value); };
      try { tab.run(code); } finally { Object.assign(c.localStorage, { getItem, setItem }); }
    };
    tabs.push(tab);
    return tab;
  };
  while (tabs.length < count) tabs.open();
  tabs.stored = key => JSON.parse(data.get(key) ?? 'null');
  tabs.keys = () => [...data.keys()];
  return tabs;
}
const settleTabs = () => new Promise(resolve => setTimeout(resolve, 260));
const addWord = (term, meaning = `${term} anlamı`) => `insertVocabularyEntry({ term: '${term}', meaning: '${meaning}', sentence: 'The ${term} one.' })`;

test('iki sekmede kaydedilen kelimeler birbirini silmez; silinen kelime öbür sekmeden geri gelmez', async () => {
  const tabs = openTabs(2);
  const [a, b] = tabs;
  const stored = () => tabs.stored('altsatir-vocabulary-v1').map(entry => entry.term).sort();
  a.run(addWord('first'));
  b.run(addWord('second'));
  assert.deepEqual(stored(), ['first', 'second'], 'ikinci sekme ilkinin kelimesini ezmemeli');

  await settleTabs();
  assert.deepEqual(a.get('vocabulary.map(entry => entry.term).sort()'), ['first', 'second'], 'açık sekme öbürünün kelimesini kendiliğinden göstermeli');

  a.run(`vocabulary = vocabulary.filter(entry => entry.term !== 'first'); persistVocabulary();`);
  b.run(addWord('third'));
  assert.deepEqual(stored(), ['second', 'third']);
  await settleTabs();
  assert.deepEqual(a.get('vocabulary.map(entry => entry.term).sort()'), ['second', 'third']);
  assert.deepEqual(b.get('vocabulary.map(entry => entry.term).sort()'), ['second', 'third']);
});

test('kelime kaydedildiği anda arkadaki sekme de çevirisini kaydederse kelime kaybolmaz', async () => {
  const tabs = openTabs(2);
  const [a, b] = tabs;
  a.run(addWord('first'));
  await settleTabs();
  b.runUnaware(() => a.run(addWord('second')), "cacheTranslation('Ready.', { text: 'Hazır.', source: 'online' }); persistTranslationCache();");
  b.run(addWord('third'));
  assert.deepEqual(tabs.stored('altsatir-vocabulary-v1').map(entry => entry.term).sort(), ['first', 'second', 'third']);
  assert.deepEqual(tabs.stored('altsatir-translations-v1').map(([text]) => text), ['Ready.']);
});

test('bir sekmedeki kart ilerlemesi öbür sekmedeki anlam düzeltmesini silmez, açık kart destesi de kopmaz', async () => {
  const tabs = openTabs(2, { initial: { 'altsatir-vocabulary-v1': JSON.stringify([
    { term: 'tight', meaning: 'dar', sentence: 'Hold on tight.', start: 1, fileName: 'a.srt', reps: 0, interval: 0, ease: 2.5, nextReview: 0 },
    { term: 'bank', meaning: 'banka', sentence: 'Go to the bank.', start: 5, fileName: 'a.srt', reps: 0, interval: 0, ease: 2.5, nextReview: 0 }
  ]) } });
  const [a, b] = tabs;
  const stored = term => tabs.stored('altsatir-vocabulary-v1').find(entry => entry.term === term);
  a.run('buildFlashcardDeck()');

  b.run(`vocabulary[0].meaning = 'sıkı'; vocabulary[0].note = 'sıkı tutun'; persistVocabulary();`);
  a.run(`rateCurrentFlashcard('good')`);
  assert.equal(stored('tight').reps, 1, 'kart ilerlemesi kaydedilmeli');
  assert.equal(stored('tight').meaning, 'sıkı', 'öbür sekmede düzeltilen anlam geri dönmemeli');
  assert.equal(stored('tight').note, 'sıkı tutun');

  await settleTabs();
  b.run(`vocabulary[1].meaning = 'kıyı'; persistVocabulary();`);
  await settleTabs();
  a.run(`rateCurrentFlashcard('good')`);
  assert.equal(stored('bank').reps, 1, 'liste öbür sekmeden yenilenince de açık destedeki kart kaydedilmeli');
  assert.equal(stored('bank').meaning, 'kıyı');
});

test('bilinen kelimeler ve ayarlar iki sekmede birbirini geri almaz', async () => {
  const tabs = openTabs(2);
  const [a, b] = tabs;
  a.run(`markWordKnown('alibi')`);
  b.run(`markWordKnown('absurd')`);
  assert.deepEqual(tabs.stored('altsatir-known-words-v1').sort(), ['absurd', 'alibi']);
  await settleTabs();
  a.run('resetKnownWords()');
  b.run(`markWordKnown('tight')`);
  assert.deepEqual(tabs.stored('altsatir-known-words-v1'), ['tight'], 'sıfırlanan liste öbür sekmeden geri gelmemeli');

  const change = (id, value) => `$('${id}').value = '${value}'; saveReadingSettings();`;
  a.run(change('reading-theme', 'dark'));
  b.run(change('reading-size', '20'));
  assert.equal(tabs.stored('altsatir-reading-v1').theme, 'dark', 'yazı boyu değişince öbür sekmenin teması geri alınmamalı');
  assert.equal(tabs.stored('altsatir-reading-v1').fontSize, 20);
  await settleTabs();
  assert.equal(b.c.document.documentElement.dataset.theme, 'dark', 'tema açık olan öbür sekmede de değişmeli');
  assert.equal(a.get(`$('reading-size').value`), 20);

  a.run('state.recallMode = true; saveReadingSettings();');
  await settleTabs();
  assert.equal(b.get('state.recallMode'), false, 'çalışma kipi öbür sekmede kendiliğinden açılmamalı');
  b.run(change('reading-size', '18'));
  assert.equal(tabs.stored('altsatir-reading-v1').recallMode, true);
  assert.equal(tabs.stored('altsatir-reading-v1').fontSize, 18);
});

test('yerel kayıt dolu olduğunda da iki sekmenin kelimeleri birleşir', async () => {
  const idb = new Map();
  const [a, b] = openTabs(2, { idb, fits: key => key !== 'altsatir-vocabulary-v1' });
  const stored = () => idb.get('altsatir-vocabulary-v1').map(entry => entry.term).sort();
  b.hide();
  a.run(addWord('first'));
  await settleTabs();
  b.show();
  b.run(addWord('second')); // veritabanındaki liste daha okunmadan
  await settleTabs();
  assert.deepEqual(stored(), ['first', 'second']);

  a.run(`vocabulary = vocabulary.filter(entry => entry.term !== 'first'); persistVocabulary();`);
  await settleTabs();
  b.run(addWord('third'));
  await settleTabs();
  assert.deepEqual(stored(), ['second', 'third']);
  assert.deepEqual(a.get('vocabulary.map(entry => entry.term).sort()'), ['second', 'third']);
});

const openScene = (name, lines = 8) => `loadStudyDataset({ name: '${name}', explicitTr: true, enCues: Array.from({ length: ${lines} }, (_, i) => ({ start: i * 4, end: i * 4 + 3, text: '${name} line ' + i + '.' })) }); saveSession();`;
const sceneNames = 'sceneShelf.map(item => item.fileName).sort()';

test('iki sekmede açılan sahneler kitaplıkta birlikte durur; kaldırılan sahne geri gelmez', async () => {
  for (const idb of [null, new Map()]) {
    const tabs = openTabs(2, { idb });
    const [a, b] = tabs;
    const shelf = () => (idb ? idb.get('altsatir-shelf-v1') : tabs.stored('altsatir-shelf-v1')).map(item => item.fileName).sort();
    a.run(openScene('one.srt'));
    b.run(openScene('two.srt'));
    await settleTabs();
    assert.deepEqual(shelf(), ['one.srt', 'two.srt'], 'ikinci sekme ilkinin sahnesini silmemeli');
    assert.deepEqual(a.get(sceneNames), ['one.srt', 'two.srt']);

    a.run(openScene('three.srt'));
    await settleTabs();
    b.hide();
    a.run("removeShelfScene(sceneShelf.find(item => item.fileName === 'one.srt').id)");
    b.run('selectLine(2, false); saveSession();'); // arka planda video ilerliyor
    await settleTabs();
    assert.deepEqual(shelf(), ['three.srt', 'two.srt'], 'kaldırılan sahne öbür sekmeden geri gelmemeli');
    b.show();
    await settleTabs();
    assert.deepEqual(b.get(sceneNames), ['three.srt', 'two.srt']);
  }
});

test('yerelde yer kalmadığı için yalnız veritabanında duran sahne silinmiş sayılmaz', async () => {
  const idb = new Map();
  const tabs = openTabs(2, { idb, fits: (key, value) => key !== 'altsatir-shelf-v1' || value.length < 2500 });
  const [a, b] = tabs;
  a.run(openScene('one.srt'));
  a.run(openScene('two.srt'));
  a.run(openScene('three.srt'));
  await settleTabs();
  assert.ok(tabs.stored('altsatir-shelf-v1').length < 3, 'yerel kopya sığmadığı için kısalmalı');
  assert.deepEqual(b.get(sceneNames), ['one.srt', 'three.srt', 'two.srt']);
  b.run(openScene('four.srt'));
  await settleTabs();
  assert.deepEqual(idb.get('altsatir-shelf-v1').map(item => item.fileName).sort(), ['four.srt', 'one.srt', 'three.srt', 'two.srt']);
});

test('açık kalan eski sekme, kapanırken öbür sekmedeki ilerlemeyi ve işaretleri geri almaz', async () => {
  const tabs = openTabs(1);
  const [a] = tabs;
  const session = () => { const { current, visited, bookmarks } = tabs.stored('altsatir-session-v1'); return { current, visited: visited.sort(), bookmarks: bookmarks.sort() }; };
  a.run(openScene('one.srt'));
  const b = tabs.open(); // yeni sekme aynı çalışmayla açılır
  a.hide();
  b.run('startStudy(); for (const line of [1, 2, 3, 4, 5]) selectLine(line, false); toggleBookmark(2); saveSession();');
  b.close();
  a.close();
  assert.deepEqual(session(), { current: 5, visited: [0, 1, 2, 3, 4, 5], bookmarks: [2] });

  // Eski sekmede devam edilirse konum oraya geçer, öbür sekmenin gezdikleri ve işaretleri kalır.
  a.show();
  a.run('selectLine(1, false); toggleBookmark(1); saveSession();');
  assert.deepEqual(session(), { current: 1, visited: [0, 1, 2, 3, 4, 5], bookmarks: [1, 2] });
  a.run('selectLine(6, false); toggleBookmark(1); saveSession();');
  assert.deepEqual(session(), { current: 6, visited: [0, 1, 2, 3, 4, 5, 6], bookmarks: [2] });
  assert.deepEqual(tabs.stored('altsatir-shelf-v1')[0].bookmarks, [2]);
});

test('giriş sayfası açık kalan sekmeye dönünce öbür sekmede kalınan yer görünür; açık çalışma yerinden oynamaz', async () => {
  const tabs = openTabs(1);
  const [a] = tabs;
  a.run(openScene('one.srt'));
  a.run("$('new-files').listeners.click()");
  const b = tabs.open();
  a.hide();
  b.run('startStudy(); selectLine(5, false); saveSession();');
  a.show();
  await settleTabs();
  assert.equal(a.get('state.current'), 5);
  assert.match(a.get("$('resume-position').textContent"), /^6 \/ 8/);

  a.run('startStudy(); selectLine(3, false); saveSession();');
  await settleTabs();
  assert.equal(b.get('state.current'), 5, 'çalışılan sekme başka sekme yüzünden satır değiştirmemeli');
});

test('öbür sekmede eklenen Türkçe altyazı ve hazırlanan çeviriler, eski sekmede devam edilince kaybolmaz', async () => {
  const tabs = openTabs(1);
  const [a] = tabs;
  a.run(openScene('one.srt'));
  const b = tabs.open();
  a.hide();
  b.run(`
    startStudy();
    state.turkishRaw = state.rawCues.map(cue => ({ ...cue, text: 'Türkçe satır.' }));
    state.turkishFileName = 'one.tr.srt';
    cacheTranslation('Prepared elsewhere.', { text: 'Öbür sekmede hazırlandı.', source: 'online' });
    saveSession();
  `);
  a.close();
  const cached = () => tabs.stored('altsatir-translations-v1').map(([text]) => text).sort();
  assert.deepEqual(cached(), ['Prepared elsewhere.']);
  a.show();
  a.run(`cacheTranslation('Prepared here.', { text: 'Burada hazırlandı.', source: 'online' }); selectLine(3, false); saveSession();`);
  assert.deepEqual(cached(), ['Prepared elsewhere.', 'Prepared here.']);
  assert.equal(tabs.stored('altsatir-session-v1').current, 3);
  assert.equal(tabs.stored('altsatir-session-v1').turkishFileName, 'one.tr.srt');
  assert.equal(tabs.stored('altsatir-session-v1').turkishRaw.length, 8);
});

test('arkadaki sekmeye kendiliğinden gelen çeviri, öbür sekmede son çalışılan sahnenin yerini almaz', async () => {
  const tabs = openTabs(2);
  const [a, b] = tabs;
  const translated = text => ({ text: `Çeviri: ${text}`, source: 'online' });
  a.run(openScene('one.srt'));
  a.hide();
  b.run(openScene('two.srt'));
  a.c.translateSentence = async text => translated(text);
  await a.run("ensureTranslation('one.srt line 1.')");
  a.run('saveSession()');
  a.close();
  assert.equal(tabs.stored('altsatir-session-v1').fileName, 'two.srt', 'siteye dönünce son çalışılan sahne önerilmeli');
  assert.deepEqual(tabs.stored('altsatir-shelf-v1').map(item => item.fileName), ['two.srt', 'one.srt']);

  // Gelen çeviri yine de saklanır: sahne yeniden açılınca hizmete sorulmadan bulunur.
  const c = tabs.open();
  assert.equal(c.get('fileName'), 'two.srt');
  c.c.translateSentence = async () => { throw new Error('internet yok'); };
  c.run("openShelfScene(sceneShelf.find(item => item.fileName === 'one.srt').id)");
  assert.equal((await c.run("ensureTranslation('one.srt line 1.')")).text, 'Çeviri: one.srt line 1.');

  // Sonraki adımda çeviri sahnenin kaydına da girer.
  c.run('selectLine(1, false); saveSession();');
  assert.deepEqual(tabs.stored('altsatir-session-v1').translations, [['one.srt line 1.', translated('one.srt line 1.')]]);
});

test('veriler bir kez silindikten sonra açılan yeni sekme, silinme haberini yeniden almış gibi çalışmayı kapatmaz', async () => {
  const tabs = openTabs(1, { idb: new Map() });
  const [a] = tabs;
  a.run(openScene('old.srt'));
  a.run(clearEverything);
  await settleTabs();
  a.run(openScene('new.srt'));
  a.run(addWord('fresh'));
  a.close();
  const b = tabs.open();
  b.run('startStudy(); selectLine(3, false); saveSession();');
  assert.equal(b.get('state.studying'), true);
  assert.equal(b.get('state.current'), 3);
  assert.deepEqual(b.get('vocabulary.map(entry => entry.term)'), ['fresh']);
  await settleTabs();
  assert.doesNotMatch(b.get("$('upload-message').textContent"), /silindi/);
  assert.equal(tabs.stored('altsatir-session-v1').current, 3);
  assert.deepEqual(tabs.stored('altsatir-vocabulary-v1').map(entry => entry.term), ['fresh']);
});

test('boşaltılan kitaplık geri alınınca arada kaydedilen sahne de kalır', async () => {
  const idb = new Map();
  const [a] = openTabs(1, { idb });
  a.run(openScene('one.srt'));
  a.run(openScene('two.srt'));
  a.run('clearSceneShelf()');
  await settleTabs();
  assert.deepEqual(idb.get('altsatir-shelf-v1').map(item => item.fileName), ['two.srt']);
  a.run(openScene('three.srt'));
  a.run('runUndoToast()');
  await settleTabs();
  assert.deepEqual(a.get(sceneNames), ['one.srt', 'three.srt', 'two.srt']);
  assert.deepEqual(idb.get('altsatir-shelf-v1').map(item => item.fileName).sort(), ['one.srt', 'three.srt', 'two.srt']);
});

test('"Kaydı sil" geri alınabilir: sahne, kaldığın yer, işaretler ve çeviriler yerine gelir', async () => {
  for (const idb of [null, new Map()]) {
    const tabs = openTabs(1, { idb });
    const [a] = tabs;
    a.run(openScene('one.srt'));
    a.run(`
      selectLine(3, false);
      state.bookmarks.add(2);
      state.translations.set('one.srt line 3.', { text: 'Üçüncü satır.', source: 'online' });
      cacheTranslation('one.srt line 3.', { text: 'Üçüncü satır.', source: 'online' });
      cacheTranslation('Başka sahnenin cümlesi.', { text: 'Çevirisi.', source: 'online' });
      saveSession();
    `);
    await settleTabs();

    a.run("$('forget-session').listeners.click()");
    await settleTabs();
    // Silme hemen kalıcıdır: sekme bu anda kapansa da kayıt geri gelmez.
    assert.equal(tabs.stored('altsatir-session-v1'), null);
    assert.equal(tabs.stored('altsatir-shelf-v1'), null);
    assert.equal(tabs.stored('altsatir-translations-v1'), null);
    if (idb) for (const key of ['altsatir-session-v1', 'altsatir-shelf-v1', 'altsatir-translations-v1']) assert.equal(idb.has(key), false, key);
    assert.equal(a.get('state.english'), null);
    assert.equal(a.get("$('undo-label').textContent"), '“one.srt” silindi.');

    a.run('runUndoToast()');
    await settleTabs();
    assert.equal(a.get('state.english.length'), 8);
    assert.equal(a.get('state.current'), 3);
    assert.deepEqual(a.get('[...state.bookmarks]'), [2]);
    assert.equal(a.get("state.translations.get('one.srt line 3.').text"), 'Üçüncü satır.');
    assert.equal(a.get("translationCache.get('Başka sahnenin cümlesi.').text"), 'Çevirisi.');
    assert.equal(tabs.stored('altsatir-session-v1').current, 3);
    assert.deepEqual(tabs.stored('altsatir-shelf-v1').map(item => item.fileName), ['one.srt']);
    assert.equal(tabs.stored('altsatir-translations-v1').length, 2);
    if (idb) assert.equal(idb.get('altsatir-session-v1').current, 3);
  }
});

test('silinen kayıt geri alınırken arada açılan sahne kapanmaz, silinen sahne kitaplığa döner', async () => {
  const tabs = openTabs(2, { idb: new Map() });
  const [a, b] = tabs;
  a.run(openScene('one.srt'));
  a.run('selectLine(5, false); saveSession();');
  await settleTabs();
  a.run("$('forget-session').listeners.click()");
  a.run(openScene('two.srt'));
  a.run('selectLine(1, false); saveSession(); runUndoToast();');
  await settleTabs();
  assert.equal(a.get('fileName'), 'two.srt');
  assert.equal(a.get('state.current'), 1);
  assert.equal(tabs.stored('altsatir-session-v1').fileName, 'two.srt');
  assert.deepEqual(a.get(sceneNames), ['one.srt', 'two.srt']);
  assert.equal(a.get("sceneShelf.find(item => item.fileName === 'one.srt').current"), 5);
  assert.deepEqual(b.get(sceneNames), ['one.srt', 'two.srt'], 'geri alınan sahne öbür sekmede de silinmiş sayılmamalı');
});

test('kitaplıktan × ile kaldırılan sahne geri alınabilir', async () => {
  const idb = new Map();
  const [a] = openTabs(1, { idb });
  a.run(openScene('one.srt'));
  a.run('selectLine(4, false); saveSession();');
  a.run(openScene('two.srt'));
  a.run("removeShelfScene(sceneShelf.find(item => item.fileName === 'one.srt').id)");
  await settleTabs();
  assert.deepEqual(idb.get('altsatir-shelf-v1').map(item => item.fileName), ['two.srt']);
  assert.equal(a.get("$('undo-label').textContent"), '“one.srt” kitaplıktan kaldırıldı.');
  a.run('runUndoToast()');
  await settleTabs();
  assert.deepEqual(a.get(sceneNames), ['one.srt', 'two.srt']);
  assert.equal(idb.get('altsatir-shelf-v1').find(item => item.fileName === 'one.srt').current, 4);
});

test('klavyeyle silen kişi "Geri al" düğmesine düşer, fareyle silenin odağı değişmez', () => {
  const [a] = openTabs(1);
  a.run(`
    globalThis.focused = [];
    $('undo-action').focus = () => focused.push('undo-action');
    ${openScene('one.srt')}
    ${openScene('two.srt')}
    ${openScene('three.srt')}
    const shelfId = name => sceneShelf.find(item => item.fileName === name).id;
    removeShelfScene(shelfId('one.srt'), { detail: 1 });
  `);
  assert.deepEqual(a.get('focused'), []);
  a.run("removeShelfScene(shelfId('two.srt'), { detail: 0 })");
  assert.deepEqual(a.get('focused'), ['undo-action']);
  a.run("$('forget-session').listeners.click({ detail: 0 })");
  assert.deepEqual(a.get('focused'), ['undo-action', 'undo-action']);
});

test('yedek olmayan ya da yarım inen dosya Türkçe açıklanır, kelime listesi değişmez', async () => {
  const [a] = openTabs(1);
  a.run(addWord('kept'));
  const metinler = ['{"app":"altsatir","vocabul', '<!doctype html><p>404</p>', '', '{"baska":"uygulama"}', '"yalnız yazı"', 'null', '[1, 2, 3]', '[{"ad":"elma"}]', '{"app":"altsatir","vocabulary":{}}'];
  const dosyalar = metinler.map(metin => ({ size: metin.length, text: async () => metin }));
  dosyalar.push({ size: 10, text: async () => { throw new DOMException('The requested file could not be read.', 'NotReadableError'); } });
  for (const [i, dosya] of dosyalar.entries()) {
    a.c.backupFile = dosya;
    await a.run("$('import-json-input').listeners.change({ target: { files: [backupFile], value: 'x.json' } })");
    assert.match(a.get("$('vocabulary-status').textContent"), /^Bu dosya AltSatır yedeği değil ya da eksik indirilmiş\..*“Tam yedek”.*“Kelime JSON”/, metinler[i] ?? 'okunamayan dosya');
    assert.deepEqual(a.get('vocabulary.map(entry => entry.term)'), ['kept']);
  }
});

test('okunamayan altyazı dosyasında tarayıcının İngilizce hatası gösterilmez', async () => {
  const c = withDom(app());
  const unreadable = name => ({ name, size: 50, arrayBuffer: async () => { throw new DOMException('The requested file could not be read.', 'NotReadableError'); } });
  c.bad = unreadable('dizi.srt');
  await vm.runInContext('handleFile(bad)', c);
  assert.equal(vm.runInContext("$('upload-message').textContent", c), 'Dosya okunamadı.');
  c.pair = [unreadable('dizi.en.srt'), unreadable('dizi.tr.srt')];
  await vm.runInContext('handleSubtitleFiles(pair)', c);
  assert.equal(vm.runInContext("$('upload-message').textContent", c), 'Çift altyazı okunamadı.');
  c.fetch = async () => { throw new TypeError('Failed to fetch'); };
  await vm.runInContext('loadScenePack(SCENE_PACKS[0].id)', c);
  assert.equal(vm.runInContext("$('pack-status').textContent", c), 'Sahne paketi açılamadı.');
  // Kendi yazdığımız açıklama olduğu gibi kalır.
  c.big = { name: 'dizi.srt', size: 3 * 1024 * 1024, arrayBuffer: async () => new ArrayBuffer(0) };
  await vm.runInContext('handleFile(big)', c);
  assert.match(vm.runInContext("$('upload-message').textContent", c), /2 MB/);
});

test('bozuk paylaşım bağlantısı Türkçe açıklanır; son çalışma yine açılır', async () => {
  const lines = Array.from({ length: 450 }, (_, i) => ({ start: i * 4, end: i * 4 + 3, text: `Line ${i} ends here.` }));
  const session = { id: 'x', fileName: 'long.srt', updatedAt: 5, current: 7, visited: [7], cues: lines, rawCues: lines, combined: false, bookmarks: [], translations: [] };
  for (const token of ['abc', '', '!!!', 'A'.repeat(17000)]) {
    let address = '';
    const c = withDom(app({ 'altsatir-session-v1': JSON.stringify(session) }, {
      requestAnimationFrame: fn => setTimeout(fn, 0),
      location: { origin: 'https://altsatir.vercel.app', pathname: '/', search: '', hash: `#s=${token}` },
      history: { replaceState(_state, _title, url) { address = url; } }
    }));
    await vm.runInContext('consumeSharedSceneHash()', c);
    await new Promise(resolve => setTimeout(resolve, 150));
    assert.match(vm.runInContext("$('undo-label').textContent", c), /^Paylaşılan sahne açılamadı\. Bağlantı eksik kopyalanmış olabilir/, token.slice(0, 5));
    assert.equal(vm.runInContext('undoTimer', c), null, 'kullanıcı okumadan uyarı kaybolmamalı');
    assert.equal(address, '/', 'yenileyince aynı uyarı çıkmamalı');
    assert.equal(vm.runInContext('state.english?.length', c), 450);
    assert.equal(vm.runInContext('state.current', c), 7);
  }
});

test('mesajda bağlantının sonuna yapışan nokta ya da parantez sahneyi bozmaz', async () => {
  const c = withDom(app());
  const { token } = await c.StudyTools.encodeSharedScene({ title: 'Kısa Sahne', enCues: [{ start: 1, end: 3, text: 'Did you get the file?' }] });
  for (const extra of ['.', ').', '%20', '&utm_source=x']) {
    const opened = withDom(app({}, {
      location: { origin: 'https://altsatir.vercel.app', pathname: '/', search: '', hash: `#s=${token}${extra}` },
      history: { replaceState() {} }
    }));
    await vm.runInContext('consumeSharedSceneHash()', opened);
    assert.equal(vm.runInContext('state.english?.[0].text', opened), 'Did you get the file?', extra);
  }
});

test('YouTube adresi https:// olmadan da tanınır, tanınmayan adres sessizce atılmaz', async () => {
  const id = 'dQw4w9WgXcQ';
  const c = withDom(app());
  for (const address of [`youtube.com/watch?v=${id}`, `www.youtube.com/watch?v=${id}&t=30s`, `m.youtube.com/shorts/${id}`, `youtu.be/${id}?si=abc`, ` https://youtu.be/${id} `]) {
    assert.equal(c.StudyTools.extractYouTubeVideoId(address), id, address);
  }
  for (const address of ['', 'youtube.com', `evil.example/watch?v=${id}`, `youtube.com.evil.example/watch?v=${id}`, `javascript:alert("${id}")`, 'Hello there my friend']) {
    assert.equal(c.StudyTools.extractYouTubeVideoId(address), '', address);
  }

  c.timed = '0:02 We need a backup plan.\n0:06 Stay calm and listen.';
  const message = () => vm.runInContext("$('paste-message').textContent", c);
  await vm.runInContext("handlePastedText(timed, '', '', 'https://vimeo.com/123456')", c);
  assert.equal(vm.runInContext('state.english', c), null, 'adres tanınmadan sahne açılmamalı');
  assert.match(message(), /^YouTube bağlantısı tanınmadı\./);

  await vm.runInContext(`handlePastedText(timed, '', '', 'youtube.com/watch?v=${id}')`, c);
  assert.equal(vm.runInContext('state.youtubeVideoId', c), id);
  assert.equal(vm.runInContext('state.english.length', c), 2);
});

test('zaman bilgisi olmayan metne YouTube videosu eklenemezse kullanıcıya söylenir', async () => {
  const c = withDom(app());
  await vm.runInContext("handlePastedText('We need a backup plan.\\nStay calm and listen.', '', '', 'https://youtu.be/dQw4w9WgXcQ')", c);
  assert.equal(vm.runInContext('state.english.length', c), 2);
  assert.equal(vm.runInContext('state.youtubeVideoId', c), '');
  assert.match(vm.runInContext("$('undo-label').textContent", c), /^YouTube videosu eklenmedi: metinde zaman bilgisi yok\./);
});

test('yapıştırılan Türkçe metin İngilizce diye açılmaz', async () => {
  const plain = 'Merhaba, nasılsın?\nBugün hava çok güzel.\nHaydi dışarı çıkalım.';
  const srt = '1\n00:00:01,000 --> 00:00:03,000\nBunu neden yaptın?\n\n2\n00:00:04,000 --> 00:00:06,000\nBaşka çarem yoktu, değil mi?\n';
  for (const text of [plain, srt]) {
    const c = withDom(app());
    c.text = text;
    await vm.runInContext('handlePastedText(text)', c);
    assert.equal(vm.runInContext('state.english', c), null);
    assert.match(vm.runInContext("$('paste-message').textContent", c), /^Bu metin Türkçe görünüyor\./);
    // Yanlış tanındıysa yol kapanmaz: aynı metinle ikinci basışta açılır.
    await vm.runInContext('handlePastedText(text)', c);
    assert.ok(vm.runInContext('state.english.length', c) >= 2);
    assert.doesNotMatch(vm.runInContext("$('paste-message').textContent", c), /Türkçe görünüyor/, 'metin açılınca eski uyarı kalmamalı');
  }

  const swapped = withDom(app());
  swapped.tr = plain;
  await vm.runInContext("handlePastedText(tr, '', 'Hello, how are you?\\nThe weather is very nice today.\\nCome on, let us go out.')", swapped);
  assert.equal(vm.runInContext('state.english[0].text', swapped), 'Hello, how are you?');
  assert.match(vm.runInContext('state.turkishMatches[0]', swapped), /Merhaba/);

  const fine = withDom(app());
  await vm.runInContext("handlePastedText('We are going to İstanbul with the team, and they will wait for you there.')", fine);
  assert.equal(vm.runInContext('state.english.length', fine), 1, 'Türkçe yer adı geçen İngilizce metin durdurulmamalı');
  const bilingual = withDom(app());
  await vm.runInContext("handlePastedText('Hello there. || Merhaba, nasılsın?\\nLet us go. || Haydi gidelim, çok geç oldu.')", bilingual);
  assert.equal(vm.runInContext('state.english.length', bilingual), 2);
});

test('paylaş menüsünden gelen metin açılamazsa metin ve açıklaması yapıştırma sekmesinde görünür', async () => {
  const text = 'Merhaba, nasılsın?\nBugün hava çok güzel.';
  const share = async record => {
    const store = new Map([['altsatir-pending-share-v1', { createdAt: Date.now(), files: [], ...record }]]);
    const c = withDom(app({}, {
      indexedDB: makeMockIndexedDb(store),
      location: { origin: 'https://altsatir.vercel.app', pathname: '/index.html', search: '?shared=1', protocol: 'https:', hostname: 'altsatir.vercel.app' },
      history: { replaceState() {} }
    }));
    await new Promise(resolve => setTimeout(resolve, 40));
    return c;
  };
  const turkish = await share({ title: 'Notum', text, url: '' });
  assert.equal(vm.runInContext('state.english', turkish), null);
  assert.equal(vm.runInContext("$('paste-input').value", turkish), text);
  assert.equal(vm.runInContext("$('paste-title').value", turkish), 'Notum');
  assert.match(vm.runInContext("$('paste-message').textContent", turkish), /Türkçe görünüyor/);
  assert.equal(vm.runInContext("$('panel-paste').classList.contains('hidden')", turkish), false);

  // Paylaşılan sayfanın adresi YouTube değilse metin yine açılır.
  const page = await share({ title: 'Lyrics', text: 'We need a backup plan.\nStay calm and listen.', url: 'https://example.com/story' });
  assert.equal(vm.runInContext('state.english.length', page), 2);
});

/** Cümlede * ile işaretlenen kelimeye dokununca kartın yazacağı açıklama: kalıp, konuşma biçimi, bağlam, sözlük sırasıyla. */
function cardMeaning(c, marked) {
  c.__marked = marked;
  return vm.runInContext(`(() => {
    const at = __marked.indexOf('*');
    const text = __marked.replace('*', '');
    const idiom = findIdiomMatches(text).find(m => at >= m.startOffset && at <= m.endOffset);
    const word = [...text.matchAll(wordPattern)].find(m => m.index === at)[0];
    return idiom?.meaning || spokenForms[normalizeWord(word)]?.meaning || StudyTools.contextMeaning(word, text, at) || StudyTools.dictionaryLookup(word)?.meaning || '';
  })()`, c);
}
test('kelime kartı cümledeki anlamı gösterir: "save my son" biriktirmek, "in order to" arıza değildir', () => {
  const c = app();
  const cases = [
    ['*Save my son!', /kurtar/, /birik/], ['Can you *save my marriage?', /kurtar/, /birik/], ["I'm *saving money for a car.", /birik/, /kurtar/], ['*Save me a seat.', /ayır|sakla/, /kurtar/], ['It will *save us time.', /tasarruf|kazandır/, /kurtar/],
    ['In *order to survive, we must fight.', /için|amac/, /arıza|sipariş/], ['She got a restraining *order against him.', /karar/, /arıza|sipariş/], ['The elevator is out of *order.', /bozuk|arıza/, /sipariş/], ["That's an *order!", /emir/, /sipariş/],
    ["I'd like to *order a pizza.", /sipariş/, /emir/], ['Thanks for the *company.', /eşlik|arkadaş/, /şirket/], ["We've got *company.", /misafir/, /şirket/], ['He started his own *company.', /şirket/, /misafir/],
    ["Don't *bother me now.", /rahatsız/, /zahmet/], ["Don't *bother calling.", /zahmet/, /rahatsız/], ["We can't *afford a new car.", /para|güc/, /göze/], ["We can't *afford to make mistakes.", /göze/, /para/],
    ["He's *running for mayor.", /aday/, /koş/], ['She *runs a restaurant in town.', /yönet|işlet/, /koş/], ['My nose is *running.', /ak/, /koş/], ['He *ran five miles.', /koş/, /yönet/],
    ["You'll *catch a cold.", /hasta|kap/, /yakala/], ["What's the *catch?", /bit yeniği/, /yakala/], ['I have a plane to *catch.', /yetiş|bin/, /yakala/], ["I didn't *catch your name.", /duy|anla/, /yakala/], ['The police *caught him last night.', /yakala/, /bit yeniği/],
    ['I just *turned thirty.', /yaş/, /çevir/], ['Whose *turn is it?', /sıra/, /dön/], ['The leaves *turned red.', /dönüş|olmak/, /sıra/], ['My heart is *beating so fast.', /at/, /yen|döv/], ['They *beat him with a bat.', /döv/, /yen/],
    ["What's the *point?", /amaç|anlam/, /puan/], ['He *pointed the gun at me.', /doğrult|göster/, /puan/], ['We lost by two *points.', /puan/, /doğrult/], ["That's a good *point.", /doğru|yerinde|haklı/, /puan/],
    ["You're all *set.", /hazır/, /kur/], ['The sun is *setting.', /bat/, /kur/], ['*Cover me!', /koru/, /kapak/], ['Her face is on the *cover of every magazine.', /kapak/, /koru/], ['You *blew your chance.', /berbat|kaçır|mahvet/, /üfle/],
    ["It's gonna *blow!", /patla/, /üfle/], ['He died from a *blow to the head.', /darbe/, /üfle/], ['Are you *hitting on me?', /asıl|kur yap/, /vur/], ['The song was a big *hit.', /başarı|tutan/, /vur/], ['They announced budget *cuts.', /kesinti/, /yara/],
    ['I want to *clear my name.', /akla|temiz/, /net/], ['The coast is *clear.', /temiz|güven/, /net/], ['Is that *clear?', /açık|net/, /temiz/], ['The phone went *dead.', /çalış|bit/, /ölü/], ["I'm *dead serious.", /tam|son derece/, /ölü/],
    ["We've got a *flat tire.", /patlak|inik/, /daire/], ['She rents a *flat in London.', /daire/, /patlak/], ["I think we're *lost.", /kaybol|yol/, /kaybet/], ['I *lost my job.', /kaybet/, /kaybol/], ["We're *throwing a party.", /ver|düzenle/, /fırlat/],
    ['*Count Dracula lives there.', /kont/i, /say/], ["That doesn't *count.", /geçerli|önem/, /kont/], ["I *figured you'd be here.", /düşün|tahmin|san/, /vücut/], ['She has a great *figure.', /vücut|endam/, /rakam/],
    ['I heard a *shot.', /atış|silah/, /iğne/], ['The doctor gave me a *shot.', /iğne|aşı/, /ateş/], ['Two *shots of tequila, please.', /kadeh|içki/, /ateş/], ["This is my only *shot.", /şans|deneme/, /ateş/], ['She filed a *suit against the hospital.', /dava/, /elbise/],
    ['He gave me a *ring.', /yüzük/, /şebeke/], ['The phone is *ringing.', /çal/, /yüzük/], ['School starts in the *fall.', /sonbahar/, /düş/], ['I *fell off the roof.', /düş/, /sonbahar/], ['The boy fell down a *well.', /kuyu/, /iyi/], ["*Well, I don't know.", /şey|eh/, /kuyu/],
    ["Did you sleep *well?", /iyi/, /kuyu/], ['Can we get the *check, please?', /hesap/, /kontrol/], ['He wrote me a *check.', /çek/, /kontrol/], ['My father *passed last year.', /vefat|öl/, /uzat/], ['*Pass the salt, please.', /uzat|ver/, /vefat/],
    ['Somebody *planted that gun.', /yerleştir|koy/, /bitki/], ['He works at the power *plant.', /santral|fabrika/, /bitki/], ['Have you seen the latest *issue of Vogue?', /sayı/, /sorun/], ['The police *issued a statement.', /çıkar|yayım|ver/, /sayı/],
    ["He's in a *state of shock.", /hâl|durum/, /eyalet/], ['He fled the *state.', /eyalet/, /durum/], ['A *party of four, please.', /grup|kişi/, /siyasi/], ["You're on the right *track.", /yol/, /parça/], ['Stay off the *tracks!', /ray/, /parça/],
    ["You're *grounded!", /ceza/, /toprak/], ['On what *grounds?', /gerekçe/, /toprak/], ['The judge gave him a light *sentence.', /ceza|hüküm/, /cümle/], ["You didn't let me finish my *sentence.", /cümle/, /ceza/], ["We're not on speaking *terms.", /ara|ilişki/, /dönem/],
    ['*Copy that.', /anlaşıldı/, /kopya/], ['*Freeze!', /kıpırda/, /don/], ['Of *course!', /elbette|tabii/, /ders/], ['What *about you?', /ya|ne dersin/, /yaklaşık/], ['*Come on, we are late!', /hadi/, /gelmek/],
    ["I'm *running late.", /gecik|geç kal/, /koş/], ["We're *running low on gas.", /azal|tüken/, /koş/], ['My card went *missing.', /kayıp/, /özle/], ["You don't know what you're *missing.", /kaçır/, /kayıp/], ['I *meant to call you.', /iste|niyet/, /kaba/],
    ['We *checked into the hotel.', /giriş/, /kontrol/], ['We made *up our minds.', /karar/, /barış/], ['Lock the door on your *way out.', /çıkarken/, /yolda/], ['He showed up in a chicken *suit.', /kostüm/, /takım/]
  ];
  const wrong = cases.map(([marked, right, other]) => [marked, cardMeaning(c, marked), right, other]).filter(([, shown, right, other]) => !right.test(shown) || other.test(shown)).map(([marked, shown]) => `${marked} → ${shown}`);
  assert.deepEqual(wrong, []);
});
test('en sık geçen küçük sözcükler cümledeki işiyle açıklanır: "have to" sahip olmak, "at all" hepsi, "going to" gitmek değildir', () => {
  const c = app();
  const cases = [
    ['I *have to go.', /zorunda/, /sahip/], ["We *had to run.", /zorunda/, /sahip/], ['*Have you seen my keys?', /geçmiş zaman/, /sahip/], ['They *had never met.', /geçmiş zaman/, /sahip/], ['I *have two kids.', /sahip/, /zorunda|geçmiş/], ['You *have tired eyes.', /sahip/, /geçmiş/],
    ['We *had dinner together.', /yemek/, /sahip/], ['*Have a nice day.', /geçir/, /sahip/], ['*Have fun!', /eğlen/, /sahip/], ['What does this *have to do with me?', /ilgi/, /zorunda/], ["I've *got to run.", /zorunda/, /almak/], ["I've *got a plan.", /sahip/, /zorunda/], ['I *got a letter today.', /almak/, /zorunda/],
    ["I'm *going to kill him.", /-ecek/, /gitmek/], ["They're *going to demolish the house.", /-ecek/, /gitmek/], ["I'm *going to Paris.", /gitmek/, /-ecek/], ["We're *going to the store.", /gitmek/, /-ecek/], ["It's not *going to work.", /-ecek/, /gitmek/], ["I'm *going to work, bye.", /gitmek/, /-ecek/],
    ["I don't like it at *all.", /hiç/, /hepsi/], ['Look *at all that money.', /-de/, /hiç/], ["It's *up to you.", /kalmış/, /yukarı/], ['He walked right *up to me.', /yukarı/, /kalmış/], ['What are you *up to?', /işler/, /yukarı/], ["Time's *up!", /bitmiş/, /yukarı/], ['Were you *up all night?', /uyanık|ayakta/, /yukarı/],
    ['Is it *over?', /bitmiş/, /üzerinde/], ['Come *over here.', /bu taraf/, /üzerinde/], ['He jumped *over the wall.', /üzerinde/, /bu taraf/], ['It cost *over a thousand dollars.', /fazla/, /üzerinde/], ["There's blood *all over the floor.", /her yer/, /hepsi/], ['I have Monday *off.', /izin/, /kapalı/], ["The deal's *off!", /iptal/, /uzakta/],
    ['Is the TV *on?', /açık/, /üzerinde/], ['Drinks are *on me!', /benden/, /üzerinde/], ["There's something *on you.", /üzerinde/, /benden|açık/], ["I'm *in.", /katıl/, /içinde/], ['The trouble we are *in is bad.', /içinde/, /katıl/], ["They're *after us!", /peşinde/, /sonra/], ['Come in *after me.', /sonra/, /^peşinde/],
    ["I'm *through with you.", /bitir/, /içinden/], ["We're *out of time.", /bitmiş/, /dışarı/], ['He fell *out of bed.', /dışarı/, /tüken/], ['I lost my job because *of you.', /yüzünden/, /-nin/], ['*Of course not.', /elbette/, /-nin/], ["I've been waiting *for hours.", /süre/, /için/], ['This is *for my son.', /için/, /süreyle/],
    ['I live *by myself.', /tek başına/, /tarafından/], ['Finish it *by tomorrow.', /kadar/, /tarafından/], ['He was shot *by a cop.', /tarafından/, /^-e kadar/], ["It's *way too late.", /çok/, /yol/], ["There's no *way out of here.", /yol/, /epey/], ["She's *even prettier.", /daha/, /bile/], ["Now we're *even.", /ödeş/, /bile/], ["I don't *even know her.", /bile/, /daha da/],
    ['*See you later.', /görüş/, /anla/], ['Oh, I *see.', /anla/, /görüş/], ['I want to *see you.', /görmek/, /görüşürüz/], ['Are you *seeing anyone?', /flört/, /görmek/], ['Let me *know.', /haber/, /tanımak/], ['It is, you *know, complicated.', /hani/, /tanımak/], ["I can't *help it.", /elinde/, /yardım/], ["I can't *help you.", /yardım/, /elinde/],
    ['Is anybody *hurt?', /yara/, /incitmek/], ["I'm *tired of waiting.", /bık/, /yorgun/], ['Who the *hell is that?', /vurgu/, /cehennem/], ['Go to *hell!', /cehennem/, /vurgu/], ["I'd *like a coffee.", /iste/, /gibi/], ["I'd *love to.", /iste/, /aşk/], ['*There are two guards.', /^var/, /orada/], ['I was *there a year ago.', /orada/, /^var/],
    ['She *no longer loves me.', /artık/, /hayır/], ['*No one saw us.', /kimse/, /hayır/], ["You're the *one who called.", /kişi/, /^bir,/], ["That's the *one rule here.", /bir/, /kişi/], ['What *time is it?', /saat/, /kez/], ['Next *time, knock.', /kez/, /saat/], ['I need more *time.', /zaman/, /^kez|^saat/], ["He's ten *times stronger.", /kat/, /zaman/],
    ["What's *wrong with you?", /sorun|ters/, /haksız/], ["You're *wrong.", /yanlış|haksız/, /sorun/], ["There's a *chance he's lying.", /ihtimal/, /fırsat/], ['Give me a *chance to explain.', /şans/, /olasılık/], ['*So do I.', /öyle/, /bu yüzden/], ['*So do you want to come?', /bu yüzden/, /so do I/], ['I *do love you.', /gerçekten/, /etmek/], ['*Do you know him?', /yardımcı/, /etmek/], ["I'll *do it.", /yapmak/, /yardımcı/],
    ['He *kept talking.', /devam/, /sakla/], ['*Keep the change.', /tutmak|sakla/, /devam/], ['They hate each *other.', /birbir/, /diğer/], ['The *other guy left.', /diğer/, /birbir/], ['I *mean it!', /ciddi/, /anlamına/], ["What do you *mean it's gone?", /kastet/, /ciddi/], ['*No matter what happens, run.', /hayır|hiçbir/, /önem/], ['No *matter what happens, run.', /olursa olsun/, /önem/]
  ];
  const wrong = cases.map(([marked, right, other]) => [marked, cardMeaning(c, marked), right, other]).filter(([, shown, right, other]) => !right.test(shown) || other.test(shown)).map(([marked, shown]) => `${marked} → ${shown}`);
  assert.deepEqual(wrong, []);
});
test('kısaltılan kelime ipucunda parantez açık kalmaz', () => {
  const c = app();
  const hint = text => c.StudyTools.offlineSentenceGlossary(text).map(item => item.meaning).join(' | ');
  assert.match(hint('Ring twice.'), /çalmak \(zil, telefon\)/);
  const open = [...c.CORE_DICTIONARY.keys()].filter(word => word.length > 2).map(word => c.StudyTools.offlineSentenceGlossary(word)[0]?.meaning || '').filter(meaning => meaning.split('(').length !== meaning.split(')').length);
  assert.deepEqual(open, []);
});
test('cümle yetmiyorsa sözlük satırı kelimenin filmde sık geçen bütün anlamlarını yazar', () => {
  const c = app();
  const senses = {
    catch: ['yakalamak', 'yetişmek', 'duymak', 'bit yeniği'], dead: ['ölü', 'bitmiş'], hard: ['zor', 'sert', 'sıkı'], shot: ['atış', 'deneme', 'iğne', 'içki', 'çekim'], check: ['kontrol etmek', 'hesap', 'çek'], figure: ['düşünmek', 'rakam', 'vücut'],
    pass: ['geçmek', 'uzatmak', 'giriş kartı'], cover: ['örtmek', 'kapak', 'korumak'], blow: ['üflemek', 'patlamak', 'darbe'], lost: ['kaybetti', 'kaybolmuş'], closed: ['kapalı'], missing: ['kayıp', 'özlemek'], lead: ['ipucu'], wire: ['mikrofon'], order: ['sipariş', 'emir', 'sıra']
  };
  const missing = Object.entries(senses).flatMap(([word, list]) => list.filter(sense => !c.StudyTools.dictionaryLookup(word).meaning.includes(sense)).map(sense => `${word}: ${sense}`));
  assert.deepEqual(missing, []);
});
test('aynı kelime cümlede iki kez geçiyorsa kart dokunulan kelimeyi açıklar', () => {
  const c = withDom(app());
  const open = (text, offset, word) => {
    c.__line = { text, offset, word };
    vm.runInContext(`
      state.rawCues = [{ start: 0, end: 3, text: __line.text }];
      rebuildEnglishCues(false);
      state.current = 0;
      selectWord(0, __line.offset, __line.word, 0, false);
    `, c);
    return vm.runInContext('$("popover-meaning").textContent', c);
  };
  const shoe = 'I left my left shoe here.';
  assert.match(open(shoe, 2, 'left'), /bırak/);
  assert.equal(open(shoe, 10, 'left'), 'sol');
  const good = 'Well, I am not feeling well.';
  assert.match(open(good, 0, 'Well'), /şey|eh/);
  assert.match(open(good, 23, 'well'), /^iyi/);
});
test('sık fiil kalıpları tanınır: "turn off" kapatmak, "look for" aramak, "get out" çıkmaktır', () => {
  const c = app();
  const cases = [
    ['*Turn off the light.', /kapat|söndür/], ['Can you turn it *off?', /kapat|söndür/], ['*Turn on the TV.', /aç/], ['What are you *looking for?', /aramak/], ['What does he *look like?', /görün|benze/], ['*Leave me alone!', /rahat bırak/], ['*Get out of my house!', /çık|defol/],
    ['*Get off me!', /kalk|in|çekil/], ['*Get away from her!', /uzak|kaç/], ['*Get down!', /eğil|yat|in/], ['You *made it!', /başar|yetiş/], ['I *screwed up.', /berbat|batır/], ['He *asked me out.', /çıkma teklif/], ['Did you *hit on her?', /asıl|kur yap/],
    ['*Settle down, class.', /sakin/], ['They *called it off.', /iptal/], ["Don't *mess with me.", /bulaş|uğraş/], ["Stop *picking on him.", /sataş|uğraş/], ['*Put it down slowly.', /bırak/], ['Did you *hear from him?', /haber/], ['*Knock it off!', /kes/], ["I don't *feel like dancing.", /canı iste/]
  ];
  assert.deepEqual(cases.map(([marked, right]) => [marked, cardMeaning(c, marked), right]).filter(([, shown, right]) => !right.test(shown)).map(([marked, shown]) => `${marked} → ${shown}`), []);
});
test('düz kullanım kalıp sanılmaz: "what kind of" biraz, "get over here" atlatmak, "put it on the table" giymek değildir', () => {
  const c = app();
  const found = text => [...vm.runInContext(`findIdiomMatches(${JSON.stringify(text)}).map(m => m.canonical)`, c)];
  const literal = [
    ['What kind of man are you?', 'kind of'], ['This is the kind of thing I hate.', 'kind of'], ['What sort of music do you like?', 'sort of'], ["We're going on a trip.", 'go on'], ['Are you going on vacation?', 'go on'], ['Get over here!', 'get over'],
    ['Put it on the table.', 'put on'], ['Put them on my desk.', 'put on'], ['Take it off the list.', 'take off'], ["I'm used to it.", 'used to'], ["It's so far away.", 'so far'], ['Look into my eyes.', 'look into'], ['He looked out the window.', 'look out'],
    ['Look up at the sky.', 'look up'], ['I ran into the kitchen.', 'run into'], ['Check in the kitchen.', 'check in'], ['He was sitting in the dark.', 'in the dark'], ['Put your hands up in the air!', 'up in the air'], ['Would you like a piece of cake?', 'piece of cake'],
    ['The meeting will be held on Monday.', 'hold on'], ["There's a painting hanging on the wall.", 'hang on'], ['I work on Sundays.', 'work on'], ['They broke down the door.', 'break down'], ['I have a coupon for good shoes.', 'for good'], ['We walked through the park.', 'walk through'],
    ['Go through the door on your left.', 'go through'], ['Come over here.', 'come over'], ['See through the window.', 'see through'], ['We had better food at home.', 'had better'], ['He made a deal with the devil.', 'deal with'], ['The lights came on.', 'come on'], ['Get off at the next stop and turn off the road.', 'turn off'],
    ["That's very kind of you.", 'kind of'], ['He climbed back up the ladder.', 'back up'], ['Can you bring me up to speed?', 'bring up'], ['We were left out of the loop.', 'leave out'],
    ['So what do we do now?', 'so what'], ["That's not too bad.", 'too bad'], ['Wait for a minute.', 'wait for'], ['Vegetables are good for you.', 'good for you'], ['Is Friday good for you?', 'good for you'], ["I guess what he says is true.", 'guess what'], ['He wears a ring on the other hand.', 'on the other hand'],
    ["They're all the same.", 'all the same'], ["It's been so long.", 'so long'], ['He stood up against the wall.', 'up against'], ['Do you know what this is?', 'you know what'], ['You might as well sit down.', 'as well'], ['Who knows about this?', 'who knows'], ['Now that was fun!', 'now that'], ["There's no more milk.", 'no more'],
    ['Put your hands behind your back.', 'behind your back'], ['You sleep on your side of the bed.', 'on your side'], ['We have all the time in the world.', 'all the time'], ['He stood in the middle of the road.', 'in the middle of'], ['Is there life on earth?', 'on earth'], ['I had a car just like that one.', 'just like that'], ['Stop turning the lights on and off.', 'on and off']
  ];
  assert.deepEqual(literal.filter(([text, phrase]) => found(text).includes(phrase)).map(([text]) => text), []);
  const real = [
    ["I'm kind of tired.", 'kind of'], ['Please go on.', 'go on'], ["What's going on here?", 'go on'], ["You'll get over it.", 'get over it'], ['She never got over him.', 'get over'], ['Put it on, it suits you.', 'put on'], ['Take it off.', 'take off'], ['I used to live here.', 'used to'],
    ['So far, so good.', 'so far'], ["We're looking into it.", 'look into'], ['Look out!', 'look out'], ['Look it up online.', 'look up'], ['I ran into an old friend.', 'run into'], ["I'll check in with you later.", 'check in'], ["Don't keep me in the dark.", 'in the dark'],
    ['Our plans are still up in the air.', 'up in the air'], ['The test was a piece of cake.', 'piece of cake'], ['Hold on a second.', 'hold on'], ['Hang on!', 'hang on'], ["We're working on it.", 'work on'], ['My car broke down.', 'break down'], ["He's gone for good.", 'for good'],
    ["You don't know what I'm going through.", 'go through'], ['Do you want to come over tonight?', 'come over'], ['You had better go.', 'had better'], ["I'll deal with him later.", 'deal with'], ['Come on!', 'come on'], ['Walk me through it again.', 'walk through'], ['Back up, please!', 'back up'], ["Don't leave me out.", 'leave out'],
    ['So what?', 'so what'], ["Too bad you can't come.", 'too bad'], ['Wait for me!', 'wait for'], ['Good for you!', 'good for you'], ['Guess what!', 'guess what'], ['On the other hand, he may be right.', 'on the other hand'], ['All the same, be careful.', 'all the same'], ['So long, old friend.', 'so long'],
    ["You don't know what you're up against.", 'up against'], ['You know what? I quit.', 'you know what'], ['I want one as well.', 'as well'], ['Who knows?', 'who knows'], ["Now that you're here, sit down.", 'now that'], ['No more lies!', 'no more'], ["He's been talking behind your back.", 'behind your back'], ["I'm on your side.", 'on your side'],
    ['He lies all the time.', 'all the time'], ["I'm in the middle of something.", 'in the middle of'], ['What on earth are you doing?', 'on earth'], ['He left, just like that.', 'just like that'], ['We dated on and off for years.', 'on and off'], ['I know it by heart.', 'by heart'], ['At ease, men.', 'at ease'], ["He's up to something.", 'up to something'], ['She fell in love with him.', 'fall in love'], ['Suit yourself.', 'suit yourself'], ['Keeping the rest of the crew in the dark could backfire.', 'in the dark'], ['Could you walk through the onboarding screens for the demo?', 'walk through'], ['We ran out of milk.', 'run out of'], ['Time is running out.', 'run out']
  ];
  assert.deepEqual(real.filter(([text, phrase]) => !found(text).includes(phrase)).map(([text]) => `${text} ${found(text)}`), []);
});
test('çok anlamlı kelimenin anlamı yanındaki sözcüklerden seçilir, cümlenin başka yerindeki kelimeden değil', () => {
  const c = app();
  const cases = [
    ['right', 'You’re right, I left my keys at home.', 'haklı / doğru'], ['right', 'He left right after you did.', 'hemen / tam'], ['right', "Stay right there and don't turn around.", 'hemen / tam'],
    ['right', 'Turn right at the corner.', 'sağ'], ['right', "It's on your right, next to the bank.", 'sağ'], ['right', 'I broke my right arm.', 'sağ'], ['right', 'You came to the right place.', null],
    ['right', 'You have the right to remain silent.', 'hak'], ['right', 'You had no right!', 'hak'], ['rights', 'Read him his rights.', 'hak'], ['right', "It's my turn, right?", 'değil mi'], ['right', 'Is everything all right?', 'iyi / tamam'],
    ['mean', 'Why do you have to be so mean?', 'kaba / kötü davranan'], ['mean', "What did I do? You're mean.", 'kaba / kötü davranan'], ['mean', 'What does this word mean?', 'anlamına gelmek / kastetmek'], ['mean', 'I really mean it.', 'ciddi olmak / içtenlikle söylemek'],
    ['book', 'I left my book on the table.', 'kitap'], ['book', 'I read that book in the hotel.', 'kitap'], ['books', 'Put the books in my room.', 'kitap'], ['book', 'We need to book a hotel room.', 'rezervasyon yapmak'], ['booked', 'I booked a table for two.', 'rezervasyon yapmak'],
    ['watch', 'Show me your watch.', 'kol saati'], ['watch', 'He gave me a gold watch.', 'kol saati'], ['watch', "What are you going to wear? I'll watch.", null], ['watch', 'Let her watch the movie.', 'izlemek'], ['watch', 'Watch your step.', 'dikkat etmek'], ['watch', 'Not on my watch.', 'nöbet'],
    ['break', "Don't break the coffee cup.", 'kırmak'], ['break', 'You will take a fall and break your leg.', 'kırmak'], ['break', 'I need a break from work.', 'mola'], ['break', "It's my lunch break.", 'mola'], ['broke', 'You broke the rules.', 'çiğnemek / bozmak'], ['broke', "I can't pay, I'm broke.", 'parasız'],
    ['charge', "Who's in charge here?", 'sorumluluk / yetki'], ['charge', "I feel like I'm in charge now.", 'sorumluluk / yetki'], ['charge', 'I need to charge my phone.', 'şarj etmek'], ['charged', 'He was charged with murder.', 'suçlamak'], ['charge', 'They charge ten dollars for coffee.', 'ücret almak'],
    ['date', 'Do you have a date today?', 'buluşma / randevu'], ['date', 'We set a date for the wedding dinner.', 'tarih'], ['dating', 'Are you two dating?', 'biriyle çıkmak'],
    ['cold', 'I have a bad cold.', 'soğuk algınlığı'], ['cold', 'Catch the ball, my hands are cold.', null], ['cold', 'Can I have a cold drink?', null],
    ['match', "It's a match. The blood is his.", 'eşleşmek / uymak'], ['match', 'Did you watch the football match?', 'maç'], ['match', 'He lit a match in the dark.', 'kibrit'],
    ['right', 'Make a right at the light.', 'sağ'], ['mean', "He's not mean, he's shy.", 'kaba / kötü davranan'], ['cold', 'Get a cold towel.', null], ['cold', 'I caught a cold last week.', 'soğuk algınlığı'],
    ['line', 'Nurse, start an IV line and draw blood.', 'damar yolu'], ['line', 'Please wait in line.', 'sıra / kuyruk'], ['line', 'The phone line is dead.', 'telefon hattı']
  ];
  const wrong = cases.map(([word, sentence, expected]) => [word, sentence, expected, c.StudyTools.contextMeaning(word, sentence)]).filter(([, , expected, found]) => found !== expected);
  assert.deepEqual(wrong, []);
  assert.match(c.StudyTools.dictionaryLookup('line').meaning, /hat/, 'telefon ve metro hattı da "line"');
});

test('açılışta ilk kayıt, veritabanından daha okunmamış sahneleri silmez', async () => {
  const idb = new Map();
  const [first] = openTabs(1, { idb });
  for (const name of ['one.srt', 'two.srt', 'three.srt']) first.run(openScene(name));
  await settleTabs();
  // Yerel kopyada yalnız son çalışma kalmış: tarayıcı kaydı doluydu.
  const [next] = openTabs(1, { idb, initial: { 'altsatir-session-v1': JSON.stringify(idb.get('altsatir-session-v1')) } });
  next.run(openScene('four.srt'));
  await settleTabs();
  assert.deepEqual(idb.get('altsatir-shelf-v1').map(item => item.fileName).sort(), ['four.srt', 'one.srt', 'three.srt', 'two.srt']);
  assert.deepEqual(next.get(sceneNames), ['four.srt', 'one.srt', 'three.srt', 'two.srt']);
});

test('bölümler topluca yeniden seçilince öbür bölümlerdeki ilerleme sıfırlanmaz', async () => {
  const c = withDom(app());
  const srt = name => Array.from({ length: 6 }, (_, i) => `${i + 1}\n00:00:${String(i * 5 + 1).padStart(2, '0')},000 --> 00:00:${String(i * 5 + 4).padStart(2, '0')},000\nThis is line number ${i} of ${name}.\n`).join('\n');
  c.season = ['show.S01E01.srt', 'show.S01E02.srt'].map(name => ({ name, size: 900, arrayBuffer: async () => new TextEncoder().encode(srt(name)).buffer }));
  await vm.runInContext('handleSubtitleFiles(season)', c);
  vm.runInContext(`
    openShelfScene(sceneShelf.find(item => item.fileName === 'show.S01E02.srt').id);
    selectLine(4, false);
    toggleBookmark(2);
    saveSession();
  `, c);
  await vm.runInContext('handleSubtitleFiles(season)', c);
  assert.equal(vm.runInContext('fileName', c), 'show.S01E01.srt');
  const second = vm.runInContext(`sceneShelf.find(item => item.fileName === 'show.S01E02.srt')`, c);
  assert.equal(second.current, 4);
  assert.deepEqual([...second.bookmarks], [2]);
  assert.ok(second.visited.includes(4));
});

test('sekme değiştirilince bekleyen ilerleme hemen kaydedilir', () => {
  const tabs = openTabs(1);
  const [a] = tabs;
  a.run(openScene('one.srt'));
  a.run('selectLine(4, false);');
  assert.equal(tabs.stored('altsatir-session-v1').current, 0);
  a.hide();
  assert.equal(tabs.stored('altsatir-session-v1').current, 4);
});

const clearEverything = `$('clear-all-data').listeners.click(); $('clear-all-data').listeners.click();`;
const storedNames = (tabs, idb) => ({
  local: tabs.keys().filter(key => key !== 'altsatir-stamp-cleared').sort(),
  database: [...idb.entries()].filter(([, value]) => !Array.isArray(value) || value.length).map(([key]) => key).sort()
});

test('tüm verileri silmek sitenin çevrimdışı kopyasına dokunmaz', async () => {
  const deleted = [];
  const c = withDom(app({}, { caches: { async keys() { return ['altsatir-shell-v27']; }, async delete(key) { deleted.push(key); return true; } } }));
  vm.runInContext(clearEverything, c);
  await settleTabs();
  assert.deepEqual(deleted, [], 'önbellek silinirse site internetsiz açılmaz');
  assert.match(c.document.getElementById('clear-data-status').textContent, /silindi/);
});

test('tüm veriler silinince açık olan öbür sekme de unutur ve hiçbir şeyi geri yazmaz', async () => {
  for (const frozen of [false, true]) {
    const idb = new Map();
    const tabs = openTabs(2, { idb });
    const [a, b] = tabs;
    a.run(addWord('first'));
    a.run(`markWordKnown('alibi'); $('reading-theme').value = 'dark'; saveReadingSettings();`);
    a.run(openScene('one.srt'));
    await settleTabs();
    b.run(openScene('two.srt'));
    b.run('selectLine(3, false);'); // kaydı daha bekliyor
    await settleTabs();
    a.show();
    await settleTabs();

    b.frozen = frozen; // tarayıcı uzun süre arkada kalan sekmeyi dondurur, haber sonradan alınır
    a.run(clearEverything);
    await settleTabs();
    assert.deepEqual(storedNames(tabs, idb), { local: [], database: [] });
    if (frozen) {
      a.run(openScene('fresh.srt'));
      await settleTabs();
      b.frozen = false;
      b.show();
      await settleTabs();
    }
    const kept = frozen ? ['fresh.srt'] : [];
    assert.equal(b.get('vocabulary.length + knownWords.size'), 0);
    assert.deepEqual(b.get(sceneNames), kept);
    assert.equal(b.c.document.documentElement.dataset.theme, 'light');
    if (!frozen) {
      assert.equal(b.get('state.english'), null);
      assert.match(b.get("$('upload-message').textContent"), /başka bir sekmeden silindi/);
    }

    b.run(addWord('second'));
    b.close();
    await settleTabs();
    assert.deepEqual(tabs.stored('altsatir-vocabulary-v1').map(entry => entry.term), ['second']);
    assert.deepEqual((idb.get('altsatir-shelf-v1') || []).map(item => item.fileName), kept);
    assert.equal(tabs.stored('altsatir-session-v1')?.fileName ?? null, kept[0] ?? null);
  }
});

test('sahne açılır açılmaz tüm veriler silinirse süren kayıt sahneyi geri getirmez', async () => {
  const idb = new Map([['altsatir-pending-share-v1', { text: 'yarım kalan paylaşım' }]]);
  const tabs = openTabs(1, { idb });
  const [a] = tabs;
  a.run(openScene('one.srt') + clearEverything);
  await settleTabs();
  assert.deepEqual(a.get(sceneNames), []);
  assert.deepEqual(storedNames(tabs, idb), { local: [], database: [] });
});

test('okunamayan kelime kaydı silindikten sonra yeni kelimeler yeniden saklanır', async () => {
  const tabs = openTabs(1, { initial: { 'altsatir-vocabulary-v1': '{bozuk' } });
  const [a] = tabs;
  a.run(clearEverything);
  await settleTabs();
  a.run(addWord('first'));
  assert.deepEqual(tabs.stored('altsatir-vocabulary-v1').map(entry => entry.term), ['first']);
});

/** Altyazı metnini sitenin okuduğu gibi okur; satırlar [başlangıç, bitiş, metin] olarak döner. */
function readSubtitle(c, content) {
  c.subtitleContent = content;
  const { cues, trCues } = vm.runInContext('parseSubtitles(subtitleContent)', c);
  const milliseconds = seconds => Math.round(seconds * 1000) / 1000;
  const rows = list => list && Array.from(list, cue => [milliseconds(cue.start), milliseconds(cue.end), cue.text]);
  return { cues: rows(cues), trCues: rows(trCues) };
}

/** Her öğesi bir kaydın satırları olan listeyi .srt metnine çevirir; kayıtlar dört saniyede bir başlar. */
const toSrt = (records, startOf = index => index * 4) => records.map((lines, index) => {
  const time = seconds => new Date(seconds * 1000).toISOString().slice(11, 23).replace('.', ',');
  return `${index + 1}\n${time(startOf(index))} --> ${time(startOf(index) + 3)}\n${lines.join('\n')}\n`;
}).join('\n');

const subtitleFile = (name, text) => ({ name, size: text.length, arrayBuffer: async () => new TextEncoder().encode(text).buffer });

test('satır sonları, boş satırları ya da zaman yazımı bozuk altyazı eksiksiz okunur', () => {
  const c = app();
  const srt = [
    '1', '00:00:01,000 --> 00:00:04,000', "I didn't expect to see", 'you here tonight.', '',
    '2', '00:00:05,000 --> 00:00:08,000', '1984', '',
    '3', '00:00:09,000 --> 00:00:12,000', 'Are you going to tell me?', ''
  ].join('\n');
  const expected = [[1, 4, "I didn't expect to see you here tonight."], [5, 8, '1984'], [9, 12, 'Are you going to tell me?']];
  const files = {
    'sağlam dosya': srt,
    'satır sonu CR CR LF': srt.replace(/\n/g, '\r\r\n'),
    'her satırın arası boş': srt.replace(/\n/g, '\n\n'),
    'zamandan sonra boş satır': srt.replace(/(-->.*\n)/g, '$1\n'),
    'cümlenin içinde boş satır': srt.replace('to see\n', 'to see\n\n'),
    'saniyenin kesri yok': srt.replace(/,000/g, ''),
    'virgülden sonra boşluk': srt.replace(/,000/g, ', 000'),
    'kesir iki noktayla ayrılmış': srt.replace(/,000/g, ':000'),
    'ok işareti kısalmış': srt.replace(/-->/g, '–>')
  };
  for (const [damage, content] of Object.entries(files)) assert.deepEqual(readSubtitle(c, content).cues, expected, damage);

  assert.deepEqual(readSubtitle(c, '1\n00:00:05 --> 00:00:05\nRun!\n').cues, [[5, 6, 'Run!']], 'kesirsiz dosyada kısa replik kaybolmamalı');
});

test('bozuk altyazı kaydı ve satır adları komşu repliğin metnine karışmaz', () => {
  const c = app();
  const srt = [
    '1', '00:00:01,000 --> 00:00:04,000', 'First line.', '',
    '2', '00:00:05,000 --> 00:00:08,000', '',
    '3', '00:00:09,000 to 00:00:12,000', 'Unreadable time.', '',
    '00:00:13,000 to 00:00:16,000', 'Unreadable time without a number.', '',
    '5', '00:00:17,000 --> 00:00:20,000', 'Last line.'
  ].join('\n');
  assert.deepEqual(readSubtitle(c, srt).cues, [[1, 4, 'First line.'], [17, 20, 'Last line.']]);

  const vtt = [
    'WEBVTT', '',
    'intro', '00:01.000 --> 00:04.000 align:start position:0%', 'First line.', '',
    'second part', '00:05.000 --> 00:08.000', 'Second line.', '',
    'NOTE yorum', '',
    '00:09.000 --> 00:12.000', 'Last line.', '',
    'NOTE', 'Dosyanın sonundaki yorum.'
  ].join('\n');
  assert.deepEqual(readSubtitle(c, vtt).cues, [[1, 4, 'First line.'], [5, 8, 'Second line.'], [9, 12, 'Last line.']]);
});

test('YouTube otomatik altyazısında kayan satırlar bir kez okunur, gerçek tekrarlar silinmez', () => {
  const c = app();
  const vtt = [
    'WEBVTT', 'Kind: captions', 'Language: en', '',
    '00:00:00.160 --> 00:00:02.470 align:start position:0%', ' ', 'hello<00:00:00.480><c> everyone</c><00:00:01.120><c> welcome</c>', '',
    '00:00:02.470 --> 00:00:02.480 align:start position:0%', 'hello everyone welcome', ' ', '',
    '00:00:02.480 --> 00:00:04.950 align:start position:0%', 'hello everyone welcome', 'to<00:00:02.639><c> my</c><00:00:02.800><c> channel</c>', '',
    '00:00:04.950 --> 00:00:04.960 align:start position:0%', 'to my channel', ' ', '',
    '00:00:04.960 --> 00:00:07.510 align:start position:0%', 'to my channel', 'today<00:00:05.120><c> we</c><00:00:05.440><c> will</c><00:00:05.600><c> cook</c>', ''
  ].join('\n');
  assert.deepEqual(readSubtitle(c, vtt).cues, [[0.16, 2.47, 'hello everyone welcome'], [2.48, 4.95, 'to my channel'], [4.96, 7.51, 'today we will cook']]);

  const shouted = [['No!'], ['No!'], ['No!', 'Stop it!'], ['Stop it!'], ['Where are they?'], ['They are gone.']];
  assert.deepEqual(readSubtitle(c, toSrt(shouted)).cues.map(cue => cue[2]), shouted.map(lines => lines.join(' ')));
});

test('İngilizcesi ve Türkçesi aynı dosyada olan altyazı iki dile ayrılır', () => {
  const c = app();
  const english = [
    ["I didn't expect to see you here tonight."],
    ['We are going to Kadıköy', 'with my brother.'],
    ['Walter!'],
    ['Are you going to tell me what happened?'],
    ['Okay.'],
    ['It is a long story and I am tired.'],
    ['They are all going back to', 'Paris.']
  ];
  const turkish = [
    ['Seni bu gece burada görmeyi beklemiyordum.'],
    ['Kardeşimle Kadıköy’e', 'gidiyoruz.'],
    ['Walter!'],
    ['Bana ne olduğunu anlatacak mısın?'],
    ['Tamam.'],
    ['Uzun hikâye,', 'çok yorgunum.'],
    ['Paris’e dönüyorlar.']
  ];
  const ass = pairs => ['[Script Info]', '[Events]', 'Format: Layer, Start, End, Style, Text',
    ...pairs.map((lines, index) => `Dialogue: 0,0:00:${String(index * 4).padStart(2, '0')}.00,0:00:${String(index * 4 + 3).padStart(2, '0')}.00,Default,${lines.join('\\N{\\fs14}')}`)].join('\n');
  const together = english.map((lines, index) => [...lines, ...turkish[index]]);
  const files = {
    'İngilizce üstte': toSrt(together),
    'Türkçe üstte': toSrt(turkish.map((lines, index) => [...lines, ...english[index]])),
    'aynı anda başlayan iki kayıt': toSrt(english.flatMap((lines, index) => [lines, turkish[index]]), index => Math.floor(index / 2) * 4),
    '.ass dosyası': ass(together)
  };
  const texts = list => list.map((lines, index) => [index * 4, index * 4 + 3, lines.join(' ')]);
  for (const [layout, content] of Object.entries(files)) {
    assert.deepEqual(readSubtitle(c, content), { cues: texts(english), trCues: texts(turkish) }, layout);
  }

  // İki ayrı altyazıdan birleştirilen dosyada kayıtlar aynı anda başlamaz; her kaydın dili kendi sözcüklerinden anlaşılır.
  const [apartEnglish, apartTurkish] = [english, turkish].map(list => list.filter(lines => lines[0] !== 'Walter!'));
  const apart = readSubtitle(c, toSrt(apartEnglish.flatMap((lines, index) => [lines, apartTurkish[index]]), index => Math.floor(index / 2) * 4 + index % 2));
  assert.deepEqual(apart, { cues: texts(apartEnglish), trCues: texts(apartTurkish).map(([start, end, text]) => [start + 1, end + 1, text]) });

  // Bir dilde karşılığı olmayan iki satırlık replik ortadan bölünmez.
  const uneven = [...together, ["I don't know what", "you're talking about."], ['Kimse ne istediğini', 'bilmiyor artık.'], ['I want you to repair the old', 'computer.']];
  const { cues, trCues } = readSubtitle(c, toSrt(uneven));
  assert.deepEqual(cues.slice(7), [[28, 31, "I don't know what you're talking about."], [36, 39, 'I want you to repair the old computer.']]);
  assert.deepEqual(trCues.slice(7), [[32, 35, 'Kimse ne istediğini bilmiyor artık.']]);

  // Dili belirsiz satır, küçük harfle başlıyorsa önceki satırın devamıdır.
  const { cues: [first], trCues: [last] } = readSubtitle(c, toSrt([['We should leave this place in a', 'minute.', 'Hemen buradan ayrılıp eve doğru', 'gitmemiz gerek.'], ...together]));
  assert.deepEqual([first[2], last[2]], ['We should leave this place in a minute.', 'Hemen buradan ayrılıp eve doğru gitmemiz gerek.']);
});

test('tek dilli altyazı iki dile bölünmez', () => {
  const c = app();
  const files = {
    'arada Türkçe konuşulan İngilizce': [["I didn't expect to see you", 'here tonight, my friend.'], ['Şahin and Işık are waiting', 'for you with the others.'], ['What do you want', 'from them?'],
      ['They told me about it.'], ['Şimdi değil, daha sonra görüşürüz.']],
    'Türkçe': [['Seni bu gece burada', 'görmeyi beklemiyordum.'], ['Walter ve Wendy', 'seni bekliyorlar.'], ['Onlardan ne', 'istiyorsun?'], ['Oh my God!']],
    'Almanca': [['Ich weiß nicht, was du', 'für uns tun möchtest.'], ['Wir müssen jetzt', 'nach Hause gehen.'], ['Schöne Grüße an', 'deine Mutter.'], ['Das ist nicht', 'für mich.']]
  };
  for (const [language, records] of Object.entries(files)) {
    const { cues, trCues } = readSubtitle(c, toSrt(records));
    assert.equal(trCues, null, language);
    assert.deepEqual(cues.map(cue => cue[2]), records.map(lines => lines.join(' ')), language);
  }
});

test('iki dilli dosya İngilizcesiyle açılır ve Türkçesi çeviri olarak eşleşir', async () => {
  const record = (en, tr) => [[en, tr], ['Are you going to tell me what happened?', 'Bana ne olduğunu anlatacak mısın?'], ['We should probably sit down first.', 'Muhtemelen önce oturmalıyız.']];
  const one = toSrt(record("I didn't expect to see you here.", 'Seni burada görmeyi beklemiyordum.'));
  const two = toSrt(record('That is not what they told me.', 'Bana böyle söylemediler.'));
  const study = c => vm.runInContext('({ fileName, english: state.english?.map(cue => cue.text)[0], turkish: state.turkishMatches?.[0] })', c);
  const opened = (fileName, english, turkish) => ({ fileName, english, turkish });
  const same = (actual, expected, message) => assert.deepEqual(JSON.parse(JSON.stringify(actual)), expected, message);

  const single = withDom(app());
  single.file = subtitleFile('one.tr.srt', one);
  await vm.runInContext('handleFile(file)', single);
  same(study(single), opened('one.tr.srt', "I didn't expect to see you here.", 'Seni burada görmeyi beklemiyordum.'), 'tek dosya');

  // Kişinin ayrıca seçtiği Türkçe dosya, dosyanın içindekinin önüne geçer.
  const chosen = withDom(app());
  chosen.file = subtitleFile('one.srt', one);
  chosen.turkish = subtitleFile('tr.srt', toSrt([['Burada olman büyük sürpriz.'], ['Ne oldu, anlatsana.'], ['Önce şöyle oturalım.']]));
  await vm.runInContext('handleTurkishFile(turkish).then(() => handleFile(file))', chosen);
  same(study(chosen), opened('one.srt', "I didn't expect to see you here.", 'Burada olman büyük sürpriz.'), 'ayrıca seçilen Türkçe');

  const several = withDom(app());
  several.files = [subtitleFile('one.srt', one), subtitleFile('two.srt', two)];
  await vm.runInContext('handleSubtitleFiles(files)', several);
  same(study(several), opened('one.srt', "I didn't expect to see you here.", 'Seni burada görmeyi beklemiyordum.'), 'birlikte seçilen dosyalar');
  same(vm.runInContext("(({ rawCues, turkishRaw }) => [rawCues[0].text, turkishRaw?.[0].text])(sceneShelf.find(item => item.fileName === 'two.srt'))", several),
    ['That is not what they told me.', 'Bana böyle söylemediler.'], 'kitaplığa eklenen dosya');

  const pasted = withDom(app());
  pasted.text = one;
  await vm.runInContext("handlePastedText(text, 'Sahne')", pasted);
  same(study(pasted), opened('Sahne', "I didn't expect to see you here.", 'Seni burada görmeyi beklemiyordum.'), 'yapıştırılan metin');

  const added = withDom(app());
  added.file = subtitleFile('en.srt', toSrt([["I didn't expect to see you here."], ['Are you going to tell me what happened?'], ['We should probably sit down first.']]));
  added.turkish = subtitleFile('one.srt', one);
  await vm.runInContext('handleFile(file).then(() => handleTurkishFile(turkish, true))', added);
  same(study(added), opened('en.srt', "I didn't expect to see you here.", 'Seni burada görmeyi beklemiyordum.'), 'Türkçe altyazı olarak seçilen iki dilli dosya');
});

test('UTF-8 altyazıdaki tek bozuk bayt bütün dosyanın harflerini bozmaz', () => {
  const c = app();
  const text = 'I didn’t expect that… She’s “fine”.';
  const damaged = Buffer.concat([Buffer.from(text, 'utf8'), Buffer.from([0xe2, 0x80]), Buffer.from(' The end.', 'utf8')]);
  assert.equal(c.SubtitleCodec.decode(damaged), `${text}\ufffd The end.`);

  // Windows-1254 metninde yan yana gelen iki bayt yanlışlıkla geçerli UTF-8 gibi görünebilir.
  const windows1254 = Buffer.from([0x47, 0xdc, 0x94, 0x20, 0xfe, 0x65, 0x79, 0x20, 0xfe, 0x75]);
  assert.equal(c.SubtitleCodec.decode(windows1254), 'GÜ” şey şu');
});
