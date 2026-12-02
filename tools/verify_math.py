"""
Checks the maths of the demo exam and of the public practice bank.

Every question (and every mini-bank item) carries a "verify" field: a
SymPy expression that must be True for the stated correct answer.
Also checks structure: answer exists among options, misconception notes
only on wrong options, 6 options for exam questions, mini-bank sizes 3/4/5.

Run:  python tools/verify_math.py      (needs: pip install sympy)
Exit code 1 if anything is wrong (the deploy workflow stops).
"""
import json
import sys
from pathlib import Path

import sympy
from sympy import *  # noqa: F401,F403  (names used inside "verify" expressions)

ROOT = Path(__file__).resolve().parent.parent
x, n, k = sympy.symbols("x n k", real=True)
y = sympy.Symbol("y", real=True)
NAMESPACE = {name: getattr(sympy, name) for name in dir(sympy) if not name.startswith("_")}
from sympy.calculus.util import continuous_domain, function_range  # noqa: E402
NAMESPACE["function_range"] = function_range
NAMESPACE["continuous_domain"] = continuous_domain
NAMESPACE.update({"x": x, "y": y, "n": n, "k": k, "len": len, "range": range})
MINI_BANK_SIZE = {"easy": 3, "medium": 4, "hard": 5}

errors = []
checked = 0


def check_item(item, where, exam=False):
    global checked
    ids = [o["id"] for o in item.get("options", [])]
    if item.get("answer") not in ids:
        errors.append(f"{where}: answer '{item.get('answer')}' not among options {ids}")
    if exam and len(ids) != 6:
        errors.append(f"{where}: exam question must have 6 options (has {len(ids)})")
    if len(set(ids)) != len(ids):
        errors.append(f"{where}: duplicate option ids")
    for opt_id in item.get("misconceptions", {}):
        if opt_id == item.get("answer"):
            errors.append(f"{where}: misconception note on the CORRECT option")
        if opt_id not in ids:
            errors.append(f"{where}: misconception on unknown option '{opt_id}'")
    if not item.get("explanation"):
        errors.append(f"{where}: explanation missing")
    expr = item.get("verify")
    if not expr:
        errors.append(f"{where}: no 'verify' expression")
        return
    try:
        result = eval(expr, {"__builtins__": {}}, NAMESPACE)  # trusted repo content
        if not bool(result):
            errors.append(f"{where}: verify is FALSE -> {expr}")
        checked += 1
    except Exception as exc:  # noqa: BLE001
        errors.append(f"{where}: verify crashed ({exc}) -> {expr}")


def check_expr(expr, where):
    """A bare verify expression (proof exercises have no options)."""
    global checked
    try:
        if not bool(eval(expr, {"__builtins__": {}}, NAMESPACE)):  # trusted repo content
            errors.append(f"{where}: verify is FALSE -> {expr}")
        checked += 1
    except Exception as exc:  # noqa: BLE001
        errors.append(f"{where}: verify crashed ({exc}) -> {expr}")


def main():
    demo = json.loads((ROOT / "demo" / "demo-exam.json").read_text(encoding="utf-8"))
    for q in demo["questions"]:
        check_item(q, f"demo/{q['id']}", exam=True)
        bank = q.get("miniBank", [])
        expected = MINI_BANK_SIZE[q["difficulty"]]
        if len(bank) != expected:
            errors.append(f"demo/{q['id']}: mini-bank must have {expected} items ({q['difficulty']}), has {len(bank)}")
        order = [MINI_BANK_SIZE[i["difficulty"]] for i in bank]
        if order != sorted(order):
            errors.append(f"demo/{q['id']}: mini-bank not ordered easy -> hard")
        for item in bank:
            check_item(item, f"demo/{q['id']}/{item['id']}")

    bank = json.loads((ROOT / "practice-bank" / "bank.json").read_text(encoding="utf-8"))
    skills = json.loads((ROOT / "practice-bank" / "skills.json").read_text(encoding="utf-8"))
    skill_ids = {s["id"] for s in skills["skills"]}
    seen = set()
    for q in bank["questions"]:
        if q["id"] in seen:
            errors.append(f"bank/{q['id']}: duplicate id")
        seen.add(q["id"])
        if q["skill"] not in skill_ids:
            errors.append(f"bank/{q['id']}: unknown skill {q['skill']}")
        check_item(q, f"bank/{q['id']}")
    for q in demo["questions"]:
        if q["skill"] not in skill_ids:
            errors.append(f"demo/{q['id']}: unknown skill {q['skill']}")

    # Course lessons: courses/** (published, approved only) AND drafts/** (all questions,
    # never deployed): every QCM may carry a "verify" expression.
    for path in sorted(list((ROOT / "courses").rglob("*.json")) + list((ROOT / "drafts").rglob("*.json"))):
        data = json.loads(path.read_text(encoding="utf-8"))
        rel = path.relative_to(ROOT).as_posix()
        if data.get("schema") == "mcf-lesson/1":
            groups = [p.get("exercises", []) for p in data.get("paragraphs", [])]
        elif data.get("schema") == "mcf-sujet/1":  # bac-style papers
            groups = [e.get("questions", []) for e in data.get("exercises", [])]
        else:
            continue
        if data.get("schema") == "mcf-lesson/1":
            for para in data.get("paragraphs", []):
                for pb in para.get("problems", []):
                    if pb.get("verify"):
                        check_expr(pb["verify"], f"{rel}/{pb.get('id')}")
        for qcms in groups:
            for ex in qcms:
                if ex.get("verify"):
                    check_item({**ex, "explanation": ex.get("correction")}, f"{rel}/{ex.get('id')}", exam=True)

    if errors:
        print("MATH / CONTENT CHECK FAILED:")
        for e in errors:
            print("  -", e)
        sys.exit(1)
    print(f"OK: {checked} verify expressions are True, structure valid.")


if __name__ == "__main__":
    main()
