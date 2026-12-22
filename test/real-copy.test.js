// 저장소 밖에 둔 실제 응답 사본과 손으로 정한 기대값을 견준다. 경로가 없으면 건너뛴다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { readAnswer } from '../src/answer.js';

const dir = process.env.REAL_COPY_DIR;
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
      assert.deepEqual(
        [got.seen, got.seller, got.commission, got.checkedNone, got.notChecked],
        [want.citations, want.seller, want.commission, want.checked_none, want.not_checked], `${e.slug} ${want.model_id}`);
    }
    // 기대값은 유튜브 주소에 시작 시각(t=)이 붙으면 다른 글로 셌다. 앱은 같은 영상으로 본다.
    const sameVideo = a.shared.filter((x) => x.domain === 'youtube.com' && !e.same_url_2plus.some((w) => w.url.includes('youtube')));
    assert.equal(a.shared.length - sameVideo.length, e.same_url_2plus.length, `${e.slug} 함께 인용한 글`);
  }
  assert.ok(compared > 0);
});
