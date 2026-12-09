#!/usr/bin/env bash
# Non-destructive Ubuntu VPS installer & service setup for BriefReady.
# SAFETY GUARANTEES:
#   - NEVER kills, restarts, or modifies any existing services, Nginx configs, Docker containers, or PM2 apps.
#   - Inspects listening TCP ports first (`ss -tulnH`) and automatically selects FREE ports.
#   - Runs under an unprivileged non-root user account when present (preserving existing CLI auth).
#   - Caps build heap (640M) & runtime systemd MemoryMax so existing services on a 4 GB VPS stay safe.

set -euo pipefail

APP_DIR="${APP_DIR:-/opt/briefready}"
if [[ -z "${RUN_USER:-}" ]]; then
  if [[ -n "${SUDO_USER:-}" && "${SUDO_USER}" != "root" ]]; then
    RUN_USER="$SUDO_USER"
  else
    RUN_USER="$(awk -F: '$3 >= 1000 && $3 < 60000 && $7 !~ /(nologin|false)/ {print $1; exit}' /etc/passwd || true)"
    RUN_USER="${RUN_USER:-root}"
  fi
fi
TARGET_HOME="$(getent passwd "$RUN_USER" | cut -d: -f6)"
BACKEND_PORT="${BACKEND_PORT:-}"
FRONTEND_PORT="${FRONTEND_PORT:-}"
OPENCODE_PORT="${OPENCODE_PORT:-}"

is_port_free() {
  local port="$1"
  ! ss -tulnH | awk '{print $5}' | grep -qE "[:.]${port}$"
}

pick_free_port() {
  local preferred="$1"
  local fallback_start="$2"
  if [[ -n "$preferred" ]] && is_port_free "$preferred"; then
    echo "$preferred"
    return 0
  fi
  for p in $(seq "$fallback_start" $((fallback_start + 50))); do
    if is_port_free "$p"; then
      echo "$p"
      return 0
    fi
  done
  echo "ERROR: No free port found near $fallback_start" >&2
  exit 1
}

echo "=== [1/6] Checking current system load & listening ports (read-only) ==="
free -h
echo "Running BriefReady services as user: $RUN_USER ($TARGET_HOME)"
ss -tulpn | head -n 40 || true

OPENCODE_PORT=$(pick_free_port "${OPENCODE_PORT:-4096}" 4096)
BACKEND_PORT=$(pick_free_port "${BACKEND_PORT:-8090}" 8090)
FRONTEND_PORT=$(pick_free_port "${FRONTEND_PORT:-3090}" 3090)

echo "Selected FREE ports -> OpenCode: $OPENCODE_PORT | FastAPI: $BACKEND_PORT | Next.js: $FRONTEND_PORT"

echo "=== [2/6] Checking OS prerequisites (without touching running services) ==="
if ! command -v python3 >/dev/null 2>&1 || ! command -v curl >/dev/null 2>&1; then
  apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq python3 python3-venv python3-pip curl git
fi

if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq nodejs
fi

echo "=== [3/6] Installing OpenCode v2 & Antigravity CLI for $RUN_USER (if missing) ==="
if [[ ! -x "$TARGET_HOME/.opencode/bin/opencode" ]] && [[ ! -x "$TARGET_HOME/.local/bin/opencode" ]]; then
  su - "$RUN_USER" -c 'curl -fsSL https://opencode.ai/v2/install | bash' || echo "WARN: OpenCode install skipped"
fi

if [[ ! -x "$TARGET_HOME/.local/bin/agy" ]]; then
  su - "$RUN_USER" -c 'curl -fsSL https://antigravity.google/cli/install.sh | bash' || echo "WARN: agy install skipped"
fi

OPENCODE_BIN="$(su - "$RUN_USER" -c 'export PATH="$HOME/.local/bin:$HOME/.opencode/bin:$PATH"; command -v opencode || true')"
AGY_BIN="$(su - "$RUN_USER" -c 'export PATH="$HOME/.local/bin:$HOME/.opencode/bin:$PATH"; command -v agy || true')"
OPENCODE_BIN="${OPENCODE_BIN:-$TARGET_HOME/.opencode/bin/opencode}"
AGY_BIN="${AGY_BIN:-$TARGET_HOME/.local/bin/agy}"

echo "=== [4/6] Building BriefReady inside $APP_DIR ==="
mkdir -p "$APP_DIR"
chown -R "$RUN_USER:$RUN_USER" "$APP_DIR"

su - "$RUN_USER" -c "
  set -euo pipefail
  cd '$APP_DIR'
  if [[ ! -d .venv ]]; then
    python3 -m venv .venv
  fi
  .venv/bin/pip install -q --upgrade pip
  .venv/bin/pip install -q -r requirements.txt

  npm ci --no-audit --no-fund || npm install --no-audit --no-fund
  NEXT_TELEMETRY_DISABLED=1 NODE_OPTIONS='--max-old-space-size=640' BACKEND_ORIGIN='http://127.0.0.1:$BACKEND_PORT' npm run build
"

if [[ ! -f "$APP_DIR/.env" ]]; then
  OPENCODE_PASS="$(python3 -c 'import secrets; print(secrets.token_urlsafe(18))')"
  BRIDGE_SEC="$(python3 -c 'import secrets; print(secrets.token_urlsafe(24))')"
  cat > "$APP_DIR/.env" <<EOF
PRIMARY_PROVIDER=agy_cli
ENABLE_AGY_CLI=true
AGY_BIN=$AGY_BIN
AGY_CLI_MODE=pool
AGY_EFFORT=low
AGY_MODEL=gemini-4-hydrogen-low
AGY_USE_JSON_SCHEMA=false
AGY_PREWARM_PING=true
AGY_POOL_MAX_TURNS=30

FALLBACK_PROVIDER=opencode
ENABLE_OPENCODE_CLI=true
OPENCODE_BIN=$OPENCODE_BIN
OPENCODE_SERVER_URL=http://127.0.0.1:$OPENCODE_PORT
OPENCODE_PASSWORD=$OPENCODE_PASS
OPENCODE_MODEL=opencode/hy4-flash-free
OPENCODE_TRANSPORT=auto

BACKUP_PROVIDER=agy_cli
BACKUP_MODEL=gemini-4-hydrogen-low

ENABLE_LOCAL_BRIDGE=false
BRIDGE_REQUIRE_LISTENER=true
BRIDGE_SECRET=$BRIDGE_SEC
BRIDGE_TIMEOUT_SECONDS=25

CLI_TIMEOUT_SECONDS=35
CLI_COMPACT_PROMPT=true
EOF
  chown "$RUN_USER:$RUN_USER" "$APP_DIR/.env"
  chmod 600 "$APP_DIR/.env"
fi

echo "=== [5/6] Writing isolated systemd units (user=$RUN_USER, localhost-bound, memory-capped) ==="
cat > /etc/systemd/system/briefready-opencode.service <<EOF
[Unit]
Description=BriefReady OpenCode Serve Daemon
After=network.target

[Service]
Type=simple
User=$RUN_USER
Group=$RUN_USER
WorkingDirectory=$APP_DIR/backend
Environment=HOME=$TARGET_HOME
Environment=PATH=$TARGET_HOME/.local/bin:$TARGET_HOME/.opencode/bin:/usr/local/bin:/usr/bin:/bin
EnvironmentFile=$APP_DIR/.env
ExecStart=$OPENCODE_BIN serve --hostname 127.0.0.1 --port $OPENCODE_PORT
Restart=always
RestartSec=3
MemoryMax=512M

[Install]
WantedBy=multi-user.target
EOF

cat > /etc/systemd/system/briefready-backend.service <<EOF
[Unit]
Description=BriefReady FastAPI Backend
After=network.target briefready-opencode.service

[Service]
Type=simple
User=$RUN_USER
Group=$RUN_USER
WorkingDirectory=$APP_DIR
Environment=HOME=$TARGET_HOME
Environment=PATH=$TARGET_HOME/.local/bin:$TARGET_HOME/.opencode/bin:/usr/local/bin:/usr/bin:/bin
EnvironmentFile=$APP_DIR/.env
ExecStart=$APP_DIR/.venv/bin/uvicorn api.index:app --host 127.0.0.1 --port $BACKEND_PORT
Restart=always
RestartSec=3
MemoryHigh=540M
MemoryMax=640M

[Install]
WantedBy=multi-user.target
EOF

cat > /etc/systemd/system/briefready-frontend.service <<EOF
[Unit]
Description=BriefReady Next.js Production Frontend
After=network.target briefready-backend.service

[Service]
Type=simple
User=$RUN_USER
Group=$RUN_USER
WorkingDirectory=$APP_DIR
Environment=HOME=$TARGET_HOME
Environment=NODE_ENV=production
Environment=NEXT_TELEMETRY_DISABLED=1
Environment=PORT=$FRONTEND_PORT
Environment=BACKEND_ORIGIN=http://127.0.0.1:$BACKEND_PORT
ExecStart=/usr/bin/env npx next start -H 127.0.0.1 -p $FRONTEND_PORT
Restart=always
RestartSec=3
MemoryMax=512M

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now briefready-opencode.service briefready-backend.service briefready-frontend.service

echo "=== [6/6] Deployment complete! Existing services untouched. ==="
echo "Local VPS endpoints:"
echo "  OpenCode Serve : http://127.0.0.1:$OPENCODE_PORT"
echo "  FastAPI Health : http://127.0.0.1:$BACKEND_PORT/api/health"
echo "  Next.js UI     : http://127.0.0.1:$FRONTEND_PORT"
