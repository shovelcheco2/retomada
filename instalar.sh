#!/usr/bin/env bash
# Uso: ./instalar.sh            instala ou atualiza
#      ./instalar.sh --remover  desinstala
set -euo pipefail

UUID="retomada@shovelcheco2.github.io"
RAW="https://raw.githubusercontent.com/shovelcheco2/retomada/main"
FILES=(extension.js metadata.json nautilus.js ptyxis.js restore.js snapshot.js tilingAssistant.js util.js)
DEST="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$UUID"
STATE="${XDG_STATE_HOME:-$HOME/.local/state}/retomada"

set_enabled() {
  local list
  list="$(python3 - "$1" "$UUID" "$(gsettings get org.gnome.shell enabled-extensions)" <<'PY'
import ast, sys
mode, uuid, cur = sys.argv[1], sys.argv[2], sys.argv[3].removeprefix("@as ")
print([u for u in ast.literal_eval(cur) if u != uuid] + ([uuid] if mode == "on" else []))
PY
)"
  gsettings set org.gnome.shell enabled-extensions "$list"
}

if [[ "${1:-}" == "--remover" ]]; then
  gnome-extensions disable "$UUID" 2>/dev/null || true
  set_enabled off
  rm -rf "$DEST"
  echo "Retomada removida. Os dados em $STATE foram mantidos."
  exit 0
fi

version="$(gnome-shell --version 2>/dev/null | grep -oE '[0-9]+' | head -1 || true)"
if [[ "$version" != "50" ]]; then
  echo "Esta versão é para o GNOME Shell 50 (encontrado: ${version:-nenhum})." >&2
  exit 1
fi

SRC="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd || true)"
if [[ ! -f "$SRC/metadata.json" ]]; then
  SRC="$(mktemp -d)"
  trap 'rm -rf "$SRC"' EXIT
  for f in "${FILES[@]}"; do
    curl -fsSL -o "$SRC/$f" "$RAW/$f"
  done
fi

updating=false
[[ -d "$DEST" ]] && updating=true
for f in "${FILES[@]}"; do
  install -Dm644 "$SRC/$f" "$DEST/$f"
done
gnome-extensions enable "$UUID" 2>/dev/null || set_enabled on

if $updating; then
  echo "Retomada atualizada. A versão nova vale a partir do próximo login."
else
  echo "Retomada instalada. Saia e entre de novo na sessão para ativar."
fi
