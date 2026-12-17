#!/usr/bin/env bash
# Daily status check for woitzik.dev, the YouTube channel and outreach.
# Runs every automated check in one go; the manual steps (mail, deadlines) are listed at the end
# and described in cloud-infrastructure-solutions/sops/statuscheck.md.
#
# Usage: scripts/status-check.sh [--full]
#   --full  also runs the GSC URL inspection for every sitemap URL (needs a fresh build, ~10 min).
#           Without it GSC shows only top queries and pages.
set -uo pipefail
cd "$(dirname "$0")/.."
FULL=${1:-}
SOPS=/home/dw/cloud-infrastructure-solutions/sops
YT_PY=$HOME/.local/share/woitzik-labs/venv/bin/python

h() { printf '\n===== %s =====\n' "$1"; }

h "Site and CI"
curl -s -o /dev/null -w "woitzik.dev: HTTP %{http_code} in %{time_total}s\n" https://woitzik.dev/
gh run list -L 8 --json workflowName,conclusion,status,createdAt,displayTitle \
  -q '.[] | "\(.createdAt[0:16]) \(.status)/\(.conclusion // "-")  \(.workflowName): \(.displayTitle[0:60])"'

h "Content queue (next 5) and checks"
for f in content-queue/blog/*.mdx; do
  printf '%s  %s\n' "$(grep -m1 -oP '^date:\s*"?\K[0-9-]+' "$f")" "$(basename "$f")"
done | sort | head -5
node scripts/check-affiliates.mjs 2>&1 | grep -E 'warning|~|consistent|ERROR|✗' || true
node scripts/report-stale-articles.mjs 2>&1 | grep -E 'Published|touch|Past the' || true

h "Traffic, last 7 days (Rybbit)"
scripts/rybbit-report.sh 7 2>&1 || echo "rybbit-report failed (ClickHouse on 10.0.20.205 reachable?)"

h "Search Console"
if [ "$FULL" = "--full" ]; then
  npm run build >/dev/null 2>&1 && ~/.venvs/gsc/bin/python scripts/gsc-report.py 2>&1 | tr '\r' '\n' | grep -v '^inspected'
else
  ~/.venvs/gsc/bin/python scripts/gsc-report.py --no-inspect 2>&1
fi

h "dev.to comments without my reply"
python3 scripts/devto-comments.py 2>&1 | sed -n '/Open (no reply/,$p;/Error/p'

h "GitHub: open issues and PRs by other people"
gh search issues --owner dwoitzik --state open --json repository,title,author,createdAt -L 30 \
  -q '.[] | select(.author.login != "dwoitzik" and (.author.login | test("renovate|dependabot") | not)) | "\(.createdAt[0:10]) \(.repository.name) @\(.author.login): \(.title)"'
gh search prs --owner dwoitzik --state open --json repository,title,author,createdAt -L 30 \
  -q '.[] | select(.author.login != "dwoitzik" and (.author.login | test("renovate|dependabot") | not)) | "\(.createdAt[0:10]) \(.repository.name) @\(.author.login): \(.title)"'
gh repo list dwoitzik --visibility public --json name,stargazerCount -q '[.[] | select(.stargazerCount > 0) | "\(.name) ★\(.stargazerCount)"] | join(", ")'

h "YouTube comments (new since last run)"
if curl -s -o /dev/null 127.0.0.1:9222/json/version; then
  "$YT_PY" "$SOPS/youtube/tools/yt_comments.py" 2>&1 | grep -E 'NEW|new thread|^      ' -B0 || true
else
  echo "Chromium with the Studio profile is not running on 127.0.0.1:9222. Start it (see sops/youtube/PLAN.md) and rerun:"
  echo "  $YT_PY $SOPS/youtube/tools/yt_comments.py"
fi

h "Manual steps"
cat <<'EOF'
1. Gmail: editor replies by subject AND publisher domains (query in sops/statuscheck.md). Never Brunata mail.
2. Deadlines and follow-ups: sops/statuscheck.md, section "Termine". Report anything due within 7 days.
3. Draft replies for every open comment (dev.to, YouTube); David posts or approves.
EOF
