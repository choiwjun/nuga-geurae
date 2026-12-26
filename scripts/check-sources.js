// 이번 주 AI 답의 근거 글 중 아직 확인하지 않은 글을 하나씩 열어, 수수료·협찬 안내로 보이는 줄을 찍는다.
// 자료 파일은 고치지 않는다. 찍힌 줄을 사람이 보고 data/disclosures.csv에 적는다. 본문은 저장하지 않는다.
//   GENRANK_API_KEY=... npm run check:sources
import { readFileSync } from 'node:fs';
import { readAnswer, recalledAcross } from '../src/answer.js';
import { createClient } from '../src/genrank.js';
import { sameUrlKey } from '../src/sources.js';
import { open, visible } from './open.js';

const { watch } = JSON.parse(readFileSync(new URL('../data/questions.json', import.meta.url), 'utf8'));
const api = createClient();
const got = (await Promise.all(watch.map((slug) => api.results(slug)))).map((r) => r.data);
const week = got.map((r) => r.week_start).sort().at(-1);
const cited = recalledAcross(got.filter((r) => r.week_start === week).map(readAnswer)).flatMap((r) => r.sources);
const unread = [...new Map(cited.filter((s) => s.status === 'not_checked').map((s) => [sameUrlKey(s.url), s])).values()];
console.log(`${week} 주, 아직 확인하지 않은 근거 글 ${unread.length}개`);

const HINT = /수수료|원고료|협찬|체험단|제휴|파트너스|유료 ?광고|제공 ?받|무상 ?(?:제공|대여)|소정의|affiliate|commission|sponsor|paid promotion|partner/i;
const queue = Map.groupBy(unread, (s) => new URL(s.url).hostname);
await Promise.all([...queue.values()].map(async (list) => {
  for (const { url } of list) { // 한 사이트에는 한 번에 하나씩만
    const { html, why } = await open(url);
    const lines = html ? [...new Set(visible(html).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => HINT.test(l)))] : [];
    console.log(`\n${url}\n  ${why ? `못 엶: ${why}` : `열림, 글자 ${visible(html).replace(/\s+/g, '').length}`}${lines.slice(0, 8).map((l) => `\n  > ${l.length > 240 ? `${l.slice(0, 240)}…` : l}`).join('')}`);
  }
}));
