#!/bin/sh
# Sync this fork's china-food-source branch with the upstream repo, keeping the China food source.
#
#   sh scripts/sync-upstream.sh
#
# Merges upstream/main into china-food-source. Merge conflicts stay on disk to fix by hand —
# openNutrition's own code conflicts are rare; this branch touches only:
#   src/db/schema.ts, src/lib/client/types.ts, src/modules/sources/{licenses,cfct}.ts,
#   src/modules/foods/service.ts, src/app/api/v1/sources/route.ts,
#   scripts/{seed.ts,import/cfct.ts}, seed/cfct-*.json.gz, src/i18n/*.ts,
#   package.json, docs/{data-sources,DEVELOPMENT}.md, tests/unit/cfct.test.ts
# After the merge: npm ci, npm run typecheck, npm test, then rebuild the app if needed.
set -e
cd "$(dirname "$0")/.."

git fetch upstream
git checkout china-food-source
if git merge upstream/main --no-edit; then
  echo "merged upstream/main into china-food-source"
else
  echo ""
  echo "Merge stopped: conflicts. Fix the files marked 'both modified' (git status), then:"
  echo "  git add -A && git commit"
  echo "The China food source files rarely conflict; if service.ts or schema.ts do, keep both sides:"
  echo "the upstream ranking lines and the 'cfct'/'ownLanguage' additions."
  exit 1
fi
echo "Now check the build: npm run typecheck && npm test"
