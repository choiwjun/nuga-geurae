// 사람이 붙여 넣은 AI 답 하나를 읽는다. 저장하지 않고, 네트워크도 쓰지 않는 순수 계산이다.
import { bare, checkItem, codeIn, looksLike, nearlySame } from './check.js';
import { findPair, notices, otherNotices, pairs, plainText } from './recalls.js';
import { describeSource, sameUrlKey } from './sources.js';

export const MAX_CHARS = 20_000;

// 답이 어떤 물건 얘기인지. 공지는 답에 나온 종류 안에서만 견준다
const KIND_WORDS = {
  유모차: /유모차|스트롤러|stroller/i,
  카시트: /카시트|car ?seat/i,
  보조배터리: /보조 ?배터리|파워 ?뱅크|power ?bank/i,
  아기침대: /(?:아기|유아용?) ?침대|요람/,
  '전기·온수매트': /(?:전기|온수) ?매트|전기 ?장판|전기요/,
  '전동킥보드·전기자전거': /킥보드|전기 ?자전거|스쿠터|e-?bike|scooter/i,
};

/** 공지의 모델 칸에서 글자와 숫자가 섞인 번호만 고른다. '10000mAh' 같은 용량은 번호가 아니다. */
export const modelCodes = (model) => (model.match(/[A-Za-z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*/g) ?? [])
  .filter((c) => /\d/.test(c) && c.replace(/-/g, '').length >= 4);

/** 공지 하나에 적힌 번호들: 모델 칸의 번호와 인증번호 */
export const numbersOf = (notice) => [...modelCodes(notice.model), ...(notice.cert ? notice.cert.split(' ') : [])];

/** 번호로 찾을 수 있는 공지의 수 */
export const NUMBERED = notices.filter((n) => numbersOf(n).length).length;

/** 한 글자를 잘못 읽거나 빠뜨렸거나, 한쪽이 다른 쪽의 앞부분인가. A1112와 A1112011, 끝이 잘린 인증번호 */
function nearly(a, b) {
  if (nearlySame(a, b)) return true;
  const [short, long] = [bare(a), bare(b)].sort((x, y) => x.length - y.length);
  return short.length >= 5 && short.length >= long.length * 0.6 && long.startsWith(short);
}

/** 라벨에서 읽은 번호가 적힌 공지. 글자까지 같은 것과 비슷한 것을 나눈다. 줄표와 띄어쓰기, 대소문자는 보지 않는다. */
export function noticesWithCode(value) {
  const same = pairs.filter((p) => p.check?.type === 'code' && checkItem(p.check, value) === 'target');
  const shaped = pairs.filter((p) => !same.includes(p) && looksLike(p.check, value));
  const rest = notices.filter((n) => ![...same, ...shaped].some((p) => p.notice === n));
  const exact = rest.filter((n) => numbersOf(n).some((c) => bare(c) === bare(value)));
  return { pairs: same, shaped, notices: exact, near: rest.filter((n) => !exact.includes(n) && numbersOf(n).some((c) => nearly(c, value))) };
}

/** 답에 붙은 글 주소를 우리가 이미 확인한 자료와 견준다. 모르는 주소는 세기만 한다. */
function linksIn(raw) {
  const found = new Map();
  for (const [link] of raw.matchAll(/https?:\/\/[^\s<>"'\])]+/g)) {
    try {
      const url = link.replace(/[.,;:!?]+$/, '');
      const domain = new URL(url).hostname.replace(/^www\./, '');
      found.set(sameUrlKey(url), describeSource({ url, domain }));
    } catch { /* 주소가 아니면 넘어간다 */ }
  }
  const all = [...found.values()];
  return { total: all.length, known: all.filter((s) => s.status !== 'not_checked') };
}

export function readPasted(raw) {
  const text = plainText(raw);
  const kinds = Object.keys(KIND_WORDS).filter((k) => KIND_WORDS[k].test(text));
  const hits = pairs.map((pair) => ({ pair, ...findPair(text, pair) }));
  const recalled = hits.filter((h) => h.said).map((h) => h.pair);
  const used = new Set(recalled.flatMap((p) => [p.notice.no, p.earlier?.no]));
  const coded = notices.filter((n) => kinds.includes(n.kind) && !used.has(n.no) && numbersOf(n).some((c) => codeIn(text, c)));
  coded.forEach((n) => used.add(n.no));
  const others = otherNotices([{ response_text: raw }], kinds, [])
    .map((o) => ({ ...o, list: o.list.filter((n) => !used.has(n.no)) }))
    .filter((o) => o.list.length);
  return {
    kinds,
    recalled,
    similar: hits.flatMap((h) => h.similar.map((name) => ({ pair: h.pair, name }))),
    coded,
    others,
    links: linksIn(raw),
  };
}

// 써 보기용으로 지어낸 답. 실제 AI 답이 아니고, 화면에도 그렇게 적는다
export const SAMPLE = `가볍고 접기 쉬운 유모차로는 아래 두 가지를 많이 찾습니다.

1. 스토케 요요3: 작게 접혀서 비행기에 들고 타기 좋습니다.
2. 부가부 드래곤플라이 플러스: 한 손으로 접히고 수납공간이 넓습니다.

중고로 산다면 바퀴와 브레이크 상태를 먼저 확인하세요.`;
