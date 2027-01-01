// 들어온 요청에서 꺼내는 값: 사람이 적은 글과 이 서버의 공개 주소
/** 사람이 적은 라벨 번호나 산 날짜 */
export const LONGEST = 60;
export const asked = (url) => url.searchParams.get('v')?.trim().slice(0, LONGEST) || null;

/** 보낸 칸 하나의 글. 한글 한 글자는 주소 방식으로 9바이트라 그만큼 받고, 넘으면 null이다. */
export async function sent(req, name, chars) {
  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > chars * 9 + 1000) return null;
    parts.push(part);
  }
  return (new URLSearchParams(Buffer.concat(parts).toString('utf8')).get(name) ?? '').trim().slice(0, chars);
}

export function baseUrl(req) {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, '');
  const host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '');
  if (!/^[a-z0-9.-]+(:\d+)?$/i.test(host)) return '';
  return `${/^(localhost|127\.)/.test(host) ? 'http' : 'https'}://${host}`;
}
