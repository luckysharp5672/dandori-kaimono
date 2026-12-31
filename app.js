import { parseRecipe, shoppingList, asText, AISLES, SAMPLES, OLD_SAMPLES } from './shopping.js';
import * as cloud from './cloud.js';
import { initCook } from './cook.js';

const KEY = 'kitchen-navi-shopping';
const $ = id => document.getElementById(id);

function load() {
  try {
    const b = JSON.parse(localStorage.getItem(KEY));
    if (b && Array.isArray(b.recipes)) return { selected: [], bought: [], extras: [], ...b };
  } catch { /* 壊れていたら空から */ }
  return { recipes: [], selected: [], bought: [], extras: [] };
}
let book = load();
const save = () => localStorage.setItem(KEY, JSON.stringify(book));
const selected = () => book.recipes.filter(r => book.selected.includes(r.id));
let editing = null;

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function show(id) {
  for (const s of document.querySelectorAll('section')) s.hidden = s.id !== id;
  scrollTo(0, 0);
}

function toggle(list, value, on) {
  const rest = list.filter(x => x !== value);
  return on ? [...rest, value] : rest;
}

function checkRow(checked, name, sub, onChange, ...buttons) {
  const box = el('input', { type: 'checkbox', checked });
  const row = el('li', { className: 'row' },
    el('label', {}, box, el('span', {}, el('span', { className: 'name', textContent: name }),
      ...(sub ? [el('small', { textContent: sub })] : []))),
    ...buttons);
  box.addEventListener('change', () => onChange(box.checked, row));
  return row;
}

const smallButton = (textContent, onclick) => el('button', { type: 'button', className: 'small', textContent, onclick });

// ---- 料理の一覧 ----

function home() {
  show('home');
  $('recipes').replaceChildren(...book.recipes.map(r => checkRow(
    book.selected.includes(r.id), r.title, `材料 ${r.ingredients.length}件・手順 ${r.steps?.length ?? 0}`,
    on => { book.selected = toggle(book.selected, r.id, on); save(); },
    smallButton('作る', () => cook.open(r.id)),
    smallButton('直す', () => edit(r)),
  )));
}

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

function add(recipe) {
  const id = newId();
  book.recipes.push({ id, ...recipe });
  book.selected.push(id);
}

function edit(recipe) {
  editing = recipe;
  $('paste').value = '';
  $('title').value = recipe?.title ?? '';
  $('ingredients').value = recipe?.ingredients.join('\n') ?? '';
  $('steps').value = recipe?.steps?.join('\n') ?? '';
  $('delete').hidden = !recipe;
  show('edit');
}

$('add').onclick = () => edit(null);
const SEED = 4; // お手本を変えたら上げる
const same = (a, b) => a.title === b.title && a.ingredients.join('\n') === b.ingredients.join('\n');

// まだ無いお手本を足し、手を加えていない前の版のお手本は新しくする。
// 自分のレシピがある人には、買い物の対象に入れずに一覧へ置くだけ
function addSamples(select = true, recheck = false) {
  const old = OLD_SAMPLES.map(t => parseRecipe(t));
  for (const r of SAMPLES.map(t => parseRecipe(t))) {
    const mine = book.recipes.find(x => x.title === r.title);
    if (mine) {
      if (old.some(o => same(o, mine))) mine.ingredients = r.ingredients;
      else if (!same(r, mine)) continue;
      if (!mine.steps?.length) mine.steps = r.steps;
    } else add(r);
    const id = mine?.id ?? book.recipes.at(-1).id;
    // すでにあるお手本のチェックは、入れ直すとき以外は変えない
    if (!mine || recheck) book.selected = toggle(book.selected, id, select);
  }
  book.seeded = SEED;
}
$('sample').onclick = () => {
  addSamples(true, true);
  save();
  home();
};
$('read').onclick = () => {
  if (!$('paste').value.trim()) return;
  const r = parseRecipe($('paste').value);
  $('title').value = r.title;
  $('ingredients').value = r.ingredients.join('\n');
  $('steps').value = r.steps.join('\n');
};
const lines = id => $(id).value.split('\n').map(l => l.trim()).filter(Boolean);
$('delete').onclick = () => {
  if (!confirm(`「${editing.title}」を消しますか？`)) return;
  book.recipes = book.recipes.filter(x => x.id !== editing.id);
  book.selected = toggle(book.selected, editing.id, false);
  save();
  home();
};
$('save').onclick = () => {
  const recipe = {
    title: $('title').value.trim() || '名前のないレシピ',
    ingredients: lines('ingredients'),
    steps: lines('steps'),
  };
  if (editing) Object.assign(editing, recipe);
  else add(recipe);
  save();
  home();
};
$('cancel').onclick = home;

// ---- 買い物リスト（この端末だけ、または家族と共有）----

let live = null;       // 共有中のリストの中身。まだ届いていなければ null
let watching = null;   // { code, stop }
let waiting = false;   // 端末の控えを出している（まだ送れていない・届いていない）
let onlyMine = false;

const code = () => book.shared?.code;
const fail = e => { $('message').textContent = cloud.explain(e); };
const myItems = () => shoppingList(selected()).map(i => ({ key: i.key, label: i.label, dishes: i.dishes.join('・'), aisle: i.aisle }));

// 画面に出す中身。共有中はクラウド、そうでなければこの端末
function current() {
  if (!code()) return { items: myItems(), extras: book.extras, done: new Set(book.bought), claims: {} };
  return {
    items: live?.items ?? [], extras: live?.extras ?? [],
    done: new Set(Object.keys(live?.bought ?? {})), claims: live?.claims ?? {},
  };
}

async function watch() {
  const c = code();
  if (!c || watching?.code === c) return;
  unwatch();
  const me = watching = { code: c, stop: () => {} };
  try {
    const stop = await cloud.watchList(c, (data, fromCache) => {
      if (watching !== me) return;
      live = data;
      waiting = fromCache;
      if (!$('list').hidden) render();
    }, e => { if (watching === me) { watching = null; fail(e); } });
    if (watching === me) me.stop = stop;
    else stop();
  } catch (e) {
    if (watching === me) watching = null;
    fail(e);
  }
}

function unwatch() {
  watching?.stop();
  watching = null;
  live = null;
}

function myName() {
  if (book.name) return book.name;
  const name = prompt('リストに出すあなたの呼び名（例：ママ）')?.trim().slice(0, 10);
  if (name) { book.name = name; save(); }
  return name;
}

function setBought(key, on) {
  if (code()) cloud.setBought(code(), key, on, fail).catch(fail);
  else { book.bought = toggle(book.bought, key, on); save(); render(); }
}

function render() {
  const shared = !!code();
  const { items, extras, done, claims } = current();
  const recipes = selected();
  const empty = recipes.filter(r => !r.ingredients.length).map(r => r.title);
  $('warn').textContent = shared
    ? (live === null && !waiting ? '共有リストが見つかりません。リンクを確かめてください。' : '')
    : !recipes.length ? '料理が選ばれていません。'
    : empty.length ? `材料が入っていない料理：${empty.join('、')}` : '';

  $('state').textContent = !shared ? '' : live === null ? '読み込んでいます…'
    : waiting ? '家族と共有中（送受信を待っています）' : '家族と共有中';
  $('share').textContent = shared ? '共有リンクを家族に送る' : '家族と共有する';
  $('mine').hidden = !shared;
  $('mine').textContent = onlyMine ? '全部を表示' : '自分の分だけ表示';
  $('update').hidden = !shared || !recipes.length;
  $('leave').hidden = !shared;

  const visible = key => !shared || !onlyMine || claims[key] === book.name;
  const row = (key, label, sub, ...buttons) => {
    if (shared) {
      const who = claims[key];
      const mine = who !== undefined && who === book.name;
      const b = smallButton(mine ? `${who}（自分）` : who ?? '私が買う', () => {
        const name = myName();
        if (!name) return;
        if (who && !mine && !confirm(`「${who}」が買う予定です。自分に替えますか？`)) return;
        cloud.setClaim(code(), key, mine ? null : name, fail).catch(fail);
      });
      if (who) b.classList.add('claimed');
      buttons.unshift(b);
    }
    const r = checkRow(done.has(key), label, sub, on => setBought(key, on), ...buttons);
    r.classList.toggle('done', done.has(key));
    return r;
  };
  const group = (title, rows) => rows.length ? [el('h2', { textContent: title }), el('ul', {}, ...rows)] : [];

  $('items').replaceChildren(
    ...AISLES.flatMap(([id, label]) => group(label,
      items.filter(i => i.aisle === id && visible(i.key)).map(i => row(i.key, i.label, i.dishes)))),
    ...group('追加した物', extras.filter(visible).map(x => row(x, x, '', smallButton('消す', () => {
      if (shared) cloud.removeExtra(code(), x, fail).catch(fail);
      else {
        book.extras = book.extras.filter(y => y !== x);
        book.bought = toggle(book.bought, x, false);
        save();
        render();
      }
    })))),
  );
  const total = items.length + extras.length;
  const n = items.filter(i => !done.has(i.key)).length + extras.filter(x => !done.has(x)).length;
  $('left').textContent = total === 0 ? '' : n ? `あと${n}品` : '全部そろいました';
}

function list() {
  show('list');
  $('message').textContent = '';
  render();
  watch();
}

// 共有シートがなければコピーする
async function send(data, text) {
  try {
    if (navigator.share) await navigator.share(data);
    else {
      await navigator.clipboard.writeText(text);
      $('message').textContent = 'コピーしました。家族への連絡に貼り付けてください。';
    }
  } catch (e) {
    if (e.name !== 'AbortError') $('message').textContent = `送れませんでした。次をコピーしてください：${text}`;
  }
}

const shareUrl = () => `${location.origin}${location.pathname}#s=${code()}`;

$('shop').onclick = list;
$('back').onclick = home;
$('share').onclick = async () => {
  if (code()) return send({ title: '買い物リスト', url: shareUrl() }, shareUrl());
  const items = myItems();
  if (!items.length && !book.extras.length) { $('message').textContent = '共有する物がありません。料理を選んでください。'; return; }
  $('share').disabled = true;
  $('message').textContent = '共有の準備をしています…';
  try {
    book.shared = { code: await cloud.createList({ items, extras: book.extras, bought: book.bought }) };
    save();
    list();
    $('message').textContent = '共有を始めました。「共有リンクを家族に送る」で送ってください。';
  } catch (e) { fail(e); }
  $('share').disabled = false;
};
$('mine').onclick = () => {
  if (!onlyMine && !myName()) return;
  onlyMine = !onlyMine;
  render();
};
$('update').onclick = () => {
  if (!confirm('共有リストの材料を、この端末で選んでいる料理の内容に入れ替えますか？')) return;
  cloud.replaceItems(code(), myItems(), fail).catch(fail);
};
$('leave').onclick = () => {
  if (!confirm('この端末で共有をやめますか？（ほかの人のリストは残ります）')) return;
  delete book.shared;
  onlyMine = false;
  unwatch();
  save();
  list();
};
$('join').onclick = () => {
  const input = prompt('家族から届いた共有リンクを貼り付けてください');
  if (input) join(input);
};
function join(input) {
  const c = cloud.normalizeCode(input);
  if (!c) { alert('共有リンクの形が違います。'); return; }
  if (code() && code() !== c && !confirm('いまの共有リストから、届いたリストに切り替えますか？')) return;
  book.shared = { code: c };
  save();
  list();
}
// 共有リンクで開いたとき。コードは保存して、アドレス欄からは消す
function openLink() {
  if (!location.hash.startsWith('#s=')) return false;
  const link = location.hash;
  history.replaceState(null, '', location.pathname + location.search);
  join(link);
  return true;
}
addEventListener('hashchange', openLink);

$('uncheck').onclick = () => {
  if (code()) {
    if (confirm('家族全員の画面で、チェックが全部外れます。よいですか？')) cloud.clearBought(code(), fail).catch(fail);
  } else { book.bought = []; save(); render(); }
};
$('extra').onsubmit = e => {
  e.preventDefault();
  const name = $('extraName').value.trim();
  $('extraName').value = '';
  if (!name || current().extras.includes(name)) return;
  if (code()) cloud.addExtra(code(), name, fail).catch(fail);
  else { book.extras.push(name); save(); render(); }
};
$('send').onclick = () => {
  const { items, extras, done } = current();
  const text = asText(items, extras, done);
  if (!text) { $('message').textContent = '残っている物はありません。'; return; }
  send({ text }, text);
};

const cook = initCook({ book: () => book, save, show, home });

for (const b of document.querySelectorAll('.helpOpen')) b.onclick = () => { $('help').showModal(); $('help').scrollTop = 0; };

$('plan').onclick = () => cook.open('plan');

// Android の Chrome などは、ボタンからホーム画面に追加できる
let installEvent = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; $('install').hidden = false; });
addEventListener('appinstalled', () => { $('install').hidden = true; });
$('install').onclick = async () => { await installEvent?.prompt(); $('install').hidden = true; };

// 初めて開いたときから、お手本を登録しておく（消したら戻さない）
if (book.seeded !== SEED) {
  const titles = new Set(SAMPLES.map(t => parseRecipe(t).title));
  addSamples(book.recipes.every(r => titles.has(r.title)));
  save();
}
home();
openLink();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
