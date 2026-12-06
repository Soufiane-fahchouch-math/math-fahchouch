#!/usr/bin/env python3
"""Deux pieges invisibles au validateur, qui abiment ce que l'eleve voit.

1. Accolades desequilibrees dans un segment $...$ : KaTeX n'affiche plus la
   formule (et un export LaTeX ne compile pas).
2. Gras Markdown (**comme ceci**) dans un texte affiche : le site affiche du
   texte brut, les etoiles resteraient a l'ecran.

    python tools/check_math_text.py            # drafts/ courses/ practice-bank/ demo/
    python tools/check_math_text.py drafts     # un dossier precis

Sort en erreur des qu'un probleme est trouve. Les blocs de cours historiques
(drafts/legacy/) ne sont jamais affiches : ils sont ignores.
"""
import io
import json
import pathlib
import re
import sys

MATH = re.compile(r"\$\$.*?\$\$|\$.*?\$", re.DOTALL)
BOLD = re.compile(r"\*\*([^*]+?)\*\*", re.DOTALL)
# Un caractere de controle dans un texte affiche vient presque toujours d'un
# backslash LaTeX ecrit une seule fois dans le JSON : la commande boxed devient
# un retour arriere (U+0008), text une tabulation, neq un saut de ligne.
# KaTeX recoit alors un caractere invisible et n'affiche plus la formule.
CTRL = {0x08: "b", 0x09: "t", 0x0a: "n", 0x0c: "f", 0x0d: "r", 0x0b: "v", 0x07: "a"}
# Champs qui ne sont jamais affiches tels quels a l'eleve.
SKIP_FIELDS = ("/verify", "/expression", "/generator", "/generatedAt")


def unbalanced(seg):
    """True si les accolades du segment math ne se referment pas correctement."""
    depth = i = 0
    while i < len(seg):
        c = seg[i]
        if c == "\\":
            i += 2
            continue
        if c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth < 0:
                return True
        i += 1
    return depth != 0


def control_chars(s):
    """Les caracteres de controle fautifs de la chaine.

    Un vrai saut de ligne est normal dans un enonce ou un rappel : il n'est
    signale que s'il se trouve DANS une formule, ou il ne peut venir que d'un
    backslash perdu. Tabulation, retour arriere, etc. n'ont jamais de raison
    d'etre : ils sont toujours signales.
    """
    in_math = "".join(MATH.findall(s))
    for ch in s:
        code = ord(ch)
        if code not in CTRL:
            continue
        if ch == "\n" and ch not in in_math:
            continue
        yield ch


def walk(o, path=""):
    if isinstance(o, dict):
        for k, v in o.items():
            yield from walk(v, path + "/" + str(k))
    elif isinstance(o, list):
        for i, v in enumerate(o):
            yield from walk(v, path + "/%d" % i)
    elif isinstance(o, str):
        yield path, o


def check(roots):
    errors = []
    for root in roots:
        for p in sorted(pathlib.Path(root).rglob("*.json")):
            if "legacy" in p.parts:
                continue
            try:
                data = json.loads(p.read_text(encoding="utf-8"))
            except ValueError:
                continue
            for path, s in walk(data):
                if path.endswith(SKIP_FIELDS):
                    continue
                for seg in MATH.findall(s):
                    if unbalanced(seg):
                        errors.append("%s %s : accolades desequilibrees -> %s"
                                      % (p.as_posix(), path, seg[:90]))
                for m in BOLD.findall(s):
                    errors.append("%s %s : gras Markdown (les etoiles s'afficheraient) -> **%s**"
                                  % (p.as_posix(), path, m[:60]))
                for ch in control_chars(s):
                    errors.append(
                        "%s %s : caractere de controle U+%04X -- un backslash LaTeX a ete "
                        "ecrit une seule fois dans le JSON, la commande %s... est perdue -> %s"
                        % (p.as_posix(), path, ord(ch), CTRL[ord(ch)],
                           s.replace(ch, "<?>")[:80]))
                    break
    return errors


def main():
    roots = sys.argv[1:] or ["drafts", "courses", "practice-bank", "demo"]
    roots = [r for r in roots if pathlib.Path(r).exists()]
    errors = check(roots)
    if errors:
        print("TEXTE / MATH : %d probleme(s)" % len(errors))
        for e in errors:
            print("  -", e.encode("ascii", "replace").decode())
        sys.exit(1)
    print("OK : accolades equilibrees, aucun gras Markdown dans le texte affiche.")


if __name__ == "__main__":
    main()
