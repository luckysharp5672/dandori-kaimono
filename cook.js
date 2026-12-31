// 手順を1つずつ見せて読み上げ、声で前後に動かす画面。
// 読み上げは speechSynthesis、聞き取りは SpeechRecognition（対応していないブラウザはボタンだけ）。
import { normalizeDigits } from './shopping.js';

const TAIL = '(?:の?(?:工程|手順))?(?:へ|に)?(?:お願いします|お願い|ください|して|進んで|を?(?:教えて|言って|読んで))?';
const PATTERNS = [
  ['next', `(?:次|つぎ|進んで|すすんで|できた)${TAIL}`],
  ['prev', `(?:一つ前|ひとつ前|前|まえ|戻る|戻って|もどって|もどる)${TAIL}`],
  ['again', `(?:もう一回|もう一度|もういっかい|もういちど|もっかい|繰り返し|繰り返して|くり返して|今|いま|今の)${TAIL}`],
  ['first', `最初(?:から|の)?${TAIL}`],
  ['ingredients', `材料(?:は|を)?${TAIL}`],
  ['stop', '(?:ストップ|止めて|とめて|静かに|しずかに)'],
].map(([name, p]) => [name, new RegExp(`^(?:${p})$`)]);

// 「工程4に行って」。音声認識が同じ読みの別の字にすることがある
const NOUN = '(?:工程|行程|校庭|肯定|皇帝|高低|手順|ステップ)';
const COUNT = '(\\d{1,2}|[一二三四五六七八九]?十[一二三四五六七八九]?|[一二三四五六七八九])';
const GO = '(?:に|へ|まで|を)?(?:行って|いって|飛んで|とんで|移動して|移って|して|進んで|戻って|もどって|教えて|読んで|言って)?(?:ください|お願いします|お願い)?';
const JUMP = new RegExp(`^(?:${NOUN}の?${COUNT}(?:番目?)?|第?${COUNT}(?:番目?の?${NOUN}?|の?${NOUN}))${GO}$`);

function toNumber(s) {
  if (/^\d/.test(s)) return Number(s);
  const digit = c => '一二三四五六七八九'.indexOf(c) + 1;
  const at = s.indexOf('十');
  return at < 0 ? digit(s) : (at ? digit(s[0]) : 1) * 10 + digit(s.slice(at + 1) || ' ');
}

/** 聞き取った文を命令にする。調理中の会話で動かないように、文の全体が合うときだけ */
export function parseCommand(text, titles = []) {
  const s = normalizeDigits(text).replace(/[\s。、．，！？!?]/g, '');
  const jump = JUMP.exec(s);
  if (jump) return { name: 'jump', number: toNumber(jump[1] ?? jump[2]) };
  const found = PATTERNS.find(([, re]) => re.test(s));
  if (found) return { name: found[0] };
  const i = titles.findIndex(t => [t, `${t}にして`, `${t}に切り替えて`, `${t}の手順`].includes(s));
  return i < 0 ? null : { name: 'dish', index: i };
}

export function initCook({ book, save, show, home }) {
  const $ = id => document.getElementById(id);
  const Recognition = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition;
  const synth = globalThis.speechSynthesis;
  let id = null;
  let listening = false;
  let speaking = false;
  let recognition = null;
  let speechTimer;
  let wakeLock = null;

  const recipe = () => book().recipes.find(r => r.id === id);
  // 切り替えられる料理：チェックした料理と、いま開いている料理
  const dishes = () => book().recipes.filter(r => r.steps?.length && (book().selected.includes(r.id) || r.id === id));
  const position = r => Math.min(book().position?.[r.id] ?? 0, Math.max(r.steps.length - 1, 0));
  const opened = () => !$('cook').hidden;

  function stopRecognition() {
    const r = recognition;
    recognition = null;
    r?.abort();
  }

  // 読み上げている間は聞かない（自分の声で動かないように）
  function startRecognition() {
    if (!listening || speaking || recognition || !opened() || document.hidden) return;
    const r = recognition = new Recognition();
    r.lang = 'ja-JP';
    r.maxAlternatives = 3;
    r.onresult = e => {
      const heard = [...e.results[e.results.length - 1]].map(a => a.transcript);
      const titles = dishes().map(d => d.title);
      const command = heard.map(t => parseCommand(t, titles)).find(Boolean);
      $('heard').textContent = command ? `聞こえた言葉：${heard[0]}` : `聞こえた言葉：${heard[0]}（命令ではないので何もしません）`;
      if (command) run(command);
    };
    r.onerror = e => {
      if (['not-allowed', 'service-not-allowed', 'audio-capture'].includes(e.error)) {
        setListening(false);
        $('heard').textContent = 'マイクを使えません。ブラウザでこのサイトのマイクを許可してください。';
      } else if (e.error === 'network') $('heard').textContent = '聞き取りには通信が必要です。ボタンは使えます。';
    };
    r.onend = () => {
      if (recognition !== r) return;
      recognition = null;
      setTimeout(startRecognition, 300);
    };
    try { r.start(); } catch { recognition = null; }
  }

  function finishSpeaking() {
    clearTimeout(speechTimer);
    speaking = false;
    setTimeout(startRecognition, 300);
  }

  function speak(text) {
    if (!synth) return;
    stopRecognition();
    synth.cancel();
    clearTimeout(speechTimer);
    speaking = true;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ja-JP';
    u.voice = synth.getVoices().find(v => v.lang.replace('_', '-') === 'ja-JP') ?? null;
    // 読み終わりの知らせが来ないブラウザがあるので、長さに合わせた時間でも終わりにする
    const current = () => { if (speechTimer === timer) finishSpeaking(); };
    const timer = speechTimer = setTimeout(() => finishSpeaking(), 4000 + text.length * 300);
    u.onend = u.onerror = current;
    synth.speak(u);
  }

  function hush() {
    synth?.cancel();
    finishSpeaking();
  }

  function render() {
    const r = recipe();
    const i = position(r);
    $('cookTitle').textContent = r.title;
    $('progress').textContent = `工程 ${i + 1} / ${r.steps.length}`;
    $('step').textContent = r.steps[i];
    $('prev').disabled = i === 0;
    $('next').disabled = i === r.steps.length - 1;
    $('dishes').replaceChildren(...dishes().map(d => {
      const b = document.createElement('button');
      b.textContent = d.title;
      b.setAttribute('aria-current', String(d.id === id));
      b.onclick = () => choose(d.id);
      return b;
    }));
    $('dishes').querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  const sayStep = (prefix = '') => {
    const r = recipe();
    const i = position(r);
    speak(`${prefix}工程${i + 1}。${r.steps[i]}${i === r.steps.length - 1 ? 'これが最後の工程です。' : ''}`);
  };

  function goTo(i) {
    (book().position ??= {})[id] = i;
    save();
    render();
  }

  function choose(dishId) {
    id = dishId;
    render();
    sayStep(`${recipe().title}。`);
  }

  function run({ name, index, number }) {
    const r = recipe();
    const i = position(r);
    if (name === 'next') {
      if (i === r.steps.length - 1) speak(`これで${r.title}の工程は終わりです。`);
      else { goTo(i + 1); sayStep(); }
    } else if (name === 'prev') {
      if (i === 0) sayStep('最初の工程です。');
      else { goTo(i - 1); sayStep(); }
    } else if (name === 'jump') {
      if (number < 1 || number > r.steps.length) speak(`${r.title}の工程は、1から${r.steps.length}までです。`);
      else { goTo(number - 1); sayStep(); }
    } else if (name === 'again') sayStep();
    else if (name === 'first') { goTo(0); sayStep(); }
    else if (name === 'ingredients') speak(`${r.title}の材料です。${r.ingredients.join('、')}`);
    else if (name === 'stop') hush();
    else if (name === 'dish') choose(dishes()[index].id);
  }

  async function keepAwake() {
    try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { wakeLock = null; }
  }

  function setListening(on) {
    listening = on;
    $('listen').setAttribute('aria-pressed', String(on));
    $('listen').textContent = on ? '声で操作中（押すと止める）' : '声で操作する';
    if (on) startRecognition();
    else stopRecognition();
  }

  $('next').onclick = () => run({ name: 'next' });
  $('prev').onclick = () => run({ name: 'prev' });
  $('again').onclick = () => run({ name: 'again' });
  $('restart').onclick = () => run({ name: 'first' });
  $('readIngredients').onclick = () => run({ name: 'ingredients' });
  $('listen').onclick = () => {
    if (!Recognition) { $('heard').textContent = 'このブラウザは声の聞き取りに対応していません。ボタンで操作してください。'; return; }
    $('heard').textContent = '';
    setListening(!listening);
  };
  $('cookBack').onclick = () => {
    setListening(false);
    hush();
    wakeLock?.release();
    wakeLock = null;
    home();
  };
  document.addEventListener('visibilitychange', () => {
    if (!opened()) return;
    if (document.hidden) { stopRecognition(); synth?.cancel(); }
    else { keepAwake(); speaking = false; startRecognition(); }
  });

  return {
    open(recipeId) {
      const r = book().recipes.find(x => x.id === recipeId);
      if (!r.steps?.length) { alert('手順がありません。「直す」で手順を入れてください。'); return; }
      id = recipeId;
      show('cook');
      $('heard').textContent = '';
      render();
      sayStep(`${r.title}。`);
      keepAwake();
    },
  };
}
