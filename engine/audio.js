const WORKLET_SOURCE = `
class KsttResampler extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / 16000;
    this.t = 0;
    this.prev = 0;
    this.prevOut = 0;
    this.out = [];
  }
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (!channel) return true;
    const n = channel.length;
    const r = this.ratio;
    const x = new Float32Array(n);
    for (let j = 0; j < n; j++) {
      const a = j > 0 ? channel[j - 1] : this.prev;
      const b = channel[j];
      const d = j + 1 < n ? channel[j + 1] : channel[j];
      x[j] = r >= 2 ? (a + b + d) / 3 : b;
    }
    let t = this.t;
    while (t < n - 1) {
      const k = Math.floor(t);
      const f = t - k;
      const a = k < 0 ? this.prevOut : x[k];
      this.out.push(a + (x[k + 1] - a) * f);
      t += r;
    }
    this.t = t - n;
    this.prev = channel[n - 1];
    this.prevOut = x[n - 1];
    while (this.out.length >= 640) {
      const pcm = Float32Array.from(this.out.slice(0, 640));
      this.out = this.out.slice(640);
      let sum = 0;
      for (let i = 0; i < pcm.length; i++) sum += pcm[i] * pcm[i];
      const rms = Math.sqrt(sum / pcm.length);
      const db = 20 * Math.log10(rms + 1e-6);
      const level = Math.max(0, Math.min(1, (db + 60) / 60));
      this.port.postMessage({ pcm, level }, [pcm.buffer]);
    }
    return true;
  }
}
registerProcessor("kstt-resampler", KsttResampler);
`;

let workletUrl = null;

function getWorkletUrl() {
  if (!workletUrl) {
    workletUrl = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: "text/javascript" }));
  }
  return workletUrl;
}

export function microphoneAvailability() {
  if (!window.isSecureContext) return "insecure";
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return "unsupported";
  if (!window.AudioContext && !window.webkitAudioContext) return "unsupported";
  if (!window.AudioWorkletNode) return "unsupported";
  return "ok";
}

// Captures at the device's own rate and resamples to 16 kHz mono in an AudioWorklet.
// raw: bypass the browser's echo cancellation, noise suppression and gain control.
export async function captureMicrophone({ raw = true, onChunk, onLevel }) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const constraints = {
    audio: raw
      ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
      : true,
  };
  const stream = await navigator.mediaDevices.getUserMedia(constraints);
  const ctx = new AudioCtx();
  try {
    await ctx.audioWorklet.addModule(getWorkletUrl());
    const source = ctx.createMediaStreamSource(stream);
    const node = new AudioWorkletNode(ctx, "kstt-resampler", {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      channelCount: 1,
      channelCountMode: "explicit",
    });
    node.port.onmessage = (event) => {
      const { pcm, level } = event.data;
      if (onLevel) onLevel(level);
      if (onChunk) onChunk(pcm);
    };
    const mute = ctx.createGain();
    mute.gain.value = 0;
    source.connect(node);
    node.connect(mute);
    mute.connect(ctx.destination);
    if (ctx.state === "suspended") await ctx.resume();
    return {
      stream,
      ctx,
      close() {
        try {
          node.port.onmessage = null;
          stream.getTracks().forEach((track) => track.stop());
        } catch {
          // already closed
        }
        try {
          ctx.close();
        } catch {
          // already closed
        }
      },
    };
  } catch (err) {
    try {
      stream.getTracks().forEach((track) => track.stop());
    } catch {
      // ignore
    }
    try {
      await ctx.close();
    } catch {
      // ignore
    }
    throw err;
  }
}

export function closeMicrophone(handle) {
  if (handle && typeof handle.close === "function") handle.close();
}

export function microphoneErrorCode(err) {
  if (!err) return "micUnsupported";
  if (err.code === "UNSUPPORTED") return "micUnsupported";
  switch (err.name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
    case "SecurityError":
      return "micDenied";
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "micNotFound";
    case "NotReadableError":
    case "TrackStartError":
    case "AbortError":
      return "micBusy";
    default:
      return "micUnsupported";
  }
}

// Decodes any browser-supported audio/video file and resamples it to 16 kHz mono.
export async function decodeAudioFile(file) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!AudioCtx || !OfflineCtx) {
    const err = new Error("Web Audio is not available");
    err.code = "DECODE";
    throw err;
  }
  let tmp = null;
  let decoded = null;
  try {
    tmp = new AudioCtx();
    const bytes = await file.arrayBuffer();
    decoded = await tmp.decodeAudioData(bytes);
  } catch (err) {
    const wrapped = new Error(err && err.message ? err.message : "Could not decode the file");
    wrapped.code = "DECODE";
    throw wrapped;
  } finally {
    if (tmp) {
      try {
        await tmp.close();
      } catch {
        // ignore
      }
    }
  }
  if (!decoded || !Number.isFinite(decoded.duration) || decoded.duration <= 0) {
    const err = new Error("The file has no playable audio");
    err.code = "DECODE";
    throw err;
  }
  const length = Math.max(1, Math.ceil(decoded.duration * 16000));
  const target = new OfflineCtx(1, length, 16000);
  const source = target.createBufferSource();
  source.buffer = decoded;
  source.connect(target.destination);
  source.start(0);
  const rendered = await target.startRendering();
  return rendered.getChannelData(0).slice();
}
