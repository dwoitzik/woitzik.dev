#!/usr/bin/env bash
# Rybbit traffic summary from the self-hosted ClickHouse (status checks).
#   scripts/rybbit-report.sh [days]   default 5
set -euo pipefail
days="${1:-5}"
ssh -o ConnectTimeout=10 root@10.0.20.205 'docker exec -i clickhouse clickhouse-client --multiquery' <<SQL
SELECT toDate(timestamp) d, uniqExact(session_id) sessions, countIf(type='pageview') pv
FROM analytics.events WHERE timestamp > now() - INTERVAL ${days} DAY GROUP BY d ORDER BY d FORMAT PrettyCompact;
SELECT pathname, count() pv FROM analytics.events
WHERE type='pageview' AND timestamp > now() - INTERVAL 1 DAY GROUP BY pathname ORDER BY pv DESC LIMIT 8 FORMAT PrettyCompact;
SELECT domainWithoutWWW(referrer) ref, count() c FROM analytics.events
WHERE type='pageview' AND timestamp > now() - INTERVAL 1 DAY AND referrer != '' GROUP BY ref ORDER BY c DESC LIMIT 6 FORMAT PrettyCompact;
-- Sessions referred by AI assistants, last 30 days (trend line for the status check).
SELECT domainWithoutWWW(referrer) ai_ref, uniqExact(session_id) sessions FROM analytics.events
WHERE type='pageview' AND timestamp > now() - INTERVAL 30 DAY
  AND match(lower(referrer), 'chatgpt|openai|perplexity|claude\\.ai|copilot|gemini|phind|mistral|deepseek')
GROUP BY ai_ref ORDER BY sessions DESC FORMAT PrettyCompact;
SQL
