#!/usr/bin/env bash
# Publica o Bingo IBGS no Google Apps Script usando o clasp.
# Uso (Mac/Linux, dentro da pasta sheets):   bash publicar.sh
set -euo pipefail
cd "$(dirname "$0")"
clasp() { npx -y @google/clasp@3 "$@"; }
abrir() { (command -v open >/dev/null && open "$1") || (command -v xdg-open >/dev/null && xdg-open "$1") || true; }

echo; echo "== Bingo IBGS: publicação no Google =="; echo
echo "1) Confira se a API do Apps Script está LIGADA na sua conta:"
echo "   https://script.google.com/home/usersettings"
abrir https://script.google.com/home/usersettings
read -rp "   Depois de ligar, aperte Enter " _

read -rp "2) Escolha a senha (PIN) do apresentador (só letras e números): " PIN
[[ "$PIN" =~ ^[A-Za-z0-9]{3,20}$ ]] || { echo "PIN inválido: use de 3 a 20 letras ou números."; exit 1; }
sed -i.bak "s/const PIN = '[^']*';/const PIN = '$PIN';/" Code.gs && rm -f Code.gs.bak

[ -f "$HOME/.clasprc.json" ] || { echo "3) Entre na sua conta Google no navegador..."; clasp login; }

if [ ! -f .clasp.json ]; then
  echo "4) Criando a planilha \"Bingo IBGS\" e o projeto do Apps Script..."
  BAK=$(mktemp -d); cp ./*.gs ./*.html appsscript.json "$BAK"/
  clasp create-script --type sheets --title "Bingo IBGS" --rootDir .
  rm -f ./*.js                  # arquivos vazios que o Google cria
  cp "$BAK"/* .                 # mantém os nossos arquivos
fi

echo "5) Enviando os arquivos..."
clasp push -f

echo "6) Publicando o app da Web..."
if [ -f .deployment-id ]; then
  ID=$(cat .deployment-id)
  clasp create-deployment -i "$ID" -d "Bingo IBGS"
else
  OUT=$(clasp create-deployment -d "Bingo IBGS"); echo "$OUT"
  ID=$(grep -oE 'AKfy[A-Za-z0-9_-]+' <<<"$OUT" | head -1)
  [ -n "$ID" ] || { echo "Não achei o ID da implantação na saída acima."; exit 1; }
  echo "$ID" > .deployment-id
fi

URL="https://script.google.com/macros/s/$ID/exec"
echo; echo "== PRONTO! =="
echo "Jogadores:     $URL"
echo "Apresentador:  $URL?p=host   (PIN: $PIN)"
echo "Cartaz QR:     $URL?p=qr"
echo; echo "IMPORTANTE: abra o link do apresentador UMA vez e autorize o acesso (só você precisa fazer isso)."
echo 'Se aparecer "O Google não verificou este app": Avançado > Acessar Bingo IBGS.'
abrir "$URL?p=host"
