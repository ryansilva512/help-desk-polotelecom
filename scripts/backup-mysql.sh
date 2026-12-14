#!/usr/bin/env sh
set -eu

backup_dir="${BACKUP_DIR:-./backups}"
retention_days="${BACKUP_RETENTION_DAYS:-14}"
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
database="${MYSQL_DATABASE:-polo_desk}"
backup_user="${BACKUP_MYSQL_USER:?Defina BACKUP_MYSQL_USER}"
backup_password="${BACKUP_MYSQL_PASSWORD:?Defina BACKUP_MYSQL_PASSWORD}"
backup_file="${backup_dir}/${database}-${timestamp}.sql.gz"

mkdir -p "$backup_dir"
umask 077

docker compose -f compose.prod.yml exec -T \
  -e MYSQL_PWD="$backup_password" mysql \
  mysqldump --user="$backup_user" --single-transaction --quick --routines --triggers --events --no-tablespaces \
  --set-gtid-purged=OFF --hex-blob --default-character-set=utf8mb4 "$database" \
  | gzip -9 > "$backup_file"

gzip -t "$backup_file"
find "$backup_dir" -type f -name "${database}-*.sql.gz" -mtime "+$retention_days" -delete
printf '%s\n' "$backup_file"
