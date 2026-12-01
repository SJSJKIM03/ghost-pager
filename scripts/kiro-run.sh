#!/usr/bin/env bash
# Run Kiro CLI headlessly (V3 harness) and keep an auditable record of the run.
#
#   scripts/kiro-run.sh <slug> [extra kiro-cli chat flags...] < prompt.md
#
# - The prompt is read from stdin and passed to `kiro-cli chat` on stdin.
# - The raw ACP event stream (stream-json) is kept outside the repo (KIRO_RUNS_RAW).
# - A sanitized summary (prompt, tool calls, final answer, metered credits) is written to
#   docs/kiro-runs/NNN-<slug>.md so the build history is reviewable in the repo.
set -uo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
RUNS_RAW="${KIRO_RUNS_RAW:-$HOME/kiroween/kiro-runs}"
slug="${1:?usage: kiro-run.sh <slug> [kiro-cli chat flags...] < prompt}"; shift

mkdir -p "$RUNS_RAW" "$REPO/docs/kiro-runs"
n=$(find "$REPO/docs/kiro-runs" -maxdepth 1 -name '[0-9][0-9][0-9]-*.md' | wc -l)
num="${KIRO_RUN_NUM:-$(printf '%03d' $((n + 1)))}"
# Reserve the number now so a parallel run does not take the same one.
[ -e "$REPO/docs/kiro-runs/$num-$slug.md" ] || echo "(run in progress)" > "$REPO/docs/kiro-runs/$num-$slug.md"
ts=$(TZ=Asia/Seoul date '+%Y%m%d-%H%M%S')
base="$RUNS_RAW/$ts-$num-$slug"

cat > "$base.prompt.md"
start=$(date +%s)
cd "$REPO"
# The Kiro sandbox (.kiro/settings/sandbox.json) blocks writes outside the workspace,
# so npm's cache lives inside the repo (git-ignored) instead of ~/.npm.
export npm_config_cache="$REPO/.npm-cache"
export PW_CHROMIUM_PATH="${PW_CHROMIUM_PATH:-/usr/bin/google-chrome}"
kiro-cli chat --v3 --no-interactive --output-format stream-json "$@" \
  < "$base.prompt.md" > "$base.jsonl" 2> "$base.err"
rc=$?
end=$(date +%s)

python3 -I "$REPO/scripts/kiro-summarize.py" \
  --raw "$base.jsonl" --prompt "$base.prompt.md" --stderr "$base.err" \
  --rc "$rc" --start "$start" --end "$end" --num "$num" --slug "$slug" \
  --args "$*" --repo "$REPO" \
  --out "$REPO/docs/kiro-runs/$num-$slug.md" --ledger "$RUNS_RAW/credits.tsv"
echo "kiro-run: rc=$rc raw=$base.jsonl summary=docs/kiro-runs/$num-$slug.md"
exit "$rc"
