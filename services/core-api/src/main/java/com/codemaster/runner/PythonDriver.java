package com.codemaster.runner;

import java.util.List;

/**
 * Writes the Python drivers. A learner driver imports the learner's module and calls the entry function for
 * each test input. A visible driver also reports values and exceptions, and a hidden driver reports only a
 * hash or a "threw" marker. The expected driver evaluates expected values and runs without any learner code.
 * Test inputs and expected values are Python literal expressions from the content.
 */
final class PythonDriver {

    static final String SOLUTION_MODULE = "solution";
    static final String SOLUTION_FILE = SOLUTION_MODULE + ".py";
    static final String DRIVER_FILE = "driver.py";
    static final String CHECK_FILE = "check.py";

    private PythonDriver() {
    }

    /**
     * Compiles the learner's file without running it, and prints the syntax error as a protocol line. The
     * script holds no test data.
     */
    static final String CHECK_SOURCE = """
            import base64
            import sys

            try:
                with open("solution.py", "r", encoding="utf-8") as handle:
                    source = handle.read()
                compile(source, "solution.py", "exec")
            except SyntaxError as error:
                text = str(error.msg or error)
                print("CM-SYNTAX", error.lineno or 0, error.offset or 0,
                      base64.b64encode(text.encode("utf-8", "replace")).decode("ascii"))
                sys.exit(1)
            except Exception as error:
                text = "could not read solution.py as UTF-8" if isinstance(error, UnicodeDecodeError) else str(error)
                print("CM-SYNTAX", 0, 0, base64.b64encode(text.encode("utf-8", "replace")).decode("ascii"))
                sys.exit(1)
            """;

    /** The driver for a learner's container. Visible mode adds reporting of values and exceptions. */
    static String learnerSource(String entryFunction, List<TestCase> tests, boolean visible) {
        return driver(true, entryFunction, tests.stream()
                .map(test -> SOLUTION_MODULE + "." + entryFunction + "(" + test.input() + ")")
                .toList(), visible);
    }

    /** The driver for the container that holds no learner code. */
    static String expectedSource(ExecutionSpec spec) {
        return driver(false, null, spec.tests().stream().map(TestCase::expectedOutput).toList(), false);
    }

    private static String driver(boolean learner, String entryFunction, List<String> expressions, boolean visible) {
        StringBuilder checks = new StringBuilder();
        String indent = learner ? "    " : "";
        for (int i = 0; i < expressions.size(); i++) {
            String body = indent + "    _value = " + expressions.get(i) + "\n";
            if (visible) {
                body += indent + "    _show(" + i + ", _value)\n";
            }
            body += indent + "    _report(" + i + ", _value)\n";
            checks.append(indent).append("try:\n");
            if (learner) {
                checks.append(indent).append("    if _load_error is not None:\n")
                        .append(indent).append("        raise _load_error\n");
            }
            checks.append(body.stripTrailing()).append("\n")
                    .append(indent).append("except BaseException as _error:  # test ").append(i).append("\n");
            if (visible) {
                checks.append(indent).append("    _detail(").append(i).append(", _error)\n");
            }
            checks.append(indent).append("    _threw(").append(i).append(")\n");
        }
        String load = learner ? """
                _load_error = None
                try:
                    import solution
                except BaseException as _error:
                    _load_error = _error
                if _load_error is None and not callable(getattr(solution, "@ENTRY@", None)):
                    _out.write("\\n@NOENTRY@\\n")
                    _out.flush()
                else:
                """.replace("@ENTRY@", entryFunction).replace("@NOENTRY@", ResultProtocol.NOENTRY) : "";
        String body = learner ? load + checks : checks.toString();
        return HELPERS.replace("@START@", ResultProtocol.START)
                .replace("@RESULT@", ResultProtocol.RESULT)
                .replace("@THREW@", ResultProtocol.THREW)
                .replace("@NOENTRY@", ResultProtocol.NOENTRY)
                + (visible ? VISIBLE_HELPERS.replace("@VALUE@", ResultProtocol.VALUE)
                        .replace("@ERROR@", ResultProtocol.ERROR) : "")
                + body;
    }

    private static final String HELPERS = """
            import hashlib
            import sys

            _out = sys.stdout


            def _join(tag, parts):
                return tag + "(" + "".join(str(len(p)) + ":" + p for p in parts) + ")"


            def _canonical(v):
                if v is None:
                    return "none"
                if isinstance(v, int) or (isinstance(v, float) and v.is_integer()):
                    return _join("number", [str(int(v))])
                if isinstance(v, float):
                    return _join("number", [float.__repr__(v)])
                if isinstance(v, str):
                    return _join("str", [v])
                if isinstance(v, list):
                    return _join("list", [_canonical(x) for x in v])
                if isinstance(v, tuple):
                    return _join("tuple", [_canonical(x) for x in v])
                if isinstance(v, (set, frozenset)):
                    return _join("set", sorted(_canonical(x) for x in v))
                if isinstance(v, dict):
                    return _join("dict", sorted(_join("item", [_canonical(k), _canonical(x)]) for k, x in v.items()))
                return _join("other", [type(v).__qualname__, repr(v)])


            def _report(index, value):
                digest = hashlib.sha256(_canonical(value).encode("utf-8", "surrogatepass")).hexdigest()
                _out.write("\\n@RESULT@ %d %s\\n" % (index, digest))
                _out.flush()


            def _threw(index):
                _out.write("\\n@THREW@ %d\\n" % index)
                _out.flush()


            _out.write("@START@\\n")
            _out.flush()
            """;

    /** Reporting for visible tests only. Values are shortened and base64 encoded, as in the Java driver. */
    private static final String VISIBLE_HELPERS = """
            import base64
            import os
            import traceback


            def _b64(text):
                return base64.b64encode(text.encode("utf-8", "replace")).decode("ascii")


            def _show(index, value):
                try:
                    text = repr(value)
                except BaseException:
                    text = "<unprintable>"
                if len(text) > 500:
                    text = text[:500] + "..."
                _out.write("\\n@VALUE@ %d %s\\n" % (index, _b64(text)))
                _out.flush()


            def _detail(index, error):
                line = 0
                try:
                    for frame in traceback.extract_tb(error.__traceback__):
                        if os.path.basename(frame.filename) == "solution.py":
                            line = frame.lineno or 0
                    name = type(error).__name__
                    message = str(error)[:500]
                except BaseException:
                    name, message = "Exception", ""
                _out.write("\\n@ERROR@ %d %d %s %s\\n" % (index, line, _b64(name), _b64(message)))
                _out.flush()


            """;
}
