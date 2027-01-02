// 같은 질문의 지난 주 답과 견준다. 네트워크와 화면을 모르는 순수 계산이다.
import { aiName, shortName } from './answer.js';
import { matchAnswers, saysLabel, saysRecall } from './recalls.js';
import { sentenceAbout } from './said.js';

export const WEEKS = 4;

/** '2026-12-20' → 그 앞 세 주의 시작일, 가까운 주부터 */
export function weeksBefore(week, n = WEEKS - 1) {
  const start = Date.parse(`${week}T00:00:00Z`);
  return Array.from({ length: n }, (_, i) => new Date(start - (i + 1) * 7 * 864e5).toISOString().slice(0, 10));
}

const answeredBy = (result, ids) => result.responses.filter((r) => r.status === 'ok' && ids.has(r.model_id));

/** 그 주 답에 나온 이름들. GenRank가 답에서 뽑은 이름을 쓴다. */
const namesIn = (responses) => new Map(responses.flatMap((r) => (r.entities ?? []).map((e) => [e.slug, shortName(e.name)])));

const parts = (name) => name.split(/[()]/).map((p) => p.trim().toLowerCase()).filter(Boolean);
/** GenRank에는 '미마'와 'MIMA (미마)'처럼 한 이름이 둘로 있기도 하다. 한쪽 이름 전체가 다른 쪽의 일부면 같은 이름으로 본다. */
export const sameName = (a, b) => parts(a).includes(b.trim().toLowerCase()) || parts(b).includes(a.trim().toLowerCase());

/**
 * 이번 주와 지난 주 응답 → 주마다 리콜 모델을 말한 AI, 줄곧 나온 이름, 이번 주에만 나온 이름.
 * 묻는 AI가 주마다 달라서, 이번 주에도 물은 AI의 답만 견준다. 견줄 지난 주가 없으면 null.
 */
export function compareWeeks(current, past) {
  const usable = past.filter((r) => r && r.week_start < current.week_start);
  if (!usable.length) return null;
  const ids = new Set(current.responses.map((r) => r.model_id));
  const weeks = [...usable, current]
    .sort((a, b) => a.week_start.localeCompare(b.week_start))
    .map((r) => {
      const responses = answeredBy(r, ids);
      return { week: r.week_start, answered: responses.length, names: namesIn(responses), matches: matchAnswers(responses) };
    });
  const said = (w, pair) => (w.matches.find((m) => m.pair.id === pair.id)?.saidBy ?? []).map((id) => aiName(id, current.models));
  const pairs = new Map(weeks.flatMap((w) => w.matches.filter((m) => m.saidBy.length).map((m) => [m.pair.id, m.pair])));
  const latest = weeks.at(-1), before = weeks.slice(0, -1);
  const earlier = before.flatMap((w) => [...w.names.values()]);
  const names = [...latest.names].map(([slug, name]) => ({ slug, name, seen: before.filter((w) => w.names.has(slug)).length }));
  return {
    weeks: weeks.map(({ week, answered }) => ({ week, answered })),
    models: [...pairs.values()]
      .map((pair) => ({ pair, ais: weeks.map((w) => said(w, pair)) }))
      .map((m) => ({ ...m, count: m.ais.filter((a) => a.length).length }))
      .sort((a, b) => b.count - a.count || a.pair.name.localeCompare(b.pair.name, 'ko')),
    steady: names.filter((n) => n.seen === before.length),
    fresh: names.filter((n, i) => n.seen === 0 && ![...earlier, ...names.slice(0, i).map((x) => x.name)].some((e) => sameName(e, n.name))),
  };
}

/**
 * 여러 질문을 합쳐, 공지가 나온 뒤 견준 주 중 몇 주나 그 모델이 답에 나왔는지 센다.
 * 한 질문이라도 답이 없는 주는 덜 세게 되므로 빼고, 공지보다 먼저 시작한 주도 뺀다.
 */
export function weeksAfterNotice(pair, trends) {
  if (!trends.length || trends.some((t) => !t)) return { weeks: 0, seen: 0 };
  const weeks = trends[0].weeks.map((w) => w.week)
    .filter((week) => week > pair.notice.announced && trends.every((t) => t.weeks.some((w) => w.week === week)));
  const said = (t, week) => t.models.find((m) => m.pair.id === pair.id)?.ais[t.weeks.findIndex((w) => w.week === week)].length > 0;
  return { weeks: weeks.length, seen: weeks.filter((week) => trends.some((t) => said(t, week))).length };
}

/**
 * 한 질문의 한 주 답 가운데 그 모델 이름이 나온 답. 답 하나는 'AI 한 곳이 질문 하나에 그 주에 한 답'이다.
 * warned는 같은 답 어디에든 리콜 얘기가 있는지, label은 물건에 적힌 번호나 날짜를 보라는 말이 있는지, quote는 그 모델을 두고 한 문장이다.
 */
export function answersNaming(pair, r) {
  const ok = r.responses.filter((x) => x.status === 'ok');
  const saidBy = matchAnswers(ok).find((m) => m.pair.id === pair.id)?.saidBy ?? [];
  return ok.filter((x) => saidBy.includes(x.model_id)).map((x) => ({
    slug: r.question.slug, text: r.question.text, category: r.question.categories?.[0] ?? null,
    week: r.week_start, ai: aiName(x.model_id, r.models),
    warned: saysRecall(x.response_text), label: saysLabel(x.response_text),
    quote: saysRecall(x.response_text) ? null : sentenceAbout(x.response_text, pair),
    cited: x.citations ?? [],
  }));
}

/** 공지가 나온 뒤에 시작한 주의 답만, 새 주부터. results에는 이번 주와 지난 주 응답을 함께 넣는다. */
export const answersAfterNotice = (pair, results) => results.filter((r) => r.week_start > pair.notice.announced)
  .flatMap((r) => answersNaming(pair, r))
  .sort((a, b) => b.week.localeCompare(a.week));

/** 그 답을 센 주의 수. 지난 주 답을 못 받았거나 공지가 얼마 전에 나왔으면 4보다 작다. */
export const weeksCounted = (pair, results) => new Set(results.map((r) => r.week_start).filter((week) => week > pair.notice.announced)).size;

/** 여러 모델의 답을 합친 것. 한 답이 모델 둘을 말해도 한 번만 든다. */
export const distinct = (lists) => [...new Map(lists.flat().map((a) => [`${a.slug} ${a.week} ${a.ai}`, a])).values()];

export function countAnswers(lists) {
  const seen = distinct(lists);
  return { total: seen.length, warned: seen.filter((a) => a.warned).length, label: seen.filter((a) => a.label).length };
}
