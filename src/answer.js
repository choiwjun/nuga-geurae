// GenRank 응답 하나를 화면에 쓸 값으로 바꾼다. 네트워크와 화면을 모르는 순수 계산이다.
import { KINDS_BY_CATEGORY, matchAnswers, otherNotices, plainText } from './recalls.js';
import { describeSource } from './sources.js';

export const AI_NAME = {
  'anthropic/claude-haiku-5.5': 'Claude',
  'google/gemini-3.5-flash-lite': 'Gemini',
  'openai/gpt-6-luna': 'ChatGPT',
  'serpapi/bing-copilot': '마이크로소프트 코파일럿',
  'serpapi/google-ai-mode': '구글 AI 모드',
  'serpapi/google-ai-overview': '구글 AI 개요',
  'serpapi/naver-ai-mode': '네이버 AI탭',
  'serpapi/naver-ai-overview': '네이버 AI 브리핑',
};
export const aiName = (id, models = []) => AI_NAME[id] ?? models.find((m) => m.model_id === id)?.name ?? id;

/** '싸이벡스 (유아용품 브랜드)' → '싸이벡스' */
export const shortName = (name) => name.replace(/\s*\([^()]*(?:브랜드|회사)[^()]*\)\s*$/, '');

/** 짝의 브랜드를 GenRank 응답에 있는 이름과 주소로 찾는다. 응답에 없으면 null이고 링크를 만들지 않는다. */
export function brandOf(pair, entities) {
  const called = (e, brand) => e.name.split(/[()]/).some((part) => part.trim().toLowerCase() === brand.toLowerCase());
  for (const brand of pair.brand) {
    const hit = entities.find((e) => called(e, brand));
    if (hit) return { name: pair.brand[0], slug: hit.slug };
  }
  return null;
}

/** 이번 주 답 글에 이 짝의 브랜드 이름이 든 AI를 질문마다 모은다. */
export function saidBrand(pair, results) {
  const called = new RegExp(pair.brand.join('|'), 'i');
  return results.flatMap(({ question, models, responses }) => {
    const ais = responses.filter((r) => r.status === 'ok' && called.test(plainText(r.response_text))).map((r) => aiName(r.model_id, models));
    return ais.length ? [{ slug: question.slug, text: question.text, ais }] : [];
  });
}

const count = (list, status) => list.filter((s) => s.status === status).length;

function perAi(r, models) {
  const sources = (r.citations ?? []).map(describeSource);
  const names = [...(r.entities ?? [])].sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9));
  return {
    model_id: r.model_id,
    ai: aiName(r.model_id, models),
    answered: r.status === 'ok',
    first: names.slice(0, 3).map((e) => ({ name: shortName(e.name), slug: e.slug })),
    sources,
    seen: sources.length,
    seller: count(sources, 'seller'),
    commission: count(sources, 'commission'),
    checkedNone: count(sources, 'checked_none'),
    notOpened: count(sources, 'not_opened'),
    notChecked: count(sources, 'not_checked'),
  };
}

export function readAnswer(result) {
  const { question, responses = [], models = [], week_start: week } = result;
  const answered = responses.filter((r) => r.status === 'ok');
  const kinds = (question.categories ?? []).flatMap((c) => KINDS_BY_CATEGORY[c] ?? []);
  const matches = matchAnswers(answered);
  const ais = responses.map((r) => perAi(r, models));
  const entities = [...responses.flatMap((r) => r.entities ?? []), ...(result.entities ?? [])];
  const named = (ids) => ids.map((id) => aiName(id, models));
  return {
    slug: question.slug,
    text: question.text,
    active: question.status === 'active',
    category: question.categories?.[0] ?? null,
    week,
    asked: responses.length,
    kinds,
    recalled: matches.filter((m) => m.saidBy.length).map((m) => ({
      pair: m.pair,
      ais: named(m.saidBy),
      says: ais.filter((a) => m.saidBy.includes(a.model_id)),
      brand: brandOf(m.pair, entities),
    })),
    similar: matches.flatMap((m) => {
      const names = [...new Set(m.similarBy.map((s) => s.name))];
      return names.map((name) => ({ pair: m.pair, name, ais: named(m.similarBy.filter((s) => s.name === name).map((s) => s.model_id)) }));
    }),
    otherNotices: otherNotices(answered, kinds, matches),
    ais,
  };
}

/** 여러 질문을 모아, 이번 주 AI 답에 나온 모델 중 공지가 있는 것 */
export function recalledAcross(answers) {
  const out = new Map();
  for (const a of answers) for (const r of a.recalled) {
    if (!out.has(r.pair.id)) out.set(r.pair.id, { pair: r.pair, brand: null, category: a.category, ais: new Set(), questions: [], sources: [] });
    const row = out.get(r.pair.id);
    row.brand ??= r.brand;
    r.ais.forEach((n) => row.ais.add(n));
    row.questions.push({ slug: a.slug, text: a.text, ais: r.ais, week: a.week });
    row.sources.push(...r.says.flatMap((s) => s.sources));
  }
  return [...out.values()]
    .map((r) => ({ ...r, ais: [...r.ais] }))
    .sort((a, b) => b.ais.length - a.ais.length || b.pair.notice.announced.localeCompare(a.pair.notice.announced));
}
