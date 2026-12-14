#!/usr/bin/env sh
set -eu

if [ "$#" -ne 1 ] || [ ! -f "$1" ]; then
  echo "Uso: scripts/test-restore.sh backups/arquivo.sql.gz" >&2
  exit 2
fi

backup_file="$1"
restore_database="${RESTORE_DATABASE:-polo_desk_restore_test}"
restore_password="${RESTORE_ROOT_PASSWORD:-restore_test_only}"
compose="docker compose -f compose.restore.yml"

gzip -t "$backup_file"
$compose down -v --remove-orphans >/dev/null 2>&1 || true
trap '$compose down -v --remove-orphans >/dev/null 2>&1 || true' EXIT INT TERM
$compose up -d --wait mysql-restore
gzip -dc "$backup_file" | $compose exec -T \
  -e MYSQL_PWD="$restore_password" mysql-restore \
  mysql --user=root --default-character-set=utf8mb4 "$restore_database"

table_count="$($compose exec -T \
  -e MYSQL_PWD="$restore_password" mysql-restore \
  mysql --batch --skip-column-names --user=root \
  --execute="SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='${restore_database}'")"

if [ "$table_count" -lt 38 ]; then
  echo "Restauração incompleta: somente ${table_count} tabelas encontradas." >&2
  exit 1
fi

migration_count="$($compose exec -T -e MYSQL_PWD="$restore_password" mysql-restore \
  mysql --batch --skip-column-names --user=root "$restore_database" \
  --execute="SELECT COUNT(*) FROM __drizzle_migrations")"
trigger_count="$($compose exec -T -e MYSQL_PWD="$restore_password" mysql-restore \
  mysql --batch --skip-column-names --user=root \
  --execute="SELECT COUNT(*) FROM information_schema.triggers WHERE trigger_schema='${restore_database}' AND trigger_name IN ('trg_ticket_events_no_update','trg_ticket_events_no_delete','trg_audit_logs_no_update','trg_audit_logs_no_delete')")"
critical_count="$($compose exec -T -e MYSQL_PWD="$restore_password" mysql-restore \
  mysql --batch --skip-column-names --user=root \
  --execute="SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='${restore_database}' AND table_name IN ('users','organizations','tickets','ticket_events','sla_instances','audit_logs')")"

if [ "$migration_count" -lt 2 ] || [ "$trigger_count" -ne 4 ] || [ "$critical_count" -ne 6 ]; then
  echo "Restauração sem integridade estrutural: migrations=${migration_count}, triggers=${trigger_count}, tabelas críticas=${critical_count}." >&2
  exit 1
fi

echo "Restauração validada: ${table_count} tabelas, ${migration_count} migrations e ${trigger_count} triggers em ${restore_database}."
