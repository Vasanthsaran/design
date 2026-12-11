#!/usr/bin/env bash
set -euo pipefail

npm --prefix frontend ci --include=dev
npm --prefix backend ci --include=dev
npm --prefix frontend run build
npm --prefix backend run build
