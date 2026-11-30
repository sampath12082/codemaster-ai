// Auto-indent for the code editor textarea.
// Enter keeps the current line's indentation, adds one level after an opening bracket,
// and puts a closing bracket on its own line. Tab inserts four spaces; Shift+Tab removes up to four.
(function () {
  "use strict";

  var INDENT = "    ";
  var OPEN = "{([";
  var CLOSE = "})]";

  // True only for a single real character in the set (""" is not a bracket).
  function inSet(set, ch) {
    return ch.length === 1 && set.indexOf(ch) >= 0;
  }

  function lineStart(value, pos) {
    return pos > 0 ? value.lastIndexOf("\n", pos - 1) + 1 : 0;
  }

  function leadingWhitespace(value, pos) {
    var start = lineStart(value, pos);
    var match = /^[ \t]*/.exec(value.slice(start));
    return match ? match[0] : "";
  }

  // Returns { value, start, end } for pressing Enter with the caret (or selection) at start..end.
  function newline(value, start, end) {
    var indent = leadingWhitespace(value, start);
    var before = value.slice(0, start);
    var after = value.slice(end);
    var prev = before.slice(-1);
    var next = after.slice(0, 1);
    var inner = inSet(OPEN, prev) ? indent + INDENT : indent;

    if (inSet(OPEN, prev) && inSet(CLOSE, next)) {
      var block = "\n" + inner + "\n" + indent;
      var caret = before.length + 1 + inner.length;
      return { value: before + block + after, start: caret, end: caret };
    }
    var text = "\n" + inner;
    var pos = before.length + text.length;
    return { value: before + text + after, start: pos, end: pos };
  }

  // Indents (or outdents when shift is true) every line touched by start..end.
  function indentLines(value, start, end, shift) {
    var from = lineStart(value, start);
    var to = value.indexOf("\n", end);
    if (to < 0) to = value.length;

    var lines = value.slice(from, to).split("\n");
    var firstDelta = 0;
    var totalDelta = 0;
    var out = lines.map(function (line, i) {
      if (shift) {
        var match = /^ {1,4}/.exec(line);
        var removed = match ? match[0].length : 0;
        if (i === 0) firstDelta = -removed;
        totalDelta -= removed;
        return line.slice(removed);
      }
      if (i === 0) firstDelta = INDENT.length;
      totalDelta += INDENT.length;
      return INDENT + line;
    });

    var newStart = Math.max(from, start + firstDelta);
    var newEnd = Math.max(newStart, end + totalDelta);
    return {
      value: value.slice(0, from) + out.join("\n") + value.slice(to),
      start: newStart,
      end: newEnd,
    };
  }

  // Inserts one indent step at the caret (no selection, no shift).
  function insertIndent(value, start, end) {
    var pos = start + INDENT.length;
    return { value: value.slice(0, start) + INDENT + value.slice(end), start: pos, end: pos };
  }

  function apply(textarea, result) {
    textarea.value = result.value;
    textarea.setSelectionRange(result.start, result.end);
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
  }

  // Attaches the key handling to a textarea.
  function attach(textarea) {
    textarea.addEventListener("keydown", function (e) {
      var s = textarea.selectionStart;
      var en = textarea.selectionEnd;
      if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        apply(textarea, newline(textarea.value, s, en));
      } else if (e.key === "Tab" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        if (s === en && !e.shiftKey) {
          apply(textarea, insertIndent(textarea.value, s, en));
        } else {
          apply(textarea, indentLines(textarea.value, s, en, e.shiftKey));
        }
      }
    });
  }

  var api = {
    INDENT: INDENT,
    newline: newline,
    indentLines: indentLines,
    insertIndent: insertIndent,
    attach: attach,
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.EditorIndent = api;
})();
