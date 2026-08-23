#!/usr/bin/env bash
# Build workspace packages and copy their dist output into functions/vendor
# so Firebase can install @otlob/* from paths inside the functions source tree.
set -euo pipefail

FUNCTIONS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ROOT_DIR="$(cd "${FUNCTIONS_DIR}/../.." && pwd)"

echo "[sync:vendor] root=${ROOT_DIR}"
echo "[sync:vendor] functions=${FUNCTIONS_DIR}"

cd "${ROOT_DIR}"
npm run build -w @otlob/core
npm run build -w @otlob/backend

CORE_VENDOR="${FUNCTIONS_DIR}/vendor/otlob-core"
BACKEND_VENDOR="${FUNCTIONS_DIR}/vendor/otlob-backend"

mkdir -p "${CORE_VENDOR}" "${BACKEND_VENDOR}"

rm -rf "${CORE_VENDOR}/dist" "${BACKEND_VENDOR}/dist"
cp -R "${ROOT_DIR}/packages/core/dist" "${CORE_VENDOR}/dist"
cp -R "${ROOT_DIR}/backend/dist" "${BACKEND_VENDOR}/dist"

# Keep vendor package manifests in sync with the scripted dependency layout.
cat > "${CORE_VENDOR}/package.json" <<'EOF'
{
  "name": "@otlob/core",
  "version": "0.1.0",
  "private": true,
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "default": "./dist/index.js"
    }
  }
}
EOF

cat > "${BACKEND_VENDOR}/package.json" <<'EOF'
{
  "name": "@otlob/backend",
  "version": "0.1.0",
  "private": true,
  "main": "dist/catalog-index.js",
  "types": "dist/catalog-index.d.ts",
  "dependencies": {
    "@otlob/core": "file:../otlob-core"
  }
}
EOF

echo "[sync:vendor] synced otlob-core and otlob-backend into vendor/"
