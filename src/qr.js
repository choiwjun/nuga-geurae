// 주소를 QR 그림(SVG)으로 그린다. 컴퓨터로 연 사람이 라벨을 찍을 휴대폰으로 이어 가게 한다.
// QR 표준(ISO/IEC 18004)의 바이트 방식, 오류 정정 M, 버전 1~6만 쓴다. 주소 106글자까지 담긴다.

/** 버전마다 [자료 바이트, 덩이 하나의 정정 바이트, 덩이 수] */
const SIZES = [[16, 10, 1], [28, 16, 1], [44, 26, 1], [64, 18, 2], [86, 24, 2], [108, 16, 4]];

const EXP = [], LOG = [];
for (let i = 0, x = 1; i < 255; i++, x = x < 128 ? x * 2 : (x * 2) ^ 0x11d) { EXP[i] = x; LOG[x] = i; }
const times = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

/** 리드·솔로몬 정정 바이트 */
function correction(data, length) {
  let by = [1];
  for (let i = 0; i < length; i++) by = [...by, 0].map((c, j) => c ^ times(by[j - 1] ?? 0, EXP[i]));
  const rest = [...data, ...Array(length).fill(0)];
  for (let i = 0; i < data.length; i++) { const first = rest[i]; by.forEach((c, j) => { rest[i + j] ^= times(c, first); }); }
  return rest.slice(data.length);
}

/** 글을 담은 바이트를 덩이로 나눠 엇갈려 놓는다 */
function codewords(bytes, [room, extra, count]) {
  // 바이트 방식(4), 길이 두 자리, 글, 끝(0)을 16진수로 이으면 바이트에 꼭 맞는다
  const data = [...Buffer.from(`4${bytes.length.toString(16).padStart(2, '0')}${bytes.toString('hex')}0`, 'hex')];
  for (let i = 0; data.length < room; i++) data.push(i % 2 ? 0x11 : 0xec);
  const blocks = Array.from({ length: count }, (_, i) => data.slice(i * room / count, (i + 1) * room / count));
  const weave = (lists) => lists[0].flatMap((_, i) => lists.map((l) => l[i]));
  return [...weave(blocks), ...weave(blocks.map((b) => correction(b, extra)))];
}

// 0이 나오는 칸을 뒤집는다
const MASKS = [
  (x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3,
  (x, y) => ((y >> 1) + Math.floor(x / 3)) % 2, (x, y) => (x * y) % 2 + (x * y) % 3,
  (x, y) => ((x * y) % 2 + (x * y) % 3) % 2, (x, y) => ((x + y) % 2 + (x * y) % 3) % 2,
];

/** 읽기 어려운 무늬일수록 크다: 같은 색이 길게 이어짐, 2×2 덩어리, 모서리 표시와 닮은 줄, 한쪽으로 쏠린 색 */
function trouble(rows) {
  const lines = [...rows, ...rows.map((_, x) => rows.map((r) => r[x]))].map((l) => l.join(''));
  const runs = lines.flatMap((l) => l.match(/0{5,}|1{5,}/g) ?? []).reduce((n, run) => n + run.length - 2, 0);
  const corners = lines.reduce((n, l) => n + l.split(/(?=10111010000|00001011101)/).length - 1, 0);
  const blocks = rows.slice(1).reduce((n, r, y) => n + r.slice(1).filter((c, x) => c === r[x] && c === rows[y][x] && c === rows[y][x + 1]).length, 0);
  const dark = rows.flat().reduce((n, c) => n + c, 0) / rows.length ** 2;
  return runs + corners * 40 + blocks * 3 + Math.floor(Math.abs(dark - 0.5) * 20) * 10;
}

/** 칸마다 0(흰색)이나 1(검은색). 글이 너무 길면 없다 */
export function qrRows(text) {
  const bytes = Buffer.from(text), version = SIZES.findIndex(([room]) => bytes.length + 2 <= room) + 1;
  if (!version) return null;
  const size = 17 + 4 * version, fixed = Array.from({ length: size }, () => Array(size));
  const square = (cx, cy, reach, light) => {
    for (let y = -reach; y <= reach; y++) for (let x = -reach; x <= reach; x++) {
      if (fixed[cy + y] && cx + x >= 0 && cx + x < size) fixed[cy + y][cx + x] = light.includes(Math.max(Math.abs(x), Math.abs(y))) ? 0 : 1;
    }
  };
  for (let i = 8; i < size - 8; i++) fixed[6][i] = fixed[i][6] = (i + 1) % 2;
  for (const [x, y] of [[3, 3], [size - 4, 3], [3, size - 4]]) square(x, y, 4, [2, 4]);
  if (version > 1) square(size - 7, size - 7, 2, [1]);
  const note = (mask) => { // 정정 단계와 뒤집은 방식을 두 군데에 적는다
    let rest = mask << 10;
    for (let b = 14; b >= 10; b--) if ((rest >> b) & 1) rest ^= 0x537 << (b - 10);
    const bits = ((mask << 10) | rest) ^ 0x5412;
    for (let i = 0; i < 15; i++) {
      const bit = (bits >> i) & 1;
      fixed[i < 6 ? i : i < 8 ? i + 1 : size - 15 + i][8] = bit;
      fixed[8][i < 8 ? size - 1 - i : i < 9 ? 7 : 14 - i] = bit;
    }
    fixed[size - 8][8] = 1;
  };
  note(0);
  const bits = codewords(bytes, SIZES[version - 1]).flatMap((w) => [...w.toString(2).padStart(8, '0')].map(Number));
  const placed = [];
  for (let right = size - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right--;
    for (let i = 0; i < size; i++) for (const x of [right, right - 1]) {
      const y = up ? size - 1 - i : i;
      if (fixed[y][x] === undefined) placed.push([x, y, bits[placed.length] ?? 0]);
    }
  }
  return MASKS.map((flips, mask) => {
    note(mask);
    const rows = fixed.map((r) => [...r]);
    for (const [x, y, bit] of placed) rows[y][x] = flips(x, y) === 0 ? 1 - bit : bit;
    return rows;
  }).sort((a, b) => trouble(a) - trouble(b))[0];
}

/** 둘레에 빈 칸 넷을 두른 그림. 어두운 화면에서도 읽히게 늘 흰 바탕이다 */
export function qrSvg(text) {
  const rows = qrRows(text);
  if (!rows) return null;
  const size = rows.length + 8;
  const dark = rows.flatMap((r, y) => [...r.join('').matchAll(/1+/g)].map((m) => `M${m.index + 4} ${y + 4}h${m[0].length}v1h-${m[0].length}z`)).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${size}v${size}H0z"/><path fill="#1b1b19" d="${dark}"/></svg>`;
}
