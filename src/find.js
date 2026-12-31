// 사려는 물건 이름 → GenRank 카테고리 → AI에게 물어본 질문
import { nameWords } from '../public/mine.js';
import { search } from './recalls.js';

// GenRank 질문에 다른 말로 적힌 물건. 오른쪽은 같은 물건이거나 가장 가까운 물건이다.
const ASKED = { 전기매트: '온수매트', 홈캠: '베이비캠', 베이비캠: '홈캠' };

const plain = (s) => s.toLowerCase().replace(/\s+/g, '');
/** 찾는 말 그대로, 물건의 대표 이름, 붙여 쓴 말, 낱말 순서 */
const termsOf = (q, thing) => [...new Set([q.trim().toLowerCase(), thing?.name, plain(q), ...nameWords(q)].flatMap((w) => [w, ASKED[w]]).filter(Boolean))];

/** 한 번 찾을 때 많아야 네 번 묻는다. GenRank는 하루에 부를 수 있는 수가 정해져 있다. */
async function categoriesFor(api, terms) {
  for (const term of terms.slice(0, 4)) {
    const { data } = await api.categories(term);
    const hit = data.categories.filter((c) => c.questions > 0).sort((a, b) => (b.match?.score ?? 0) - (a.match?.score ?? 0));
    if (hit.length) return hit.slice(0, 2);
  }
  return [];
}

export async function find(api, q) {
  const { models, similar, notices, thing, instead } = search(q);
  const linked = new Set(models.flatMap((p) => [p.notice, p.earlier?.notice]));
  const out = { models, similar, thing, instead, notices: notices.filter((n) => !linked.has(n)), known: notices.map((n) => n.no), questions: [], categories: [], near: false, failed: false };
  try {
    const terms = termsOf(q, thing);
    const categories = await categoriesFor(api, terms);
    const lists = await Promise.all(categories.map((c) => api.questions(c.key)));
    // 찾는 사람이 적은 말이 든 질문을 앞에 둔다
    const hits = (text) => terms.filter((t) => plain(text).includes(plain(t))).reduce((n, t) => n + (plain(q).includes(plain(t)) ? 10 : 1), 0);
    const seen = new Set();
    const all = lists
      .flatMap((l, i) => l.data.questions.map((x) => ({ slug: x.slug, text: x.text, status: x.status, from: categories[i], n: hits(x.text) })))
      .filter((x) => x.status === 'active' && !seen.has(x.slug) && seen.add(x.slug));
    const named = all.filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
    // 이 이름이 적힌 질문이 없으면, 종류 이름이 맞을 때만 그 종류의 질문을 보여 준다
    out.near = named.length === 0;
    out.questions = (out.near ? all.filter((x) => x.from.match?.kind === 'name') : named).slice(0, 5);
    out.categories = categories.filter((c) => out.questions.some((x) => x.from === c));
  } catch (err) {
    if (!err.code) throw err;
    out.failed = true;
  }
  return out;
}
