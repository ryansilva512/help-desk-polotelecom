#!/usr/bin/env sh
set -eu

case "$S3_BUCKET" in
  ""|*[!a-z0-9.-]*)
    echo "S3_BUCKET contém caracteres inválidos." >&2
    exit 1
    ;;
esac

mc alias set local http://minio:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD"
mc mb --ignore-existing "local/$S3_BUCKET"

if ! mc admin user info local "$S3_ACCESS_KEY" >/dev/null 2>&1; then
  mc admin user add local "$S3_ACCESS_KEY" "$S3_SECRET_KEY"
fi

policy_file="/tmp/polo-desk-policy.json"
sed "s/__BUCKET__/$S3_BUCKET/g" /config/policy.json > "$policy_file"
if ! mc admin policy info local polo-desk-app >/dev/null 2>&1; then
  mc admin policy create local polo-desk-app "$policy_file"
fi
mc admin policy attach local polo-desk-app --user "$S3_ACCESS_KEY"

