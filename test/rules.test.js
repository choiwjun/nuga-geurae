import test from 'node:test';
import assert from 'node:assert/strict';
import { checkItem } from '../src/check.js';
import { findPair, notices, pairs, pairsForQuery, plainText, searchNotices } from '../src/recalls.js';
import { describeSource, sameUrlKey } from '../src/sources.js';
import { readAnswer, shortName } from '../src/answer.js';
import { answers } from './fake-genrank.js';

const pair = (id) => pairs.find((p) => p.id === id);
const said = (id, text) => findPair(plainText(text), pair(id)).said;

test('짝마다 공지, 할 일, 판매자에게 물을 말이 있다', () => {
  for (const p of pairs) {
    assert.ok(p.notice?.url.startsWith('https://'), p.id);
    assert.ok(p.target && p.todo && p.ask, p.id);
    assert.match(p.notice.announced, /^\d{4}-\d{2}-\d{2}$/);
  }
});

test('공지의 예시 번호는 모두 대상으로 나온다', () => {
  for (const p of pairs.filter((x) => x.check)) {
    const value = p.check.type === 'prefix' ? `${p.check.example}12345` : p.check.example;
    assert.ok(['target', 'maybe'].includes(checkItem(p.check, value, '2026-12-22')), p.id);
  }
});

test('일련번호는 경계 숫자에서 갈린다', () => {
  const rule = pair('stokke-yoyo3').check;
  assert.equal(checkItem(rule, '142AA0062238'), 'target');
  assert.equal(checkItem(rule, ' 142aa 0062238 '), 'target');
  assert.equal(checkItem(rule, '142AA0062239'), 'outside');
  assert.equal(checkItem(rule, '142AB0000001'), 'outside');
  assert.equal(checkItem(rule, '몰라요'), 'unreadable');
  assert.equal(checkItem(rule, ''), null);
});

test('산 날짜는 그날까지 대상이고 없는 날짜는 판단하지 않는다', () => {
  const rule = pair('bugaboo-dragonfly').check;
  const at = (v) => checkItem(rule, v, '2026-12-22');
  assert.equal(at('2023-06-13'), 'target');
  assert.equal(at('2023.6.14'), 'outside');
  assert.equal(at('2023-02-30'), 'unreadable');
  assert.equal(at('2030-01-01'), 'unreadable');
});

test('번호 모양이 아니면 대상이 아니라고 하지 않는다', () => {
  assert.equal(checkItem(pair('anker-maggo-10k').check, 'a1642'), 'target');
  assert.equal(checkItem(pair('anker-maggo-10k').check, 'A1654'), 'outside');
  assert.equal(checkItem(pair('anker-maggo-10k').check, '맥고'), 'unreadable');
  assert.equal(checkItem(pair('daiichi-allie').check, 'CB131R214-9002'), 'outside');
});

test('이름이 비슷한 다른 모델은 같은 모델로 세지 않는다', () => {
  assert.equal(said('bugaboo-dragonfly', '부가부 드래곤플라이가 좋아요'), true);
  assert.equal(said('bugaboo-dragonfly', '부가부 드래곤플라이 플러스가 좋아요'), false);
  assert.equal(said('joolz-aer2-adapter', '줄즈 에어2'), true);
  assert.equal(said('joolz-aer2-adapter', '줄즈 에어20'), false);
  assert.equal(said('daiichi-allie', '다이치 앨리스'), false);
});

test('브랜드가 곁에 없거나 링크 주소에만 있으면 세지 않는다', () => {
  assert.equal(said('stokke-yoyo3', '요요3 놀이'), false);
  assert.equal(said('stokke-yoyo3', '스토케 비교 https://example.com/yoyo3'), false);
  assert.equal(said('stokke-yoyo3', '스토케 [비교](https://example.com/yoyo3-review)'), false);
});

test('찾기: 모델 이름은 짝으로, 다른 말은 공지 목록에서', () => {
  assert.deepEqual(pairsForQuery('스토케 요요3').map((p) => p.id), ['stokke-yoyo3']);
  assert.deepEqual(pairsForQuery('유모차'), []);
  assert.ok(searchNotices('보바').length > 0);
  assert.equal(searchNotices('ㅋ').length, 0);
  assert.equal(new Set(notices.map((n) => n.no)).size, notices.length);
});

test('같은 글 견주기: 꼬리표는 떼고 글 번호는 남긴다', () => {
  assert.equal(sameUrlKey('https://www.a.com/x/?utm_source=k'), sameUrlKey('https://a.com/x'));
  assert.notEqual(sameUrlKey('https://a.com/v?no=1'), sameUrlKey('https://a.com/v?no=2'));
});

test('열어 보지 않은 글은 확인 전으로 둔다', () => {
  assert.equal(describeSource({ url: 'https://never-opened.example/1', domain: 'never-opened.example', type: 'other' }).status, 'not_checked');
});

test('답 읽기: 모델, 비슷한 모델, 이름 순서, 함께 인용한 글', () => {
  const a = readAnswer(answers['baby-strollers-best-strollers']);
  assert.deepEqual(a.recalled.map((r) => [r.pair.id, r.ais]), [['stokke-yoyo3', ['Claude']]]);
  assert.deepEqual(a.similar.map((s) => [s.name, s.ais]), [['부가부 드래곤플라이 플러스', ['Gemini']]]);
  assert.deepEqual(a.ais[0].first.map((f) => f.name), ['첫째', '둘째', '순위 없음']);
  assert.equal(a.ais[0].seller, 1);
  assert.equal(a.ais[3].answered, false);
  assert.deepEqual(a.shared.map((s) => s.ais), [['Claude', 'Gemini']]);
  assert.equal(shortName('싸이벡스 (유아용품 브랜드)'), '싸이벡스');
});
