// 링크를 보내면 채팅에 뜨는 그림 가운데 값마다 달라지는 둘: 번호 반쪽만 그린 확인표와, 지금 센 수를 적은 합계 그림.
// 그림은 색 하나가 1바이트인 PNG다. 미리 그려 둔 글자판에서 글자를 줄마다 종이에 옮기고 다시 눌러 담기만 해서, 그림 프로그램이 필요 없다.
import { readFileSync } from 'node:fs';
import { crc32, deflateSync, inflateSync } from 'node:zlib';

const LETTERS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const BLANK = LETTERS.length; // 글자판의 마지막 칸: 아직 안 읽은 아래쪽 반
const CUT = 330; // 종이가 갈린 높이
const NOTCH = 12; // 갈린 자리에 난 구멍의 높이
const DATE_LEFT = 564; // 합계 그림에서 날짜가 시작하는 자리. 바로 뒤의 '주까지 4주, 출처: GenRank.com'은 바탕에 그려 두었다

function read(name) {
  const file = readFileSync(new URL(`../data/preview/${name}.png`, import.meta.url));
  const parts = {}, body = [];
  for (let at = 8; at < file.length;) {
    const size = file.readUInt32BE(at), kind = file.toString('latin1', at + 4, at + 8), data = file.subarray(at + 8, at + 8 + size);
    if (kind === 'IDAT') body.push(data); else parts[kind] = data;
    at += size + 12;
  }
  // 한 줄은 거르개 1바이트(늘 0)와 픽셀이다
  return { head: parts.IHDR, colors: parts.PLTE, line: parts.IHDR.readUInt32BE(0) + 1, height: parts.IHDR.readUInt32BE(4), rows: inflateSync(Buffer.concat(body)) };
}
const opened = new Map();
const open = (name) => opened.get(name) ?? opened.set(name, read(name)).get(name);

function chunk(kind, data = Buffer.alloc(0)) {
  const out = Buffer.alloc(data.length + 12);
  out.writeUInt32BE(data.length, 0);
  out.write(kind, 4, 'latin1');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, data.length + 8)), data.length + 8);
  return out;
}

const png = (paper, rows) => Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', paper.head), chunk('PLTE', paper.colors), chunk('IDAT', deflateSync(rows)), chunk('IEND')]);
/** 글자판의 칸 하나([왼쪽, 위, 너비, 높이])를 종이의 (x, y)에 옮긴다 */
function copyCell(sheet, [left, top, wide, high], rows, line, x, y) {
  for (let i = 0; i < high; i++) {
    const from = (top + i) * sheet.line + 1 + left;
    sheet.rows.copy(rows, (y + i) * line + 1 + x, from, from + wide);
  }
}

/** 받은 반쪽 그림(PNG). tail은 숫자와 영문 대문자 3~5자 */
export function halfPicture(result, tail) {
  const paper = open(result), sheet = open(tail.length > 3 ? 'small' : 'large');
  const rows = Buffer.from(paper.rows), wide = (sheet.line - 1) / 10, high = sheet.height / 4;
  const left = Math.round((paper.line - 1 - wide * tail.length) / 2);
  const put = (cell, x, y) => copyCell(sheet, [(cell % 10) * wide, Math.floor(cell / 10) * high, wide, high], rows, paper.line, x, y);
  [...tail].forEach((letter, i) => {
    put(LETTERS.indexOf(letter), left + i * wide, CUT - high);
    put(BLANK, left + i * wide, CUT);
  });
  // 구멍은 숫자 위로도 뚫려 있어야 한다
  const yellow = paper.rows[1];
  for (let i = (CUT - NOTCH) * paper.line; i < CUT * paper.line; i++) if (paper.rows[i] !== yellow) rows[i] = paper.rows[i];
  return png(paper, rows);
}

/** 합계 그림의 글자판(count)에서 글자마다의 칸. 글자판도 이 표로 그린다 */
const lineOf = (letters, top, high, wide) => {
  let left = 0;
  return Object.fromEntries([...letters].map((c) => [c, [(left += wide(c)) - wide(c), top, wide(c), high]]));
};
export const COUNT_CELLS = {
  big: lineOf('0123456789', 0, 150, () => 108),
  small: lineOf('0123456789개건중 ', 150, 52, (c) => (c === ' ' ? 10 : c > '9' ? 36 : 24)),
  date: lineOf('0123456789-', 202, 40, (c) => (c === '-' ? 12 : 18)),
};
const WHITE = 0, INK = 2, RED = 3; // 모든 그림이 함께 쓰는 색표의 앞자리
const COLUMNS = [[64, 234], [330, 364], [760, 364]], HIGH = 104; // 단마다 왼쪽 끝과 너비, 칸이 들어갈 높이

/** 리콜 공지, 근거 글, AI 답을 센 그림(PNG). 첫 화면의 그림처럼 칸 하나가 공지, 글, 답 하나이고 리콜을 말한 칸만 빨갛다 */
export function reachPicture({ week, legs }) {
  const paper = open('reach'), sheet = open('count'), rows = Buffer.from(paper.rows);
  const write = (cells, text, x, y) => [...String(text)].reduce((at, c) => (copyCell(sheet, cells[c], rows, paper.line, at, y), at + cells[c][2]), x);
  write(COUNT_CELLS.date, week, DATE_LEFT, 30);
  legs.forEach(({ all, hit, unit }, n) => {
    const [left, wide] = COLUMNS[n], total = all ?? hit;
    const at = write(COUNT_CELLS.big, hit, all === undefined ? left : write(COUNT_CELLS.small, `${all}${unit} 중 `, left, 347), 244);
    write(COUNT_CELLS.small, unit, at + 2, 347);
    let step = 26; // 수가 늘면 칸을 줄여 같은 자리에 다 넣는다
    while (step > 6 && Math.ceil(total / Math.floor(wide / step)) * step > HIGH) step--;
    const size = step - Math.ceil(step / 5), across = Math.floor(wide / step);
    for (let i = 0; i < total; i++) {
      for (let y = 0; y < size; y++) {
        const from = (410 + Math.floor(i / across) * step + y) * paper.line + 1 + left + (i % across) * step;
        rows.fill(i < hit ? RED : INK, from, from + size);
        if (i >= hit && y > 1 && y < size - 2) rows.fill(WHITE, from + 2, from + size - 2);
      }
    }
  });
  return png(paper, rows);
}
