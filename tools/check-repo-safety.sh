#!/usr/bin/env bash
# Fails if something that looks like a secret is tracked by git.
set -euo pipefail
fail=0

if git ls-files | grep -E '(^|/)\.env($|\.)' ; then
  echo "::error::A .env file is committed."; fail=1
fi

# A JWT whose payload contains service_role (base64 of '"role":"service_role"' fragments)
if git grep -nE 'c2VydmljZV9yb2xl|service_role"\s*:' -- ':!tools/*' ':!docs/*' ':!*.md' ':!supabase/*' ; then
  echo "::error::Something looks like a service_role key."; fail=1
fi

# Postgres connection strings with a password
if git grep -nE 'postgres(ql)?://[^:/\s]+:[^@\s]+@' -- ':!docs/*' ':!*.md' ; then
  echo "::error::A database URL with a password is committed."; fail=1
fi

# Private sources (orientations, the teacher's course PDFs) must never be tracked
if git ls-files -- 'sources-private' 'sources-private/**' | grep . ; then
  echo "::error::Files under sources-private/ are tracked by git. Remove them: git rm -r --cached sources-private"; fail=1
fi

exit $fail
