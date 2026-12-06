"""tools/check_math_text.py : trois pieges que le validateur ne voit pas."""
import importlib.util
import pathlib
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("cmt", ROOT / "tools" / "check_math_text.py")
cmt = importlib.util.module_from_spec(spec)
sys.modules["cmt"] = cmt
spec.loader.exec_module(cmt)

BS = chr(8)    # ce que devient "\b" quand le backslash n'est ecrit qu'une fois
TAB = chr(9)   # "\t"
LF = chr(10)   # "\n"


class Braces(unittest.TestCase):
    def test_balanced_math_is_accepted(self):
        self.assertFalse(cmt.unbalanced(r"$\dfrac{u_n}{2u_n+1}$"))
        self.assertFalse(cmt.unbalanced(r"$\{\text{car } v_n=u_n-5\}$"))

    def test_one_closing_brace_too_many_is_refused(self):
        # Le piege reel rencontre le 2026-12-06 : \text{...} ferme, puis un } en trop.
        self.assertTrue(cmt.unbalanced(r"$\quad\{\text{car } v_n=u_n-5}\}$"))

    def test_a_missing_closing_brace_is_refused(self):
        self.assertTrue(cmt.unbalanced(r"$\dfrac{u_n}{2u_n+1$"))

    def test_an_escaped_brace_is_not_counted(self):
        self.assertFalse(cmt.unbalanced(r"$a \} b \{ c$"))


class ControlChars(unittest.TestCase):
    """Un backslash LaTeX ecrit une seule fois dans le JSON casse la formule."""

    def test_a_backspace_from_boxed_is_refused(self):
        # Piege reel trouve le 2026-12-06 dans deux questions DEJA en ligne :
        # "\boxed" ecrit avec un seul backslash devient un retour arriere.
        self.assertEqual(list(cmt.control_chars("Donc : $" + BS + "oxed{x=2}$")), [BS])

    def test_a_tab_from_to_is_refused(self):
        self.assertEqual(list(cmt.control_chars("$f:A" + TAB + "o B$")), [TAB])

    def test_a_newline_inside_a_formula_is_refused(self):
        self.assertEqual(list(cmt.control_chars("Pour $x" + LF + "eq-2$, on a...")), [LF])

    def test_a_real_line_break_outside_a_formula_is_allowed(self):
        # Un enonce sur plusieurs lignes est normal : on ne le signale pas.
        self.assertEqual(list(cmt.control_chars("Premiere ligne." + LF + "Seconde ligne.")), [])


class MarkdownBold(unittest.TestCase):
    def test_bold_in_displayed_text_is_found(self):
        self.assertTrue(cmt.BOLD.findall("une formule **explicite** et non une recurrence"))

    def test_sympy_powers_are_not_mistaken_for_bold(self):
        # "2**n - 3**k" n'est pas du gras : ces champs sont ignores (SKIP_FIELDS).
        self.assertTrue("/verify".endswith(cmt.SKIP_FIELDS))


class WholeRepo(unittest.TestCase):
    def test_every_published_and_draft_question_is_clean(self):
        import os
        os.chdir(ROOT)
        errors = cmt.check(["drafts", "courses", "practice-bank", "demo"])
        self.assertEqual(errors, [], "\n".join(errors[:10]))


if __name__ == "__main__":
    unittest.main()
