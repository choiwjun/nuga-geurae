// 라벨 사진에서 번호를 읽어 아래 칸에 대신 적습니다. 이 파일이 없어도 손으로 적으면 똑같이 됩니다.
// 사진은 이 브라우저 안에서만 다룹니다. 번호를 고르는 것은 사람이고, 첫 화면에서는 번호가 다 채워지면 서버와 같은 규칙으로 도장을 찍습니다.
import { STAMP, checkItem, decided, isCert, looksLike } from '/check.js';
import { numbersIn } from '/label-reader.js';

const LONGEST = 2000;
const SLOW_MS = 15_000;
const box = document.getElementById('scan');
const file = document.getElementById('photo');
const pick = document.getElementById('m');
const field = document.getElementById('v');
const state = document.getElementById('state');
const step = document.getElementById('step');
const late = document.getElementById('slow');
const found = document.getElementById('found');
const sample = document.getElementById('sample');
const tryIt = document.getElementById('try');
const why = document.getElementById('why');
const mark = document.getElementById('mark');
const total = Number(box.dataset.bytes);
// 단추는 처음부터 제자리에 흐리게 있다. 이 파일이 다 온 지금부터 누를 수 있다
file.disabled = false;

// 물건을 고르는 칸이 없는 화면(파는 사람, 받는 날)에서는 숨은 칸 하나에 그 물건의 이름표가 들어 있습니다.
const options = pick.options ? [...pick.options] : [pick];
const rules = JSON.parse(document.getElementById('rules').dataset.rules);
const ruleOf = (option) => rules[option?.value] ?? null;
const rule = () => ruleOf(pick.options ? pick.selectedOptions[0] : pick);
// 물건을 고르지 않았으면 번호 모양으로 짐작합니다. 짐작은 고르는 칸에만 쓰고 판정에는 쓰지 않습니다.
const guess = (value) => { const like = options.filter((o) => looksLike(ruleOf(o), value)); return like.length === 1 ? like[0] : null; };
// 번호 모양이 맞는 것을 앞에 보여 줍니다. 물건을 고르지 않았으면 KC 인증번호 모양도 앞에 둡니다.
const fits = (value) => { const r = rule(); return r ? checkItem(r, value) !== 'unreadable' : Boolean(guess(value)) || isCert(value); };
const make = (tag, props = {}, ...inside) => { const el = Object.assign(document.createElement(tag), props); el.append(...inside); return el; };

let worker = null, canvas = null, lines = [], slow, threads = '';
// 자주 바뀌는 진행 글은 화면 낭독기가 하나하나 읽지 않게 따로 둡니다.
const say = (text) => { state.textContent = text; step.textContent = ''; };
const tick = (text) => { step.textContent = text; };
const busy = (on) => { for (const b of [file, sample, tryIt]) if (b) b.disabled = on; box.setAttribute('aria-busy', on); clearTimeout(slow); late.textContent = ''; };

function drop(why) {
  worker?.terminate();
  worker = null;
  busy(false);
  say(`${why} 아래 칸에 번호를 직접 적어도 돼요.`);
}

function picture(piece) {
  const canvas = make('canvas', { width: piece.width, height: piece.height });
  canvas.setAttribute('aria-hidden', 'true');
  canvas.getContext('2d').putImageData(new ImageData(piece.data, piece.width, piece.height), 0, 0);
  return canvas;
}

/** 고르는 칸을 대신 고른다. 사람이 고른 것과 똑같이 알려서 확인표도 같이 바뀐다. */
let choosing = false;
const choose = (id) => { choosing = true; pick.value = id; pick.dispatchEvent(new Event('input')); choosing = false; };

function use(value) {
  const like = pick.value ? null : guess(value);
  delete field.dataset.sample;
  field.value = value;
  field.dispatchEvent(new Event('input'));
  if (like && !pick.value) choose(like.value);
  for (const b of found.querySelectorAll('button')) b.setAttribute('aria-pressed', b.value === value);
  say(`${value}를 아래 칸에 적었어요. 사진과 한 글자씩 견줘 보세요.${like ? ` ${like.text} 번호 모양이라 그 물건으로 골라 두었어요. 다르면 바꾸세요.` : ''}`);
  field.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

const choice = ({ value, line }) => {
  const button = make('button', { type: 'button', className: 'second', value, textContent: value });
  button.setAttribute('aria-pressed', field.value === value);
  button.addEventListener('click', () => use(value));
  return make('li', {}, picture(lines[line].piece), button);
};

function show() {
  found.replaceChildren();
  if (!lines.length) return;
  const numbers = numbersIn(lines, fits);
  const likely = numbers.some((n) => n.fits) ? numbers.filter((n) => n.fits) : numbers.slice(0, 5);
  const others = numbers.filter((n) => !likely.includes(n));
  if (likely.length) {
    found.append(make('h2', { textContent: '사진에서 읽은 번호' }), make('p', { className: 'fine', textContent: '그림은 사진에서 오려 낸 자리예요. 그림과 같은 번호를 누르면 아래 칸에 적어요.' }), make('ul', { className: 'reads' }, ...likely.map(choice)));
  }
  if (others.length) found.append(make('details', {}, make('summary', { textContent: `다른 번호 ${others.length}개` }), make('ul', { className: 'reads' }, ...others.map(choice))));
  found.append(make('details', {}, make('summary', { textContent: `읽은 글자 모두 보기 (${lines.length}줄)` }), make('p', { className: 'read', textContent: lines.map((l) => l.text).join('\n') })));
  return numbers.length;
}

function heard({ data }) {
  if (data.step === 'download') tick(`글자 읽는 프로그램을 받는 중이에요. ${Math.min(99, Math.round((data.done / total) * 100))}%`);
  else if (data.step === 'prepare') tick('글자 읽을 준비를 하고 있어요.');
  else if (data.step === 'read') tick(data.lines ? `글자를 읽는 중이에요. ${data.lines}줄 중 ${data.line}줄` : '사진에서 글자 자리를 찾는 중이에요.');
  else if (data.step === 'failed') {
    if (data.threads < 2) return drop('이 브라우저에서는 글자를 읽지 못했어요.');
    // 일꾼을 여럿 못 쓰는 브라우저면 하나로 다시 해 봅니다.
    worker.terminate();
    worker = null;
    threads = '?one';
    send();
  }
  else if (data.step === 'done') {
    busy(false);
    lines = data.lines;
    say(show() ? '다 읽었어요. B와 8, G와 0처럼 잘못 읽을 때가 있어요.' : '번호를 찾지 못했어요. 라벨만 크게 나오게 다시 찍거나 아래 칸에 직접 적어 주세요.');
  }
}

function send() {
  if (!worker) {
    worker = new Worker(`/label-worker.js${threads}`, { type: 'module' });
    worker.onmessage = heard;
    worker.onerror = () => drop('이 브라우저에서는 글자를 읽지 못했어요.');
  }
  const photo = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  worker.postMessage({ photo }, [photo.data.buffer]);
}

async function read(blob) {
  busy(true);
  lines = [];
  show();
  say('사진에서 번호를 찾는 중이에요.');
  try {
    const picture = await createImageBitmap(blob);
    const ratio = Math.min(1, LONGEST / Math.max(picture.width, picture.height));
    canvas = make('canvas', { width: Math.round(picture.width * ratio), height: Math.round(picture.height * ratio) });
    const pen = canvas.getContext('2d', { willReadFrequently: true });
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
    picture.close();
  } catch { return drop('사진을 열지 못했어요.'); }
  slow = setTimeout(() => { late.textContent = '휴대폰에 따라 오래 걸리기도 해요. 기다리지 않고 아래 칸에 적어도 돼요.'; }, SLOW_MS);
  send();
}

file.addEventListener('change', () => { if (file.files[0]) read(file.files[0]); file.value = ''; });
if (sample) sample.disabled = false;
sample?.addEventListener('click', async () => {
  if (pick.options) choose(sample.dataset.model);
  document.getElementById('sample-label').hidden = false;
  box.scrollIntoView({ block: 'center' });
  try { read(await (await fetch(sample.dataset.src)).blob()); } catch { drop('견본을 받지 못했어요.'); }
});
// 물건을 고르면 번호 칸의 이름표가 그 번호가 적힌 자리를 말한다
if (pick.options) {
  const point = () => { field.labels[0].textContent = rule()?.label ?? '라벨에 적힌 번호'; field.placeholder = `예: ${rule()?.example ?? 'A1642'}`; };
  pick.addEventListener('input', point);
  pick.addEventListener('change', show);
}

// 첫 화면: 번호가 다 채워지는 순간 확인표에 도장을 찍는다. 할 일과 문의처는 단추를 누르면 나온다.
if (mark) {
  const button = field.form.querySelector('button[type="submit"]'), before = button.textContent, first = tryIt.textContent;
  let own = false, stamped = ''; // own: 사람이 직접 고른 물건은 바꾸지 않는다
  const judge = () => {
    if (!own) {
      const like = guess(field.value), id = like && decided(checkItem(ruleOf(like), field.value)) ? like.value : '';
      if (pick.value !== id) return choose(id); // 고르면 이 함수가 다시 불린다
    }
    const result = checkItem(rule(), field.value), now = decided(result) ? result : '';
    button.textContent = !now ? before : STAMP[now].tone === 'bad' ? '할 일 보기' : '결과 보기';
    if (now === stamped) return;
    stamped = now;
    mark.replaceChildren(...(now ? [make('b', { className: `stamp ${STAMP[now].tone}`, textContent: STAMP[now].text })] : []));
    if (now && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(20); // 도장이 찍히는 순간 휴대폰이 짧게 떨린다
  };
  button.style.minWidth = `${button.offsetWidth}px`; // 단추의 말이 바뀌어도 번호 칸의 폭은 그대로다
  field.addEventListener('input', () => {
    if (!field.value && !pick.value) own = false;
    if (!('sample' in field.dataset) && tryIt.textContent !== first) tryIt.textContent = first, why.textContent = '';
    judge();
  });
  pick.addEventListener('input', () => { if (!choosing) own = true; judge(); });
  addEventListener('pageshow', judge);
  const { value, other } = tryIt.dataset;
  tryIt.disabled = false;
  tryIt.addEventListener('click', () => {
    const next = field.value === value ? other : value;
    own = false; lines = []; show();
    field.dataset.sample = ''; // 파는 사람의 견본 반쪽은 그대로 둔다
    field.value = next;
    field.dispatchEvent(new Event('input'));
    const { marker, digits, below } = rule();
    say('');
    why.textContent = `견본 번호예요. 공지는 ${marker} 뒤 숫자가 ${String(below).padStart(digits, '0')}보다 작은 것만 대상으로 적었어요.`;
    tryIt.textContent = next === value ? `끝자리가 ${other.at(-1)}라면?` : `끝자리가 ${value.at(-1)}이라면?`;
  });
}
