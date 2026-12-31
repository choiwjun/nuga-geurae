// 라벨 사진에서 글자를 읽습니다. 사진은 이 기기 안에서만 다루고 어디로도 보내지 않습니다.
// 글자 모델: PaddleOCR PP-OCRv4 (Apache-2.0). 글자 자리 찾기 → 뒤집힘 확인 → 글자 읽기 순서입니다.
// 화면에 기대지 않는 계산만 모아 두어 브라우저와 node 시험에서 같은 코드를 씁니다.

const MASK = 0.3;
const KEEP = 0.5;
const GROW = 1.6;
const LINE = 48;

/** 사진의 (x, y) 자리 색을 네 이웃을 섞어 BGR 순서로 out에 씁니다. */
function sample(photo, x, y, out, at, step) {
  const { data, width, height } = photo;
  const left = Math.min(Math.max(x, 0), width - 1);
  const top = Math.min(Math.max(y, 0), height - 1);
  const x0 = Math.floor(left);
  const y0 = Math.floor(top);
  const x1 = Math.min(x0 + 1, width - 1);
  const y1 = Math.min(y0 + 1, height - 1);
  const fx = left - x0;
  const fy = top - y0;
  for (let c = 0; c < 3; c += 1) {
    const from = 2 - c;
    const a = data[(y0 * width + x0) * 4 + from];
    const b = data[(y0 * width + x1) * 4 + from];
    const d = data[(y1 * width + x0) * 4 + from];
    const e = data[(y1 * width + x1) * 4 + from];
    const value = (a * (1 - fx) + b * fx) * (1 - fy) + (d * (1 - fx) + e * fx) * fy;
    out[at + c * step] = value / 127.5 - 1;
  }
}

/** 글자 자리를 찾는 모델에 넣을 크기. 짧은 쪽을 키우고 긴 쪽을 묶은 뒤 32의 배수로 맞춥니다. */
export function detectionSize(width, height, { shortSide = 736, longSide = 2016 } = {}) {
  let ratio = Math.min(width, height) < shortSide ? shortSide / Math.min(width, height) : 1;
  if (Math.max(width, height) * ratio > longSide) ratio = longSide / Math.max(width, height);
  const fit = (side) => Math.max(32, Math.round((side * ratio) / 32) * 32);
  return { width: fit(width), height: fit(height) };
}

export function detectionInput(photo, size) {
  const plane = size.width * size.height;
  const out = new Float32Array(plane * 3);
  const sx = photo.width / size.width;
  const sy = photo.height / size.height;
  for (let y = 0; y < size.height; y += 1) {
    for (let x = 0; x < size.width; x += 1) {
      sample(photo, (x + 0.5) * sx - 0.5, (y + 0.5) * sy - 0.5, out, y * size.width + x, plane);
    }
  }
  return out;
}

function hull(points) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const chain = [];
    for (const point of list) {
      while (chain.length >= 2 && turn(chain.at(-2), chain.at(-1), point) <= 0) chain.pop();
      chain.push(point);
    }
    chain.pop();
    return chain;
  };
  return sorted.length < 3 ? sorted : [...half(sorted), ...half(sorted.reverse())];
}

/** 점들을 감싸는 가장 작은 네모. 가운데, 방향, 반쪽 길이 두 개로 돌려줍니다. */
export function smallestBox(points) {
  const edge = hull(points);
  let best = null;
  for (let i = 0; i < edge.length; i += 1) {
    const [ax, ay] = edge[i];
    const [bx, by] = edge[(i + 1) % edge.length];
    const length = Math.hypot(bx - ax, by - ay);
    const ux = length ? (bx - ax) / length : 1;
    const uy = length ? (by - ay) / length : 0;
    let [u0, u1, v0, v1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [x, y] of edge) {
      const u = x * ux + y * uy;
      const v = y * ux - x * uy;
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      v0 = Math.min(v0, v);
      v1 = Math.max(v1, v);
    }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) {
      const u = (u0 + u1) / 2;
      const v = (v0 + v1) / 2;
      best = { area, x: u * ux - v * uy, y: u * uy + v * ux, ux, uy, u: (u1 - u0) / 2, v: (v1 - v0) / 2 };
    }
  }
  return best;
}

function corners(box) {
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [
    box.x + a * box.u * box.ux - b * box.v * box.uy,
    box.y + a * box.u * box.uy + b * box.v * box.ux,
  ]);
}

/** 네 모서리를 왼쪽 위, 오른쪽 위, 오른쪽 아래, 왼쪽 아래 순서로 놓습니다. */
function ordered(points) {
  const byX = [...points].sort((a, b) => a[0] - b[0]);
  const [tl, bl] = byX.slice(0, 2).sort((a, b) => a[1] - b[1]);
  const [tr, br] = byX.slice(2).sort((a, b) => a[1] - b[1]);
  return [tl, tr, br, bl];
}

function meanInside(map, width, height, box) {
  const reachX = Math.abs(box.u * box.ux) + Math.abs(box.v * box.uy);
  const reachY = Math.abs(box.u * box.uy) + Math.abs(box.v * box.ux);
  let sum = 0;
  let count = 0;
  for (let y = Math.max(0, Math.floor(box.y - reachY)); y <= Math.min(height - 1, Math.ceil(box.y + reachY)); y += 1) {
    for (let x = Math.max(0, Math.floor(box.x - reachX)); x <= Math.min(width - 1, Math.ceil(box.x + reachX)); x += 1) {
      const u = (x - box.x) * box.ux + (y - box.y) * box.uy;
      const v = (y - box.y) * box.ux - (x - box.x) * box.uy;
      if (Math.abs(u) > box.u + 0.5 || Math.abs(v) > box.v + 0.5) continue;
      sum += map[y * width + x];
      count += 1;
    }
  }
  return count ? sum / count : 0;
}

/** 모델이 낸 '글자일 가능성' 지도에서 글자 줄의 네모를 찾아 사진 좌표로 돌려줍니다. */
export function findLines(map, size, photo) {
  const { width, height } = size;
  const seen = new Uint8Array(width * height);
  // 가까운 획을 잇습니다: 자기, 왼쪽, 위, 왼쪽 위 중 하나라도 글자면 글자로 봅니다.
  const on = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = y * width + x;
      if (map[at] <= MASK) continue;
      on[at] = 1;
      if (x + 1 < width) on[at + 1] = 1;
      if (y + 1 < height) on[at + width] = 1;
      if (x + 1 < width && y + 1 < height) on[at + width + 1] = 1;
    }
  }
  const lines = [];
  const queue = [];
  for (let start = 0; start < on.length; start += 1) {
    if (!on[start] || seen[start]) continue;
    seen[start] = 1;
    queue.length = 0;
    queue.push(start);
    const rows = new Map();
    for (let head = 0; head < queue.length; head += 1) {
      const at = queue[head];
      const x = at % width;
      const y = (at - x) / width;
      const row = rows.get(y);
      if (!row) rows.set(y, [x, x]);
      else if (x < row[0]) row[0] = x;
      else if (x > row[1]) row[1] = x;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const next = ny * width + nx;
          if (on[next] && !seen[next]) {
            seen[next] = 1;
            queue.push(next);
          }
        }
      }
    }
    const box = smallestBox([...rows].flatMap(([y, [a, b]]) => [[a, y], [b, y]]));
    if (Math.min(box.u, box.v) * 2 < 3) continue;
    if (meanInside(map, width, height, box) < KEEP) continue;
    const grow = (4 * box.u * box.v * GROW) / (4 * (box.u + box.v));
    const wide = { ...box, u: box.u + grow, v: box.v + grow };
    const quad = ordered(
      corners(wide).map(([x, y]) => [
        Math.min(Math.max((x / width) * photo.width, 0), photo.width - 1),
        Math.min(Math.max((y / height) * photo.height, 0), photo.height - 1),
      ]),
    );
    lines.push(quad);
  }
  return lines.sort((a, b) => a[0][1] - b[0][1] || a[0][0] - b[0][0]);
}

const between = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** 세로로 선 줄은 눕히고, 거꾸로면 돌립니다. */
export function lineShape(quad, upsideDown = false) {
  let [tl, tr, br, bl] = quad;
  let wide = Math.max(between(tl, tr), between(bl, br));
  let tall = Math.max(between(tl, bl), between(tr, br));
  if (tall / wide >= 1.5) {
    [tl, tr, br, bl] = [tr, br, bl, tl];
    [wide, tall] = [tall, wide];
  }
  if (upsideDown) [tl, tr, br, bl] = [br, bl, tl, tr];
  return { quad: [tl, tr, br, bl], ratio: wide / Math.max(tall, 1), tall };
}

const cubic = (t) => [
  ((-0.75 * (t + 1) + 3.75) * (t + 1) - 6) * (t + 1) + 3,
  (1.25 * t - 2.25) * t * t + 1,
  (1.25 * (1 - t) - 2.25) * (1 - t) * (1 - t) + 1,
];

/** 사진의 비스듬한 줄을 반듯한 조각으로 폅니다. 작은 글자의 획이 뭉개지지 않게 이웃 열여섯 점을 봅니다. */
export function straighten(photo, shape) {
  const [tl, tr, br, bl] = shape.quad;
  const width = Math.max(1, Math.round(shape.ratio * Math.max(shape.tall, 1)));
  const height = Math.max(1, Math.round(shape.tall));
  const data = new Uint8ClampedArray(width * height * 4);
  const column = (x) => Math.min(Math.max(x, 0), photo.width - 1) * 4;
  const row = (y) => Math.min(Math.max(y, 0), photo.height - 1) * photo.width * 4;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const u = x / width;
      const v = y / height;
      const px = (tl[0] * (1 - u) + tr[0] * u) * (1 - v) + (bl[0] * (1 - u) + br[0] * u) * v;
      const py = (tl[1] * (1 - u) + tr[1] * u) * (1 - v) + (bl[1] * (1 - u) + br[1] * u) * v;
      const x0 = Math.floor(px);
      const y0 = Math.floor(py);
      const wx = cubic(px - x0);
      const wy = cubic(py - y0);
      wx.push(1 - wx[0] - wx[1] - wx[2]);
      wy.push(1 - wy[0] - wy[1] - wy[2]);
      for (let c = 0; c < 3; c += 1) {
        let sum = 0;
        for (let j = 0; j < 4; j += 1) {
          for (let i = 0; i < 4; i += 1) sum += photo.data[row(y0 + j - 1) + column(x0 + i - 1) + c] * wx[i] * wy[j];
        }
        data[(y * width + x) * 4 + c] = sum;
      }
      data[(y * width + x) * 4 + 3] = 255;
    }
  }
  return { data, width, height };
}

/** 반듯한 조각을 높이 48로 맞춰 모델에 넣을 배열로 만듭니다. 남는 오른쪽은 비워 둡니다. */
export function lineInput(piece, boxWidth) {
  const width = Math.min(boxWidth, Math.ceil((LINE * piece.width) / piece.height));
  const plane = LINE * boxWidth;
  const out = new Float32Array(plane * 3);
  for (let y = 0; y < LINE; y += 1) {
    for (let x = 0; x < width; x += 1) {
      sample(piece, ((x + 0.5) * piece.width) / width - 0.5, ((y + 0.5) * piece.height) / LINE - 0.5, out, y * boxWidth + x, plane);
    }
  }
  return out;
}

/** 글자 모델의 답을 글로 바꿉니다. 같은 글자가 이어지면 하나로, 빈칸 표시는 버립니다. */
export function decode(scores, steps, classes, letters) {
  let text = '';
  let sum = 0;
  let count = 0;
  let before = -1;
  for (let t = 0; t < steps; t += 1) {
    let best = 0;
    let score = -Infinity;
    for (let k = 0; k < classes; k += 1) {
      const value = scores[t * classes + k];
      if (value > score) {
        score = value;
        best = k;
      }
    }
    if (best !== 0 && best !== before) {
      text += letters[best - 1] ?? ' ';
      sum += score;
      count += 1;
    }
    before = best;
  }
  return { text, score: count ? sum / count : 0 };
}

/** ort와 세 모델을 받아 사진 한 장을 읽는 함수를 돌려줍니다. */
export function makeReader({ Tensor, detector, turner, reader, letters }) {
  const run = async (session, data, dims) => {
    const output = await session.run({ [session.inputNames[0]]: new Tensor('float32', data, dims) });
    return output[session.outputNames[0]];
  };
  return async (photo, { onLine = () => {}, ...limits } = {}) => {
    const size = detectionSize(photo.width, photo.height, limits);
    const map = await run(detector, detectionInput(photo, size), [1, 3, size.height, size.width]);
    const quads = findLines(map.data, size, photo);
    const lines = [];
    for (const [index, quad] of quads.entries()) {
      onLine(index + 1, quads.length);
      const flat = lineShape(quad);
      const piece = straighten(photo, flat);
      const turned = await run(turner, lineInput(piece, 192), [1, 3, LINE, 192]);
      const upright = turned.data[1] > 0.9 ? straighten(photo, lineShape(quad, true)) : piece;
      const width = Math.max(320, Math.ceil((LINE * upright.width) / upright.height));
      const read = await run(reader, lineInput(upright, width), [1, 3, LINE, width]);
      const { text, score } = decode(read.data, read.dims[1], read.dims[2], letters);
      if (text.trim() && score >= 0.5) lines.push({ text: text.trim(), score, piece: upright });
    }
    return lines;
  };
}

/** 읽은 줄에서 라벨 번호처럼 생긴 것만 고릅니다. fits는 고른 모델의 번호 모양과 맞는지 보는 함수이고, 맞는 것을 앞에 둡니다. */
export function numbersIn(lines, fits = () => false) {
  const found = [];
  lines.forEach(({ text }, line) => {
    const parts = text.toUpperCase().replace(/[‐-―]/g, '-').match(/[0-9A-Z]+(?:-[0-9A-Z]+)*/g) ?? [];
    // 번호 가운데가 떨어져 읽히면 붙인 것도 봅니다. 하나씩은 모양이 안 맞고 붙이면 맞을 때만 씁니다.
    const joined = parts.slice(1).flatMap((part, i) => (fits(parts[i]) || fits(part) ? [] : [parts[i] + part])).filter(fits);
    for (const value of [...joined, ...parts]) {
      if (!/\d/.test(value) || value.replace(/-/g, '').length < 4) continue;
      if (found.some((f) => f.line === line && f.fits && f.value.includes(value))) continue;
      if (!found.some((f) => f.value === value)) found.push({ value, line, fits: fits(value) });
    }
  });
  return found.sort((a, b) => b.fits - a.fits || b.value.length - a.value.length);
}
