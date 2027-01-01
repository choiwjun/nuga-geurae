// AI 답에 나온 모델 이름과 정부 리콜 공지를 잇는다.
// '같은 모델'은 공지와 하나씩 대조해 data/pairs.json에 고정한 짝으로만 판정한다.
import { readFileSync } from 'node:fs';
import { parseCsv } from './csv.js';
import { hasWords, nameWords } from '../public/mine.js';

const read = (name) => readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8');

export const NOTICES_CHECKED_ON = '2026-12-31';
export const OFFICIAL_SEARCH = 'https://www.safetykorea.kr/recall/recallBoard';

/** 새것부터. 화면의 목록과 저장한 물건의 새 소식이 이 순서를 그대로 쓴다. */
export const notices = parseCsv(read('recalls.csv')).sort((a, b) => b.announced.localeCompare(a.announced));
const byNo = new Map(notices.map((n) => [n.no, n]));
export const pairs = JSON.parse(read('pairs.json')).map((p) => ({ ...p, notice: byNo.get(p.notice), earlier: p.earlier && { ...p.earlier, notice: byNo.get(p.earlier.no) } }));
/** 공지에 나온 그 모델(이나 그 부속품)의 짝. 시리즈 이름만 같은 짝은 답이 리콜된 모델을 말했는지 알 수 없어 합계에서 뺀다. */
export const exact = (pair) => pair.relation !== 'series';

/** 이름마다 한글과 영어로 적힌 모양. 영어 이름은 다른 낱말 속에 든 글자를 잡지 않게 앞뒤가 영어가 아닐 때만 찾는다(Combi와 combination). */
const spelled = (names) => new RegExp(names.map((x) => (/[A-Za-z]/.test(x) ? `(?<![A-Za-z])${x}(?![A-Za-z])` : x)).join('|'), 'i');
const brands = Object.entries(JSON.parse(read('brands.json'))).map(([name, names]) => ({ name, names, re: spelled(names) }));

/** 공지에 적힌 브랜드. 브랜드 칸과 회사 칸에서 찾고, 브랜드 칸이 비었으면 모델 이름에서 찾는다.
 * '○○ 카시트 전용 쿨시트'처럼 그 브랜드 물건에 끼우는 다른 회사 물건은 뺀다. */
const brandsOf = (n) => {
  const filled = /[가-힣A-Za-z]/.test(n.brand);
  const text = `${n.brand} ${n.company} ${filled || /전용/.test(n.model) ? '' : `${n.model} ${n.item}`}`;
  return brands.filter((b) => b.re.test(text));
};

export const isBike = (n) => /자전거/.test(`${n.item} ${n.model} ${n.brand}`);
// 같은 물건을 부르는 여러 이름. 맨 앞이 대표 이름이다. 공지에는 카시트가 '자동차용 어린이 보호장치'로 적혀 있다.
export const CALLED = [
  ['유모차', '유아차'], ['카시트', '베이비시트'], ['아기침대', '유아침대', '유아용침대'],
  ['보조배터리', '파워뱅크', '외장배터리', '휴대용배터리'],
  ['전동킥보드', '킥보드', '전동스쿠터', '전기스쿠터'], ['전기자전거', '전동자전거', '이바이크'],
  ['온수매트', '온수장판'], ['전기매트', '전기장판', '전기요', '전기담요', '온열매트', '탄소매트'],
];
const namesOf = (thing) => CALLED.find(([name]) => name === thing);
/** 적은 말에 든 물건. '휴대용 유아차' → '유모차'. 이름 뒤에 글자가 이어지면 다른 말로 본다('유아 차량용', '전기요금'). */
export function thingIn(q) {
  const s = nameWords(q).join(' ');
  return CALLED.find((names) => names.some((name) => new RegExp(`${[...name].join(' ?')}(?![가-힣])`).test(s)))?.[0];
}
const thingOf = (n) => ({
  '전동킥보드·전기자전거': isBike(n) ? '전기자전거' : '전동킥보드',
  '전기·온수매트': /온수/.test(`${n.item} ${n.model} ${n.brand}`) ? '온수매트' : '전기매트',
})[n.kind] ?? n.kind;

// 공지마다 브랜드와, 찾기에 쓸 다른 이름을 붙여 둔다
for (const n of notices) {
  const own = brandsOf(n);
  n.brands = own.map((b) => b.name);
  const linked = pairs.filter((p) => p.notice === n || p.earlier?.notice === n);
  const things = new Set([thingOf(n), ...linked.map((p) => p.kind)]);
  n.also = [...[...things].flatMap(namesOf), n.company, ...own.flatMap((b) => b.names), ...linked.flatMap((p) => [p.name, p.also])].filter(Boolean).join(' ');
}
export const noticesOfBrand = (name) => notices.filter((n) => n.brands.includes(name));

/** 같은 모델이라도 일부만 대상이라고 적은 공지. 공지 전문을 하나씩 읽고 그 문장을 옮겨 적었다. */
export const unitRules = parseCsv(read('unit-rules.csv')).map((r) => ({ ...r, notice: byNo.get(r.no) }));

/** 고른 공지가 모두 몇 건이고, 그중 일부만 대상인 공지가 무엇인지 */
export const partlyRecalled = (pick = () => true) => ({ all: notices.filter(pick).length, some: unitRules.filter((r) => pick(r.notice)) });

// GenRank 카테고리와, 공지를 모아 둔 물건 종류
export const KINDS_BY_CATEGORY = {
  'products-baby-strollers': ['유모차', '카시트'],
  'products-electronics-power': ['보조배터리'],
  'products-baby-nursery': ['아기침대'],
  'products-vehicles-micromobility': ['전동킥보드·전기자전거'],
};

const NEAR = 60;

/** 링크 주소 속 글자가 모델 이름으로 잡히지 않게 주소를 지운다. */
export function plainText(text = '') {
  return text
    .replace(/\]\((?:[^()\s]|\([^()\s]*\))*\)/g, ']')
    .replace(/https?:\/\/[^\s)\]]+/g, ' ')
    .replace(/\*\*/g, '')
    .replace(/[ \t]+/g, ' ');
}

/** 답 어디에든 리콜 얘기가 있는가. '최신 리콜 기준은 제조사에서 확인하세요'처럼 스치는 말도 센다. */
export const saysRecall = (text) => /리콜|회수|결함|무상\s?수리|사용\s?중지|\brecall/i.test(plainText(text));

/** 답 어디에든 물건에 적힌 번호나 만든 날짜를 보라는 말이 있는가. 스치는 말도 센다. */
export const saysLabel = (text) => /(?:일련|제조|인증|모델|시리얼|제품)\s?번호|시리얼|라벨|스티커|(?<![a-z])s\/n(?![a-z])|\bserial|(?:제조|생산)\s?(?:일자|연월|년월|주차|시기)/i.test(plainText(text));

const anyOf = (list) => list.join('|');

/** 답 하나에서 짝의 모델 이름을 찾는다. 브랜드가 가까이 있을 때만 센다. */
export function findPair(text, pair) {
  const model = new RegExp(`(?<![가-힣A-Za-z])(?:${anyOf(pair.model)})`, 'gi');
  const brand = new RegExp(anyOf(pair.brand), 'i');
  let said = false;
  const similar = new Set();
  for (const m of text.matchAll(model)) {
    const end = m.index + m[0].length;
    const around = text.slice(Math.max(0, m.index - NEAR), end + NEAR);
    if (!brand.test(around)) continue;
    const after = text.slice(end, end + 12);
    const other = pair.lookalikes.find((l) => new RegExp(`^[\\s(-]*(?:${l.after})`, 'i').test(after));
    if (other) similar.add(other.name);
    else said = true;
  }
  return { said, similar: [...similar] };
}

const found = new WeakMap();
/** 답 하나에서 짝마다 찾은 것. 여러 화면이 같은 답을 되풀이해 보므로 답마다 한 번만 찾고 기억한다. */
function foundIn(answer) {
  if (!found.has(answer)) {
    const text = plainText(answer.response_text);
    found.set(answer, pairs.map((pair) => findPair(text, pair)));
  }
  return found.get(answer);
}

/** AI별 답 → 짝마다 { pair, saidBy, similarBy } */
export function matchAnswers(answers) {
  return pairs
    .map((pair, i) => {
      const saidBy = [], similarBy = [];
      for (const answer of answers) {
        const hit = foundIn(answer)[i];
        if (hit.said) saidBy.push(answer.model_id);
        for (const name of hit.similar) similarBy.push({ model_id: answer.model_id, name });
      }
      return { pair, saidBy, similarBy };
    })
    .filter((m) => m.saidBy.length || m.similarBy.length)
    .sort((a, b) => b.saidBy.length - a.saidBy.length || b.pair.notice.announced.localeCompare(a.pair.notice.announced));
}

/** AI가 말한 브랜드의 다른 모델 공지. 같은 모델로 이은 공지는 뺀다. */
export function otherNotices(answers, kinds, matched) {
  if (!kinds.length) return [];
  const text = answers.map((a) => plainText(a.response_text)).join('\n');
  const used = new Set(matched.filter((m) => m.saidBy.length).flatMap((m) => [m.pair.notice.no, m.pair.earlier?.no]));
  const out = [];
  for (const { name, re } of brands) {
    if (!re.test(text)) continue;
    const list = noticesOfBrand(name).filter((n) => kinds.includes(n.kind) && !used.has(n.no));
    if (list.length) out.push({ brand: name, list });
  }
  return out.sort((a, b) => a.brand.localeCompare(b.brand, 'ko'));
}

const squash = (s) => s.toLowerCase().replace(/[\s·\-_/(),.]/g, '');

/** 입력한 말로 모델과 공지를 찾는다. 판정이 아니라 찾기다.
 * models는 이름을 적었거나 찾은 공지에 이은 모델, similar는 이름만 비슷하고 공지에는 없는 모델, notices는 낱말이 모두 든 공지.
 * 그런 공지가 없어도 물건 종류를 알면(thing) 그 종류의 공지를 모두 고르고 instead를 켠다. */
export function search(q) {
  const s = squash(q), name = thingIn(q);
  const having = (words) => notices.filter((n) => hasWords(words, n));
  const own = having(q), all = name ? having(name) : [];
  const instead = !own.length && all.length > 0, list = instead ? all : own;
  const models = [], similar = [];
  for (const pair of s.length < 2 ? [] : pairs) {
    const named = findPair(plainText(`${pair.brand[0]} ${q}`), pair);
    if (named.said || squash(pair.name) === s) models.push(pair);
    else if (named.similar.length) similar.push(...named.similar.map((name) => ({ name, pair })));
    else if (list.includes(pair.notice)) models.push(pair);
  }
  return { models, similar, notices: list, thing: name && { name, count: all.length }, instead };
}

/** 이 모델에 대한 공지 번호: 짝으로 고정한 것과, 목록에서 브랜드와 모델 이름이 함께 적힌 같은 종류의 것.
 * '○○ 카시트 전용 쿨시트'처럼 그 모델에 끼우는 다른 물건은 뺀다. */
export function noticesAbout(pair) {
  const model = new RegExp(anyOf(pair.model), 'i'), brand = new RegExp(anyOf(pair.brand), 'i');
  const named = notices.filter((n) => n.kind === pair.notice.kind && !/전용/.test(n.model) && model.test(`${n.item} ${n.model}`) && brand.test(`${n.item} ${n.model} ${n.brand}`));
  return [...new Set([pair.notice.no, pair.earlier?.no, ...named.map((n) => n.no)])].filter(Boolean);
}
