// AI 답이 근거로 든 글 가운데 아직 읽지 않은 것을 하나씩 열어, 두 표에 적을 줄을 찾아 찍는다.
//   이번 주 답의 근거 글: 수수료·협찬 안내로 보이는 줄 → data/disclosures.csv
//   네 주 답의 근거 글: 리콜된 모델의 이름이 나온 줄, 리콜로 보이는 줄 → data/page-recalls.csv
// 자료 파일은 고치지 않는다. 낱말만 같은 줄이 섞여 나오므로 사람이 읽고 적는다. 본문은 저장하지 않는다.
//   GENRANK_API_KEY=... npm run check:sources
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { readAnswer, recalledAcross } from '../src/answer.js';
import { createClient } from '../src/genrank.js';
import { pageOf } from '../src/reach.js';
import { exact, findPair, pairs, plainText } from '../src/recalls.js';
import { sameUrlKey } from '../src/sources.js';
import { answersAfterNotice, distinct, weeksBefore } from '../src/weeks.js';
import { open, visible } from './open.js';

const PAID = /수수료|원고료|협찬|체험단|제휴|파트너스|유료 ?광고|제공 ?받|무상 ?(?:제공|대여)|소정의|affiliate|commission|sponsor|paid promotion|partner/i;
// 근거 글에는 영어, 일본어, 중국어, 독일어, 프랑스어 글도 있다
const RECALL = /리콜|회수|결함|무상\s?(?:수리|교환|교체)|(?:사용|판매)\s?중지|안전\s?공지|제품안전|\brecall|safety (?:notice|alert)|リコール|回収|召回|rückruf|\brappel\b/i;

const { watch } = JSON.parse(readFileSync(new URL('../data/questions.json', import.meta.url), 'utf8'));
const api = createClient({ perMinute: 28 });
const got = (await Promise.all(watch.map((slug) => api.results(slug)))).map((r) => r.data);
const week = got.map((r) => r.week_start).sort().at(-1);
const latest = got.filter((r) => r.week_start === week);

/** 지난 주 답은 분당 한도의 절반만 쓰므로, 걸리면 알려 준 만큼 쉬었다가 다시 묻는다 */
async function past(slug, before) {
  try { return (await api.pastResults(slug, before)).data; } catch (e) {
    if (e.code !== 'RATE_LIMITED' || e.retryAfter > 120) return void console.log(`${before} 주 답을 못 받음 (${e.code}): ${slug}`);
    await sleep(e.retryAfter * 1e3);
    return past(slug, before);
  }
}
const rounds = [...latest];
for (const { question } of latest) for (const before of weeksBefore(week)) rounds.push(await past(question.slug, before));

const answers = distinct(pairs.filter(exact).map((pair) => answersAfterNotice(pair, rounds.filter(Boolean))));
const todo = {
  recalls: answers.flatMap((a) => a.cited).filter((c) => !pageOf(c.url)),
  paid: recalledAcross(latest.map(readAnswer)).flatMap((r) => r.sources).filter((s) => s.status === 'not_checked'),
};
const unread = new Map();
for (const [table, list] of Object.entries(todo)) for (const { url } of list) {
  const key = sameUrlKey(url);
  if (!unread.has(key)) unread.set(key, { url });
  unread.get(key)[table] = true;
}
const count = (table) => [...unread.values()].filter((u) => u[table]).length;
console.log(`${week} 주까지 네 주. 아직 읽지 않은 근거 글 ${unread.size}개 (리콜 표에 없는 글 ${count('recalls')}개, 수수료 표에 없는 글 ${count('paid')}개)`);

const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const cell = (text) => (/[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);
/** 찾은 낱말의 앞뒤만 */
const around = (line, at) => (line.length > 240 ? `…${line.slice(Math.max(0, at - 100), at + 140)}…` : line);
const found = (lines, re) => lines.filter((l) => re.test(l)).slice(0, 8).map((l) => around(l, l.search(re)));

async function look({ url, recalls, paid }) {
  const { html, why, written = '', changed = '' } = await open(url);
  const lines = html ? [...new Set(visible(html).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()))] : [];
  const out = [`\n${url}`, why ? `  못 엶: ${why}` : `  열림, 글자 ${lines.join('').replace(/\s+/g, '').length}`];
  if (paid) out.push(...found(lines, PAID).map((l) => `  수수료 > ${l}`));
  if (recalls) {
    const text = plainText(lines.join(' ')), named = pairs.filter((p) => findPair(text, p).said);
    for (const p of named) out.push(...lines.filter((l) => findPair(plainText(l), p).said).slice(0, 3).map((l) => `  ${p.id} > ${around(l, 100)}`));
    out.push(...found(lines, RECALL).map((l) => `  리콜 > ${l}`));
    out.push(`  page-recalls.csv: ${[url, why ? 'no' : 'yes', named.map((p) => p.id).join(' '), '', written, changed, why ?? '', today].map(cell).join(',')}`);
  }
  console.log(out.join('\n'));
}
// 한 사이트에는 한 번에 하나씩만
await Promise.all([...Map.groupBy(unread.values(), (u) => new URL(u.url).hostname).values()].map(async (own) => { for (const u of own) await look(u); }));
