// 넣는 값은 모두 자동으로 이스케이프한다. html`…` 결과끼리만 그대로 이어 붙는다.
class Html { constructor(s) { this.s = s; } toString() { return this.s; } }
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escape = (v) => String(v).replace(/[&<>"']/g, (c) => ESC[c]);
const put = (v) => {
  if (v === null || v === undefined || v === false || v === true) return '';
  if (Array.isArray(v)) return v.map(put).join('');
  return v instanceof Html ? v.s : escape(v);
};
export const html = (parts, ...values) => new Html(parts.reduce((s, p, i) => s + put(values[i - 1]) + p));

/** 바깥 주소는 http(s)만 링크로 만든다. */
export const safeUrl = (url) => (/^https?:\/\//i.test(url) ? url : '#');
