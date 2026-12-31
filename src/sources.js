// AI가 답에 인용한 글을 나눈다. 모르는 것은 추측하지 않고 '모름'으로 둔다.
import { readFileSync } from 'node:fs';
import { parseCsv } from './csv.js';

const table = parseCsv(readFileSync(new URL('../data/disclosures.csv', import.meta.url), 'utf8'));

// 도메인과 글 제목을 직접 보고 정한 제조사 사이트
const MAKERS = new Set([
  'babydan.com', 'aguardmall.com', 'loovo.co.kr', 'samsung.com', 'news.samsung.com', 'tp-link.com',
  'kr.roborock.com', 'lge.co.kr', 'sony.co.kr', 'apple.com', 'ikea.com', 'winix.com', 'babybjorn.kr',
  'cybex-online.com', 'joiebaby.co.kr', 'kdnavien.co.kr', 'pognae.com', 'ryanbaby.co.kr',
  'samchuly.co.kr', 'ssteamboy.com', 'blog.3boon1.com', 'bugaboo.com', 'joolz.co.kr',
  'orbitbabyusa.com', 'stokke.com', 'inglesina.com', 'nunababy.com', 'babyjogger.eu',
]);
const SHOPS = new Set(['shopping.yahoo.com', 'cybex-shop.co.kr', 'm.crederemall.co.kr', 'bhhacerloovo.cafe24.com', 'cuddlesandcarriages.com', 'babylist.com']);
const REVIEW = new Set(['portal', 'social', 'community']);

export const GROUP_LABEL = {
  shop: '파는 곳', maker: '만든 회사', review: '블로그·영상·커뮤니티', media: '언론', public: '공공기관', unknown: '종류 모름',
};

export function groupOf({ domain = '', type }) {
  if (type === 'shopping' || SHOPS.has(domain)) return 'shop';
  if (MAKERS.has(domain)) return 'maker';
  if (REVIEW.has(type)) return 'review';
  if (type === 'public' || type === 'media') return type;
  return 'unknown';
}

/** 같은 글인지 견주는 값. www와 추적용 꼬리표는 떼고 글 번호는 남긴다. */
export function sameUrlKey(url) {
  if (!URL.canParse(url)) return url;
  const u = new URL(url);
  const host = u.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  let path = u.pathname;
  try { path = decodeURIComponent(path); } catch { /* 깨진 주소는 그대로 견준다 */ }
  const keep = [...u.searchParams].filter(([k]) => /^(v|p|id|idx|seq|no|logno|articleno|\w*_no|\w*id|query)$/i.test(k)).sort();
  return host + path.replace(/\/$/, '') + (keep.length ? `?${keep.map((kv) => kv.join('=')).join('&')}` : '');
}

const disclosures = new Map(table.map((d) => [sameUrlKey(d.url), d]));

/** seller | commission | checked_none | not_opened | not_checked */
export function describeSource(citation) {
  const group = groupOf(citation);
  const base = { url: citation.url, domain: citation.domain, title: citation.title || citation.domain, group };
  if (group === 'shop' || group === 'maker') return { ...base, status: 'seller' };
  const found = disclosures.get(sameUrlKey(citation.url));
  if (!found) return { ...base, status: 'not_checked' };
  if (found.disclosure === 'yes') return { ...base, status: 'commission', quote: found.quote, checkedOn: found.checked_on };
  if (found.disclosure === 'closed') return { ...base, status: 'not_opened', why: found.quote, checkedOn: found.checked_on };
  return { ...base, status: 'checked_none', checkedOn: found.checked_on };
}

/** 여러 답의 근거 글을 합쳐 센다. 같은 글은 한 번만 센다. */
export function countSources(sources) {
  const unique = [...new Map(sources.map((s) => [sameUrlKey(s.url), s])).values()];
  const of = (status) => unique.filter((s) => s.status === status).length;
  return { total: unique.length, seller: of('seller'), commission: of('commission'), checkedNone: of('checked_none'), notOpened: of('not_opened'), notChecked: of('not_checked') };
}
