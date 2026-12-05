#!/usr/bin/env bash
set -euo pipefail

frontend_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
backend_dir="${frontend_dir}-backend"

if [[ ! -f "${backend_dir}/manage.py" ]]; then
  echo "Backend not found at ${backend_dir}." >&2
  exit 1
fi

cleanup() {
  if [[ -n "${backend_pid:-}" ]]; then
    kill "${backend_pid}" 2>/dev/null || true
    wait "${backend_pid}" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

(cd "${backend_dir}" && exec .venv/bin/python manage.py runserver 127.0.0.1:8000 --noreload) &
backend_pid=$!

cd "${frontend_dir}"
npm run dev
