// GenRank 응답 하나를 화면에 쓸 값으로 바꾼다. 네트워크와 화면을 모르는 순수 계산이다.
import { KINDS_BY_CATEGORY, matchAnswers, otherNotices } from './recalls.js';
import { describeSource, sameUrlKey } from './sources.js';

export const AI_NAME = {
  'anthropic/claude-haiku-5.5': 'Claude',
  'google/gemini-3.5-flash-lite': 'Gemini',
  'openai/gpt-6-luna': 'ChatGPT',
  'serpapi/google-ai-overview': '구글 AI 개요',
  'serpapi/naver-ai-mode': '네이버 AI탭',
  'serpapi/naver-ai-overview': '네이버 AI 브리핑',
};
export const aiName = (id, models = []) => AI_NAME[id] ?? models.find((m) => m.model_id === id)?.name ?? id;

/** '싸이벡스 (유아용품 브랜드)' → '싸이벡스' */
export const shortName = (name) => name.replace(/\s*\([^()]*(?:브랜드|회사)[^()]*\)\s*$/, '');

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
    notChecked: count(sources, 'not_checked'),
  };
}

/** 두 곳 이상의 AI가 똑같이 인용한 글 */
function sharedSources(ais) {
  const seen = new Map();
  for (const a of ais) for (const s of a.sources) {
    const key = sameUrlKey(s.url);
    if (!seen.has(key)) seen.set(key, { ...s, ais: new Set() });
    seen.get(key).ais.add(a.ai);
  }
  return [...seen.values()].filter((s) => s.ais.size > 1).map((s) => ({ ...s, ais: [...s.ais] }));
}

export function readAnswer(result) {
  const { question, responses = [], models = [], week_start: week } = result;
  const answered = responses.filter((r) => r.status === 'ok');
  const kinds = (question.categories ?? []).flatMap((c) => KINDS_BY_CATEGORY[c] ?? []);
  const matches = matchAnswers(answered);
  const ais = responses.map((r) => perAi(r, models));
  const named = (ids) => ids.map((id) => aiName(id, models));
  return {
    slug: question.slug,
    text: question.text,
    active: question.status === 'active',
    category: question.categories?.[0] ?? null,
    week,
    asked: responses.length,
    kinds,
    recalled: matches.filter((m) => m.saidBy.length).map((m) => ({ pair: m.pair, ais: named(m.saidBy) })),
    similar: matches.flatMap((m) => {
      const names = [...new Set(m.similarBy.map((s) => s.name))];
      return names.map((name) => ({ pair: m.pair, name, ais: named(m.similarBy.filter((s) => s.name === name).map((s) => s.model_id)) }));
    }),
    otherNotices: otherNotices(answered, kinds, matches),
    ais,
    shared: sharedSources(ais),
  };
}

/** 여러 질문을 모아, 이번 주 AI가 권한 모델 중 공지가 있는 것 */
export function recalledAcross(answers) {
  const out = new Map();
  for (const a of answers) for (const r of a.recalled) {
    if (!out.has(r.pair.id)) out.set(r.pair.id, { pair: r.pair, ais: new Set(), questions: [] });
    const row = out.get(r.pair.id);
    r.ais.forEach((n) => row.ais.add(n));
    row.questions.push({ slug: a.slug, text: a.text, ais: r.ais, week: a.week });
  }
  return [...out.values()]
    .map((r) => ({ ...r, ais: [...r.ais] }))
    .sort((a, b) => b.ais.length - a.ais.length || b.pair.notice.announced.localeCompare(a.pair.notice.announced));
}
