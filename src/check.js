// 라벨에 적힌 값이나 산 날짜를 공지의 대상 범위와 견준다.
// 결과: target(대상과 맞음) | maybe(조건 하나가 더 필요) | outside(범위 밖) | unreadable(판단 못 함)
const clean = (v) => v.trim().toUpperCase().replace(/\s+/g, '').replace(/[‐-―]/g, '-');

const checks = {
  serial(rule, raw) {
    const v = clean(raw).replace(/-/g, '').replace(/^(SERIALNO\.?:?|S\/N:?)/, '');
    if (!/^[0-9A-Z]{8,20}$/.test(v) || !/\d{4,}$/.test(v)) return 'unreadable';
    const m = v.match(new RegExp(`${rule.marker}(\\d{5,9})$`));
    if (!m) return 'outside';
    return Number(m[1]) < rule.below ? 'target' : 'outside';
  },
  'bought-by'(rule, raw, today) {
    const m = raw.trim().match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/);
    if (!m) return 'unreadable';
    const iso = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    const d = new Date(`${iso}T00:00:00Z`);
    if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso || iso > today) return 'unreadable';
    return iso <= rule.date ? 'target' : 'outside';
  },
  code(rule, raw) {
    const v = clean(raw);
    if (v === rule.code) return 'target';
    return new RegExp(rule.pattern).test(v) ? 'outside' : 'unreadable';
  },
  prefix(rule, raw) {
    const v = clean(raw);
    if (v.length < rule.prefix.length) return 'unreadable';
    return v.startsWith(rule.prefix) ? 'maybe' : 'outside';
  },
};

/** 한국 날짜 YYYY-MM-DD */
export const todayKst = (now = Date.now()) => new Date(now + 9 * 3600e3).toISOString().slice(0, 10);

/** 모델을 고르지 않은 번호가 이 공지의 번호 모양과 같은가. 같은 제품이라는 뜻은 아니라서 사람에게 되묻는 데만 쓴다. */
export function looksLike(rule, raw) {
  const result = rule?.type !== 'bought-by' && checkItem(rule, raw);
  if (result === 'target' || result === 'maybe') return true;
  return rule?.type === 'serial' && new RegExp(`^\\d{2,4}${rule.marker}\\d{7}$`).test(clean(raw).replace(/-/g, ''));
}

export function checkItem(rule, raw, today = todayKst()) {
  if (!rule || !raw?.trim()) return null;
  return checks[rule.type](rule, raw.slice(0, 60), today);
}
