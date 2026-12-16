"""python leaks.py <content dir> : mimics QuizApiTest.assertNoAnswerLeak for every quiz item in the folder.
Whole-token match (letters, digits, underscore and dots count as part of a token) over everything the API sends:
all fields except the answer key and the reference solution. Also checks that no explanation text appears in
another item's visible fields."""
import glob, json, re, sys, yaml
HIDDEN = {"quiz", "reference_solution", "tests", "setup"}
items = [yaml.safe_load(open(f, encoding="utf-8")) for f in sorted(glob.glob(sys.argv[1] + "/*.yml"))]
visible = {}
for i in items:
    v = {k: x for k, x in i.items() if k not in HIDDEN}
    if i.get("grader") == "quiz":
        q = {k: x for k, x in i["quiz"].items() if k not in ("answer", "explanation", "accepted_answers")}
        v["quiz"] = q
    visible[i["id"]] = json.dumps(v, ensure_ascii=False)
body = "\n".join(visible.values())
bad = 0
for i in items:
    if i.get("grader") != "quiz":
        continue
    q = i["quiz"]
    if i["type"] == "FILL_BLANK":
        for a in q["accepted_answers"]:
            if re.search(r"(?<![\w.])" + re.escape(a) + r"(?![\w.])", visible[i["id"]]):
                bad += 1; print("LEAK", i["id"], repr(a))
    if q["explanation"] in body:
        bad += 1; print("EXPLANATION IN BODY", i["id"])
print(f"{sum(1 for i in items if i.get('grader') == 'quiz')} quiz items checked, {bad} problems")
