#!/usr/bin/env python3
"""Fabrique un PDF de relecture a partir des brouillons d'un chapitre.

Le PDF contient TOUTES les questions avec leur correction complete, pour que le
professeur les lise avant d'approuver quoi que ce soit. Il n'approuve rien, ne
publie rien, ne touche pas a courses/.

    python tools/drafts_pdf.py sm/1bac/maths/suites-numeriques
    python tools/drafts_pdf.py sm/1bac/maths/ensembles-applications --en-ligne

Sans option : les brouillons (tout ce qui est ecrit, approuve ou non).
Avec --en-ligne : exactement les questions que les eleves voient aujourd'hui
(dossier courses/), pour relire ce qui est deja publie.

Le PDF est ecrit dans sources-private/relecture/ (dossier jamais pousse).
Necessite pdflatex.
"""
import datetime
import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "sources-private" / "relecture"

# Caracteres Unicode que l'on ecrit a la main dans les corrections, et leur
# commande LaTeX. On les remplace partout, en mode math comme en mode texte.
UNI = {
    "\u27fa": r"\Longleftrightarrow", "\u27f9": r"\Longrightarrow",
    "\u21d4": r"\Longleftrightarrow", "\u21d2": r"\Longrightarrow",
    "\u2192": r"\to", "\u2190": r"\leftarrow",
    "\u2264": r"\leq", "\u2265": r"\geq", "\u2260": r"\neq",
    "\u2208": r"\in", "\u2209": r"\notin", "\u2282": r"\subset",
    "\u2229": r"\cap", "\u222a": r"\cup", "\u2205": r"\emptyset",
    "\u2200": r"\forall", "\u2203": r"\exists",
    "\u221a": r"\sqrt{\ }", "\u221e": r"\infty",
    "\u00d7": r"\times", "\u00b7": r"\cdot", "\u00f7": r"\div",
    "\u2212": r"-", "\u00b1": r"\pm",
    "\u2211": r"\sum", "\u220f": r"\prod",
    "\u2115": r"\mathbb{N}", "\u211d": r"\mathbb{R}",
    "\u2124": r"\mathbb{Z}", "\u211a": r"\mathbb{Q}",
    "\u2713": r"\checkmark", "\u2714": r"\checkmark",
    "\u2717": r"\times", "\u2718": r"\times",
    "\u25b6": r"\blacktriangleright", "\u2014": r"\text{---}",
    "\u03b1": r"\alpha", "\u03b2": r"\beta", "\u03bb": r"\lambda",
    "\u03c0": r"\pi", "\u0394": r"\Delta", "\u2113": r"\ell",
}
TEXT_ESC = [("\\", r"\textbackslash{}"), ("&", r"\&"), ("%", r"\%"),
            ("#", r"\#"), ("_", r"\_"), ("{", r"\{"), ("}", r"\}"),
            ("~", r"\textasciitilde{}"), ("^", r"\textasciicircum{}")]
MATH_SPLIT = re.compile(r"(\$\$.*?\$\$|\$.*?\$)", re.DOTALL)
lost = set()


def tex(s):
    """Convertit une chaine du brouillon en LaTeX. Le math reste entre $...$."""
    if s is None:
        return ""
    out = []
    for part in MATH_SPLIT.split(str(s)):
        if part.startswith("$"):
            for ch, cmd in UNI.items():
                part = part.replace(ch, cmd + " ")
            out.append(part)
            continue
        for ch, rep in TEXT_ESC:
            part = part.replace(ch, rep)
        for ch, cmd in UNI.items():
            part = part.replace(ch, "$" + cmd + "$")
        for ch in part:
            if ord(ch) > 0x2000 and ch not in "\u2019\u201c\u201d\u2018\u00a0\u2026\u00ab\u00bb":
                lost.add(ch)
        part = (part.replace("\u2019", "'").replace("\u2018", "'")
                    .replace("\u201c", "\\guillemotleft{} ").replace("\u201d", " \\guillemotright{}")
                    .replace("\u00a0", "~").replace("\u2026", r"\dots{}")
                    .replace("\u00ab", "\\guillemotleft{}").replace("\u00bb", "\\guillemotright{}"))
        out.append(part)
    return "".join(out)


DIFF = {"easy": "facile", "medium": "moyen", "hard": "difficile"}
HEAD = r"""\documentclass[11pt,a4paper]{article}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage{amsmath,amssymb,amsfonts}
\usepackage[margin=2.2cm]{geometry}
\usepackage{enumitem}
\usepackage{xcolor}
\definecolor{vert}{RGB}{21,115,71}
\definecolor{gris}{RGB}{90,90,90}
\definecolor{bleu}{RGB}{23,78,166}
\setlength{\parindent}{0pt}
\setlength{\parskip}{4pt}
\newcommand{\etiq}[1]{{\small\bfseries\color{gris}#1}\par}
\begin{document}
"""


MOIS = ("janvier", "février", "mars", "avril", "mai", "juin", "juillet",
        "août", "septembre", "octobre", "novembre", "décembre")


def today_fr():
    d = datetime.date.today()
    return "%d %s %d" % (d.day, MOIS[d.month - 1], d.year)


def chapter_title(chapter_rel, lessons):
    """Le vrai titre français du chapitre, lu dans l'index de la matière."""
    parts = chapter_rel.split("/")
    index = ROOT / "courses" / "/".join(parts[:3]) / "index.json"
    if index.exists():
        data = json.loads(index.read_text(encoding="utf-8"))
        for ch in data.get("chapters", []):
            if ch.get("id") == parts[-1]:
                t = ch.get("title")
                return t.get("fr") if isinstance(t, dict) else t
    return lessons[0].get("chapter", chapter_rel).replace("-", " ")


VARIANTES = {
    "definition": "Definition", "theorem": "Theoreme", "property": "Propriete",
    "method": "Methode", "example": "Exemple", "remark": "Remarque",
    "warning": "Attention",
}


def render(chapter_rel, published=False):
    """published=False : les brouillons. True : exactement ce que les élèves voient."""
    src = ROOT / ("courses" if published else "drafts") / chapter_rel
    # « partie-*.json » pour un chapitre d'entrainement, « lecon-*.json » pour un
    # chapitre de cours : le professeur relit les deux de la meme facon.
    files = sorted(src.glob("partie-*.json")) + sorted(src.glob("lecon-*.json"))
    if not files:
        sys.exit("aucun fichier dans %s" % src)
    L = [HEAD]
    lessons = [json.loads(f.read_text(encoding="utf-8")) for f in files]
    lessons.sort(key=lambda d: d.get("number", 99))
    nq = nm = 0
    for d in lessons:
        for p in d.get("paragraphs", []):
            nq += len(p.get("exercises", []))
            nm += len(p.get("problems", []))
    title = chapter_title(chapter_rel, lessons)
    L.append(r"\begin{center}{\LARGE\bfseries %s}\\[4pt]"
             r"{\large %d questions à choix multiples et %d exercices de méthode}\\[6pt]"
             r"{\color{gris}Document de relecture du professeur. Chaque question est suivie de sa"
             r" correction complète et des erreurs fréquentes.\\"
             r"\textbf{%s}\\[4pt]"
             r"Dernière vérification : %s.}\end{center}"
             "\n\\vspace{6pt}\\hrule\\vspace{10pt}\n"
             % (tex(title), nq, nm,
                "Ces questions sont EN LIGNE : les élèves les voient aujourd'hui."
                if published else
                "Rien n'est publié aux élèves tant que vous n'avez pas approuvé.",
                tex(today_fr())))
    for rank, d in enumerate(lessons, 1):
        # Les leçons publiées n'ont pas toujours de champ "number", et leur titre
        # commence parfois déjà par « Partie 1 — » : on ne le répète pas.
        num = d.get("number") or rank
        head = tex(d.get("title") or "")
        mot = "Lecon" if d.get("mode") == "cours" else "Partie"
        if not str(d.get("title", "")).lower().startswith(("partie", "lecon", "leçon")):
            head = "%s %s --- %s" % (mot, num, head)
        L.append(r"\newpage" if rank != 1 else "")
        L.append(r"{\Large\bfseries\color{bleu}%s}\par\vspace{4pt}" % head)
        if d.get("summary"):
            L.append(r"{\itshape %s}\par\vspace{4pt}" % tex(d["summary"]))
        if d.get("capacites"):
            L.append(r"\etiq{Capacités visées : %s}" % tex(", ".join(d["capacites"])))
        for rank_p, p in enumerate(d.get("paragraphs", []), 1):
            L.append(r"\vspace{8pt}{\large\bfseries %s.%s~~%s}\par\vspace{3pt}"
                     % (num, p.get("number") or rank_p, tex(p.get("title"))))
            # Les blocs de cours : c'est le corps de la lecon, le professeur doit
            # les relire en premier. Un chapitre d'entrainement n'en a pas.
            for b in p.get("blocks", []):
                t = b.get("type")
                if t == "text":
                    L.append(tex(b.get("text")) + r"\par\vspace{3pt}")
                elif t == "box":
                    titre = tex(b.get("title") or VARIANTES.get(b.get("variant"), ""))
                    L.append(r"\vspace{3pt}\etiq{%s}" % titre)
                    L.append(tex(b.get("text")) + r"\par\vspace{3pt}")
                elif t == "list":
                    L.append(r"\begin{itemize}[leftmargin=1.4em,itemsep=1pt,topsep=2pt]")
                    for it in b.get("items", []):
                        L.append(r"\item " + tex(it))
                    L.append(r"\end{itemize}")
            for q in p.get("exercises", []):
                L.append(r"\vspace{2pt}\hrule\vspace{4pt}")
                L.append(r"\etiq{QCM \texttt{%s} --- %s --- %s}"
                         % (tex(q.get("id")), DIFF.get(q.get("difficulty"), "?"),
                            tex(", ".join(q.get("capacites", [])))))
                L.append(tex(q.get("question")))
                L.append(r"\begin{enumerate}[label=\textbf{\alph*)},leftmargin=2.2em,itemsep=1pt,topsep=3pt]")
                for o in q.get("options", []):
                    good = o.get("id") == q.get("answer")
                    body = tex(o.get("text"))
                    L.append(r"\item " + (r"{\bfseries\color{vert}%s~~$\checkmark$}" % body if good else body))
                L.append(r"\end{enumerate}")
                if q.get("hint"):
                    L.append(r"\etiq{Indice}%s\par" % tex(q["hint"]))
                L.append(r"\etiq{Correction}")
                L.append(r"\begin{itemize}[label=,leftmargin=1.2em,itemsep=1pt,topsep=2pt]")
                for line in q.get("correction", []):
                    L.append(r"\item %s" % tex(line))
                L.append(r"\end{itemize}")
                mis = q.get("misconceptions") or {}
                if mis:
                    L.append(r"\etiq{Erreurs fréquentes}")
                    L.append(r"\begin{itemize}[leftmargin=1.4em,itemsep=1pt,topsep=2pt]")
                    for oid in sorted(mis):
                        L.append(r"\item \textbf{%s)} %s" % (oid, tex(mis[oid])))
                    L.append(r"\end{itemize}")
                if q.get("verify"):
                    L.append(r"\etiq{Vérification SymPy}{\footnotesize\ttfamily %s}\par" % tex(q["verify"]))
            for pb in p.get("problems", []):
                L.append(r"\vspace{2pt}\hrule\vspace{4pt}")
                L.append(r"\etiq{Exercice de méthode \texttt{%s} --- %s}"
                         % (tex(pb.get("id")), tex(", ".join(pb.get("capacites", [])))))
                L.append(r"\textbf{%s}\par" % tex(pb.get("title")))
                L.append(tex(pb.get("statement")) + r"\par")
                if pb.get("method"):
                    L.append(r"\etiq{Méthode}")
                    L.append(r"\begin{enumerate}[leftmargin=1.6em,itemsep=1pt,topsep=2pt]")
                    for m in pb["method"]:
                        L.append(r"\item %s" % tex(m))
                    L.append(r"\end{enumerate}")
                L.append(r"\etiq{Correction}")
                L.append(r"\begin{itemize}[label=,leftmargin=1.2em,itemsep=1pt,topsep=2pt]")
                for line in pb.get("correction", []):
                    L.append(r"\item %s" % tex(line))
                L.append(r"\end{itemize}")
                if pb.get("verify"):
                    L.append(r"\etiq{Vérification SymPy}{\footnotesize\ttfamily %s}\par" % tex(pb["verify"]))
    L.append(r"\end{document}")
    return "\n".join(L), nq, nm


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    published = "--en-ligne" in sys.argv
    if not args:
        sys.exit(__doc__)
    chapter_rel = args[0].strip("/")
    body, nq, nm = render(chapter_rel, published)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    name = chapter_rel.rstrip("/").split("/")[-1] + ("-en-ligne" if published else "")
    tex_path = OUT_DIR / (name + ".tex")
    tex_path.write_text(body, encoding="utf-8")
    if lost:
        msg = "ATTENTION caracteres non convertis : " + " ".join(sorted(lost))
        print(msg.encode("ascii", "backslashreplace").decode())
    env = dict(os.environ, TEXINPUTS="")
    for _ in range(2):
        r = subprocess.run(["pdflatex", "-interaction=nonstopmode", "-halt-on-error",
                            "-output-directory", str(OUT_DIR), str(tex_path)],
                           capture_output=True, text=True, errors="replace", env=env)
    if r.returncode != 0:
        log = (OUT_DIR / (name + ".log"))
        tail = log.read_text(encoding="utf-8", errors="replace").splitlines()[-40:] if log.exists() else []
        print("\n".join(tail))
        sys.exit("pdflatex a echoue")
    for ext in (".aux", ".log", ".out", ".toc"):
        (OUT_DIR / (name + ext)).unlink(missing_ok=True)
    print("PDF : %s  (%d QCM, %d exercices de méthode)" % (OUT_DIR / (name + ".pdf"), nq, nm))


if __name__ == "__main__":
    main()
