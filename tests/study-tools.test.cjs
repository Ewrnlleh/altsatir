const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
function app() {
  const items = new Map();
  const storage = new Map();
  const element = () => ({ textContent: '', value: '', disabled: false, style: {},
    classList: { add() {}, remove() {}, contains() { return false; } },
    addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; } });
  const context = vm.createContext({ console, setTimeout, clearTimeout, TextEncoder, URL,
    document: { body: element(), addEventListener() {}, getElementById(id) { if (!items.has(id)) items.set(id, element()); return items.get(id); } },
    window: { addEventListener() {} }, localStorage: {
      getItem(key) { return storage.get(key) || null; }, setItem(key, value) { storage.set(key, value); }, removeItem(key) { storage.delete(key); }
    } });
  for (const file of ['idioms.js', 'study-tools.js', 'app.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web', file), 'utf8'), context);
  return context;
}
test('deyim çekimleri bulunur, cümle sınırı geçilmez', () => {
  const c = app();
  for (const phrase of ['gave up', 'giving up', 'spilled the beans', 'broke the ice', 'no pain, no gain']) {
    assert.equal(vm.runInContext(`findIdiomMatches(${JSON.stringify(phrase)}).length`, c), 1, phrase);
  }
  assert.equal(vm.runInContext('findIdiomMatches("give. Up").length', c), 0);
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
  vm.runInContext('clearTimeout(saveTimer);clearTimeout(prefetchTimer);state.current=2;state.visited.add(2);saveSession();state.english=null;state.current=0;restoreSession();', c);
  assert.equal(vm.runInContext('state.current', c), 2);
  assert.equal(vm.runInContext('state.english.length', c), 4);
});
