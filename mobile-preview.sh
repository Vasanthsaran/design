#!/usr/bin/env bash
set -euo pipefail

root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
frontend_port="${FRONTEND_PORT:-5173}"
backend_port="${BACKEND_PORT:-4000}"

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
  echo "Usage: ./mobile-preview.sh [computer-LAN-IP]"
  echo "Optional environment variables: FRONTEND_PORT, BACKEND_PORT, DATABASE_URL"
  echo "Requires a running development PostgreSQL database and an existing admin account."
  exit 0
fi

for command in node openssl curl; do
  command -v "$command" >/dev/null || { echo "Missing required command: $command" >&2; exit 1; }
done

if [[ ! -f "$root/frontend/node_modules/vite/bin/vite.js" || ! -d "$root/backend/node_modules" ]]; then
  echo "Install the project dependencies before starting mobile preview." >&2
  exit 1
fi

lan_ip="${1:-${LAN_IP:-}}"
if [[ -z "$lan_ip" ]]; then
  lan_ip="$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="src"){print $(i+1); exit}}' || true)"
fi
if [[ -z "$lan_ip" ]]; then
  lan_ip="$(hostname -I 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i ~ /^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$/){print $i; exit}}' || true)"
fi
if [[ ! "$lan_ip" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "Could not detect your IPv4 address. Run ./mobile-preview.sh YOUR_LAN_IP" >&2
  exit 1
fi

if ! (cd "$root/backend" && node --env-file-if-exists=.env -e 'process.exit(process.env.DATABASE_URL ? 0 : 1)'); then
  if [[ ! -t 0 ]]; then
    echo "Set DATABASE_URL or configure backend/.env with your development database." >&2
    exit 1
  fi
  read -rsp "Development PostgreSQL DATABASE_URL: " DATABASE_URL
  echo
  [[ -n "$DATABASE_URL" ]] || { echo "A development database is required." >&2; exit 1; }
  export DATABASE_URL
fi

origin="https://$lan_ip:$frontend_port"
certificate_dir="$(mktemp -d)"
backend_pid=""
frontend_pid=""
cleanup() {
  if [[ -n "$frontend_pid" ]]; then kill "$frontend_pid" 2>/dev/null || true; fi
  if [[ -n "$backend_pid" ]]; then kill "$backend_pid" 2>/dev/null || true; fi
  if [[ -n "$frontend_pid" ]]; then wait "$frontend_pid" 2>/dev/null || true; fi
  if [[ -n "$backend_pid" ]]; then wait "$backend_pid" 2>/dev/null || true; fi
  rm -f -- "$certificate_dir/key.pem" "$certificate_dir/cert.pem"
  rmdir -- "$certificate_dir"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

openssl req -x509 -newkey rsa:2048 -nodes -sha256 -days 1 \
  -subj "/CN=$lan_ip" -addext "subjectAltName=IP:$lan_ip" \
  -keyout "$certificate_dir/key.pem" -out "$certificate_dir/cert.pem" 2>/dev/null

echo "Starting the local API..."
(
  cd "$root/backend"
  export HOST=127.0.0.1 PORT="$backend_port" APP_ORIGIN="$origin" NODE_ENV=development
  exec node --env-file-if-exists=.env src/server.ts
) &
backend_pid=$!

ready=false
for ((attempt=0; attempt<30; attempt++)); do
  if ! kill -0 "$backend_pid" 2>/dev/null; then
    echo "The API failed to start. Check the output above." >&2
    exit 1
  fi
  if curl -fsS --max-time 1 "http://127.0.0.1:$backend_port/api/health" >/dev/null 2>&1; then
    ready=true
    break
  fi
  sleep 1
done
if [[ "$ready" != true ]]; then
  echo "The API or development database is unavailable. Check your database connection." >&2
  exit 1
fi

echo "Starting the HTTPS mobile preview..."
(
  cd "$root/frontend"
  export MOBILE_CERT_DIR="$certificate_dir" MOBILE_FRONTEND_PORT="$frontend_port" MOBILE_BACKEND_PORT="$backend_port"
  exec node --input-type=module -e '
    import { readFileSync } from "node:fs";
    import { createServer } from "vite";
    const dir = process.env.MOBILE_CERT_DIR;
    const server = await createServer({
      server: {
        host: "0.0.0.0",
        port: Number(process.env.MOBILE_FRONTEND_PORT),
        strictPort: true,
        https: {
          key: readFileSync(dir + "/key.pem"),
          cert: readFileSync(dir + "/cert.pem"),
        },
        proxy: { "/api": "http://127.0.0.1:" + process.env.MOBILE_BACKEND_PORT },
      },
    });
    await server.listen();
    server.printUrls();
  '
) &
frontend_pid=$!

ready=false
for ((attempt=0; attempt<20; attempt++)); do
  if ! kill -0 "$frontend_pid" 2>/dev/null; then
    echo "The preview server failed to start." >&2
    exit 1
  fi
  if curl -kfsS --max-time 1 "https://127.0.0.1:$frontend_port/admin.html" >/dev/null 2>&1; then
    ready=true
    break
  fi
  sleep 1
done
if [[ "$ready" != true ]]; then
  echo "The preview server did not become ready." >&2
  exit 1
fi

echo
echo "Connect your phone to the same Wi-Fi network as this computer."
echo "Website: $origin/"
echo "Admin:   $origin/admin.html"
echo "Your browser may ask you to accept the temporary local HTTPS certificate."
echo "Press Ctrl+C to stop both servers."
echo

wait -n "$backend_pid" "$frontend_pid"
