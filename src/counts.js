// 화면들이 함께 쓰는 셈: GenRank의 이번 주 답과 지난 세 주 답에서, 리콜 공지가 나온 모델을 말한 답을 센다.
import { readFile } from 'node:fs/promises';
import { readAnswer, recalledAcross } from './answer.js';
import { KINDS_BY_CATEGORY, exact, pairs } from './recalls.js';
import { reach } from './reach.js';
import { countSources } from './sources.js';
import { answersAfterNotice, compareWeeks, countAnswers, weeksAfterNotice, weeksBefore, weeksCounted } from './weeks.js';

export const questions = JSON.parse(await readFile(new URL('../data/questions.json', import.meta.url), 'utf8'));
/** 사이트맵에 넣고 미리보기 그림을 따로 만든 질문 */
export const listed = new Set([...questions.examples.map((e) => e.slug), ...questions.watch]);
const PAST_WAIT_MS = 3e3; // 지난 주 답은 덤이라 이만큼만 기다린다. 늦게 온 답은 다음 화면에 쓴다

/** 첫 화면 합계를 GenRank 종류마다 나눈 것. 수 옆에 그 종류 화면을 이어 준다. */
function byKind(asked, rows, now) {
  const keys = [...new Set(asked.map((q) => q.category).filter((k) => KINDS_BY_CATEGORY[k]))];
  return keys.map((key) => {
    const own = now.filter((r) => r.category === key);
    return { key, rows: own, said: countAnswers(rows.map((r) => r.answers.filter((a) => a.category === key))), cited: countSources(own.flatMap((r) => r.sources)) };
  });
}

export function createCounts(api) {
  /** 첫 화면과 모델 화면이 함께 보는 질문들. 안 되는 질문은 빼고 센다. */
  async function watched(patience) {
    const got = await Promise.allSettled(questions.watch.map((slug) => api.results(slug, patience)));
    const ok = got.filter((g) => g.status === 'fulfilled').map((g) => g.value);
    const loaded = ok.map((g) => g.data);
    const week = loaded.map((d) => d.week_start).sort().at(-1) ?? null;
    const results = loaded.filter((d) => d.week_start === week);
    // 지금 API가 안 되거나 늦어 지난 값을 쓴 질문이 있으면, 그중 가장 오래된 시각
    const old = ok.filter((g) => g.fallback).map((g) => g.savedAt);
    const held = ok.some((g) => g.fallback || g.stale); // 들고 있던 답으로 그린 화면은 중간에 저장하지 않게 한다
    return { recalled: recalledAcross(results.map(readAnswer)), week, results, missing: questions.watch.length - results.length, savedAt: old.length ? Math.min(...old) : null, held, receivedAt: ok.length ? Math.min(...ok.map((g) => g.savedAt)) : null };
  }

  /** 같은 질문의 지난 세 주 답과 견준 것. 못 불러온 주는 missing으로 센다. */
  async function compared(current) {
    let timer;
    const late = new Promise((done) => { timer = setTimeout(done, PAST_WAIT_MS, undefined); });
    const got = await Promise.all(weeksBefore(current.week_start).map((week) => Promise.race([
      api.pastResults(current.question.slug, week).then((r) => r.data, () => undefined), late,
    ])));
    clearTimeout(timer);
    return { trend: compareWeeks(current, got), rounds: [current, ...got.filter(Boolean)], missing: got.filter((r) => r === undefined).length };
  }

  /** 이번 주 답에 공지 뒤 몇 주나 나왔는지를 더한 것. 첫 화면과 모델·브랜드·종류 화면이 같은 값을 쓴다. */
  async function board(patience) {
    const now = await watched(patience);
    const past = await Promise.all(now.results.map(compared));
    const trends = past.map((p) => p.trend), rounds = past.flatMap((p) => p.rounds);
    const rows = pairs.map((pair) => {
      const said = now.recalled.find((r) => r.pair.id === pair.id);
      return { pair, brand: null, ais: [], questions: [], ...said, after: weeksAfterNotice(pair, trends), cited: countSources(said?.sources ?? []), answers: answersAfterNotice(pair, rounds), weeks: weeksCounted(pair, rounds) };
    });
    return { ...now, late: past.some((p) => p.missing > 0), rows, row: (pair) => rows.find((r) => r.pair.id === pair.id) };
  }

  /** 첫 화면과 그 숫자를 푼 화면(/reach)이 함께 쓰는 합계. 공지에 나온 그 모델을 말한 답만 세고, 시리즈 이름만 말한 답은 따로 둔다 */
  async function totals() {
    const { recalled, week, results, missing, savedAt, receivedAt, held, late, row, rows } = await board();
    const sure = rows.filter((r) => exact(r.pair)), now = recalled.filter((r) => exact(r.pair)).map((r) => row(r.pair));
    const most = (list) => list.filter((r) => r.answers.length > 0).sort((a, b) => b.answers.length - a.answers.length);
    const asked = results.map((r) => ({ slug: r.question.slug, text: r.question.text, category: r.question.categories?.[0] ?? null }));
    return {
      partial: late || held, rows, now, before: most(sure.filter((r) => !now.includes(r))), series: most(rows.filter((r) => !exact(r.pair))),
      said: countAnswers(sure.map((r) => r.answers)), every: countAnswers(rows.map((r) => r.answers)), reach: reach(most(sure)),
      week, asked, byKind: byKind(asked, sure, now), missing, late, savedAt, receivedAt,
    };
  }

  return { watched, compared, board, totals };
}
