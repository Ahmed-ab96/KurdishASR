import { state } from "./state.js";
import { t } from "./utils.js";
import { dom } from "./dom.js";
import { transcript } from "./transcript.js";

function findHighlightApiSupported() {
  return typeof CSS !== "undefined" && CSS.highlights && typeof Highlight === "function";
}

function transcriptFindBlocks() {
  const blocks = [];
  const children = dom.transcript.children;
  for (let i = 0; i < children.length; i++) {
    const el = children[i];
    if (el.tagName !== "P" || !el.classList.contains("transcript-paragraph")) continue;
    const nodes = [];
    let text = "";
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
      if (node.nodeValue) {
        nodes.push(node);
        text += node.nodeValue;
      }
      node = walker.nextNode();
    }
    if (text) blocks.push({ el, nodes, text });
  }
  return blocks;
}

function collectFindMatches(blocks) {
  const needle = state.findQuery.toLocaleLowerCase();
  const matches = [];
  if (!needle) return matches;
  blocks.forEach((block, blockIndex) => {
    const haystack = block.text.toLocaleLowerCase();
    let from = 0;
    while (from <= haystack.length - needle.length) {
      const index = haystack.indexOf(needle, from);
      if (index === -1) break;
      matches.push({ blockIndex, start: index, end: index + needle.length });
      from = index + needle.length;
    }
  });
  return matches;
}

function rangeForFindMatch(match, blocks) {
  const block = blocks[match.blockIndex];
  if (!block) return null;
  const range = document.createRange();
  let position = 0;
  let started = false;
  for (const node of block.nodes) {
    const length = node.nodeValue ? node.nodeValue.length : 0;
    const next = position + length;
    if (!started && match.start >= position && match.start < next) {
      range.setStart(node, match.start - position);
      started = true;
    }
    if (started && match.end <= next) {
      range.setEnd(node, Math.max(0, Math.min(length, match.end - position)));
      return range;
    }
    position = next;
  }
  return null;
}

function clearFindHighlights() {
  if (typeof CSS !== "undefined" && CSS.highlights) {
    CSS.highlights.delete("find-match");
    CSS.highlights.delete("find-active");
  }
  const marks = dom.transcript.querySelectorAll("mark.find-match");
  if (!marks.length) return;
  const parents = new Set();
  marks.forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
    parent.removeChild(mark);
    parents.add(parent);
  });
  parents.forEach((parent) => {
    if (parent.normalize) parent.normalize();
  });
}

function markFindMatchesFallback(blocks, matches, activeIndex) {
  for (let i = matches.length - 1; i >= 0; i--) {
    const match = matches[i];
    const block = blocks[match.blockIndex];
    if (!block) continue;
    const fragments = [];
    let position = 0;
    for (const node of block.nodes) {
      const length = node.nodeValue ? node.nodeValue.length : 0;
      const start = Math.max(match.start, position);
      const end = Math.min(match.end, position + length);
      if (start < end) fragments.push({ node, start: start - position, end: end - position });
      position += length;
    }
    for (let j = fragments.length - 1; j >= 0; j--) {
      const fragment = fragments[j];
      let node = fragment.node;
      if (!node || !node.nodeValue) continue;
      if (fragment.end < node.nodeValue.length) node.splitText(fragment.end);
      if (fragment.start > 0) node = node.splitText(fragment.start);
      if (!node.nodeValue) continue;
      const mark = document.createElement("mark");
      mark.className = i === activeIndex ? "find-match is-active" : "find-match";
      mark.dataset.findIndex = String(i);
      node.parentNode.insertBefore(mark, node);
      mark.appendChild(node);
    }
  }
}

function updateFindControls() {
  const hasQuery = state.findQuery.length > 0;
  let text = "";
  if (hasQuery) {
    text = state.findTotal
      ? t("findCount", { current: state.findActive + 1, total: state.findTotal })
      : t("findNoMatches");
  }
  if (dom.findCount) dom.findCount.textContent = text;
  const hasMatches = state.findTotal > 0;
  if (dom.findPrevBtn) dom.findPrevBtn.disabled = !hasMatches;
  if (dom.findNextBtn) dom.findNextBtn.disabled = !hasMatches;
}

function scrollTranscriptIntoView(element) {
  if (!element || typeof element.getBoundingClientRect !== "function") return;
  const container = dom.transcript;
  const rect = element.getBoundingClientRect();
  const box = container.getBoundingClientRect();
  if (rect.top < box.top + 8 || rect.bottom > box.bottom - 8) {
    container.scrollTop += rect.top - box.top - box.height / 2 + rect.height / 2;
  }
}

export function applyFindHighlights(scrollActive) {
  clearFindHighlights();
  if (!state.findOpen || !state.findQuery) {
    state.findTotal = 0;
    state.findActive = 0;
    updateFindControls();
    return;
  }
  const blocks = transcriptFindBlocks();
  const matches = collectFindMatches(blocks);
  state.findTotal = matches.length;
  if (!matches.length) {
    state.findActive = 0;
    updateFindControls();
    return;
  }
  if (state.findActive >= matches.length) state.findActive = 0;
  if (state.findActive < 0) state.findActive = matches.length - 1;

  if (findHighlightApiSupported()) {
    const all = new Highlight();
    const active = new Highlight();
    let activeRange = null;
    matches.forEach((match, index) => {
      const range = rangeForFindMatch(match, blocks);
      if (!range) return;
      if (index === state.findActive) {
        active.add(range);
        activeRange = range;
      } else {
        all.add(range);
      }
    });
    CSS.highlights.set("find-match", all);
    CSS.highlights.set("find-active", active);
    updateFindControls();
    if (scrollActive) {
      const block = blocks[matches[state.findActive].blockIndex];
      scrollTranscriptIntoView(activeRange || (block && block.el));
    }
    return;
  }

  markFindMatchesFallback(blocks, matches, state.findActive);
  updateFindControls();
  if (scrollActive) {
    const activeMark = dom.transcript.querySelector("mark.find-match.is-active");
    scrollTranscriptIntoView(activeMark);
  }
}

function openFind() {
  if (state.editing || !transcript.hasText()) return;
  state.findOpen = true;
  state.findActive = 0;
  if (dom.findBar) dom.findBar.hidden = false;
  if (dom.findBtn) dom.findBtn.setAttribute("aria-pressed", "true");
  applyFindHighlights(false);
  if (dom.findInput) {
    dom.findInput.value = state.findQuery;
    dom.findInput.focus();
  }
}

export function closeFind() {
  state.findOpen = false;
  state.findQuery = "";
  state.findActive = 0;
  state.findTotal = 0;
  if (dom.findBar) dom.findBar.hidden = true;
  if (dom.findInput) dom.findInput.value = "";
  if (dom.findBtn) dom.findBtn.setAttribute("aria-pressed", "false");
  clearFindHighlights();
  updateFindControls();
}

export function toggleFind() {
  if (state.findOpen) closeFind();
  else openFind();
}

export function setFindQuery(value) {
  state.findQuery = value;
  state.findActive = 0;
  applyFindHighlights(true);
}

export function stepFind(delta) {
  if (!state.findTotal) return;
  state.findActive = (state.findActive + delta + state.findTotal) % state.findTotal;
  applyFindHighlights(true);
}
