// 화면이 아닌 주소: 모양과 코드, 글꼴, 미리보기 그림, 글자 읽는 프로그램, 사이트맵, 저장한 물건과 견줄 자료.
import { readFile } from 'node:fs/promises';
import { listed } from './counts.js';
import { halfPicture, reachPicture } from './preview.js';
import { qrSvg } from './qr.js';
import { NOTICES_CHECKED_ON, notices, noticesAbout, pairs } from './recalls.js';
import { brands, kinds } from './shelves.js';

const JS = 'text/javascript; charset=utf-8', TEXT = 'text/plain; charset=utf-8', BINARY = 'application/octet-stream';
const FILES = { '/style.css': 'text/css; charset=utf-8', '/app.js': JS, '/mine.js': JS, '/icon.svg': 'image/svg+xml', '/icon-180.png': 'image/png', '/icon-512.png': 'image/png', '/site.webmanifest': 'application/manifest+json; charset=utf-8', '/fonts/OFL.txt': TEXT };
for (const name of ['home', 'question', ...[...listed].map((s) => `q-${s}`), ...pairs.map((p) => p.id), ...brands.map((b) => `b-${b.slug}`), ...kinds.map((k) => k.slug), 'label', 'ask', 'tag', 'read', 'about', 'reach']) FILES[`/og/${name}.png`] = 'image/png';
for (const name of ['nuga-sans-bold', 'nuga-mono-bold']) FILES[`/fonts/${name}.woff2`] = 'font/woff2';
/** 확인표 링크마다 다른 미리보기 그림. 주소에는 결과와 끝자리만 있다. */
const HALF = /^\/og\/half\/(target|maybe|outside)-([0-9A-Z]{3,5})\.png$/;
const LABEL_FILES = {
  '/label.js': JS, '/label-worker.js': JS, '/label-reader.js': JS, '/check.js': JS, '/label/sample.png': 'image/png',
  '/label/ort.wasm.min.mjs': JS, '/label/ort-wasm-simd-threaded.mjs': JS, '/label/ort-wasm-simd-threaded.wasm.gz': 'application/gzip',
  '/label/ch_PP-OCRv4_det_infer.onnx': BINARY, '/label/ch_PP-OCRv4_rec_infer.onnx': BINARY, '/label/ch_ppocr_mobile_v2.0_cls_infer.onnx': BINARY,
  '/label/ppocr_keys_v1.txt': TEXT, '/label/NOTICE.txt': TEXT, '/label/LICENSE-Apache-2.0.txt': TEXT,
};

export const HEADERS = {
  'Content-Security-Policy': "default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; manifest-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};
// 라벨 화면만 글자 읽는 프로그램(WebAssembly)을 돌린다. 이 화면에서도 다른 서버로는 아무것도 보낼 수 없다
export const LABEL_HEADERS = {
  ...HEADERS,
  'Content-Security-Policy': `${HEADERS['Content-Security-Policy'].replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval'")}; worker-src 'self'`,
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

const open = (name) => readFile(new URL(name, import.meta.url));
const kept = (seconds) => ({ 'Cache-Control': `public, max-age=${seconds}` });

function sitemap(base) {
  const paths = ['/', '/reach', ...[...listed].map((s) => `/q/${s}`), ...pairs.map((p) => `/m/${p.id}`), ...kinds.map((k) => `/k/${k.slug}`), ...brands.map((b) => `/b/${b.slug}`), '/ask', '/label', '/about', '/read'];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((p) => `<url><loc>${base}${p}</loc></url>`).join('\n')}\n</urlset>\n`;
}

export function createFiles({ watched, totals }) {
  /** /reach의 미리보기 그림을 지금 센 값으로 그린다. 셀 답이 없으면 없다 */
  async function counted() {
    const { partial, week, said, reach: { notices, pages: { naming, told } } } = await totals();
    if (!said.total) return null;
    return { partial, body: reachPicture({ week, legs: [{ hit: notices.length, unit: '건' }, { all: naming.length, hit: told.length, unit: '개' }, { all: said.total, hit: said.warned, unit: '개' }] }) };
  }

  /** 저장한 물건을 브라우저에서 견줄 자료. 무엇을 저장했는지는 받지 않는다. */
  async function now() {
    const { recalled, week } = await watched();
    const said = (pair) => recalled.find((r) => r.pair.id === pair.id);
    return {
      week,
      checkedOn: NOTICES_CHECKED_ON,
      models: Object.fromEntries(pairs.map((p) => [p.id, { ais: said(p)?.ais ?? [], slug: said(p)?.questions[0].slug ?? null, notices: noticesAbout(p) }])),
      notices: notices.map(({ no, announced, item, model, cert, brand, also, url }) => ({ no, announced, item, model, cert, brand, also, url })),
    };
  }

  /** 이 주소의 파일: { type, body, headers }. 없으면 null이고, 그러면 server.js가 화면을 찾는다 */
  return async function fileAt(pathname, base) {
    if (pathname === '/healthz') return { type: 'text/plain', body: 'ok', headers: { 'Cache-Control': 'no-store' } };
    if (pathname === '/robots.txt') return { type: TEXT, body: `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n` };
    if (pathname === '/sitemap.xml') return { type: 'application/xml; charset=utf-8', body: sitemap(base) };
    if (pathname === '/now.json') return { type: 'application/json; charset=utf-8', body: JSON.stringify(await now()), headers: kept(300) };
    // 그리지 못하면 바로 아래에서 미리 그려 둔 그림이 나간다
    const drawn = pathname === '/og/reach.png' && await counted().catch(() => null);
    if (drawn) return { type: 'image/png', body: drawn.body, headers: drawn.partial ? { 'Cache-Control': 'no-store' } : kept(3600) };
    const qr = pathname === '/qr.svg' && base && qrSvg(`${base}/`);
    if (qr) return { type: 'image/svg+xml', body: qr, headers: kept(3600) };
    if (FILES[pathname]) return { type: FILES[pathname], body: await open(`../public${pathname}`), headers: kept(pathname.startsWith('/fonts/') ? 604800 : 3600) };
    const half = HALF.exec(pathname);
    if (half) return { type: 'image/png', body: halfPicture(half[1], half[2]), headers: kept(604800) };
    if (!LABEL_FILES[pathname]) return null;
    return {
      type: LABEL_FILES[pathname],
      body: await open(pathname === '/check.js' ? './check.js' : `../public${pathname}`),
      headers: { ...LABEL_HEADERS, ...kept(pathname.startsWith('/label/') ? 2592000 : 300) },
    };
  };
}
