#!/bin/zsh
# Start the bundled dashboard from this folder.
cd -- "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.nodebrew/current/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 22.12以上が必要です。導入後、もう一度開いてください。"
  read -r "?Enterで閉じます。"
  exit 1
fi
exec node local-server.js --open
