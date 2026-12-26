// 화면이 멈추지 않게 글자 읽기를 따로 돌립니다. 받는 것은 우리 서버의 프로그램 파일뿐이고, 보내는 것은 없습니다.
import * as ort from '/label/ort.wasm.min.mjs';
import { makeReader } from '/label-reader.js';

const FILES = ['ort-wasm-simd-threaded.wasm.gz', 'ch_PP-OCRv4_det_infer.onnx', 'ch_ppocr_mobile_v2.0_cls_infer.onnx', 'ch_PP-OCRv4_rec_infer.onnx', 'ppocr_keys_v1.txt'];

const THREADS = self.crossOriginIsolated && location.search !== '?one' ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;

async function download() {
  let done = 0;
  return Promise.all(FILES.map(async (name) => {
    const res = await fetch(`/label/${name}`);
    if (!res.ok) throw new Error(`${name} ${res.status}`);
    const parts = [];
    for (const stream = res.body.getReader(); ;) {
      const { value, done: end } = await stream.read();
      if (end) break;
      parts.push(value);
      done += value.length;
      postMessage({ step: 'download', done });
    }
    const whole = new Blob(parts);
    // 15MB인 실행 파일은 4MB로 눌러 두고 여기서 푼다
    const plain = name.endsWith('.gz') ? new Response(whole.stream().pipeThrough(new DecompressionStream('gzip'))) : whole;
    return new Uint8Array(await plain.arrayBuffer());
  }));
}

async function prepare() {
  const [wasm, find, turn, read, keys] = await download();
  postMessage({ step: 'prepare' });
  ort.env.wasm.wasmPaths = '/label/';
  ort.env.wasm.wasmBinary = wasm;
  ort.env.wasm.numThreads = THREADS;
  const open = (bytes) => ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] });
  const letters = new TextDecoder().decode(keys).split('\n').map((s) => s.replace('\r', ''));
  if (letters.at(-1) === '') letters.pop();
  // 한 번에 하나씩 열어야 휴대폰에서 메모리를 덜 씁니다.
  const detector = await open(find);
  const turner = await open(turn);
  const reader = await open(read);
  return makeReader({ Tensor: ort.Tensor, detector, turner, reader, letters });
}

let ready;
onmessage = async ({ data }) => {
  try {
    ready ??= prepare();
    const read = await ready;
    postMessage({ step: 'read', line: 0, lines: 0 });
    const lines = await read(data.photo, { onLine: (line, lines) => postMessage({ step: 'read', line, lines }) });
    postMessage({ step: 'done', lines });
  } catch (err) {
    ready = undefined;
    postMessage({ step: 'failed', threads: THREADS, why: String(err?.message ?? err) });
  }
};
