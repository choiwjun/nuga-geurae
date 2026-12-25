// 같은 질문의 지난 주 답과 견준다. 네트워크와 화면을 모르는 순수 계산이다.
import { aiName, shortName } from './answer.js';
import { matchAnswers } from './recalls.js';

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
