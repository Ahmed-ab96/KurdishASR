// Shared SubRip subtitle helpers for phrase-grouped and word-by-word exports.
const SRT_MAX_CUE_SECONDS = 4;
const SRT_MAX_CUE_CHARS = 84;
const SENTENCE_END = /[.!?…؟۔։।]["'»”’)\]]*$/u;

export function formatSrtTime(seconds) {
  const total = Math.max(0, Math.round(seconds * 1000));
  const ms = total % 1000;
  const s = Math.floor(total / 1000) % 60;
  const m = Math.floor(total / 60000) % 60;
  const h = Math.floor(total / 3600000);
  const pad = (value, width = 2) => String(value).padStart(width, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
}

export function buildGroupedCues(words) {
  const known = (words || []).filter(
    (word) =>
      word &&
      typeof word.text === "string" &&
      word.text &&
      word.text !== "\n" &&
      word.text !== "\n\n",
  );
  if (!known.length) return [];
  const cues = [];
  let cue = null;
  let nextAuto = 0;
  for (const word of known) {
    const start =
      typeof word.start === "number" && Number.isFinite(word.start)
        ? Math.max(0, word.start)
        : nextAuto;
    const minDuration = Math.max(0.18, word.text.length * 0.055);
    const end =
      typeof word.end === "number" && Number.isFinite(word.end) && word.end > start
        ? word.end
        : start + minDuration;
    nextAuto = end;
    if (cue) {
      const previousWord = cue.words[cue.words.length - 1];
      const tooLong = joinWordText([...cue.words, word]).length > SRT_MAX_CUE_CHARS;
      const tooLate = start - cue.start > SRT_MAX_CUE_SECONDS;
      const sentenceEnd = SENTENCE_END.test(String(previousWord.text || "").trim());
      if (tooLong || tooLate || sentenceEnd) {
        cues.push(cue);
        cue = null;
      }
    }
    if (!cue) cue = { start, end, words: [word] };
    else {
      cue.words.push(word);
      cue.end = Math.max(cue.end, end);
    }
  }
  if (cue) cues.push(cue);
  let previousEnd = 0;
  const result = [];
  for (const item of cues) {
    const start = item.start < previousEnd ? previousEnd : item.start;
    const end = item.end > start ? item.end : start + 0.4;
    previousEnd = end;
    result.push({ start, end, text: joinWordText(item.words) });
  }
  return result;
}

function joinWordText(words) {
  let out = "";
  let hasWord = false;
  for (const word of words || []) {
    if (!word || typeof word.text !== "string") continue;
    if (hasWord && !word.join) out += " ";
    out += word.text;
    hasWord = true;
  }
  return out;
}

export function buildWordCues(words) {
  const cues = [];
  let nextAuto = 0;
  for (const word of words || []) {
    if (!word || typeof word.text !== "string") continue;
    const text = word.text;
    if (!text) continue;
    const start =
      typeof word.start === "number" && Number.isFinite(word.start)
        ? Math.max(0, word.start)
        : nextAuto;
    const minDuration = Math.max(0.18, text.length * 0.055);
    let end =
      typeof word.end === "number" && Number.isFinite(word.end) && word.end > start
        ? word.end
        : start + minDuration;
    if (!(end > start)) end = start + 0.05;
    nextAuto = Math.max(nextAuto, end);
    if (word.join && cues.length) {
      const previous = cues[cues.length - 1];
      previous.text += text;
      if (end > previous.end) previous.end = end;
      continue;
    }
    cues.push({ start, end, text });
  }
  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i];
    if (i > 0 && cue.start < cues[i - 1].end) cue.start = cues[i - 1].end;
    if (!(cue.end > cue.start)) cue.end = cue.start + 0.05;
    const next = cues[i + 1];
    if (next && next.start > cue.start && cue.end > next.start) cue.end = next.start;
    if (!(cue.end > cue.start)) cue.end = cue.start + 0.05;
  }
  return cues;
}

export function buildSrtText(cues) {
  return cues
    .map((cue, index) => `${index + 1}\n${formatSrtTime(cue.start)} --> ${formatSrtTime(cue.end)}\n${cue.text}\n`)
    .join("\n");
}

export function hasGroupedCues(cues) {
  return (
    Array.isArray(cues) &&
    cues.some((cue) => Array.isArray(cue) && /\s/.test(String(cue[2] || "").trim()))
  );
}

// Older history timings stored whole phrases; spread each phrase's time across its words.
export function splitGroupedCues(cues) {
  const words = [];
  for (const cue of cues || []) {
    if (!Array.isArray(cue)) continue;
    const start = Number(cue[0]) || 0;
    const end = Number(cue[1]) || start;
    const parts = String(cue[2] || "").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) continue;
    if (parts.length === 1) {
      words.push([start, end > start ? end : start + 0.18, parts[0]]);
      continue;
    }
    const total = parts.reduce((sum, part) => sum + part.length, 0) || 1;
    const span = Math.max(0, end - start);
    let cursor = start;
    parts.forEach((part, index) => {
      const share = span * (part.length / total);
      const partStart = cursor;
      const partEnd = index === parts.length - 1 ? end : Math.min(end, cursor + share);
      words.push([partStart, Math.max(partEnd, partStart + 0.05), part]);
      cursor = partEnd;
    });
  }
  return words;
}
