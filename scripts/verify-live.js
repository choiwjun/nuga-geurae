// 진짜 API로 질문 하나를 받아, 앱의 계산을 다른 방법으로 다시 세어 견준다.
// 키는 환경 변수에서만 읽고 응답은 저장하지 않는다.
import { readAnswer } from '../src/answer.js';
import { pairs } from '../src/recalls.js';
import { compareWeeks, weeksBefore } from '../src/weeks.js';

const slug = process.argv[2] ?? 'baby-strollers-best-strollers';
const key = process.env.GENRANK_API_KEY;
if (!key) { console.error('GENRANK_API_KEY를 환경 변수로 넣어 주세요.'); process.exit(2); }

const ask = (what) => fetch(`https://www.genrank.com/api/v2/questions/${encodeURIComponent(slug)}/${what}`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(20e3) });
const res = await ask('results?language=ko');
if (!res.ok) { console.error(`API ${res.status}`); process.exit(1); }
const raw = await res.json();
const a = readAnswer(raw);
const problems = [];
const same = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) problems.push(`${what}: 앱 ${JSON.stringify(got)} / 다시 셈 ${JSON.stringify(want)}`); };

same('측정 주', a.week, raw.week_start);
same('AI 수', a.asked, raw.responses.length);
raw.responses.forEach((r, i) => {
  const app = a.ais[i];
  same(`${app.ai} 인용 수`, app.seen, r.citations.length);
  same(`${app.ai} 인용 합`, app.seller + app.commission + app.checkedNone + app.notOpened + app.notChecked, r.citations.length);
  const ranked = r.entities.filter((e) => e.rank !== null);
  if (ranked.length) same(`${app.ai} 첫 이름`, app.first[0].slug, ranked.reduce((x, y) => (y.rank < x.rank ? y : x)).slug);
});
// 정규식 대신 글자를 그대로 찾아, 앱이 이은 이름이 정말 답에 있는지 본다
const flat = (s) => s.toLowerCase().replace(/\s/g, '');
for (const r of a.recalled) {
  const { brand, model } = pairs.find((p) => p.id === r.pair.id);
  const words = model.map((m) => flat(m.replace(/\(\?.*$/, '').replace(/ \?/g, '')));
  r.ais.forEach((name) => {
    const text = flat(raw.responses[a.ais.findIndex((x) => x.ai === name)].response_text);
    if (!words.some((w) => text.includes(w)) || !brand.some((b) => text.includes(flat(b)))) problems.push(`${name} 답에 ${r.pair.name} 없음`);
  });
}
// 최근 4주: 앱은 주마다 답을 받아 세고, 여기서는 GenRank가 따로 주는 주별 기록(/history)과 견준다
const past = await Promise.all(weeksBefore(a.week).map(async (week) => {
  const r = await ask(`results?language=ko&week=${week}`);
  if (r.ok) return r.json();
  if (r.status !== 404) problems.push(`${week} 주 API ${r.status}`);
  return null;
}));
const trend = compareWeeks(raw, past);
let compared = 0;
if (trend) {
  const h = await ask('history?language=ko');
  if (!h.ok) problems.push(`주별 기록 API ${h.status}`);
  const { entities = [], points = [] } = h.ok ? await h.json() : {};
  const asked = new Set(raw.responses.map((r) => r.model_id));
  const weeks = trend.weeks.map((w) => w.week);
  for (const e of entities) {
    const seen = new Set(points.filter((p) => p.entity_id === e.id && p.mentioned && asked.has(p.model_id) && weeks.includes(p.week_start)).map((p) => p.week_start));
    if (!seen.has(a.week)) continue;
    compared++;
    same(`${e.name} 줄곧 나옴`, trend.steady.some((n) => n.slug === e.slug), seen.size === weeks.length);
    // 앱은 이름만 다르게 적힌 같은 브랜드를 '새 이름'에서 빼므로, 새 이름이라고 한 것만 견준다
    if (trend.fresh.some((n) => n.slug === e.slug)) same(`${e.name} 새로 나옴`, seen.size, 1);
  }
}
console.log(`질문: ${a.text}\n측정 주: ${a.week}, AI ${a.asked}곳, 인용 ${a.ais.reduce((n, x) => n + x.seen, 0)}개`);
console.log(`리콜 공지가 있는 모델: ${a.recalled.map((r) => `${r.pair.name} (${r.ais.join(', ')})`).join(' / ') || '없음'}`);
if (trend) console.log(`최근 ${trend.weeks.length}주: 줄곧 나온 이름 ${trend.steady.length}개, 새로 나온 이름 ${trend.fresh.length}개. 주별 기록과 견준 이름 ${compared}개`);
console.log(problems.length ? `불일치\n${problems.join('\n')}` : '통과');
process.exit(problems.length ? 1 : 0);
