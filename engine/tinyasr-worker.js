// Web Worker for tinyasr (WASM, single-threaded).
// Adapted from tinyasr's web demo: https://github.com/dkaraush/tinyasr (Apache License 2.0).
// All recognition runs on this device; this worker only moves audio bytes and JSON in and out.

let x = null;
let MEM = null;
let vad = null;
let para = null;
let model = 0;
let modelLoaded = false;
let session = 0;
let activeFile = null;

const BEAM = 1; // greedy full-context pass: fastest in WebAssembly, modest accuracy difference

function mem() {
  return new Uint8Array(MEM.buffer);
}

function str(p) {
  if (!p) return null;
  const m = mem();
  let e = p;
  while (m[e]) e++;
  return new TextDecoder().decode(m.slice(p, e));
}

function put(bytes) {
  const p = x.tinyasr_alloc(bytes.length);
  if (!p && bytes.length) throw new Error("out of memory");
  mem().set(bytes, p);
  return [p, bytes.length];
}

function cstr(s) {
  return put(new TextEncoder().encode(s + "\0"));
}

function free(pair) {
  if (pair && pair[0]) x.tinyasr_dealloc(pair[0], pair[1]);
}

function withPcm(audio, fn) {
  const bytes = audio.length * 4;
  const p = x.tinyasr_alloc(bytes);
  if (!p && audio.length) throw new Error("out of memory");
  new Float32Array(MEM.buffer, p, audio.length).set(audio);
  try {
    return fn(p);
  } finally {
    x.tinyasr_dealloc(p, bytes);
  }
}

function parseEvents(pointer) {
  const s = str(pointer);
  if (!s) return [];
  return JSON.parse(s);
}

function instantiate(wasm) {
  const ex = new WebAssembly.Instance(new WebAssembly.Module(wasm), {
    env: { now: () => performance.now() / 1000 },
  }).exports;
  MEM = ex.memory;
  return ex;
}

function loadModel(buffer) {
  if (modelLoaded) {
    postMessage({ type: "model-ready" });
    return;
  }
  if (!x) throw new Error("engine is not ready");
  if (!vad) throw new Error("VAD model is missing");
  const file = put(new Uint8Array(buffer));
  const v = put(vad);
  const err = x.tinyasr_alloc(256);
  if (!err) throw new Error("out of memory");
  let loaded = 0;
  try {
    loaded = x.tinyasr_load(file[0], file[1], v[0], v[1], err, 256);
    const reason = str(err);
    if (!loaded) throw new Error(reason || "could not load the speech model");
  } finally {
    free(file);
    free(v);
    x.tinyasr_dealloc(err, 256);
  }
  if (para) {
    const pb = put(para);
    const pe = x.tinyasr_alloc(256);
    if (pe) {
      try {
        x.tinyasr_set_para(loaded, pb[0], pb[1], pe, 256);
      } finally {
        x.tinyasr_dealloc(pe, 256);
      }
    }
    free(pb);
  }
  model = loaded;
  modelLoaded = true;
  vad = null;
  para = null;
  postMessage({ type: "model-ready" });
}

function createSession(lang) {
  const l = cstr(lang || "");
  const err = x.tinyasr_alloc(512);
  if (!err) {
    free(l);
    throw new Error("out of memory");
  }
  mem()[err] = 0;
  let s = 0;
  let reason = "";
  try {
    s = x.tinyasr_session_new(model, l[0], x.tinyasr_clock(), BEAM, 0, err, 512);
    reason = str(err);
  } finally {
    free(l);
    x.tinyasr_dealloc(err, 512);
  }
  if (!s) throw new Error(reason || "could not start recognition");
  return s;
}

function discardSession() {
  if (session) {
    x.tinyasr_session_free(session);
    session = 0;
  }
}

function finishSession(announce) {
  if (!session) return;
  const events = parseEvents(x.tinyasr_session_finish(session));
  if (announce) postMessage({ type: "events", ev: events });
  x.tinyasr_session_free(session);
  session = 0;
}

function tick() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

async function transcribeFile(data) {
  const id = data.id;
  const job = { id, cancelled: false };
  activeFile = job;
  discardSession();
  const startedAt = performance.now();
  let file = null;
  try {
    const lang = cstr(data.lang || "");
    const err = x.tinyasr_alloc(512);
    if (!err) {
      free(lang);
      throw new Error("out of memory");
    }
    mem()[err] = 0;
    try {
      file = x.tinyasr_file_new(model, lang[0], BEAM, err, 512);
      const reason = str(err);
      if (!file) throw new Error(reason || "could not start file transcription");
    } finally {
      free(lang);
      x.tinyasr_dealloc(err, 512);
    }

    const totalSec = data.pcm.length / 16000;
    const drain = async () => {
      for (;;) {
        if (job.cancelled) return;
        const r = x.tinyasr_file_next(file);
        if (!r) return;
        postMessage({
          type: "events",
          id,
          ev: [{ type: "commit", words: JSON.parse(str(r)) }],
        });
        const done = totalSec > 0
          ? Math.max(0, Math.min(1, x.tinyasr_file_position(file) / totalSec))
          : 1;
        postMessage({ type: "progress", id, done });
        await tick();
      }
    };

    for (let off = 0; off < data.pcm.length; off += 80000) {
      if (job.cancelled) break;
      const chunk = data.pcm.subarray(off, Math.min(off + 80000, data.pcm.length));
      withPcm(chunk, (p) => x.tinyasr_file_push(file, p, chunk.length));
      await drain();
      await tick();
    }

    if (!job.cancelled) {
      x.tinyasr_file_finish(file);
      await drain();
    }

    if (job.cancelled) {
      x.tinyasr_file_free(file);
      file = null;
      if (activeFile === job) activeFile = null;
      postMessage({ type: "filecancelled", id });
      return;
    }

    const langOut = str(x.tinyasr_file_lang(file));
    x.tinyasr_file_free(file);
    file = null;
    if (activeFile === job) activeFile = null;
    postMessage({
      type: "filedone",
      id,
      rtf: totalSec > 0 ? (performance.now() - startedAt) / 1000 / totalSec : 0,
      lang: langOut,
    });
  } catch (err) {
    if (file) {
      try {
        x.tinyasr_file_free(file);
      } catch {
        // ignore
      }
    }
    if (activeFile === job) activeFile = null;
    if (job.cancelled) postMessage({ type: "filecancelled", id });
    else postMessage({ type: "error", id, code: "file", text: String((err && err.stack) || err) });
  }
}

self.onmessage = async (event) => {
  const m = event.data;
  try {
    if (m.type === "init") {
      x = instantiate(m.wasm);
      vad = new Uint8Array(m.vad);
      para = m.para ? new Uint8Array(m.para) : null;
      postMessage({ type: "ready" });
    } else if (m.type === "model") {
      loadModel(m.buffer);
    } else if (m.type === "start") {
      finishSession(false);
      session = createSession(m.lang);
    } else if (m.type === "audio") {
      if (!session) return;
      const events = parseEvents(
        withPcm(m.pcm, (p) => x.tinyasr_session_push(session, p, m.pcm.length)),
      );
      if (events.length) postMessage({ type: "events", ev: events });
    } else if (m.type === "stop") {
      finishSession(true);
      postMessage({ type: "stopped" });
    } else if (m.type === "file") {
      if (activeFile) activeFile.cancelled = true;
      await transcribeFile(m);
    } else if (m.type === "cancel") {
      if (activeFile && activeFile.id === m.id) activeFile.cancelled = true;
    }
  } catch (err) {
    postMessage({
      type: "error",
      id: m && m.id,
      code: m && m.type === "model" ? "model" : "engine",
      text: String((err && err.stack) || err),
    });
  }
};
