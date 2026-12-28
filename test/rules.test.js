import test from 'node:test';
import assert from 'node:assert/strict';
import { checkItem } from '../src/check.js';
import { findPair, notices, pairs, pairsForQuery, plainText, saysRecall, searchNotices } from '../src/recalls.js';
import { describeSource, sameUrlKey } from '../src/sources.js';
import { brandOf, readAnswer, shortName } from '../src/answer.js';
import { answers } from './fake-genrank.js';

const pair = (id) => pairs.find((p) => p.id === id);
const said = (id, text) => findPair(plainText(text), pair(id)).said;

test('짝마다 공지, 할 일, 판매자에게 물을 말이 있다', () => {
  for (const p of pairs) {
    assert.ok(p.notice?.url.startsWith('https://'), p.id);
    assert.ok(p.target && p.todo && p.ask, p.id);
    assert.match(p.notice.announced, /^\d{4}-\d{2}-\d{2}$/);
    if (p.earlier) assert.ok(p.earlier.problem && p.earlier.notice.announced < p.notice.announced, p.id);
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
  assert.equal(said('britax-dualfix', '브라이텍스 듀얼픽스 (아이사이즈 / 플러스)'), false);
  assert.equal(said('britax-dualfix', '브라이텍스 듀얼픽스 (회전형)'), true);
  assert.equal(said('rolligogo-e350lite', '**롤리고고 (LGO-E350 LITE / 10Ah)**'), true);
  assert.equal(said('rolligogo-e350lite', '롤리고고 LGO-C250 PRO'), false);
  assert.equal(said('redwing-gt-48v', 'AU테크 레드윙GT, 10인치'), true);
  assert.equal(said('redwing-gt-48v', '에이유테크 레드윙 블랙 36V'), false);
  assert.equal(said('nanowheel-nq-air-1000w', '나노휠 NQ-AIR 1000W Plus+가 후보'), true);
  assert.equal(said('nanowheel-nq-air-1000w', '나노휠 NQ-AIR 1000W Plus+프리미엄 13Ah'), false);
  assert.equal(said('nanowheel-nq-air-1000w', '나노휠 NQ-AIR 500W Plus+'), false);
  assert.equal(said('alton-nimo-fd', '알톤 니모 FD 플러스 3'), false);
  assert.equal(said('alton-nimo-fd', '알톤스포츠 니모 FD 시리즈'), true);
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

test('답 읽기: 모델, 그 모델을 말한 답의 근거 글, 비슷한 모델, 이름 순서', () => {
  const a = readAnswer(answers['baby-strollers-best-strollers']);
  assert.deepEqual(a.recalled.map((r) => [r.pair.id, r.ais]), [['stokke-yoyo3', ['Claude']]]);
  assert.deepEqual(a.similar.map((s) => [s.name, s.ais]), [['부가부 드래곤플라이 플러스', ['Gemini']]]);
  assert.deepEqual(a.ais[0].first.map((f) => f.name), ['첫째', '둘째', '순위 없음']);
  assert.equal(a.ais[0].seller, 1);
  assert.equal(a.ais[3].answered, false);
  assert.deepEqual(a.recalled[0].says.map((x) => [x.ai, x.seen]), [['Claude', 2]]);
  assert.equal(shortName('싸이벡스 (유아용품 브랜드)'), '싸이벡스');
});

test('브랜드 링크는 API 응답에 있는 이름일 때만 만든다', () => {
  const e = (name, slug) => ({ name, slug });
  assert.deepEqual(brandOf(pair('joolz-aer2-adapter'), [e('Joolz Aer 2', 'joolz-aer-2'), e('Joolz (줄즈)', 'joolz-줄즈')]), { name: '줄즈', slug: 'joolz-줄즈' });
  assert.deepEqual(brandOf(pair('bugaboo-dragonfly'), [e('부가구', '부가구'), e('부가부', 'bugaboo')]), { name: '부가부', slug: 'bugaboo' });
  assert.equal(brandOf(pair('stokke-yoyo3'), [e('스토케 요요5', '스토케-요요5')]), null);
});

test('못 연 글은 안내를 못 찾은 글과 따로 센다', () => {
  const shut = describeSource({ url: 'https://pwice.com/', domain: 'pwice.com', type: 'other' });
  assert.equal(shut.status, 'not_checked');
  const pages = describeSource({ url: 'https://www.pwice.com/best-power-banks/', domain: 'pwice.com', type: 'other' });
  assert.equal(pages.status, 'not_opened');
  assert.match(pages.why, /403/);
});

test('답이 리콜을 말했는지는 다섯 낱말로만 본다', () => {
  for (const t of ['**리콜** 대상입니다', '회수 중입니다', '결함이 있어', '무상수리를 받으세요', '무상 수리', '사용 중지', '사용중지', 'Recall notice']) assert.ok(saysRecall(t), t);
  for (const t of ['가볍고 접기 쉽습니다', '화재에 강한 셀', '[좋은 유모차](https://example.com/recall)', '무상 배송']) assert.ok(!saysRecall(t), t);
});
