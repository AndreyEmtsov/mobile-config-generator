// JSON editor layer: CodeMirror init, dirty-state, error highlight, json-nav

function setOutputDirty(isDirty) {
  outputDirty = isDirty;
  const formatBtn = el("formatJsonBtn");
  const regenBtn = el("regenerateJsonBtn");
  if (formatBtn) formatBtn.hidden = !isDirty;
  if (regenBtn) regenBtn.hidden = !isDirty;
  const statusEl = el("editorStatus");
  if (statusEl) {
    statusEl.textContent = "";
    statusEl.classList.toggle("isError", false);
  }
  const nav = el("jsonNav");
  if (nav) nav.classList.toggle("jsonNav--manual", isDirty);
  // Dim left panel when user edits JSON manually
  const panelLeft = document.querySelector(".panelLeft");
  if (panelLeft) {
    panelLeft.classList.toggle("dimmed", isDirty);
  }
}

function setEditorStatus(text, { error = false } = {}) {
  const node = el("editorStatus");
  if (!node) return;
  node.textContent = String(text || "");
  node.classList.toggle("isError", !!error);
}

// Highlight the line containing a JSON parse error.
// Uses both CodeMirror API and direct DOM manipulation because
// addLineClass() alone doesn't reliably style lines in all CM scenarios.
function highlightJsonError(error, text) {
  if (!cmEditor) return;

  // Remove previous error marker
  if (errorMarker !== null) {
    cmEditor.removeLineClass(errorMarker, "background", "jsonErrorLine");
    const scroller = cmEditor.getScrollerElement();
    if (scroller) {
      const lineWrappers = scroller.querySelectorAll(".CodeMirror-line-wrapper");
      if (lineWrappers[errorMarker]) {
        lineWrappers[errorMarker].classList.remove("jsonErrorLine");
        const lineEl = lineWrappers[errorMarker].querySelector(".CodeMirror-line");
        if (lineEl) {
          lineEl.style.backgroundColor = "";
        }
      }
      const preLines = scroller.querySelectorAll("pre.CodeMirror-line");
      if (preLines[errorMarker]) {
        preLines[errorMarker].classList.remove("jsonErrorLine");
        preLines[errorMarker].style.backgroundColor = "";
      }
    }
    const gutter = cmEditor.getGutterElement();
    if (gutter) {
      const allLineNums = gutter.querySelectorAll(".CodeMirror-linenumber");
      if (allLineNums[errorMarker]) {
        allLineNums[errorMarker].style.color = "";
      }
    }
    errorMarker = null;
  }

  if (!error || !text) return;

  // Extract error position from message (e.g., "at position 123")
  const posMatch = error.message?.match(/position\s+(\d+)/i);
  let targetLine = -1;

  if (posMatch) {
    const pos = parseInt(posMatch[1], 10);
    if (pos >= 0 && pos < text.length) {
      targetLine = text.substring(0, pos).split("\n").length - 1;
    }
  } else {
    // Fallback: highlight last line
    targetLine = Math.max(0, text.split("\n").length - 1);
  }

  if (targetLine >= 0 && targetLine < cmEditor.lineCount()) {
    errorMarker = targetLine;
    cmEditor.addLineClass(targetLine, "background", "jsonErrorLine");

    // Direct DOM styling for reliability (CM API can be inconsistent)
    requestAnimationFrame(() => {
      const scroller = cmEditor.getScrollerElement();
      if (scroller) {
        const lineWrappers = scroller.querySelectorAll(".CodeMirror-line-wrapper");
        if (lineWrappers[targetLine]) {
          lineWrappers[targetLine].classList.add("jsonErrorLine");
          const lineEl = lineWrappers[targetLine].querySelector(".CodeMirror-line");
          if (lineEl) {
            lineEl.style.backgroundColor = "rgba(255,154,162,0.12)";
          }
        }
        const preLines = scroller.querySelectorAll("pre.CodeMirror-line");
        if (preLines[targetLine]) {
          preLines[targetLine].classList.add("jsonErrorLine");
          preLines[targetLine].style.backgroundColor = "rgba(255,154,162,0.12)";
        }
      }
      const gutter = cmEditor.getGutterElement();
      if (gutter) {
        const allLineNums = gutter.querySelectorAll(".CodeMirror-linenumber");
        if (allLineNums[targetLine]) {
          allLineNums[targetLine].style.color = "#ff9aa2";
        }
      }
    });
    // IMPORTANT: do not auto-scroll to the error line.
    // Highlight only — the editor should not "jump" while user types.
  }
}

function getOutputText() {
  if (cmEditor) return cmEditor.getValue();
  return el("output")?.textContent || "";
}

function setOutputText(text, { preserveView = true } = {}) {
  if (cmEditor) {
    const next = String(text ?? "");
    const wrap = el("output");
    // Hide fold chevrons briefly to avoid flicker on programmatic setValue()
    if (wrap) wrap.classList.add("isUpdating");
    if (preserveView) {
      const scroller = cmEditor.getScrollerElement ? cmEditor.getScrollerElement() : null;
      const top = scroller ? scroller.scrollTop : 0;
      const left = scroller ? scroller.scrollLeft : 0;
      // IMPORTANT:
      // We preserve scroll position only.
      // Restoring cursor/selection here causes visible "focus jumps" when left panel updates JSON.
      cmEditor.operation(() => {
        cmEditor.setValue(next);
      });
      requestAnimationFrame(() => {
        if (scroller) {
          scroller.scrollTop = top;
          scroller.scrollLeft = left;
        } else if (cmEditor.scrollTo) {
          cmEditor.scrollTo(left, top);
        }
        requestAnimationFrame(() => {
          if (wrap) wrap.classList.remove("isUpdating");
        });
      });
    } else {
      cmEditor.setValue(next);
      requestAnimationFrame(() => {
        if (wrap) wrap.classList.remove("isUpdating");
      });
    }
    return;
  }
  const node = el("output");
  if (node) node.textContent = String(text ?? "");
}

// Clear undo history so first Cmd+Z doesn't revert to empty editor
function primeEditorHistoryToCurrent() {
  if (editorHistoryPrimed) return;
  if (!cmEditor) return;
  try {
    const doc = cmEditor.getDoc ? cmEditor.getDoc() : null;
    if (doc && doc.clearHistory) doc.clearHistory();
    else if (cmEditor.clearHistory) cmEditor.clearHistory();
    editorHistoryPrimed = true;
  } catch {
    // If CM internals differ, do nothing
  }
}

function showEditorError(text) {
  const node = el("errors");
  if (!node) return;
  const msg = text ? String(text) : "";
  node.textContent = msg;
  const wasActive = node.classList.contains("isActive");
  const nextActive = !!msg;
  node.classList.toggle("isActive", nextActive);

  // Preserve scroll position when errors panel expands/collapses
  if (cmEditor && wasActive !== nextActive) {
    const scroller = cmEditor.getScrollerElement ? cmEditor.getScrollerElement() : null;
    const top = scroller ? scroller.scrollTop : 0;
    const left = scroller ? scroller.scrollLeft : 0;
    requestAnimationFrame(() => {
      if (cmEditor.refresh) cmEditor.refresh();
      requestAnimationFrame(() => {
        if (scroller) {
          scroller.scrollTop = top;
          scroller.scrollLeft = left;
        } else if (cmEditor.scrollTo) {
          cmEditor.scrollTo(left, top);
        }
      });
    });
  }
}

function updateJsonNav() {
  const host = el("jsonNav");
  if (!host || !cmEditor) return;
  const tagHost = host.querySelector(".jsonNavTags");
  if (!tagHost) return;
  const text = getOutputText() || "";

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    tagHost.innerHTML = "";
    return;
  }

  const findLineByRegex = (re) => {
    if (!cmEditor.getSearchCursor) return -1;
    const cur = cmEditor.getSearchCursor(re, { line: 0, ch: 0 });
    if (cur.findNext()) return cur.from().line;
    return -1;
  };
  const findLineByString = (s) => {
    if (!cmEditor.getSearchCursor) return -1;
    const cur = cmEditor.getSearchCursor(s, { line: 0, ch: 0 });
    if (cur.findNext()) return cur.from().line;
    return -1;
  };

  const items = [];
  const settingsLine = findLineByRegex(/"settings"\s*:/);
  if (settingsLine >= 0) items.push({ label: "settings", line: settingsLine });

  const ids = Array.isArray(parsed?.inapps) ? parsed.inapps.map((x) => String(x?.id ?? "")).filter(Boolean) : [];
  ids.forEach((id) => {
    const needle = `"id": "${id}"`;
    const line = findLineByString(needle);
    if (line >= 0) items.push({ label: `ID ${id}`, line });
  });

  tagHost.innerHTML = "";
  if (!items.length) return;
  items.forEach((it) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "ghost";
    b.textContent = it.label;
    b.addEventListener("click", (e) => {
      e.preventDefault();
      const line = Math.max(0, it.line);
      cmEditor.focus();
      cmEditor.operation(() => {
        cmEditor.setCursor({ line, ch: 0 });
      });

      requestAnimationFrame(() => {
        if (cmEditor.refresh) cmEditor.refresh();
        const lineH = (cmEditor.defaultTextHeight && cmEditor.defaultTextHeight()) || 16;
        const contextLines = 7;
        const marginPx = Math.max(0, contextLines * lineH);
        const coords = cmEditor.charCoords ? cmEditor.charCoords({ line, ch: 0 }, "local") : { top: line * 16 };
        const desiredTop = Math.max(0, coords.top - marginPx);
        if (cmEditor.scrollTo) cmEditor.scrollTo(null, desiredTop);
        if (cmEditor.scrollIntoView) cmEditor.scrollIntoView({ line, ch: 0 }, marginPx);
        requestAnimationFrame(() => {
          if (cmEditor.refresh) cmEditor.refresh();
          updateScrollShadows();
        });
      });
    });
    tagHost.appendChild(b);
  });
}

function scheduleJsonNavUpdate() {
  if (jsonNavTimer) window.clearTimeout(jsonNavTimer);
  jsonNavTimer = window.setTimeout(() => {
    jsonNavTimer = null;
    updateJsonNav();
  }, 140);
}

// Scroll edge shadows were removed from UI; kept as no-op for compatibility
function updateScrollShadows() {}
