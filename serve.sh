#!/bin/sh
# ES modules need http, not file://
cd "$(dirname "$0")" && echo "http://localhost:${1:-8080}" && exec python3 -m http.server "${1:-8080}" --bind 127.0.0.1
