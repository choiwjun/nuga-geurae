import test from 'node:test';
import assert from 'node:assert/strict';
import { blur, checkItem, isCert } from '../src/check.js';
import { findPair, notices, pairs, pairsForQuery, partlyRecalled, plainText, saysLabel, saysRecall, searchNotices, unitRules } from '../src/recalls.js';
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
  // 라벨에 함께 적힌 말과 빠진 줄표는 번호가 아니다
  for (const v of ['S/N 142AA0062238', 'Serial No. 142AA-0062238', 'AA0062238']) assert.equal(checkItem(rule, v), 'target', v);
});

const numbered = pairs.filter((p) => p.check && p.check.type !== 'bought-by');
/** 글자 하나를 닮은 글자로 잘못 읽은 값들. 숫자를 다른 숫자로 바꾼 것은 넣지 않는다 */
const misreadings = (value) => [...value].flatMap((c, i) => [...'0123456789ABDGILOQSZ']
  .filter((d) => d !== c && blur(d) === blur(c) && !(/\d/.test(c) && /\d/.test(d)))
  .map((d) => value.slice(0, i) + d + value.slice(i + 1)));

test('대상 번호의 글자 하나를 닮은 글자로 잘못 읽어도 범위 밖이라고 하지 않는다', () => {
  for (const p of numbered) for (const v of misreadings(p.check.example)) assert.notEqual(checkItem(p.check, v), 'outside', `${p.id} ${v}`);
  for (const [id, v] of [['stokke-yoyo3', '142A40062238'], ['stokke-yoyo3', '142AA006223B'], ['daiichi-allie', 'C8131R214-9001'], ['anker-maggo-10k', 'A164Z'], ['joolz-aer2-adapter', 'NL1311-2505001'], ['rolligogo-e350lite', 'B721R007-2100'], ['rolligogo-e350lite', 'B721R007-211001'], ['anker-maggo-10k', 'A16642']]) {
    assert.equal(checkItem(pair(id).check, v), 'close', v);
  }
});

test('한 글자를 빠뜨렸거나 다른 숫자까지 이어 적은 번호로는 범위 밖이라고 하지 않는다', () => {
  for (const p of numbered) {
    const code = p.check.example.replace(/-$/, ''), dropped = [...code].map((_, i) => code.slice(0, i) + code.slice(i + 1));
    for (const v of [...dropped, code.replace(/\D/g, ''), `${code}011`]) assert.notEqual(checkItem(p.check, v), 'outside', `${p.id} ${v}`);
    assert.notEqual(checkItem(p.check, '8801234567890'), 'outside', p.id); // 바코드
  }
});

test('줄즈 어댑터: 공지 글의 앞자리와 실물에 적힌 앞자리를 모두 대상 번호로 본다', () => {
  const { check, twoSpellings } = pair('joolz-aer2-adapter');
  for (const v of ['NL311-2505001', 'NLL311-2505001', 'NL3112505001', 'nl311']) assert.equal(checkItem(check, v), 'maybe', v);
  for (const v of ['NL312-2505001', 'NLL310-2505001']) assert.equal(checkItem(check, v), 'outside', v);
  assert.equal(twoSpellings.links.length, 3);
  assert.match(pair('joolz-aer2-adapter').notice.model, /NL311/); // 같은 공지의 모델명 칸
});

test('공지의 인증번호는 모두 인증번호 모양이고, 짝지은 모델의 번호와 같다', () => {
  const certs = notices.filter((n) => n.cert);
  assert.ok(certs.length > notices.length / 2);
  for (const n of certs) for (const c of n.cert.split(' ')) assert.ok(isCert(c), `${n.no} ${c}`);
  for (const p of pairs.filter((x) => x.check?.type === 'code' && isCert(x.check.code) && x.notice.cert)) assert.ok(p.notice.cert.split(' ').includes(p.check.code), p.id);
});

test('산 날짜는 그날까지 대상이고 없는 날짜는 판단하지 않는다', () => {
  const rule = pair('bugaboo-dragonfly').check;
  const at = (v) => checkItem(rule, v, '2026-12-22');
  assert.equal(at('2023-06-13'), 'target');
  assert.equal(at('2023.6.14'), 'outside');
  for (const v of ['20230520', '2023년 5월 20일', '2023/05/20']) assert.equal(at(v), 'target', v);
  assert.equal(at('2023-02-30'), 'unreadable');
  assert.equal(at('2030-01-01'), 'unreadable');
});

test('번호 모양이 아니면 대상이 아니라고 하지 않는다', () => {
  assert.equal(checkItem(pair('anker-maggo-10k').check, 'a1642'), 'target');
  assert.equal(checkItem(pair('anker-maggo-10k').check, 'A1654'), 'outside');
  assert.equal(checkItem(pair('anker-maggo-10k').check, '맥고'), 'unreadable');
  assert.equal(checkItem(pair('daiichi-allie').check, 'CB131R214-9002'), 'outside');
  for (const v of ['CB131R2149001', 'KC 인증번호 : CB131R214-9001']) assert.equal(checkItem(pair('daiichi-allie').check, v), 'target', v);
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

test('라벨 번호를 보라는 말은 넓게 세고, 번호와 상관없는 말은 세지 않는다', () => {
  for (const text of ['안전인증번호가 표시되어 있는지 보세요.', '제조 연월을 확인하세요.', '**시리얼** 조회', 'S/N을 보세요', '제품 라벨을 보세요']) assert.ok(saysLabel(text), text);
  for (const text of ['전화번호로 문의하세요.', '번호판이 필요 없습니다.', '[비교](https://example.com/serial-label)', 'wheels/new']) assert.ok(!saysLabel(text), text);
});

test('일부만 대상인 공지: 모두 모아 둔 공지에 있고, 종류와 조치 구분으로 추려 센다', () => {
  assert.equal(new Set(unitRules.map((r) => r.no)).size, unitRules.length);
  for (const r of unitRules) {
    assert.equal(r.notice?.url, r.url, r.no);
    assert.ok(['번호', '날짜', '회사 화면'].includes(r.by), r.no);
    assert.ok(r.quote.length > 10, r.no);
  }
  const all = partlyRecalled();
  assert.deepEqual([all.all, all.some.length], [notices.length, unitRules.length]);
  const own = partlyRecalled((n) => n.kind === '유모차' && n.action_type === '자발적리콜');
  assert.equal(own.all, notices.filter((n) => n.kind === '유모차' && n.action_type === '자발적리콜').length);
  assert.ok(own.some.some((r) => r.no === pair('stokke-yoyo3').notice.no));
  assert.ok(own.some.every((r) => r.notice.kind === '유모차'));
});
