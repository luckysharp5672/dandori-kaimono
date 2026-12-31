import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCommand } from '../cook.js';
import { PLAN, planLabel } from '../plan.js';
import { durationsIn, clock, spoken } from '../timer.js';

const name = text => parseCommand(text, ['おでん', 'お煮しめ'])?.name ?? null;

test('声の命令', () => {
  for (const t of ['次', '次へ', '次の工程', '次の手順を教えて', '次お願いします。']) assert.equal(name(t), 'next', t);
  for (const t of ['前', '前の工程', '戻って', 'ひとつ前']) assert.equal(name(t), 'prev', t);
  for (const t of ['もう一回', 'もう一度言って', '繰り返して', '今の工程']) assert.equal(name(t), 'again', t);
  assert.equal(name('最初から'), 'first');
  assert.equal(name('材料を教えて'), 'ingredients');
  assert.equal(name('ストップ'), 'stop');
  assert.deepEqual(parseCommand('お煮しめ', ['おでん', 'お煮しめ']), { name: 'dish', index: 1 });
});

test('会話では動かない', () => {
  for (const t of ['次の休みはいつ', 'その前にお茶', '材料を買いに行く', 'おでんおいしそう']) assert.equal(name(t), null, t);
});

test('指定した工程へ飛ぶ', () => {
  const number = t => { const c = parseCommand(t); return c?.name === 'jump' ? c.number : null; };
  for (const t of ['工程4に行って', '行程４に行って', '校庭4に飛んで', '工程四', '手順4へ', '4番目の工程', '第4工程に移動して', 'ステップ4をお願いします', '4番に戻って'])
    assert.equal(number(t), 4, t);
  assert.equal(number('工程十'), 10);
  assert.equal(number('工程十二に行って'), 12);
  assert.equal(number('工程二十'), 20);
  for (const t of ['4', '4分煮る', '校庭に行って', '卵4個']) assert.equal(parseCommand(t), null, t);
});

test('タイマーの命令', () => {
  const c = t => parseCommand(t);
  assert.deepEqual(c('タイマー'), { name: 'timer', sec: 0 });
  assert.deepEqual(c('タイマースタート'), { name: 'timer', sec: 0 });
  for (const t of ['タイマー3分', '3分タイマー', '３分のタイマーをかけて', '三分測って', 'タイマーを3分セットして'])
    assert.deepEqual(c(t), { name: 'timer', sec: 180 }, t);
  assert.equal(c('タイマー1分30秒').sec, 90);
  assert.equal(c('1時間半タイマー').sec, 5400);
  assert.equal(c('あと何分').name, 'left');
  assert.equal(c('タイマー止めて').name, 'cancelTimer');
  assert.equal(c('ストップ').name, 'stop');
  assert.equal(c('工程４に行って').number, 4);
  for (const t of ['3分煮る', '3分ぐらいかな']) assert.equal(c(t), null, t);
});

test('工程の文の時間', () => {
  const secs = t => durationsIn(t).map(d => d.sec);
  assert.deepEqual(secs('ふたをして、ごく弱火で15分ほど焼く。裏返して2分焼く。'), [900, 120]);
  assert.deepEqual(secs('弱火で20〜30分煮る。'), [1200]);
  assert.deepEqual(secs('1時間半寝かせる'), [5400]);
  assert.deepEqual(secs('4分の1に切る'), []);
  assert.equal(clock(65), '1:05');
  assert.equal(clock(3725), '1:02:05');
  assert.equal(spoken(90), '1分30秒');
  assert.equal(spoken(900), '15分');
});

test('段取りの工程には、タイマーの名前が付く', () => {
  for (const s of PLAN.steps) assert.ok(planLabel(s), s);
  assert.equal(parseCommand('段取り', [PLAN.title]).name, 'dish');
});
