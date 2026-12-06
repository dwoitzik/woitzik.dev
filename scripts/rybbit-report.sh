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
SQL
