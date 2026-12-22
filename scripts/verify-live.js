// 진짜 API로 질문 하나를 받아, 앱의 계산을 다른 방법으로 다시 세어 견준다.
// 키는 환경 변수에서만 읽고 응답은 저장하지 않는다.
import { readAnswer } from '../src/answer.js';
import { pairs } from '../src/recalls.js';

const slug = process.argv[2] ?? 'baby-strollers-best-strollers';
const key = process.env.GENRANK_API_KEY;
if (!key) { console.error('GENRANK_API_KEY를 환경 변수로 넣어 주세요.'); process.exit(2); }

const res = await fetch(`https://www.genrank.com/api/v2/questions/${encodeURIComponent(slug)}/results?language=ko`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(20e3) });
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
  same(`${app.ai} 인용 합`, app.seller + app.commission + app.checkedNone + app.notChecked, r.citations.length);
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
console.log(`질문: ${a.text}\n측정 주: ${a.week}, AI ${a.asked}곳, 인용 ${a.ais.reduce((n, x) => n + x.seen, 0)}개`);
console.log(`리콜 공지가 있는 모델: ${a.recalled.map((r) => `${r.pair.name} (${r.ais.join(', ')})`).join(' / ') || '없음'}`);
console.log(problems.length ? `불일치\n${problems.join('\n')}` : '통과');
process.exit(problems.length ? 1 : 0);
