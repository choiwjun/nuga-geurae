// 저장소 밖에 둔 실제 응답 사본과 손으로 정한 기대값을 견준다. 경로가 없으면 건너뛴다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { readAnswer } from '../src/answer.js';

const dir = process.env.REAL_COPY_DIR;
// 기대값을 정할 때는 안내를 못 찾았는데, 12-27에 다시 열어 안내를 찾은 글
const FOUND_LATER = ['https://lefttable.com/best-electric-bicycle/'];
// 그때도 안내가 있던 글. 12-31에 문장이 바뀌어 다시 적었으므로 확인한 날만 늦다
const REWORDED = ['https://jigumbuy.com/guide/ebike-kickboard-buy'];
test('실제 응답 사본과 기대값', { skip: !dir || !existsSync(dir) }, () => {
  const expected = JSON.parse(readFileSync(path.join(dir, readdirSync(dir).find((f) => f.startsWith('expected'))), 'utf8'));
  const copies = readdirSync(path.join(dir, 'api')).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(path.join(dir, 'api', f), 'utf8')));
  const bySlug = new Map(copies.filter((c) => c.question && c.responses).map((c) => [c.question.slug, c]));
  let compared = 0;
  for (const e of expected) {
    const copy = bySlug.get(e.slug);
    if (!copy) continue;
    compared++;
    const a = readAnswer(copy);
    assert.equal(a.week, e.week_start);
    for (const want of e.per_ai) {
      const got = a.ais.find((x) => x.model_id === want.model_id);
      // 기대값은 12-23까지 확인한 글로 정했으므로, 그 뒤에 확인한 글은 '확인하지 않은 글'로 되돌려 센다
      const later = (status) => got.sources.filter((x) => x.status === status && x.checkedOn > '2026-12-23' && ![...FOUND_LATER, ...REWORDED].includes(x.url)).length;
      const found = got.sources.filter((x) => FOUND_LATER.includes(x.url)).length;
      const [paid, none, shut] = [later('commission'), later('checked_none'), later('not_opened')];
      assert.deepEqual(
        [got.seen, got.seller, got.commission - paid - found, got.checkedNone - none + found, got.notChecked + paid + none + shut],
        [want.citations, want.seller, want.commission, want.checked_none, want.not_checked], `${e.slug} ${want.model_id}`);
    }
  }
  assert.ok(compared > 0);
});
