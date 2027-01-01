// 내 물건: 이 브라우저(localStorage)에만 둔다. 서버에는 저장한 이름도 번호도 보내지 않는다.
// 첫 화면에서 /now.json(이번 주 답과 공지 목록)을 한 번 받아, 저장할 때와 달라진 것을 여기서 견준다.

// 찾는 말 끝에 흔히 붙지만 물건 이름은 아닌 말. '유모차추천'처럼 붙여 적어도 뺀다.
const COMMON = /(?:리콜|공지|대상|확인|중고|추천|추천해줘|좋은|가장|사려는|인기|브랜드|제품|모델)+$/;
export const nameWords = (q) => q.trim().toLowerCase().split(/[\s,/]+/).map((w) => w.replace(COMMON, '')).filter((w) => w.length >= 2);

/** 낱말이 모두 든 공지인가. also에는 물건을 부르는 이름, 회사 이름, 한글·영어로 달리 적는 이름이 들어 있다. */
export function hasWords(q, notice) {
  const words = nameWords(q);
  const hay = `${notice.item} ${notice.model} ${notice.cert ?? ''} ${notice.brand} ${notice.also ?? ''}`.toLowerCase();
  return words.length > 0 && words.every((w) => hay.includes(w));
}

// thing은 찾기 화면이 다른 이름으로 바꿔 찾았을 때 함께 적어 둔 물건 종류다. '아기 유모차'로 저장하면 유모차 공지를 모두 본다.
const noticesOf = (item, now) => {
  const known = now.models[item.id]?.notices;
  return now.notices.filter((n) => (known ? known.includes(n.no) : hasWords(item.thing ?? item.name, n)));
};

/** 저장할 때 공지 목록을 확인한 날보다 먼저 나온 공지. 그때 놓친 것이니 '새 공지'라고 하지 않는다. */
export const isOld = (n, item) => Boolean(item.checked) && n.announced < item.checked;

/** 저장할 때(item.week, item.checked, item.notices)와 지금을 견준다. */
export function changes(item, now) {
  const model = now.models[item.id];
  const notices = noticesOf(item, now);
  return {
    notices,
    fresh: notices.filter((n) => !item.notices.includes(n.no)),
    ais: model?.ais ?? [],
    slug: model?.slug ?? null,
    again: Boolean(item.week && now.week > item.week && model?.ais.length),
  };
}

/** '확인했어요'를 누르거나 처음 저장할 때의 기준 */
export const settle = (item, now) => ({ ...item, week: now.week ?? item.week, checked: now.checkedOn, notices: noticesOf(item, now).map((n) => n.no) });

/** 첫 화면 맨 위에 한 줄로 적을 새 소식. 없으면 빈 글 */
export function headline(items, now) {
  const news = items.map((item) => ({ item, c: changes(item, now) })).filter(({ c }) => c.fresh.length || c.again);
  if (news.length !== 1) return news.length ? `${news.length}개에 새 소식이 있어요` : '';
  const [{ item, c }] = news, recent = c.fresh.filter((n) => !isOld(n, item)).length;
  return `${item.name}, ${recent ? `새 리콜 공지 ${recent}건` : c.fresh.length ? `더 찾은 리콜 공지 ${c.fresh.length}건` : '새 주 AI 답에 또 나왔어요'}`;
}

/** 저장한 것이 있는 사람의 첫 화면 맨 위 한 줄. 받는 동안에도 같은 자리에 있어 화면이 나중에 밀리지 않는다. now는 받는 중이면 undefined, 못 받았으면 null */
export function topLine(items, now) {
  const news = now && headline(items, now);
  return news ? ['내 물건', news] : [`내 물건 ${items.length}개`, now ? '새 소식은 없어요' : now === null ? '새 소식을 못 받았어요' : '새 소식을 보고 있어요'];
}

const KEY = 'nuga-mine';
const MAX = 20;
function load() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(list) ? list.filter((x) => x && typeof x.name === 'string' && Array.isArray(x.notices)) : [];
  } catch { return []; }
}
function store(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); return true; } catch { return false; }
}
const same = (a, b) => (a.id ?? a.name) === (b.id ?? b.name);

/** 태그 하나. 글은 textContent로만 넣는다. */
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (k === 'onclick') node.addEventListener('click', v); else node.setAttribute(k, v);
  node.append(...children);
  return node;
}
const day = (iso) => { const [, m, d] = iso.split('-').map(Number); return `${m}월 ${d}일`; };
const link = (href, text) => el('a', { href, target: '_blank', rel: 'noopener nofollow' }, text, el('span', { class: 'sr' }, ' (새 창)'));
const LABEL = { target: '적어 본 번호는 공지의 대상과 맞았어요.', maybe: '적어 본 번호는 공지의 대상과 맞았어요. 판 시기도 확인하세요.', outside: '적어 본 번호는 공지의 대상 범위에 들지 않았어요.' };

function row(item, now, redraw) {
  const c = changes(item, now);
  const put = (next) => { store(load().map((x) => (same(x, item) ? next : x))); redraw(); };
  const lines = [];
  for (const n of c.fresh.slice(0, 3)) lines.push(el('p', {}, el('b', { class: 'new' }, isOld(n, item) ? '더 찾은 리콜 공지' : '새 리콜 공지'), ` ${n.announced.slice(0, 4)}년 ${day(n.announced)}, `, link(n.url, n.model || n.item)));
  if (c.fresh.length > 3) lines.push(el('p', {}, el('a', { href: `/find?q=${encodeURIComponent(item.name)}` }, `공지 ${c.fresh.length - 3}건 더 보기`)));
  if (c.again) lines.push(el('p', {}, el('b', {}, '새 주 답'), ` ${day(now.week)} 주에도 AI ${c.ais.length}곳이 이 모델을 말했어요.`));
  if (LABEL[item.result]) lines.push(el('p', {}, LABEL[item.result]));
  if (item.id && now.week && !c.again) lines.push(el('p', { class: 'fine' }, c.ais.length ? `${day(now.week)} 주에 이 모델을 말한 AI: ${c.ais.join(', ')}` : `${day(now.week)} 주 답에는 나오지 않았어요.`));
  if (!now.week) lines.push(el('p', { class: 'fine' }, '지금은 AI 답을 불러오지 못했어요.'));
  if (!c.fresh.length) lines.push(el('p', { class: 'fine' }, `저장한 뒤 새로 나온 리콜 공지는 없어요. 공지 목록은 ${day(now.checkedOn)}에 확인했어요.`));
  const go = el('p', { class: 'go' });
  if (c.slug) go.append(el('a', { href: `/q/${c.slug}#${item.id}` }, '근거 글 보기'), link(`https://www.genrank.com/ko-kr/q/${c.slug}`, '출처: GenRank.com'));
  const news = c.fresh.length > 0 || c.again;
  if (news) go.append(el('button', { class: 'plain', type: 'button', onclick: () => put(settle(item, now)) }, '확인했어요'));
  go.append(el('button', { class: 'plain', type: 'button', 'aria-label': `${item.name} 빼기`, onclick: () => { store(load().filter((x) => !same(x, item))); redraw(); } }, '빼기'));
  const href = item.id ? `/m/${item.id}` : `/find?q=${encodeURIComponent(item.name)}`;
  return el('li', { class: 'model' }, el('a', { class: 'name', href }, item.name), ...lines, go);
}

let latest; // 이 화면에서 받은 /now.json. 받는 중이면 undefined, 못 받았으면 null

async function showMine(box) {
  const top = document.getElementById('news');
  const redraw = () => {
    const now = latest, items = load(), [whose, said] = topLine(items, now);
    top.hidden = !items.length;
    top.classList.toggle('quiet', !now || !headline(items, now));
    top.replaceChildren(el('a', { href: '#mine' }, el('b', {}, whose), ` ${said}`));
    box.hidden = !items.length || now === undefined;
    if (box.hidden) return;
    const ul = el('ul', { class: 'models' });
    if (now) ul.append(...items.map((x) => row(x, now, redraw)));
    else ul.append(...items.map((x) => el('li', { class: 'model' }, el('a', { class: 'name', href: x.id ? `/m/${x.id}` : `/find?q=${encodeURIComponent(x.name)}` }, x.name), el('p', { class: 'fine' }, '새 소식을 지금 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.'))));
    box.replaceChildren(el('h2', {}, `내 물건 ${items.length}개`), ul, el('p', { class: 'fine' }, '이 브라우저에만 저장돼요.'));
  };
  redraw();
  if (top.hidden || latest) return; // 저장한 것이 없거나 이미 받았으면 받지 않는다
  try {
    const res = await fetch('/now.json');
    if (!res.ok) throw new Error();
    latest = await res.json();
  } catch {
    latest = null;
  }
  redraw();
}

function saveButton(button) {
  const { id, name, thing, week, checked, notices, result } = button.dataset;
  const item = { ...(id && { id }), name, ...(thing && { thing }), week: week || null, checked, notices: notices ? notices.split(',') : [], ...(result && { result }) };
  const saved = () => load().find((x) => same(x, item));
  const label = () => { button.textContent = saved() ? '내 물건에서 빼기' : '내 물건으로 저장'; };
  // 저장해 둔 물건의 번호를 다시 확인하면 그 결과로 바꿔 둔다
  if (result && saved()) store(load().map((x) => (same(x, item) ? { ...x, result } : x)));
  button.disabled = false;
  label();
  button.addEventListener('click', () => {
    const ok = store(saved() ? load().filter((x) => !same(x, item)) : [item, ...load()]);
    label();
    if (!ok) button.textContent = '이 브라우저에는 저장할 수 없어요';
    const box = document.getElementById('mine');
    if (box) showMine(box);
  });
}

if (typeof document !== 'undefined') {
  const box = document.getElementById('mine');
  if (box) showMine(box);
  for (const button of document.querySelectorAll('[data-save]')) saveButton(button);
}
