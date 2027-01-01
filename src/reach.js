// 리콜 소식이 공지에서 AI가 근거로 든 글로, 다시 AI 답으로 얼마나 이어졌는지 센다.
// 세는 글과 답은 모두 공지가 나온 뒤의 것이다. 공지보다 먼저 쓴 글이 리콜을 안 적은 것은 당연해서 뺀다.
import { readFileSync } from 'node:fs';
import { parseCsv } from './csv.js';
import { sameUrlKey } from './sources.js';
import { distinct } from './weeks.js';

const ids = (cell) => cell.split(' ').filter(Boolean);
/** 근거 글을 하나씩 열어 적은 표. models는 글에 이름이 나온 리콜 모델, recalls는 그중 리콜까지 적은 모델이다. 쓴 날과 고친 날이 다르면 늦은 날(on)로 본다. */
export const pages = parseCsv(readFileSync(new URL('../data/page-recalls.csv', import.meta.url), 'utf8'))
  .map((p) => ({ ...p, opened: p.opened === 'yes', models: ids(p.models), recalls: ids(p.recalls), on: [p.written, p.changed].sort().at(-1) }));
const byUrl = new Map(pages.map((p) => [sameUrlKey(p.url), p]));
export const pageOf = (url) => byUrl.get(sameUrlKey(url));

/** 답들이 근거로 든 글: 모두 몇 개이고 몇 개를 읽었으며, 공지 뒤에 그 모델들을 적은 글(naming)과 그중 리콜까지 적은 글(told)은 무엇인지. 여러 답이 근거로 든 글이 앞에 온다 */
export function pagesBehind(answers, models) {
  const cited = new Map();
  for (const a of answers) {
    for (const { url, domain, title } of a.cited) {
      const key = sameUrlKey(url);
      if (!cited.has(key)) cited.set(key, { url, domain, title, page: byUrl.get(key), answers: new Set() });
      cited.get(key).answers.add(a);
    }
  }
  const named = (page, list) => models.filter((pair) => list.includes(pair.id));
  // 쓴 날을 못 찾은 글은 공지의 앞인지 뒤인지 몰라 함께 뺀다
  const since = (page, list) => named(page, list).filter((pair) => page.on > pair.notice.announced);
  const all = [...cited.values()], read = all.filter((c) => c.page?.opened);
  const naming = read.map((c) => ({ ...c, answers: [...c.answers], models: since(c.page, c.page.models), recalled: since(c.page, c.page.recalls) })).filter((c) => c.models.length)
    .sort((a, b) => b.answers.length - a.answers.length || b.page.on.localeCompare(a.page.on));
  return {
    total: all.length, read: read.length, closed: all.filter((c) => c.page && !c.page.opened).length, unread: all.filter((c) => !c.page).length,
    readOn: read.map((c) => c.page.checked_on).sort().at(-1) ?? null,
    early: read.filter((c) => named(c.page, c.page.models).length).length - naming.length,
    naming,
    told: naming.filter((c) => c.recalled.length),
  };
}

/** 공지, 근거 글, 답을 한 줄로. rows는 모델마다 공지가 나온 뒤의 답을 모은 것이다. */
export function reach(rows) {
  const notices = rows.filter((r) => r.answers.length), answers = distinct(notices.map((r) => r.answers));
  const tally = (key) => [...Map.groupBy(answers, (a) => a[key])].map(([name, own]) => ({ name, total: own.length, warned: own.filter((a) => a.warned).length }));
  return {
    notices, answers,
    pages: pagesBehind(answers, notices.map((r) => r.pair)),
    weeks: tally('week').sort((a, b) => a.name.localeCompare(b.name)),
    ais: tally('ai').sort((a, b) => b.total - a.total),
  };
}
