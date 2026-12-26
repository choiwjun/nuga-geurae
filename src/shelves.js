// 브랜드와 물건 종류마다 하나씩 있는 화면의 목록
import { notices, pairs } from './recalls.js';

const BRAND_SLUG = {
  스토케: 'stokke', 부가부: 'bugaboo', 다이치: 'daiichi', 줄즈: 'joolz', 브라이텍스: 'britax',
  앤커: 'anker', 롤리고고: 'rolligogo', AU테크: 'autech', 나노휠: 'nanowheel', 알톤: 'alton',
};

const bike = (n) => /자전거/.test(`${n.item} ${n.model} ${n.brand}`);
const KINDS = [
  { slug: 'strollers', name: '유모차', word: /유모차/, notice: (n) => n.kind === '유모차' },
  { slug: 'car-seats', name: '카시트·부속', word: /카시트/, notice: (n) => n.kind === '카시트' },
  { slug: 'power-banks', name: '보조배터리', word: /보조 ?배터리/, notice: (n) => n.kind === '보조배터리' },
  { slug: 'e-scooters', name: '전동킥보드', word: /킥보드/, notice: (n) => n.kind === '전동킥보드·전기자전거' && !bike(n) },
  { slug: 'e-bikes', name: '전기자전거', word: /전기 ?자전거/, notice: (n) => n.kind === '전동킥보드·전기자전거' && bike(n) },
];

const latest = (list) => list.toSorted((a, b) => b.announced.localeCompare(a.announced));

export const kinds = KINDS.map((k) => ({ ...k, pairs: pairs.filter((p) => k.notice(p.notice)), notices: latest(notices.filter(k.notice)) }));

// '○○ 카시트 전용 쿨시트'처럼 다른 회사가 만든 물건은 그 브랜드의 공지로 보지 않는다
export const brands = [...Map.groupBy(pairs, (p) => p.brand[0])].map(([name, own]) => {
  const called = new RegExp(own[0].brand.join('|'), 'i');
  const linked = new Set(own.flatMap((p) => [p.notice.no, p.earlier?.no]));
  return { slug: BRAND_SLUG[name], name, pairs: own, notices: latest(notices.filter((n) => linked.has(n.no) || (called.test(`${n.brand} ${n.model} ${n.item}`) && !/전용/.test(n.model)))) };
});

export const kindOf = (pair) => kinds.find((k) => k.pairs.includes(pair));
export const brandPageOf = (pair) => brands.find((b) => b.pairs.includes(pair));
