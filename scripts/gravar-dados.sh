#!/usr/bin/env bash
# Grava arquivos de dados públicos na main a partir de uma rotina do GitHub. Uso: gravar-dados.sh "mensagem" arquivo...
set -euo pipefail
msg="$1"; shift
git add "$@"
if git diff --cached --quiet; then echo "Sem mudanças"; exit 0; fi
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git commit -m "$msg"
for i in 1 2 3 4 5; do
  if git pull --rebase origin main && git push origin HEAD:main; then exit 0; fi
  sleep $((i * 6))
done
exit 1
