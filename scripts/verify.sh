#!/usr/bin/env bash
# Runs the README's claims as checks. Live checks need only curl and jq; the guard and run checks
# need `npm ci` first and are skipped without it. Signs nothing, spends nothing, writes no file
# outside eval/ (which it must leave unchanged).
set -uo pipefail

SITE="${GLOVOLOGY_URL:-https://glovology.web.id}"
pass=0
fail=0
skip=0

ok() { printf 'PASS  %s\n      %s\n' "$1" "$2"; pass=$((pass + 1)); }
no() { printf 'FAIL  %s\n      %s\n' "$1" "$2"; fail=$((fail + 1)); }
sk() { printf 'SKIP  %s\n      %s\n' "$1" "$2"; skip=$((skip + 1)); }
check() { if [ "$2" = "$3" ]; then ok "$1" "$4"; else no "$1" "expected $3, got $2 ($4)"; fi; }

# One vitest case by name: prints "1 passed" or the failure.
one() {
  local out
  out=$(npx vitest run "$2" -t "$3" 2>&1 | grep -E 'Tests +[0-9]' | sed -E 's/\x1b\[[0-9;]*m//g; s/^ *Tests +//; s/ \|.*//')
  case "$out" in
    *failed*|"") no "$1" "$2 › $3: ${out:-no test ran}" ;;
    *) ok "$1" "$2 › $3: $out" ;;
  esac
}

echo "== The live site ($SITE)"
title=$(curl -s -m 15 "$SITE/" | grep -o '<title>[^<]*' | sed 's/<title>//')
check "the site serves the companion and landing" "${title:+yes}" "yes" "title: $title"
health=$(curl -s -m 15 "$SITE/api/health" | jq -c .)
check "the API answers" "$health" '{"ok":true}' "$health"
parsed=$(curl -s -m 30 "$SITE/api/parse" -H 'content-type: application/json' \
  -d '{"text":"1. Add 200 µL buffer P1.\n2. Incubate at 37 °C for 5 min."}' |
  jq -r '"\(.mode) \(.steps | length) steps, canStart \(.canStart), timers \([.steps[].timers[].label] | join(","))"')
check "the API splits and checks a protocol with no key or code" "${parsed#* }" "2 steps, canStart true, timers 5 min" "$parsed"
code=$(curl -s -m 15 -o /dev/null -w '%{http_code}' "$SITE/api/notion/protocol" -H 'content-type: application/json' -d '{}')
check "Notion refuses a phone without the lab code" "$code" "403" "POST /api/notion/protocol -> $code"

echo "== The number guard"
if [ ! -d node_modules ]; then
  sk "guard and run checks" "run npm ci first, then this script again"
else
  one "a number the protocol never gave is blocked" packages/core/src/guard.test.ts "blocks a number the protocol never gave"
  one "a unit swap is blocked and names what the protocol has" packages/core/src/guard.test.ts "blocks a unit swap"
  one "a value moved onto another reagent is blocked" packages/core/src/guard.test.ts "blocks a value moved onto another reagent"
  one "a model step the API returns goes through the same guard" apps/api/src/app.test.ts "guards model steps and blocks an invented number"
  before=$(git status --porcelain eval/ 2>/dev/null)
  result=$(npx tsx scripts/eval.ts 2>/dev/null | grep -o 'Wrong numbers reaching the lens: \*\*[^*]*\*\*[^.]*' | tr -d '*')
  after=$(git status --porcelain eval/ 2>/dev/null)
  if [ -n "$result" ] && [ "$before" = "$after" ]; then
    ok "20 OpenWetWare protocols: no corrupted number reaches the lens" "$result (eval/RESULTS.md reproduced unchanged)"
  else
    no "20 OpenWetWare protocols: no corrupted number reaches the lens" "${result:-eval did not run}; eval/ changed: ${after:-no}"
  fi

  echo "== The run"
  one "a run cannot start while any step is blocked" packages/core/src/runner.test.ts "refuses to start with a blocked step"
  one "the first tap on a timed step starts its timer, the next moves on" packages/core/src/runner.test.ts "starts a step's timer on the first tap"
  one "master mix totals are exact decimals computed by code" packages/core/src/scale.test.ts "multiplies exactly, with no float tail"
  one "the lens draws Greek mu, since the G2 font lacks the micro sign" apps/web/src/glasses/glasses.test.ts "swaps the micro sign"
  one "a forged Notion connection is refused, and the lab's Notion still needs the code" apps/api/src/notion-connect.test.ts "refuses an altered connection"
  one "a run log naming a step the run lacks is refused" apps/api/src/app.test.ts "keeps samples and marks, and refuses a mark"
fi

echo
if [ "$fail" -eq 0 ]; then
  extra=""
  [ "$skip" -gt 0 ] && extra=", $skip skipped"
  echo "ALL CHECKS PASSED ($pass/$((pass + fail)))$extra"
else
  echo "$fail FAILED, $pass passed, $skip skipped"
  exit 1
fi
