// 사이트맵의 주소를 모두 열어 응답, 제목, 설명, 대표 주소, 첫 HTML의 글자 수, 미리보기 그림을 표로 찍는다.
//   npm run check:addresses -- https://주소 > docs/addresses.md
const base = (process.argv[2] ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
const at = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
const decode = (s = '') => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

async function look(url) {
  const res = await fetch(url, { redirect: 'manual' });
  const html = await res.text();
  const meta = (key) => decode(html.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`))?.[1]);
  const image = meta('og:image');
  const picture = image ? await fetch(image) : null;
  await picture?.arrayBuffer();
  const body = html.match(/<main[\s\S]*<\/main>/)?.[0] ?? '';
  const row = {
    path: new URL(url).pathname,
    status: res.status,
    title: decode(html.match(/<title>([^<]*)/)?.[1]).split(' | ')[0],
    description: meta('description'),
    canonical: decode(html.match(/<link rel="canonical" href="([^"]*)"/)?.[1]),
    letters: decode(body.replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, '').length,
    image: image ? new URL(image).pathname.slice(1) : '',
    picture: picture?.headers.get('content-type') === 'image/png' && picture.ok,
    open: !/<meta name="robots" content="[^"]*noindex/.test(html) && !/noindex/.test(res.headers.get('x-robots-tag') ?? ''),
  };
  row.fails = [
    row.status !== 200 && `응답 ${row.status}`, !row.title && '제목 없음', !row.description && '설명 없음',
    row.canonical !== url && '대표 주소가 다름', row.letters < 200 && '글이 너무 짧음', !row.picture && '그림이 안 열림', !row.open && '검색을 막음',
  ].filter(Boolean);
  return row;
}

const map = await fetch(`${base}/sitemap.xml`);
if (!map.ok) throw new Error(`사이트맵을 열지 못했어요: ${map.status}`);
const urls = [...(await map.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => decode(m[1]));
const rows = new Array(urls.length);
let next = 0;
await Promise.all(Array.from({ length: 3 }, async () => { while (next < urls.length) { const i = next++; rows[i] = await look(urls[i]); } }));

const same = (key) => rows.filter((r, i) => rows.findIndex((o) => o[key] === r[key]) !== i).map((r) => r.path);
const bad = rows.filter((r) => r.fails.length);
const own = ['title', 'description', 'image'].every((key) => !same(key).length);
const cell = (s) => s.replace(/\|/g, '/');
console.log(`# 화면마다 있는 주소

${at}에 ${base}/sitemap.xml 에 적힌 주소 ${rows.length}개를 로그인 없이 하나씩 열었습니다. ${bad.length ? `문제가 있는 주소는 ${bad.length}개입니다.` : `모두 200으로 열렸고, 제목과 설명, 대표 주소, 미리보기 그림이 있었습니다.${own ? ' 제목, 설명, 그림은 주소마다 다릅니다.' : ''}`} 글자 수는 스크립트를 돌리기 전 첫 HTML의 본문에서 빈칸을 빼고 셌습니다.

| 주소 | 응답 | 제목 | 설명 | 미리보기 그림 | 글자 수 |
|---|---|---|---|---|---|
${rows.map((r) => `| [${r.path}](${base}${r.path}) | ${r.status} | ${cell(r.title)} | ${cell(r.description)} | [${r.image.split('/').pop()}](../public/${r.image}) | ${r.letters.toLocaleString('ko-KR')} |`).join('\n')}

다시 확인하기: \`npm run check:addresses -- ${base}\``);
for (const r of bad) console.error(`${r.path}: ${r.fails.join(', ')}`);
for (const [key, name] of [['title', '제목'], ['description', '설명'], ['image', '그림']]) if (same(key).length) console.error(`${name}이 겹침: ${same(key).join(', ')}`);
process.exitCode = bad.length || !own ? 1 : 0;
