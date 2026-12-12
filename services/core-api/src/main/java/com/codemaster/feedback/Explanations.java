package com.codemaster.feedback;

import com.codemaster.runner.Language;
import java.util.List;
import java.util.Locale;

/**
 * Plain-English explanations for compiler messages, runtime exceptions and run statuses. Rules are checked in
 * order and the first match wins. Every text here is written by us, never copied from the learner's code,
 * except the exception class name in the fallback, which the caller only shows for visible tests.
 */
public final class Explanations {

    /** A title, what it means, and a suggested fix. */
    public record Advice(String title, String explanation, String fix) {
    }

    /** A run-level notice: what happened, and likely causes. */
    public record Notice(String title, String explanation, List<String> causes) {
    }

    private record Rule(String contains, Advice advice) {
    }

    private static final List<Rule> JAVA_COMPILE = List.of(
            new Rule("';' expected", new Advice("Missing semicolon",
                    "Java ends most statements with a semicolon. The error is reported at the end of the statement before the line shown.",
                    "Add ; at the end of the statement on the line shown, or on the line just above it.")),
            new Rule("reached end of file while parsing", new Advice("Missing closing brace",
                    "The file ends while a { is still open, so a block or the method was never closed.",
                    "Count your braces: every { needs a matching }. Check the end of your method.")),
            new Rule("class, interface, enum, or record expected", new Advice("Code outside the method",
                    "Java found code where it expects a class member. Usually a } closed the method too early, or there is an extra }.",
                    "Check the braces above the line shown. Each method should open and close exactly once.")),
            new Rule("illegal start of", new Advice("Something is in the wrong place",
                    "Java could not start a statement or type here. Often a missing ; or ) on the line above.",
                    "Look at the line above the marked line for a missing ; or ), then check the marked line.")),
            new Rule("')' expected", new Advice("Missing bracket",
                    "A ( was opened but its ) is missing or in the wrong place.",
                    "Check that every ( has a matching ) on the same statement.")),
            new Rule("']' expected", new Advice("Missing square bracket",
                    "An [ was opened but its ] is missing.",
                    "Check that every [ has a matching ], for example in an array index.")),
            new Rule("not a statement", new Advice("Expression with no effect",
                    "This line only computes a value and does nothing with it, so Java does not accept it as a statement.",
                    "Assign the value to a variable, return it, or remove the line.")),
            new Rule("cannot find symbol", new Advice("Name not found",
                    "Java does not know a variable, method or class with this name at this point. Names must be spelled exactly and declared before use. java.util, java.util.stream and java.util.function are already imported for you.",
                    "Check the spelling and capitals, and that the variable is declared before this line. The lines under the error say which symbol and where.")),
            new Rule("possible lossy conversion", new Advice("Narrowing needs a cast",
                    "The value is wider than the type it is being put into, for example a double into an int. Java will not cut it down silently.",
                    "Use an explicit cast such as (int) value, or change the variable's type.")),
            new Rule("incompatible types", new Advice("Wrong type",
                    "The value's type does not match the type expected here, such as a String where an int is needed.",
                    "Change the expression so its type matches the variable or return type shown.")),
            new Rule("missing return statement", new Advice("Not every path returns a value",
                    "Some route through the method ends without a return.",
                    "Add a return at the end of the method, or make sure every if and else returns.")),
            new Rule("might not have been initialized", new Advice("Variable used before it has a value",
                    "Java needs a variable to be given a value on every path before it is read.",
                    "Give the variable a value when you declare it, or on every branch before this line.")),
            new Rule("non-static", new Advice("Instance member used in a static context",
                    "A method or field that belongs to an object was used from a static method, which has no object.",
                    "Make the method or field static, or create an object first.")),
            new Rule("cannot be applied to given types", new Advice("Signature mismatch",
                    "The arguments do not match the parameters of the method. The lines under the error show the required and found types.",
                    "Compare the parameters you wrote with the signature shown in the problem: same count, same order, same types.")),
            new Rule("no suitable method found", new Advice("Signature mismatch",
                    "None of the methods with this name accepts these arguments.",
                    "Compare the parameters you wrote with the signature shown in the problem.")),
            new Rule("is already defined", new Advice("Name used twice",
                    "Two declarations use the same name in the same scope.",
                    "Rename one of them, or remove the duplicate declaration.")),
            new Rule("unreachable statement", new Advice("Code that can never run",
                    "This line comes after a return, break, continue or throw, so it can never run.",
                    "Remove the line, or move it before the return.")),
            new Rule("bad operand types", new Advice("Operator does not fit these types",
                    "The operator, such as + or <, is not defined for these types. For text use equals(), not ==.",
                    "Check the types on each side of the operator.")),
            new Rule("incomparable types", new Advice("Values cannot be compared",
                    "== compares values of compatible types only.",
                    "Compare values of the same type, or use equals() for text and objects.")),
            new Rule("unclosed string literal", new Advice("Missing closing quote",
                    "A string starts with a quote but never ends on the same line.",
                    "Add the closing \" at the end of the text.")),
            new Rule("'else' without 'if'", new Advice("else with no matching if",
                    "An else must follow an if directly. A ; after the if's body, or a missing brace, often causes this.",
                    "Remove the ; after the if, or check the braces above.")),
            new Rule("unreported exception", new Advice("Checked exception not handled",
                    "The code calls something that throws a checked exception, and nothing catches or declares it.",
                    "Catch the exception, or add throws to the method signature if the signature allows it.")),
            new Rule("cannot assign a value to final", new Advice("Constant cannot change",
                    "This variable was declared final, so it can be given a value only once.",
                    "Use a new variable, or remove final.")));

    private static final List<Rule> PYTHON_COMPILE = List.of(
            new Rule("expected ':'", new Advice("Missing colon",
                    "A line that starts a block (if, for, while, def, class, else) must end with a colon.",
                    "Add : at the end of the line shown.")),
            new Rule("Perhaps you forgot a comma", new Advice("Missing comma",
                    "Two items sit next to each other in a list, call or dictionary with no comma between them.",
                    "Add a comma between the items on the line above the marked line.")),
            new Rule("was never closed", new Advice("Unclosed bracket",
                    "A (, [ or { was opened and never closed.",
                    "Find the bracket named in the message and add its closing bracket.")),
            new Rule("unmatched", new Advice("Extra closing bracket",
                    "A closing bracket has no opening bracket to match it.",
                    "Remove the extra bracket, or add the missing opening one earlier.")),
            new Rule("does not match opening parenthesis", new Advice("Brackets do not match",
                    "A closing bracket does not match the bracket that was opened last.",
                    "Check that each ( ends with ), [ with ], and { with }.")),
            new Rule("unexpected indent", new Advice("Unexpected indentation",
                    "This line is indented more than the line above it, but the line above does not open a block.",
                    "Remove the extra spaces, or end the line above with a colon if it should start a block.")),
            new Rule("expected an indented block", new Advice("Missing indented block",
                    "A line ending with a colon must be followed by an indented block.",
                    "Indent the lines under the colon by four spaces.")),
            new Rule("unindent does not match", new Advice("Inconsistent indentation",
                    "The indentation does not line up with any earlier block.",
                    "Use the same number of spaces for each level (four is standard). Do not mix tabs and spaces.")),
            new Rule("TabError", new Advice("Tabs and spaces mixed",
                    "Python found tabs and spaces used for indentation in the same block.",
                    "Use spaces only.")),
            new Rule("unterminated", new Advice("Missing closing quote",
                    "A string starts with a quote but never ends.",
                    "Add the matching quote at the end of the string.")),
            new Rule("cannot assign to", new Advice("Cannot assign here",
                    "The left side of = must be a name, an item or an attribute. A value or a call cannot be assigned.",
                    "Check the left side of the =. To compare values, use ==.")),
            new Rule("Maybe you meant '=='", new Advice("= used where == is needed",
                    "A single = assigns a value. A comparison needs ==.",
                    "Use == to compare.")));

    private static final Advice FALLBACK_COMPILE = new Advice("Your code does not compile",
            "The compiler could not read this part of your code. The marked line and the message show where it stopped.",
            "Read the message and the marked line, then fix the first error. Later errors often disappear once the first is fixed.");

    private Explanations() {
    }

    /** Explains a compiler message. The message is the compiler's own text, not the learner's code. */
    public static Advice compile(Language language, String message) {
        List<Rule> rules = switch (language) {
            case JAVA -> JAVA_COMPILE;
            case PYTHON -> PYTHON_COMPILE;
            case SQL -> List.of();
        };
        String text = message == null ? "" : message;
        for (Rule rule : rules) {
            if (text.contains(rule.contains())) {
                return rule.advice();
            }
        }
        return FALLBACK_COMPILE;
    }

    /** Explains an exception a visible test raised. The type is the class name reported by the driver. */
    public static Advice runtime(Language language, String type, String message) {
        String name = type == null ? "" : type.substring(type.lastIndexOf('.') + 1);
        String text = message == null ? "" : message.toLowerCase(Locale.ROOT);
        if (language == Language.JAVA) {
            return switch (name) {
                case "NullPointerException" -> new Advice("A value was null",
                        "Your code used a variable that has no object. Methods such as Map.get return null when the key is missing.",
                        "Check each variable is set before use, and handle a missing value with an if or getOrDefault.");
                case "ArrayIndexOutOfBoundsException", "IndexOutOfBoundsException",
                        "StringIndexOutOfBoundsException" -> new Advice("Index outside the valid range",
                        "You asked for a position that does not exist. Positions run from 0 to length - 1.",
                        "Check loop bounds and the index you compute, for example i < list.size() and not i <= list.size().");
                case "ArithmeticException" -> new Advice("Division by zero",
                        "An integer was divided, or taken modulo, by zero.",
                        "Check the divisor is not zero before you divide or use %.");
                case "ClassCastException" -> new Advice("Wrong type in a cast",
                        "A value was cast to a type it does not have.",
                        "Check the type of the value before casting, or change the declared type.");
                case "NumberFormatException" -> new Advice("Text is not a number",
                        "Integer.parseInt or a similar method was given text that is not a valid number.",
                        "Check the text before parsing it, for example for an empty string or a stray space.");
                case "NoSuchElementException" -> new Advice("Nothing left to read",
                        "Your code asked for an element of an empty collection or iterator.",
                        "Check isEmpty() or hasNext() before reading.");
                case "UnsupportedOperationException" -> new Advice("Collection cannot be changed",
                        "List.of, Map.of and similar collections are read-only.",
                        "Copy the values into a new ArrayList or HashMap before you change them.");
                case "ConcurrentModificationException" -> new Advice("Collection changed during a loop",
                        "A collection was added to or removed from while a for-each loop was reading it.",
                        "Collect the changes in a new list and apply them after the loop, or use an iterator's remove.");
                case "StackOverflowError" -> new Advice("Recursion never stopped",
                        "A method called itself too many times, so the call stack ran out.",
                        "Check that the recursion has a base case and that each call moves toward it.");
                case "OutOfMemoryError" -> new Advice("Out of memory",
                        "Your code tried to hold more data than the limit allows.",
                        "Avoid building very large collections; process the data as you go.");
                default -> new Advice("Your code threw " + name,
                        text.isEmpty() ? "An exception was raised while this test ran."
                                : "An exception was raised while this test ran: " + message,
                        "Read the exception name and the marked line, and check the values used on that line.");
            };
        }
        return switch (name) {
            case "IndexError" -> new Advice("Index outside the list",
                    "You asked for a position the list does not have.",
                    "Check the index, and loop over range(len(items)) or over the items themselves.");
            case "KeyError" -> new Advice("Key missing from dictionary",
                    "You read a dictionary key that is not there.",
                    "Use dict.get(key, default), or check key in dict first.");
            case "TypeError" -> text.contains("positional argument") || text.contains("required")
                    || text.contains("takes") ? new Advice("Signature mismatch",
                    "The function was called with a different number of arguments from its parameters.",
                    "Compare the parameters of your function with the signature shown in the problem.")
                    : new Advice("Wrong types in an operation",
                    "An operation was applied to values of types that do not work together, for example str + int.",
                    "Convert values with int(), str() or float() so both sides match.");
            case "AttributeError" -> text.contains("nonetype") ? new Advice("A value was None",
                    "You used a value that is None, which is what a function returns when it has no return statement.",
                    "Check that every path of the function returns a value.")
                    : new Advice("No such attribute or method",
                    "The object has no method or attribute with this name. Often a spelling mistake.",
                    "Check the spelling, and the type of the object.");
            case "NameError" -> new Advice("Name not defined",
                    "The name is used before it is assigned, or it is misspelled.",
                    "Check the spelling and that the variable is set before this line.");
            case "ZeroDivisionError" -> new Advice("Division by zero",
                    "A number was divided, or taken modulo, by zero.",
                    "Check the divisor is not zero first.");
            case "ValueError" -> new Advice("Right type, wrong value",
                    "A function received a value of the right type that it cannot use, such as int('abc').",
                    "Check the value before converting or using it.");
            case "RecursionError" -> new Advice("Recursion never stopped",
                    "The function called itself too many times.",
                    "Check that the recursion has a base case and that each call moves toward it.");
            case "MemoryError" -> new Advice("Out of memory",
                    "Your code tried to hold more data than the limit allows.",
                    "Avoid building very large lists; process the data as you go.");
            default -> new Advice("Your code raised " + name,
                    text.isEmpty() ? "An exception was raised while this test ran."
                            : "An exception was raised while this test ran: " + message,
                    "Read the exception name and the marked line, and check the values used on that line.");
        };
    }

    /** The run as a whole, when it did not finish normally. Null when the run completed. */
    public static Notice status(String status, int timeoutSeconds) {
        return switch (status) {
            case "TIMEOUT" -> new Notice("Your code ran out of time",
                    "Your code did not finish within " + timeoutSeconds + " seconds, so it was stopped.",
                    List.of("A loop whose condition never becomes false.",
                            "Recursion with no base case, or one that never reaches it.",
                            "A correct method that is too slow for the input size, such as nested loops over large data."));
            case "MEMORY_LIMIT" -> new Notice("Your code used too much memory",
                    "Your code went over the memory limit of 512 MB and was stopped.",
                    List.of("Building very large lists, arrays or strings.",
                            "Recursion or a cache that keeps growing.",
                            "Storing every intermediate result when only the last one is needed."));
            case "OUTPUT_LIMIT" -> new Notice("Your code printed too much output",
                    "Your code printed more than the output limit, so it was stopped.",
                    List.of("A print or System.out call inside a loop.",
                            "Debug prints that were left in the code."));
            default -> null;
        };
    }

    /** Notice for a run that completed but stopped before every test finished. */
    public static Notice stoppedEarly() {
        return new Notice("Your program stopped before every test finished",
                "Some tests produced no result, because the program exited or crashed outside a test.",
                List.of("System.exit or sys.exit was called in your code.",
                        "The program ended while loading, outside the function under test."));
    }
}
