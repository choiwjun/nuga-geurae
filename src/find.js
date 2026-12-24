// 사려는 물건 이름 → GenRank 카테고리 → AI에게 물어본 질문
import { pairsForQuery, searchNotices } from './recalls.js';

// 사람이 쓰는 말과 GenRank 카테고리 이름이 다를 때
const ALIAS = {
  홈캠: '아기 안전', 베이비캠: '아기 안전', 안전문: '아기 안전', 매트: '난방', 전기매트: '난방', 온수매트: '난방', 전기장판: '난방',
  킥보드: '전동킥보드', 파워뱅크: '보조배터리', 카시트: '유모차',
};
const STOP = new Set(['추천', '추천해줘', '좋은', '가장', '사려는', '살', '인기', '브랜드', '제품', '용']);

export function wordsOf(q) {
  return [...new Set(q.trim().split(/[\s,/]+/).filter((w) => w.length >= 2 && !STOP.has(w)))].slice(0, 4);
}

async function categoriesFor(api, q, words) {
  const tries = [q, ...words, ...words.flatMap((w) => Object.keys(ALIAS).filter((k) => w.includes(k)).map((k) => ALIAS[k]))];
  for (const term of [...new Set(tries)]) {
    const { data } = await api.categories(term);
    const hit = data.categories.filter((c) => c.questions > 0).sort((a, b) => (b.match?.score ?? 0) - (a.match?.score ?? 0));
    if (hit.length) return hit.slice(0, 2);
  }
  return [];
}

export async function find(api, q) {
  const words = wordsOf(q);
  const models = pairsForQuery(q);
  const notices = searchNotices(q);
  const known = new Set(models.flatMap((p) => [p.notice.no, p.earlier?.no]));
  const out = { models, notices: notices.filter((n) => !known.has(n.no)), questions: [], categories: [], failed: false };
  try {
    out.categories = await categoriesFor(api, q, words);
    const lists = await Promise.all(out.categories.map((c) => api.questions(c.key)));
    const all = lists.flatMap((l) => l.data.questions).filter((x) => x.status === 'active');
    const overlap = (x) => words.filter((w) => x.text.includes(w)).length;
    const seen = new Set();
    out.questions = all
      .filter((x) => !seen.has(x.slug) && seen.add(x.slug))
      .map((x) => ({ slug: x.slug, text: x.text, n: overlap(x) }))
      .sort((a, b) => b.n - a.n)
      .slice(0, 5);
  } catch (err) {
    if (!err.code) throw err;
    out.failed = true;
  }
  return out;
}
