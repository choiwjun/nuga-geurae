import test from 'node:test';
import assert from 'node:assert/strict';
import { pickQuote, quotesByAi, sentenceAbout } from '../src/said.js';
import { pairs } from '../src/recalls.js';

// 답은 모두 지어낸 것이다. 실제 응답은 저장소에 넣지 않는다.
const of = (id) => pairs.find((p) => p.id === id);
const yoyo = of('stokke-yoyo3'), dragonfly = of('bugaboo-dragonfly');
const words = (answer, pair = yoyo) => sentenceAbout(answer, pair)?.text ?? null;

test('AI가 한 말: 그 모델을 두고 한 문장을 받은 그대로 고르고, 별표와 주석 번호만 뺀다', () => {
  assert.equal(words('1. **스토케 요요3**: 한 손으로 접히는 작은 유모차입니다. 값은 비쌉니다.'), '한 손으로 접히는 작은 유모차입니다.');
  assert.equal(words('두 가지를 추천해요. 스토케 요요3는 가방처럼 메고 다닐 수 있어요[1][2].'), '스토케 요요3는 가방처럼 메고 다닐 수 있어요.');
  assert.equal(words('### 스토케 요요3\n- **특징**: 접으면 비행기 선반에 들어가는 크기입니다.'), '접으면 비행기 선반에 들어가는 크기입니다.');
  assert.deepEqual(sentenceAbout('스토케 요요3는 가방처럼 메고 다닐 수 있어요.', yoyo), { text: '스토케 요요3는 가방처럼 메고 다닐 수 있어요.', named: true });
});

test('AI가 한 말: 어느 모델을 말한 것인지 흐리거나 한 줄만 떼면 뜻이 바뀔 말은 옮기지 않는다', () => {
  for (const [why, answer, pair] of [
    ['두 모델을 묶은 제목', '**부가부 드래곤플라이 / 비6**: 바퀴가 커서 편하게 밀 수 있습니다.', dragonfly],
    ['표', '| 모델 | 평가 |\n| 스토케 요요3 | 한 손으로 접히는 작은 유모차입니다. |'],
    ['안전하다는 말', '스토케 요요3는 처음 사는 분에게 안전한 선택입니다.'],
    ['브랜드를 말한 문장', '**스토케 요요3**: 북유럽에서 온 유명한 브랜드입니다.'],
    ['다른 모델의 문장', '스토케 요요3\n\n부가부 비6는 바퀴가 커서 편하게 밀 수 있습니다.'],
    ['끝나지 않은 문장', '스토케 요요3, 가볍고 작게 접히는 유모차'],
    ['이름이 없는 답', '가볍고 작게 접히는 유모차가 좋습니다.'],
  ]) assert.equal(words(answer, pair), null, why);
  // 시리즈 이름으로만 말한 답은 리콜된 그 모델을 말한 것이 아닐 수 있다
  const series = of('anker-maggo-10k');
  assert.equal(series.relation, 'series');
  assert.equal(words('앤커 맥고는 얇아서 들고 다니기 편합니다.', series), null);
});

test('AI가 한 말: 새 주의 답을 먼저 쓰고, 자리가 좁은 표에는 짧은 문장을 쓴다', () => {
  const long = '스토케 요요3는 접었을 때 두께가 얇고 한 손으로도 접을 수 있어서 비행기를 자주 타는 가족이 많이 고르는 유모차입니다.';
  const said = (ai, week, text, named = false) => ({ ai, week, quote: text && { text, named } });
  const all = [said('가', '2026-01-04', long, true), said('나', '2025-12-28', '작게 접히는 유모차입니다.'), said('가', '2025-12-28', '가볍게 접히는 유모차입니다.'), said('다', '2026-01-04', null)];
  assert.equal(pickQuote(all).quote.text, long);
  assert.equal(pickQuote(all, { short: true }).quote.text, '작게 접히는 유모차입니다.');
  assert.deepEqual(quotesByAi(all).map((a) => [a.ai, a.week]), [['가', '2026-01-04'], ['나', '2025-12-28']]);
  assert.equal(pickQuote([said('다', '2026-01-04', null)]), null);
});
