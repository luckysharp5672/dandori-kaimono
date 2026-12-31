import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRecipe, shoppingList, asText, aisleOf, SAMPLES, OLD_SAMPLES, AISLES } from '../shopping.js';

const samples = () => OLD_SAMPLES.map(t => parseRecipe(t));
const recipe = (title, ...ingredients) => ({ title, ingredients });

test('料理をまたいで足す', () => {
  const items = shoppingList(samples());
  const daikon = items.find(i => i.name === '大根');
  assert.equal(daikon.amount, '0.8本');
  assert.deepEqual(daikon.dishes, ['おでん', '紅白なます']);
  assert.equal(items.find(i => i.name === 'にんじん').amount, '1と1/3本');
  const order = items.map(i => AISLES.findIndex(([id]) => id === i.aisle));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
});

test('いろいろな書き方', () => {
  const got = Object.fromEntries(shoppingList([
    recipe('a', '・しょうゆ　大さじ2と1/2', 'A みりん…大さじ１', '砂糖150g', '水 800ml', '【たれ】', '鶏もも肉 1枚（250g）'),
    recipe('b', '醤油 大さじ1', '本みりん 小さじ2', '砂糖 0.1kg', '塩 少々', '塩 少々', '里芋、れんこん 各200g', 'ねぎ 2~3本'),
  ]).map(i => [i.name, i.amount]));
  assert.deepEqual(got, {
    しょうゆ: '大さじ3と1/2', みりん: '大さじ1＋小さじ2', 砂糖: '250g', 鶏もも肉: '1枚',
    塩: '少々', 里芋: '200g', れんこん: '200g', ねぎ: '2~3本',
  });
});

test('売り場', () => {
  assert.equal(aisleOf('油揚げ'), 'DAILY');
  assert.equal(aisleOf('ごま油'), 'SEASONING');
  assert.equal(aisleOf('干ししいたけ'), 'OTHER');
  assert.equal(aisleOf('練り物'), 'PROTEIN');
});

test('済んだ物は送る文章に入れない', () => {
  const items = shoppingList(samples());
  const egg = items.find(i => i.name === '卵');
  const text = asText(items, ['ラップ'], new Set([egg.key]));
  assert.ok(!text.includes('・卵'));
  assert.ok(text.includes('・ラップ'));
});

test('作り方は材料に入れない', () => {
  const r = parseRecipe('【肉じゃが】\n材料（2人分）\n・じゃがいも 3個\n・牛肉 200g\n1. じゃがいもを切る。\n2. 鍋で20分煮る。');
  assert.equal(r.title, '肉じゃが');
  assert.deepEqual(r.ingredients, ['じゃがいも 3個', '牛肉 200g']);
});

test('お手本11品は、材料の行を落とさずに読む', () => {
  assert.equal(SAMPLES.length, 11);
  for (const t of SAMPLES) {
    const [title, , ...rest] = t.split('\n');
    const at = rest.indexOf('作り方');
    const steps = rest.slice(at + 1).map(l => l.replace(/^\d+\. /, ''));
    assert.deepEqual(parseRecipe(t), { title, ingredients: rest.slice(0, at), steps });
  }
});
