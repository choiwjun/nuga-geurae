// 자주 여는 질문의 이번 주와 지난 세 주 답을 미리 받아 .snapshot/에 둔다. 저장소에는 올리지 않는다.
import { readFileSync } from 'node:fs';
import { createClient } from '../src/genrank.js';
import { weeksBefore } from '../src/weeks.js';

if (!process.env.GENRANK_API_KEY) {
  console.log('GENRANK_API_KEY가 없어 건너뜁니다. 화면은 요청이 올 때 받아 옵니다.');
  process.exit(0);
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const isSunday = new Date(Date.now() + 9 * 3600e3).getUTCDay() === 0;
const PACE_MS = isSunday ? 7000 : 3000; // GenRank 한도는 분당 30번, 일요일에는 10번이다

const q = JSON.parse(readFileSync(new URL('../data/questions.json', import.meta.url), 'utf8'));
const slugs = [...new Set([...q.watch, ...q.examples.map((e) => e.slug)])];
const api = createClient({ perMinute: 60 });
let failed = 0;
const ask = (slug, call) => call.catch((e) => { failed++; console.warn(slug, e.code); });

const weekOf = new Map();
for (const slug of slugs) {
  if (isSunday) await wait(PACE_MS);
  weekOf.set(slug, (await ask(slug, api.results(slug)))?.data.week_start);
}
// 일요일에는 하루 한도도 100번으로 줄어 이번 주 답만 받는다
if (!isSunday) {
  for (const [slug, week] of weekOf) for (const past of week ? weeksBefore(week) : []) {
    await wait(PACE_MS);
    await ask(`${slug} ${past}`, api.pastResults(slug, past));
  }
}
console.log(`답 ${await api.save()}개 저장, 실패 ${failed}개`);
