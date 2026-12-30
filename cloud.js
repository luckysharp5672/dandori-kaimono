// 買い物リストの共有（Firebase：匿名ログイン + Firestore）。共有を使うときだけ SDK を読み込む。
// Firebase はバーコードバトラーと同じプロジェクト。ルールは artifact/shopping.rules の区画を足す。
// 設定の値はウェブアプリでは公開される前提（秘密ではない）。守りはルールと、推測できない共有コードで行う
const CONFIG = {
  apiKey: 'AIzaSyC0mEdUqBg6wUli-BnUjsXCu9VcO7amVqA',
  authDomain: 'barcode-battler-84ace.firebaseapp.com',
  projectId: 'barcode-battler-84ace',
  appId: '1:920139046695:web:c58e1a6a321f2b481f9302',
};
const SDK = 'https://www.gstatic.com/firebasejs/10.14.1/';
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'; // 読みまちがえやすい文字（i l o 0 1）を除く
export const CODE_LENGTH = 16;

// 手元で試すときだけ（firebase emulators:start）
const EMULATOR = location.hostname === '127.0.0.1' && new URLSearchParams(location.search).has('emulator');

let ready = null;
function connect() {
  ready ??= (async () => {
    const [A, AU, F] = await Promise.all(['app', 'auth', 'firestore'].map(n => import(`${SDK}firebase-${n}.js`)));
    const app = A.initializeApp(EMULATOR ? { ...CONFIG, projectId: 'demo-kaimono' } : CONFIG);
    const auth = AU.getAuth(app);
    // 端末にも控えを持ち、電波がない間の操作は、つながったときに送る
    const db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
    if (EMULATOR) {
      AU.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      F.connectFirestoreEmulator(db, '127.0.0.1', 8080);
    }
    await auth.authStateReady();
    if (!auth.currentUser) await AU.signInAnonymously(auth);
    return { F, db };
  })().catch(e => { ready = null; throw e; });
  return ready;
}

export function explain(e) {
  const c = e?.code || e?.message || String(e);
  if (/permission-denied/.test(c)) return '共有の設定がまだ済んでいません（Firebase のルールを公開してください）';
  if (/unavailable|network|offline|timeout|fetch|import/i.test(c)) return 'つながりません。電波のあるところで、もう一度試してください';
  return `共有できませんでした（${c}）`;
}

export const normalizeCode = input => {
  const s = String(input ?? '');
  const code = (s.includes('#s=') ? s.split('#s=')[1] : s).trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  return code.length === CODE_LENGTH ? code : null;
};

const ref = async code => {
  const { F, db } = await connect();
  return { F, doc: F.doc(db, 'shoppingLists', code) };
};

export async function createList({ items, extras, bought }) {
  if (!navigator.onLine) throw new Error('offline');
  const code = [...crypto.getRandomValues(new Uint32Array(CODE_LENGTH))].map(n => ALPHABET[n % ALPHABET.length]).join('');
  // 接続の途中で止まっても、画面が待ち続けないようにする
  let timer;
  await Promise.race([
    ref(code).then(({ F, doc }) => F.setDoc(doc, { items, extras, bought: Object.fromEntries(bought.map(k => [k, true])), claims: {}, updatedAt: Date.now() })),
    new Promise((_, no) => { timer = setTimeout(() => no(new Error('timeout')), 20000); }),
  ]).finally(() => clearTimeout(timer));
  return code;
}

/** cb(データ または null, 端末の控えから出しているか)。見張りをやめる関数を返す */
export async function watchList(code, cb, onError) {
  const { F, doc } = await ref(code);
  return F.onSnapshot(doc, { includeMetadataChanges: true },
    s => cb(s.exists() ? s.data() : null, s.metadata.fromCache || s.metadata.hasPendingWrites), onError);
}

// 書き込みは、送り終わりを待たない（電波がないと終わらないため）。品ごとに書くので、同時に操作しても消し合わない
async function change(code, onError, ...pairs) {
  const { F, doc } = await ref(code);
  const args = pairs.flatMap(([path, value]) => [new F.FieldPath(...path), value(F)]);
  F.updateDoc(doc, ...args, 'updatedAt', Date.now()).catch(onError);
}

const setOrDelete = value => F => value ?? F.deleteField();
export const setBought = (code, key, on, onError) => change(code, onError, [['bought', key], setOrDelete(on ? true : null)]);
export const setClaim = (code, key, name, onError) => change(code, onError, [['claims', key], setOrDelete(name)]);
export const addExtra = (code, name, onError) => change(code, onError, [['extras'], F => F.arrayUnion(name)]);
export const removeExtra = (code, name, onError) => change(code, onError,
  [['extras'], F => F.arrayRemove(name)], [['bought', name], setOrDelete(null)], [['claims', name], setOrDelete(null)]);
export const replaceItems = (code, items, onError) => change(code, onError, [['items'], () => items]);
export const clearBought = (code, onError) => change(code, onError, [['bought'], () => ({})]);
