#!/usr/bin/env bash

set -euo pipefail

cd "$(dirname "$0")/.."

echo "=== SOC Investigator Verification ==="

echo "[1/5] Linting"
npm run lint

echo "[2/5] Automated tests"
npm test

echo "[3/5] TypeScript and production build"
npm run build

echo "[4/5] Dependency security audit"
npm audit

echo "[5/5] Git changes"
git diff --stat
git status --short

echo "=== All automated checks passed ==="
