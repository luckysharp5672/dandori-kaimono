import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCommand } from '../cook.js';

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
