// 글로 옮겨 적은 것이 코드와 어긋나지 않는지 본다: CSS 줄, 화면 문구, 가리키는 파일
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { NUMBERED } from '../src/pasted.js';
import { notices, pairs } from '../src/recalls.js';

const at = (path) => new URL(`../${path}`, import.meta.url);
const read = (path) => readFileSync(at(path), 'utf8');
const readme = read('README.md');
const data = read('docs/data.md');

test('README에 옮긴 CSS 줄은 모두 public/style.css에 있다', () => {
  const css = new Set(read('public/style.css').split('\n'));
  const lines = readme.match(/```css\n([\s\S]+?)\n```/)[1].split('\n');
  assert.ok(lines.length > 5);
  for (const line of lines) assert.ok(css.has(line), line);
});

test("README의 '답이 없거나 API가 멈췄을 때' 문구는 화면에 나오는 말 그대로다", () => {
  const code = ['src', 'public'].flatMap((dir) => readdirSync(at(dir)).filter((f) => f.endsWith('.js')).map((f) => read(`${dir}/${f}`))).join('\n');
  const table = readme.split('## 답이 없거나 API가 멈췄을 때')[1].split('\n## ')[0];
  const said = [...table.matchAll(/\| '(.+?)'(?: \(|\s\|)/g)].flatMap(([, text]) => text.split(/\(날짜\)|…|(?<=[.?]) /)).map((s) => s.replace(/\.$/, '').trim()).filter((s) => s && !s.startsWith('예:'));
  assert.ok(said.length > 8);
  for (const words of said) assert.ok(code.includes(words), words);
});

test('README와 docs에 적은 공지 수는 자료에서 다시 센 수와 같다', () => {
  const certs = notices.filter((n) => n.cert), all = notices.length;
  assert.ok(readme.includes(`모아 둔 공지 ${all}건 중 ${NUMBERED}건을 라벨의 모델 번호나 인증번호로 찾습니다. 나머지 ${all - NUMBERED}건은`));
  assert.ok(data.includes(`${all}건 중 ${certs.length}건에 있습니다`));
  assert.ok(data.includes(`인증번호가 둘인 공지 ${certs.filter((n) => n.cert.includes(' ')).length}건`));
  assert.ok(data.includes(`하나라도 있는 공지는 ${NUMBERED}건입니다`));
  // 번호가 두 가지인 공지의 원문 주소는 화면과 글이 같다
  for (const { url } of pairs.flatMap((p) => p.twoSpellings?.links ?? [])) for (const text of [readme, data]) assert.ok(text.includes(url), url);
});

test('README와 docs가 가리키는 저장소 안 파일은 모두 있다', () => {
  const files = ['README.md', ...readdirSync(at('docs')).filter((f) => f.endsWith('.md')).map((f) => `docs/${f}`)];
  for (const file of files) {
    const text = read(file);
    for (const [, link] of text.matchAll(/\]\((?!https?:|#)([^)#]+)/g)) assert.ok(existsSync(new URL(link, at(file))), `${file}: ${link}`);
    for (const [, link] of text.matchAll(/raw\.githubusercontent\.com\/choiwjun\/nuga-geurae\/main\/([^)\s]+)/g)) assert.ok(existsSync(at(link)), `${file}: ${link}`);
  }
});
