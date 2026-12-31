import test from 'node:test';
import assert from 'node:assert/strict';
import { pairs } from '../src/recalls.js';
import { joined, makeTag, readTag, tailLength, withFixed } from '../src/tag.js';

const rule = (id) => pairs.find((p) => p.id === id).check;
const TODAY = '2026-12-31';
const both = (id, raw) => readTag(rule(id), makeTag(rule(id), raw, TODAY), TODAY);

test('표에는 결과, 끝자리, 확인한 날만 남고 번호 전체는 남지 않는다', () => {
  assert.equal(makeTag(rule('stokke-yoyo3'), ' 142aa0062239 ', TODAY), 'o.239.20261231');
  assert.equal(makeTag(rule('joolz-aer2-adapter'), 'NL311-0045 678', TODAY), 'm.678.20261231');
  assert.equal(makeTag(rule('joolz-aer2-adapter'), 'NLL311-0045678', TODAY), 'm.678.20261231');
  assert.deepEqual(both('stokke-yoyo3', '142AA0062238'), { result: 'target', tail: '238', whole: null, on: TODAY, fixed: null });
});

test('확인할 값이 있는 모델은 모두 표를 만들고, 읽으면 같은 결과가 나온다', () => {
  for (const pair of pairs.filter((p) => p.check)) {
    const read = both(pair.id, pair.check.example);
    assert.ok(['target', 'maybe'].includes(read.result), pair.id);
    assert.ok(read.tail.length === tailLength(pair.check) || pair.check.type === 'prefix', pair.id);
  }
  assert.equal(both('daiichi-allie', 'CB131R214-9001').tail, '9001');
  assert.equal(both('daiichi-allie', 'CB131R214-9001').whole, 'CB131R214-9001');
  assert.equal(both('daiichi-allie', 'KC cb131r2149001').whole, 'CB131R214-9001'); // 줄표를 빼고 적어도 공지에 적힌 번호로 담는다
  assert.equal(both('bugaboo-dragonfly', '2023-05-20').whole, '2023-05-20');
  assert.equal(both('rolligogo-e350lite', 'B721R007-21001').tail, '21001');
  assert.equal(both('anker-maggo-10k', 'a1642').tail, '1642');
  assert.equal(both('bugaboo-dragonfly', '2023. 5. 20'.replaceAll(' ', '')).tail, '0520');
});

test('앞자리만 적으면 결과는 있어도 물건 하나를 가리키는 숫자는 없다', () => {
  const read = both('joolz-aer2-adapter', 'NL311-');
  assert.equal(read.result, 'maybe');
  assert.equal(read.tail, '');
  assert.equal(joined(read, both('joolz-aer2-adapter', 'NL311-0045678')), null);
});

test('판단할 수 없는 값이면 표를 만들지 않는다', () => {
  for (const raw of ['', '  ', '유모차', '12', '<script>']) assert.equal(makeTag(rule('stokke-yoyo3'), raw, TODAY), null);
  assert.equal(makeTag(rule('bugaboo-dragonfly'), '2027-01-01', TODAY), null);
  // 대상 번호와 한 글자만 다른 값도 다시 읽게 한다
  assert.equal(makeTag(rule('stokke-yoyo3'), '142A40062238', TODAY), null);
  assert.equal(makeTag(rule('daiichi-allie'), 'C8131R214-9001', TODAY), null);
  assert.equal(makeTag(null, '142AA0062238', TODAY), null);
});

test('잘리거나 고친 주소는 받지 않는다', () => {
  const yoyo = rule('stokke-yoyo3');
  for (const bad of [undefined, null, '', 'o', 'o.239', 'o.239.2026123', 'x.239.20261231', 'o.23.20261231', 'o.2390.20261231', 'o.AB9.20261231', 'm.239.20261231', 'o.239.20261331', 'o.239.20270101', 'o.239.20261231.z', 'o.239.20261231.y.y', 'o.<b>.20261231']) assert.equal(readTag(yoyo, bad, TODAY), null, String(bad));
  // 인증번호와 산 날짜는 주소에 적힌 결과를 믿지 않는다
  assert.equal(readTag(rule('daiichi-allie'), 'o.CB131R214-9001.20261231', TODAY), null);
  assert.equal(readTag(rule('bugaboo-dragonfly'), 'o.20230520.20261231', TODAY), null);
  assert.equal(readTag(null, 'o.239.20261231', TODAY), null);
});

test('끝자리가 같으면 이어지고, 하나라도 다르면 이어지지 않는다', () => {
  const seller = both('stokke-yoyo3', '142AA0062239');
  assert.equal(joined(seller, both('stokke-yoyo3', '142AA0062239')), true);
  assert.equal(joined(seller, both('stokke-yoyo3', '142AA0062238')), false);
  // 끝 세 자리가 우연히 같아도, 한쪽만 대상이면 같은 번호가 아니다
  assert.equal(joined(seller, both('stokke-yoyo3', '142AA0011239')), false);
});

test('교환받았다는 말은 파는 사람의 말로 따로 남는다', () => {
  const yoyo = rule('stokke-yoyo3');
  const token = makeTag(yoyo, '142AA0062238', TODAY);
  assert.equal(readTag(yoyo, withFixed(token, true), TODAY).fixed, true);
  assert.equal(readTag(yoyo, withFixed(withFixed(token, true), false), TODAY).fixed, false);
});
