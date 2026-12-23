import test from 'node:test';
import assert from 'node:assert/strict';
import { allowed } from '../src/robots.js';

test('robots.txt가 막은 주소는 열지 않는다', () => {
  const txt = 'User-agent: *\nDisallow: /private\nAllow: /private/open\nDisallow: /*.pdf$\n';
  assert.equal(allowed(txt, 'me', '/post/1'), true);
  assert.equal(allowed(txt, 'me', '/private/1'), false);
  assert.equal(allowed(txt, 'me', '/private/open/1'), true);
  assert.equal(allowed(txt, 'me', '/a/b.pdf'), false);
  assert.equal(allowed(txt, 'me', '/a/b.pdf?x=1'), true);
});

test('내 이름으로 적은 묶음이 있으면 그것만 따른다', () => {
  const txt = 'User-agent: *\nDisallow: /\n\nUser-agent: other\nUser-agent: me\nDisallow: /no\n';
  assert.equal(allowed(txt, 'me', '/yes'), true);
  assert.equal(allowed(txt, 'me', '/no'), false);
  assert.equal(allowed(txt, 'someone', '/yes'), false);
  assert.equal(allowed('', 'me', '/'), true);
  assert.equal(allowed('User-agent: *\nDisallow:\n', 'me', '/'), true);
});
