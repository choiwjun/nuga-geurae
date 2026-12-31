// 라벨 비추기에서 화면 없이 셀 수 있는 부분. 글자 모델 자체는 브라우저에서 재고 README에 적었다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { decode, detectionSize, findLines, lineShape, numbersIn, straighten } from '../public/label-reader.js';
import { noticesWithCode, numbersOf } from '../src/pasted.js';
import { notices } from '../src/recalls.js';

const line = (text) => ({ text });

test('글자 자리 크기는 32의 배수이고 긴 쪽을 넘지 않는다', () => {
  for (const [w, h] of [[300, 200], [4000, 3000], [120, 2400]]) {
    const size = detectionSize(w, h);
    assert.equal(size.width % 32 + size.height % 32, 0);
    assert.ok(Math.max(size.width, size.height) <= 2016);
  }
});

test('가능성 지도에서 떨어진 두 줄을 따로 찾는다', () => {
  const size = { width: 128, height: 64 };
  const map = new Float32Array(128 * 64);
  for (const [top, left] of [[8, 10], [40, 30]]) for (let y = top; y < top + 8; y += 1) for (let x = left; x < left + 60; x += 1) map[y * 128 + x] = 0.9;
  const lines = findLines(map, size, { width: 256, height: 128 });
  assert.equal(lines.length, 2);
  assert.ok(lines[0][0][1] < lines[1][0][1]);
  // 사진 크기에 맞춰 두 배 자리로 돌려준다
  assert.ok(lines[1][1][0] > 170 && lines[1][1][0] < 200);
});

test('세로로 선 줄은 눕히고, 오려 낸 그림은 투명하지 않다', () => {
  const shape = lineShape([[10, 10], [20, 10], [20, 90], [10, 90]]);
  assert.ok(shape.ratio > 5);
  const photo = { width: 100, height: 100, data: new Uint8ClampedArray(40000).fill(200) };
  const piece = straighten(photo, shape);
  assert.ok(piece.width > piece.height);
  assert.deepEqual([...piece.data.slice(0, 4)], [200, 200, 200, 255]);
});

test('글자 모델의 답: 이어진 같은 글자는 하나로, 빈칸을 사이에 두면 둘로', () => {
  const pick = [1, 1, 0, 1, 2];
  const scores = pick.flatMap((k) => [0, 1, 2].map((c) => (c === k ? 0.9 : 0.05)));
  assert.equal(decode(scores, 5, 3, ['A', '6']).text, 'AA6');
});

test('읽은 줄에서 번호처럼 생긴 것만 고르고, 모델에 맞는 모양을 앞에 둔다', () => {
  const fits = (v) => /^\d{3}AA\d{7}$/.test(v);
  const got = numbersIn([line('유모차'), line('제조연월 2025.03'), line('Serial No. 142AA0062238')], fits);
  assert.deepEqual(got[0], { value: '142AA0062238', line: 2, fits: true });
  assert.ok(got.every((g) => /\d/.test(g.value)));
  assert.equal(numbersIn([line('142AA 0062238')], fits)[0].value, '142AA0062238');
  // 그대로도 맞는 번호는 옆 글자와 잇지 않는다
  assert.equal(numbersIn([line('142AA0062238 2025')], fits)[0].value, '142AA0062238');
  assert.deepEqual(numbersIn([line('KC'), line('220V')], fits).map((g) => g.value), ['220V']);
});

test('라벨 번호로 공지 찾기: 글자까지 같을 때만', () => {
  assert.equal(noticesWithCode('a1642').pairs[0].id, 'anker-maggo-10k');
  assert.equal(noticesWithCode('B721R007 21001').pairs[0].id, 'rolligogo-e350lite');
  // 한 글자가 빠진 번호는 같은 번호로 치지 않고 어느 물건인지 되묻는다
  const cut = noticesWithCode('A164');
  assert.deepEqual([cut.pairs.length, cut.notices.length, cut.shaped.map((p) => p.id)], [0, 0, ['anker-maggo-10k']]);
  const none = noticesWithCode('A1999');
  assert.equal(none.pairs.length + none.notices.length + none.shaped.length + none.near.length, 0);
});

test('인증번호로도 공지를 찾고, 한 번호가 공지 둘에 있으면 둘 다 보인다', () => {
  assert.deepEqual(noticesWithCode('CB131R145-7001').notices.map((n) => n.no).sort(), ['10012987', '10017736']);
  assert.equal(noticesWithCode('cb131r1457001').notices.length, 2);
  for (const n of notices) for (const code of numbersOf(n)) {
    const got = noticesWithCode(code);
    assert.ok([...got.notices, ...[...got.pairs, ...got.shaped].map((p) => p.notice)].includes(n), `${n.no} ${code}`);
  }
});

test('비슷한 번호의 공지는 같은 번호와 따로 보여 준다', () => {
  const got = noticesWithCode('A1112');
  assert.equal(got.notices.length, 0);
  assert.deepEqual(got.near.map((n) => n.no), ['10020111']);
  // 인증번호의 B를 8로 잘못 읽으면 어느 물건인지 되묻는다
  assert.deepEqual(noticesWithCode('C8131R214-9001').shaped.map((p) => p.id), ['daiichi-allie']);
});

test('물건을 고르지 않은 번호: 모양이 같은 공지를 되묻고, 찾지 못했다고 하지 않는다', () => {
  for (const v of ['142AA0062238', '142AA0099999']) {
    const got = noticesWithCode(v);
    assert.deepEqual(got.shaped.map((p) => p.id), ['stokke-yoyo3'], v);
    assert.equal(got.pairs.length, 0);
  }
  assert.deepEqual(noticesWithCode('2023-01-01').shaped, []);
});
