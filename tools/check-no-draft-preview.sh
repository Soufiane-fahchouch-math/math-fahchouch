#!/usr/bin/env bash
# Fails if anything of the LOCAL drafts preview (serve.py --drafts) is in a folder that gets published.
#   bash tools/check-no-draft-preview.sh _site        (CI + tools/build-site.sh)
# The preview uses the token "mcf-draft-preview" everywhere (URL prefix, question marker, assets).
set -euo pipefail
dir="${1:-_site}"
[ -d "$dir" ] || { echo "::error::dossier introuvable : $dir"; exit 1; }
fail=0
if grep -rIl -e 'mcf-draft-preview' "$dir"; then
  echo "::error::Le mode aperçu des brouillons (--drafts) est présent dans $dir : il ne doit JAMAIS être publié."; fail=1
fi
if find "$dir" -path '*draft-preview*' -o -name 'draft_preview.py' -o -path "$dir/tools" -o -path "$dir/drafts" | grep . ; then
  echo "::error::Fichiers du mode brouillons (tools/ ou drafts/) trouvés dans $dir."; fail=1
fi
[ "$fail" = 0 ] && echo "✓ $dir ne contient rien du mode aperçu des brouillons."
exit $fail
