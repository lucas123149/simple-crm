#!/bin/sh
set -e

if [ "${SKIP_MIGRATE:-0}" != "1" ]; then
  python manage.py migrate --noinput
fi

exec "$@"
