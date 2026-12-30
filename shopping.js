// android/core の RecipeParser.kt（材料の部分）・Shopping.kt・Samples.kt を移したもの。
// 直すときは両方を直す。

export const AISLES = [
  ['PRODUCE', '野菜・きのこ・くだもの'],
  ['PROTEIN', '肉・魚・練り物'],
  ['DAILY', '卵・豆腐・乳製品'],
  ['OTHER', '乾物・その他'],
  ['SEASONING', '調味料（家にあるか確かめる）'],
];

export function normalizeDigits(s) {
  return s.replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/：/g, ':').replace(/．/g, '.').replace(/[〜～]/g, '~').replace(/　/g, ' ');
}

// ---- レシピの文章から料理名と材料を取り出す ----

const INGREDIENT_HEAD = /^[【\[■◆●<＜]*\s*(材料|食材|用意するもの)/;
const STEP_HEAD = /^[【\[■◆●<＜]*\s*(作り方|つくり方|作りかた|つくりかた|手順|調理手順)/;
const OTHER_HEAD = /^[【\[■◆●<＜]*\s*(ポイント|コツ|メモ|栄養|このレシピ)/;
const NUMBER = /^\s*(?:\(\d{1,2}\)|（\d{1,2}）|\d{1,2}\s*[.)、）](?!\d)|[①-⑳]|STEP\s*\d+\s*[:.]?)\s*/i;
const BULLET = /^\s*[・•\-*●○◎▢□☆★]\s*/;
const HAS_AMOUNT = /(\d|大さじ|小さじ|カップ|適量|少々|お好み|ひとつまみ|各)/;
const VERB_END = /(る|す|く|ぐ|ぶ|む|つ|う|ます|ください|。)$/;

const isSentence = line => line.length >= 8 && VERB_END.test(line);

export function parseRecipe(raw, fallbackTitle = '名前のないレシピ') {
  const lines = raw.split(/\r?\n/).map(l => normalizeDigits(l).trim())
    .filter(l => l && !l.startsWith('http'));
  let title = null;
  const ingredients = [];
  let section = 0; // 0=見出しの前 1=材料 2=作り方 3=その他
  const hasStepHead = lines.some(l => STEP_HEAD.test(l));
  for (const line of lines) {
    if (INGREDIENT_HEAD.test(line)) section = 1;
    else if (STEP_HEAD.test(line)) section = 2;
    else if (OTHER_HEAD.test(line)) section = 3;
    else if (section === 2 || section === 3) continue;
    else if (section === 1) {
      // 「作り方」の見出しがないときは、番号つきか文の形の行から工程とみなす
      if (!hasStepHead && (NUMBER.test(line) || isSentence(line))) section = 2;
      else ingredients.push(line.replace(BULLET, ''));
    }
    else if (title === null && !NUMBER.test(line) && !isSentence(line)) title = line.replace(/^[【】「」■ ]+|[【】「」■ ]+$/g, '');
    else if (NUMBER.test(line) || isSentence(line)) section = 2;
    else if (HAS_AMOUNT.test(line)) ingredients.push(line.replace(BULLET, ''));
  }
  return { title: (title || fallbackTitle).slice(0, 30), ingredients };
}

// ---- 買い物リスト ----

const NUM = '(?:\\d+と\\d+/\\d+|\\d+/\\d+|\\d+(?:\\.\\d+)?)';
const AMOUNT = new RegExp(
  `(?:(大さじ|小さじ|カップ)\\s*(${NUM})(強|弱)?|(${NUM})\\s*(?:[~-]\\s*${NUM}\\s*)?(カップ|kg|mg|g|ml|cc|L|cm|個|本|枚|袋|パック|束|株|節|缶|丁|切れ|尾|匹|杯|玉|合|片|かけ|房|把|箱|びん|瓶)?(分|程度|ほど|くらい)?|(適量|適宜|少々|お好みで|お好み|ひとつまみ|少量))$`);
const SAME = new Map([
  ['人参', 'にんじん'], ['ニンジン', 'にんじん'], ['醤油', 'しょうゆ'], ['しょう油', 'しょうゆ'],
  ['味醂', 'みりん'], ['本みりん', 'みりん'], ['料理酒', '酒'], ['日本酒', '酒'], ['たまご', '卵'], ['玉子', '卵'],
  ['里いも', '里芋'], ['さといも', '里芋'], ['蓮根', 'れんこん'], ['レンコン', 'れんこん'], ['大こん', '大根'],
  ['椎茸', 'しいたけ'], ['干し椎茸', '干ししいたけ'], ['蒟蒻', 'こんにゃく'],
]);
const SKIP = /^(?:水|お湯|湯|熱湯|ぬるま湯|米のとぎ汁)$/;
const SEASONING = /塩|砂糖|しょうゆ|みりん|酒|酢|味噌|みそ|油|バター|こしょう|胡椒|だし|出汁|白だし|めんつゆ|ソース|ケチャップ|マヨネーズ|はちみつ|片栗粉|小麦粉|薄力粉|ごま$|七味|唐辛子|からし|わさび|コンソメ|鶏がら|顆粒|甘酢|ポン酢/;
const PROTEIN = /肉|鶏|豚|牛|ハム|ベーコン|ソーセージ|魚|鮭|さけ|ぶり|鯛|たい$|海老|えび|エビ|いか$|たこ$|あさり|しじみ|ほたて|練り物|ちくわ|はんぺん|かまぼこ|さつま揚げ|数の子|田作り/;
const DAILY = /卵|豆腐|厚揚げ|油揚げ|納豆|牛乳|生クリーム|チーズ|ヨーグルト|こんにゃく|しらたき/;
const DRIED = /干し|乾燥|切り干し|黒豆|大豆|小豆|昆布|かつお節|削り節|春雨|麸|麩|のり$|ひじき|缶/;
const PRODUCE = /大根|にんじん|里芋|れんこん|ごぼう|いも|芋|玉ねぎ|たまねぎ|ねぎ|白菜|キャベツ|レタス|ほうれん草|小松菜|春菊|三つ葉|せり|きゅうり|なす|トマト|ピーマン|かぼちゃ|もやし|しょうが|生姜|にんにく|しいたけ|しめじ|まいたけ|えのき|きのこ|いんげん|さやえんどう|絹さや|ブロッコリー|筍|たけのこ|くわい|百合根|ゆず|柚子|レモン|りんご|みかん|栗|菜/;

export function aisleOf(name) {
  if (DRIED.test(name)) return 'OTHER';
  // 「鶏がらスープの素」「ごま油」は調味料。「油揚げ」は違う
  if (name !== '油揚げ' && SEASONING.test(name)) return 'SEASONING';
  if (DAILY.test(name)) return 'DAILY';
  if (PROTEIN.test(name)) return 'PROTEIN';
  if (PRODUCE.test(name)) return 'PRODUCE';
  return 'OTHER';
}

function toNumber(s) {
  return s.split('と').reduce((sum, p) => {
    if (!p.includes('/')) return sum + Number(p);
    const [a, b] = p.split('/').map(Number);
    return sum + a / Math.max(b, 1);
  }, 0);
}

// 1行を名前と量に分ける。見出しや水など、買わない行は null
function parseLine(line) {
  let s = normalizeDigits(line).replace(/／/g, '/').replace(/½/g, '1/2').replace(/¼/g, '1/4').trim();
  if (/^[【\[<＜(（].*[】\]>＞)）]$/.test(s)) return null;
  s = s.replace(/^[・•●○◎▢□☆★*\-]\s*/, '')
    .replace(/^[【\[(（]?[A-DＡ-Ｄ][】\])）]?[\s.:]+/, '') // 「A しょうゆ」の A
    .replace(/[(（][^()（）]*[)）]/g, '')
    .replace(/[…‥:]|\.{2,}|・{2,}/g, ' ')
    .replace(/\s+/g, ' ').trim();
  const m = AMOUNT.exec(s);
  let name = (m ? s.slice(0, m.index) : s).trim().replace(/[、を各]+$/, '');
  name = SAME.get(name) ?? name;
  if (!name || SKIP.test(name)) return null;
  if (!m) return { name, amount: null };
  const [raw, spoon, spoonNum, about, num, unit0, part] = m;
  let amount = { value: null, unit: '', prefix: false, raw };
  if (spoon) amount = { value: about ? null : toNumber(spoonNum), unit: spoon, prefix: true, raw };
  else if (num) {
    let value = toNumber(num);
    let unit = unit0 ?? '';
    if (unit === 'kg') { value *= 1000; unit = 'g'; }
    if (unit === 'cc') unit = 'ml';
    // 幅（2~3本）や「分」つきは、足さずに書かれたまま出す
    const plain = !/[~-]/.test(raw) && !part;
    amount = { value: plain ? value : null, unit, prefix: false, raw };
  }
  return { name, amount };
}

function format(v) {
  const whole = Math.trunc(v);
  const rest = v - whole;
  const frac = [[0.25, '1/4'], [1 / 3, '1/3'], [0.5, '1/2'], [2 / 3, '2/3'], [0.75, '3/4']]
    .find(([x]) => Math.abs(rest - x) < 0.02)?.[1];
  if (rest < 0.02) return String(whole);
  if (rest > 0.98) return String(whole + 1);
  if (frac) return whole === 0 ? frac : `${whole}と${frac}`;
  return v.toFixed(1);
}

// 同じ単位は足し、違う単位は「1本＋200g」と並べる
function total(amounts) {
  const sums = new Map();
  const others = new Set();
  for (const a of amounts) {
    if (a.value === null) { others.add(a.raw); continue; }
    const k = `${a.prefix}|${a.unit}`;
    const e = sums.get(k) ?? { ...a, value: 0 };
    e.value += a.value;
    sums.set(k, e);
  }
  const added = [...sums.values()].map(a => a.prefix ? a.unit + format(a.value) : format(a.value) + a.unit);
  return [...added, ...others].join('＋');
}

export function shoppingList(recipes) {
  const found = new Map();
  for (const r of recipes) for (const line of r.ingredients) {
    // 「里芋、れんこん 各適量」のように1行に並ぶ形
    const each = /^(.+?)\s*各\s*(.+)$/.exec(line.trim());
    const lines = each ? each[1].split(/[、・,]/).map(n => `${n} ${each[2]}`) : [line];
    for (const l of lines) {
      const p = parseLine(l);
      if (!p) continue;
      if (!found.has(p.name)) found.set(p.name, { amounts: [], dishes: new Set() });
      const e = found.get(p.name);
      if (p.amount) e.amounts.push(p.amount);
      e.dishes.add(r.title);
    }
  }
  const order = AISLES.map(([id]) => id);
  return [...found].map(([name, e]) => {
    const amount = total(e.amounts);
    return {
      name, amount, dishes: [...e.dishes], aisle: aisleOf(name),
      key: `${name}|${amount}`, // 量が増えたら、もう一度確かめてもらう
      label: amount ? `${name}　${amount}` : name,
    };
  }).sort((a, b) => order.indexOf(a.aisle) - order.indexOf(b.aisle));
}

/** ほかのアプリ（メモ・家族への連絡）に送る文章。done は済んだもの */
export function asText(items, extras, done) {
  const out = [];
  for (const [id, label] of AISLES) {
    const here = items.filter(i => i.aisle === id && !done.has(i.key));
    if (here.length) out.push(`■${label}`, ...here.map(i => `・${i.label}`));
  }
  const more = extras.filter(x => !done.has(x));
  if (more.length) out.push('■追加', ...more.map(x => `・${x}`));
  return out.join('\n');
}

// 4人分の目安。黒豆・かまぼこは出来合いを買ったので入れない。ローストビーフの肉は手元にあるので入れない
export const SAMPLES = [
  '伊達巻\n材料\n卵 5個\nはんぺん 1枚\n砂糖 大さじ3\nみりん 大さじ1\n酒 大さじ1\nしょうゆ 小さじ1\nサラダ油 少々',
  '栗きんとん\n材料\nさつまいも 400g\n栗の甘露煮 10個\nくちなしの実 2個\n砂糖 80g\nみりん 大さじ2\n塩 少々',
  '紅白なます\n材料\n大根 1/3本\nにんじん 1/3本\n酢 大さじ4\n砂糖 大さじ2\n塩 小さじ1',
  'たたきごぼう\n材料\nごぼう 1本\n白すりごま 大さじ3\n酢 大さじ2\n砂糖 大さじ1\nしょうゆ 大さじ1',
  '海老のうま煮\n材料\n有頭海老 8尾\nだし汁 200ml\n酒 大さじ3\nみりん 大さじ2\nしょうゆ 大さじ1\n砂糖 大さじ1',
  'ブリの照り焼き\n材料\nぶり 4切れ\nしょうゆ 大さじ3\nみりん 大さじ3\n酒 大さじ3\n砂糖 大さじ1\nサラダ油 大さじ1',
  'お煮しめ\n材料\n里芋 6個\nれんこん 1節\nにんじん 1本\nごぼう 1/2本\nこんにゃく 1枚\n干ししいたけ 6枚\n絹さや 8枚\n鶏もも肉 1枚\nだし汁 400ml\nしょうゆ 大さじ3\nみりん 大さじ3\n酒 大さじ2\n砂糖 大さじ2',
  'ローストビーフ\n材料\n玉ねぎ 1/2個\nにんにく 1かけ\n塩 小さじ2\nこしょう 少々\nサラダ油 大さじ1\nしょうゆ 大さじ3\nみりん 大さじ2\n酒 大さじ2',
  '鶏の三色ロール\n材料\n鶏もも肉 2枚\nにんじん 1/3本\nいんげん 6本\n卵 2個\nしょうゆ 大さじ2\nみりん 大さじ2\n酒 大さじ2\n砂糖 大さじ1',
  'おでん\n材料\n大根 1/2本\n卵 4個\nこんにゃく 1枚\n練り物 適量\n結び昆布 8個\nだし汁 1500ml\nしょうゆ 大さじ2\nみりん 大さじ2\n塩 小さじ1',
];

/** 前の版のお手本。手を加えていなければ、新しい中身に入れ替える */
export const OLD_SAMPLES = [
  'お煮しめ\n材料\n里芋 6個\nれんこん 1節\nにんじん 1本\n鶏もも肉 1枚\n干ししいたけ 6枚',
  'おでん\n材料\n大根 1/2本\n卵 4個\nこんにゃく 1枚\n練り物 適量',
  '紅白なます\n材料\n大根 1/3本\nにんじん 1/3本\n酢 大さじ4',
];
