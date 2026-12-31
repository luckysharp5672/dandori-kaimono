// 料理のタイマー。何本も同時に動かせる。ページを開き直しても続く。
// ブラウザの作りのため、画面が消えている間や別のアプリを開いている間は鳴らせないことがある。
import { normalizeDigits } from './shopping.js';

const KANJI = '一二三四五六七八九';

/** 「十五分」などの漢数字を数字にする */
const kanjiToDigits = s => s.replace(/([一二三四五六七八九]?十[一二三四五六七八九]?|[一二三四五六七八九])(?=分|秒|時間)/g, m => {
  const at = m.indexOf('十');
  const digit = c => KANJI.indexOf(c) + 1;
  return String(at < 0 ? digit(m) : (at ? digit(m[0]) : 1) * 10 + (m[at + 1] ? digit(m[at + 1]) : 0));
});

export const DURATION = /(?:\d+(?:\.\d+)?時間(?:半)?(?:\d+分(?:半)?)?|\d+分(?!の)(?:半|間)?(?:\d+秒)?|\d+秒)/g;

/** 「1時間半」「3分30秒」を秒にする */
export function seconds(text) {
  const num = re => Number(re.exec(text)?.[1] ?? 0);
  return Math.round(num(/(\d+(?:\.\d+)?)時間/) * 3600 + (/時間半/.test(text) ? 1800 : 0)
    + num(/(\d+)分/) * 60 + (/分半/.test(text) ? 30 : 0) + num(/(\d+)秒/));
}

/** 工程の文に出てくる時間。「20〜30分」は短いほう（早めに様子を見る） */
export function durationsIn(text) {
  const s = kanjiToDigits(normalizeDigits(text)).replace(/\s/g, '').replace(/(\d+)(分|秒|時間)?[~〜-]\d+(分|秒|時間)/g, '$1$3');
  return (s.match(DURATION) ?? []).map(label => ({ label: label.replace(/間$/, m => label.endsWith('時間') ? m : ''), sec: seconds(label) }));
}

export function clock(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const two = n => String(n).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}

export function spoken(sec) {
  const s = Math.max(0, Math.ceil(sec));
  if (s < 60) return `${s}秒`;
  const min = Math.floor(s / 60);
  if (min < 10) return s % 60 ? `${min}分${s % 60}秒` : `${min}分`;
  const rounded = Math.ceil(s / 60);
  return rounded < 60 ? `${rounded}分` : `${Math.floor(rounded / 60)}時間${rounded % 60 ? `${rounded % 60}分` : ''}`;
}

export function initTimers({ book, save, say, onChange }) {
  const box = document.getElementById('timers');
  const list = () => (book().timers ??= []);
  let audio = null;

  // 音は、一度画面に触れてからでないと出せない
  addEventListener('pointerdown', () => {
    try { audio ??= new AudioContext(); audio.resume(); } catch { audio = null; }
  });

  function beep() {
    navigator.vibrate?.([300, 150, 300]);
    if (audio?.state !== 'running') return;
    for (let i = 0; i < 3; i++) {
      const at = audio.currentTime + i * 0.25;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.frequency.value = 1320;
      gain.gain.setValueAtTime(0.4, at);
      gain.gain.setValueAtTime(0, at + 0.15);
      osc.connect(gain).connect(audio.destination);
      osc.start(at);
      osc.stop(at + 0.16);
    }
  }

  const remaining = t => (t.endAt - Date.now()) / 1000;
  const ringing = () => list().filter(t => remaining(t) <= 0);

  function render() {
    const rows = [...list()].sort((a, b) => a.endAt - b.endAt).map(t => {
      const row = document.createElement('div');
      const over = remaining(t) <= 0;
      row.className = over ? 'timer over' : 'timer';
      const text = document.createElement('span');
      text.textContent = `${t.label}（${t.length}） ${over ? '時間です' : clock(remaining(t))}`;
      const stop = document.createElement('button');
      stop.type = 'button';
      stop.className = 'small';
      stop.textContent = over ? '止める' : '取り消す';
      stop.onclick = () => remove([t]);
      row.append(text, stop);
      return row;
    });
    box.replaceChildren(...rows);
  }

  // 鳴っている間は2秒ごとに音、20秒ごとに声（3分で静かになる）
  let count = 0;
  function tick() {
    const over = ringing().filter(t => remaining(t) > -180);
    if (!list().length) return;
    render();
    if (!over.length) { count = 0; return; }
    if (count % 20 === 0) say(`${over.map(t => t.label).join('と')}のタイマー、時間です。`);
    else if (count % 2 === 0) beep();
    count++;
  }
  setInterval(tick, 1000);

  function remove(timers) {
    book().timers = list().filter(t => !timers.includes(t));
    count = 0;
    save();
    render();
    onChange();
  }

  render();
  return {
    ringing,
    active: () => list().length > 0,
    remaining,
    all: list,
    remove,
    start(label, sec) {
      list().push({ label, length: spoken(sec), endAt: Date.now() + sec * 1000 });
      save();
      render();
      onChange();
    },
  };
}
