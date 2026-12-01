package com.codemaster.runner;

import java.util.List;

/**
 * Writes the two Python drivers. One imports the learner's module and calls the entry function for each test
 * input. The other evaluates the expected values and runs without any learner code. Both print a hash of a
 * canonical form of each value, which matches when == would for built-in types. Test inputs and expected
 * values are Python literal expressions from the content.
 */
final class PythonDriver {

    static final String SOLUTION_MODULE = "solution";
    static final String SOLUTION_FILE = SOLUTION_MODULE + ".py";
    static final String DRIVER_FILE = "driver.py";

    private PythonDriver() {
    }

    /** The driver for the learner's container. It holds the test inputs and never the expected values. */
    static String source(ExecutionSpec spec) {
        return driver("try:\n    import " + SOLUTION_MODULE + "\nexcept BaseException:\n    pass\n",
                spec.tests().stream()
                        .map(test -> SOLUTION_MODULE + "." + spec.entryMethod() + "(" + test.input() + ")")
                        .toList());
    }

    /** The driver for the container that holds no learner code. */
    static String expectedSource(ExecutionSpec spec) {
        return driver("", spec.tests().stream().map(TestCase::expectedOutput).toList());
    }

    private static String driver(String imports, List<String> expressions) {
        StringBuilder checks = new StringBuilder();
        for (int i = 0; i < expressions.size(); i++) {
            checks.append("try:\n")
                    .append("    _report(").append(i).append(", ").append(expressions.get(i)).append(")\n")
                    .append("except BaseException:  # test ").append(i).append("\n")
                    .append("    pass\n");
        }
        return HELPERS.replace("@START@", ResultProtocol.START).replace("@RESULT@", ResultProtocol.RESULT)
                + imports
                + checks;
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


            _out.write("@START@\\n")
            _out.flush()
            """;
}
