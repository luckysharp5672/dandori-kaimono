import { parseRecipe, shoppingList, asText, AISLES, SAMPLES } from './shopping.js';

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
    book.selected.includes(r.id), r.title, `材料 ${r.ingredients.length}件`,
    on => { book.selected = toggle(book.selected, r.id, on); save(); },
    smallButton('直す', () => edit(r)),
    smallButton('消す', () => {
      if (!confirm(`「${r.title}」を消しますか？`)) return;
      book.recipes = book.recipes.filter(x => x.id !== r.id);
      book.selected = toggle(book.selected, r.id, false);
      save();
      home();
    }),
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
  show('edit');
}

$('add').onclick = () => edit(null);
$('sample').onclick = () => {
  for (const r of SAMPLES.map(t => parseRecipe(t))) {
    if (!book.recipes.some(x => x.title === r.title)) add(r);
  }
  save();
  home();
};
$('read').onclick = () => {
  if (!$('paste').value.trim()) return;
  const r = parseRecipe($('paste').value);
  $('title').value = r.title;
  $('ingredients').value = r.ingredients.join('\n');
};
$('save').onclick = () => {
  const recipe = {
    title: $('title').value.trim() || '名前のないレシピ',
    ingredients: $('ingredients').value.split('\n').map(l => l.trim()).filter(Boolean),
  };
  if (editing) Object.assign(editing, recipe);
  else add(recipe);
  save();
  home();
};
$('cancel').onclick = home;

// ---- 買い物リスト ----

function remaining(items) {
  const done = new Set(book.bought);
  const n = items.filter(i => !done.has(i.key)).length + book.extras.filter(x => !done.has(x)).length;
  $('left').textContent = items.length + book.extras.length === 0 ? '' : n ? `あと${n}品` : '全部そろいました';
}

function list() {
  show('list');
  $('message').textContent = '';
  const recipes = selected();
  const items = shoppingList(recipes);
  const empty = recipes.filter(r => !r.ingredients.length).map(r => r.title);
  $('warn').textContent = !recipes.length ? '料理が選ばれていません。'
    : empty.length ? `材料が入っていない料理：${empty.join('、')}` : '';

  const boughtRow = (key, name, sub, ...buttons) => {
    const row = checkRow(book.bought.includes(key), name, sub, (on, li) => {
      book.bought = toggle(book.bought, key, on);
      li.classList.toggle('done', on);
      save();
      remaining(items);
    }, ...buttons);
    row.classList.toggle('done', book.bought.includes(key));
    return row;
  };
  const group = (title, rows) => rows.length ? [el('h2', { textContent: title }), el('ul', {}, ...rows)] : [];

  $('items').replaceChildren(
    ...AISLES.flatMap(([id, label]) => group(label,
      items.filter(i => i.aisle === id).map(i => boughtRow(i.key, i.label, i.dishes.join('・'))))),
    ...group('追加した物', book.extras.map(x => boughtRow(x, x, '', smallButton('消す', () => {
      book.extras = book.extras.filter(y => y !== x);
      book.bought = toggle(book.bought, x, false);
      save();
      list();
    })))),
  );
  remaining(items);
}

$('shop').onclick = list;
$('back').onclick = home;
$('uncheck').onclick = () => { book.bought = []; save(); list(); };
$('extra').onsubmit = e => {
  e.preventDefault();
  const name = $('extraName').value.trim();
  if (name && !book.extras.includes(name)) book.extras.push(name);
  $('extraName').value = '';
  save();
  list();
};
$('send').onclick = async () => {
  const text = asText(shoppingList(selected()), book.extras, new Set(book.bought));
  if (!text) { $('message').textContent = '残っている物はありません。'; return; }
  try {
    if (navigator.share) await navigator.share({ text });
    else {
      await navigator.clipboard.writeText(text);
      $('message').textContent = 'コピーしました。メモや家族への連絡に貼り付けてください。';
    }
  } catch (e) {
    if (e.name !== 'AbortError') $('message').textContent = '送れませんでした。';
  }
};

home();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
