// 라벨 사진에서 번호를 읽어 아래 칸에 대신 적습니다. 이 파일이 없어도 손으로 적으면 똑같이 됩니다.
// 사진은 이 브라우저 안에서만 다룹니다. 판정은 하지 않고, 사람이 견줘 본 뒤 단추를 눌러야 확인합니다.
import { checkItem, isCert, looksLike } from '/check.js';
import { numbersIn } from '/label-reader.js';

const LONGEST = 2000;
const SLOW_MS = 40_000;
const box = document.getElementById('scan');
const file = document.getElementById('photo');
const pick = document.getElementById('m');
const field = document.getElementById('v');
const state = document.getElementById('state');
const step = document.getElementById('step');
const found = document.getElementById('found');
const sample = document.getElementById('sample');
const total = Number(box.dataset.bytes);
box.hidden = false;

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
const busy = (on) => { file.disabled = on; if (sample) sample.disabled = on; box.setAttribute('aria-busy', on); clearTimeout(slow); };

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
const choose = (id) => { pick.value = id; pick.dispatchEvent(new Event('input')); };

function use(value) {
  field.value = value;
  field.dispatchEvent(new Event('input'));
  const like = pick.value ? null : guess(value);
  if (like) choose(like.value);
  for (const b of found.querySelectorAll('button')) b.setAttribute('aria-pressed', b.value === value);
  say(`${value}를 아래 칸에 적었어요. 사진과 한 글자씩 견줘 보세요.${like ? ` ${like.text.split(':')[0]} 번호 모양이라 그 물건으로 골라 두었어요. 다르면 바꾸세요.` : ''}`);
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
  say('사진을 여는 중이에요.');
  try {
    const picture = await createImageBitmap(blob);
    const ratio = Math.min(1, LONGEST / Math.max(picture.width, picture.height));
    canvas = make('canvas', { width: Math.round(picture.width * ratio), height: Math.round(picture.height * ratio) });
    const pen = canvas.getContext('2d', { willReadFrequently: true });
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
    picture.close();
  } catch { return drop('사진을 열지 못했어요.'); }
  slow = setTimeout(() => { box.querySelector('.slow').hidden = false; }, SLOW_MS);
  send();
}

file.addEventListener('change', () => { if (file.files[0]) read(file.files[0]); file.value = ''; });
if (sample) sample.hidden = false;
sample?.addEventListener('click', async () => {
  if (pick.options) choose(sample.dataset.model);
  document.getElementById('sample-label').hidden = false;
  box.scrollIntoView({ block: 'center' });
  try { read(await (await fetch(sample.dataset.src)).blob()); } catch { drop('견본을 받지 못했어요.'); }
});
if (pick.options) pick.addEventListener('change', () => { field.placeholder = `예: ${rule()?.example ?? 'A1642'}`; show(); });
