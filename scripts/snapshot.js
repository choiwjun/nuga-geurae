// 자주 여는 질문의 답을 미리 받아 .snapshot/에 둔다. 저장소에는 올리지 않는다.
import { readFileSync } from 'node:fs';
import { createClient } from '../src/genrank.js';

if (!process.env.GENRANK_API_KEY) {
  console.log('GENRANK_API_KEY가 없어 건너뜁니다. 화면은 요청이 올 때 받아 옵니다.');
  process.exit(0);
}
const q = JSON.parse(readFileSync(new URL('../data/questions.json', import.meta.url), 'utf8'));
const slugs = [...new Set([...q.watch, ...q.examples.map((e) => e.slug)])];
const api = createClient();
let failed = 0;
for (const slug of slugs) await api.results(slug).catch((e) => { failed++; console.warn(slug, e.code); });
console.log(`답 ${await api.save()}개 저장, 실패 ${failed}개`);
