'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const app = read('2027/app.js');
const dataSource = read('2027/data.js');
const data = vm.runInNewContext(dataSource + ';window.OMIKUJI_2027_DATA', { window: {} });
const script = read('script.js');
const resultStart = script.indexOf('const omikujiResults = [');
const resultEnd = script.indexOf('\n];', resultStart) + 3;
const original = vm.runInNewContext(script.slice(resultStart, resultEnd) + ';omikujiResults');

class Element {
  constructor() {
    this.hidden = true;
    this.disabled = false;
    this.value = '';
    this.textContent = '';
    this.children = [];
    this.listeners = {};
    this.classes = new Set();
    this.classList = { add: value => this.classes.add(value), remove: value => this.classes.delete(value) };
  }
  addEventListener(type, callback) { (this.listeners[type] ||= []).push(callback); }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  setAttribute(key, value) { this[key] = value; }
  focus() { this.focused = true; }
  fire(type) { for (const callback of this.listeners[type] || []) callback({ preventDefault() {} }); }
}

function setup({ search = '', randomValue = 0, stored = {} } = {}) {
  const elements = Object.fromEntries([...read('2027/index.html').matchAll(/\bid="([^"]+)"/g)].map(match => [match[1], new Element()]));
  let calls = 0;
  const storage = new Map(Object.entries(stored));
  const context = {
    URLSearchParams,
    window: { location: { search } },
    Math: Object.assign(Object.create(Math), { random: () => { calls++; return randomValue; } }),
    document: { getElementById: id => elements[id], createElement: () => new Element() },
    sessionStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) }
  };
  vm.runInNewContext(dataSource, context);
  vm.runInNewContext(app, context);
  return { elements, storage, randomCalls: () => calls };
}

test('2026年版の54運勢・文章・重みと一致し、認証情報を複製しない', () => {
  assert.equal(data.results.length, 54);
  assert.deepEqual(JSON.parse(JSON.stringify(data.results)), JSON.parse(JSON.stringify(original)));
  assert.equal(Object.hasOwn(data, 'adminPassword'), false);
  assert.doesNotMatch(dataSource, /adminPassword|passwordInput/);
});

test('確定画像37枚の参照先が検証済み上流コミットの画像と一致する', () => {
  const manifest = JSON.parse(read('2027/assets/manifest.json'));
  const lock = JSON.parse(read('2027/assets/source-lock.json'));
  const prefix = `https://raw.githubusercontent.com/${lock.repository}/${lock.commit}/${lock.base_path}`;
  assert.equal(manifest.source_commit, lock.commit);
  assert.match(lock.commit, /^[a-f0-9]{40}$/);
  assert.equal(manifest.items.length, 37);
  assert.equal(manifest.items.filter(card => card.variant === 'normal').length, 24);
  assert.equal(manifest.items.filter(card => card.variant === 'atari').length, 13);
  assert.equal(new Set(manifest.items.map(card => card.full)).size, 37);
  for (const card of manifest.items) {
    assert.match(card.sha256, /^[a-f0-9]{64}$/);
    for (const key of ['src', 'full']) {
      assert.ok(card[key].startsWith(prefix), card[key]);
      const relative = card[key].slice(prefix.length);
      assert.match(lock.files[relative] || '', /^[a-f0-9]{40}$/, card[key]);
      assert.ok(relative.startsWith(card.variant + '/'), card[key]);
    }
  }
});

test('全54結果の重み付き抽選区間の両端で対応する運勢が表示される', () => {
  const total = original.reduce((sum, result) => sum + result.weight, 0);
  let lower = 0;
  for (const result of original) {
    for (const value of [(lower + 0.00001) / total, (lower + result.weight - 0.00001) / total]) {
      const { elements, randomCalls } = setup({ randomValue: value });
      elements.drawBtn.fire('click');
      assert.equal(elements.resultNumber.textContent, `${result.number}番`);
      assert.equal(elements.resultFortune.textContent, result.fortune);
      assert.equal(elements.resultMessage.textContent, result.message);
      assert.equal(elements.resultCard.hidden, false);
      assert.equal(randomCalls(), 1);
      const names = result.god.split('・');
      assert.deepEqual(elements.deityCards.children.map(figure => figure.children[0].children[0].alt.split(' ').slice(1).join(' ')), names);
      assert.ok(elements.deityCards.children.every(figure => figure.children[0].href.includes('/normal/')));
    }
    lower += result.weight;
  }
});

test('一般入口は即座に引ける画面を表示し、連打でも抽選を繰り返さない', () => {
  const { elements, randomCalls, storage } = setup({ stored: { omikuji_auth: 'true', omikuji_mode: 'admin' } });
  assert.equal(elements.omikujiScreen.hidden, false);
  assert.equal(elements.previewNavigation.hidden, true);
  elements.drawBtn.fire('click');
  elements.drawBtn.fire('click');
  assert.equal(randomCalls(), 1);
  assert.equal(elements.drawArea.hidden, true);
  assert.equal(storage.get('omikuji_mode'), 'admin');
  assert.equal(storage.get('omikuji_auth'), 'true');
});

test('2026年版の管理URL・セッションを2027年版では使用しない', () => {
  const { elements, randomCalls } = setup({ search: '?mode=admin', stored: { omikuji_auth: 'true', omikuji_mode: 'admin' } });
  assert.equal(elements.omikujiScreen.hidden, false);
  assert.equal(elements.previewNavigation.hidden, true);
  elements.drawBtn.fire('click');
  assert.equal(randomCalls(), 1);
  assert.doesNotMatch(app, /sessionStorage|localStorage|adminPassword/);
});

test('確認用の入口では全54結果を巡回でき、抽選は行わず範囲外にも進まない', () => {
  const { elements, randomCalls } = setup({ search: '?preview=results' });
  assert.equal(elements.omikujiScreen.hidden, false);
  assert.equal(elements.prevBtn.disabled, true);
  elements.prevBtn.fire('click');
  assert.equal(elements.resultNumber.textContent, '1番');
  for (let i = 0; i < 53; i++) elements.nextBtn.fire('click');
  assert.equal(elements.resultNumber.textContent, '54番');
  assert.equal(elements.nextBtn.disabled, true);
  elements.nextBtn.fire('click');
  assert.equal(elements.previewCounter.textContent, '54 / 54');
  elements.prevBtn.fire('click');
  assert.equal(elements.resultNumber.textContent, '53番');
  assert.equal(randomCalls(), 0);
});

test('終了で結果を閉じ、2026年版のゲームや本番集計コードを読み込まない', () => {
  const { elements } = setup();
  elements.drawBtn.fire('click');
  elements.finishBtn.fire('click');
  assert.equal(elements.finishMessage.hidden, false);
  assert.equal(elements.resultCard.hidden, true);
  const html = read('2027/index.html');
  assert.doesNotMatch(html, /src="(?:\.\.\/)?(?:script|analytics|juniten)\.js/);
  assert.doesNotMatch(html, /powerCharge|countdownArea|gameArea|tapArea/);
  assert.doesNotMatch(app, /fetch\(|Date\.|localStorage/);
});

test('外部の見取り図が読めない場合は既存の見取り図を代替表示する', () => {
  const { elements } = setup();
  elements.templeMap.fire('error');
  assert.equal(elements.templeMap.src, '../image/3mitorizu.jpg');
  assert.ok(fs.existsSync(path.join(root, 'image/3mitorizu.jpg')));
});
