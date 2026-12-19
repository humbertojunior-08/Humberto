# Publica o Bingo IBGS no Google Apps Script usando o clasp.
# Uso (PowerShell, dentro da pasta sheets):   powershell -ExecutionPolicy Bypass -File publicar.ps1
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$clasp = 'npx -y @google/clasp@3'
$utf8 = New-Object System.Text.UTF8Encoding($false)

Write-Host "`n== Bingo IBGS: publicação no Google ==`n" -ForegroundColor Yellow
Write-Host '1) Confira se a API do Apps Script está LIGADA na sua conta:'
Write-Host '   https://script.google.com/home/usersettings'
Start-Process 'https://script.google.com/home/usersettings'
Read-Host '   Depois de ligar, aperte Enter'

# senha do apresentador
$pin = Read-Host '2) Escolha a senha (PIN) do apresentador (só letras e números)'
if ($pin -notmatch '^[A-Za-z0-9]{3,20}$') { throw 'PIN inválido: use de 3 a 20 letras ou números.' }
$code = [IO.File]::ReadAllText("$PSScriptRoot\Code.gs", $utf8) -replace "const PIN = '[^']*';", "const PIN = '$pin';"
[IO.File]::WriteAllText("$PSScriptRoot\Code.gs", $code, $utf8)

# login (só na primeira vez)
if (-not (Test-Path "$env:USERPROFILE\.clasprc.json")) {
  Write-Host '3) Entre na sua conta Google na janela do navegador que vai abrir...'
  Invoke-Expression "$clasp login"
}

# cria a planilha + projeto (só na primeira vez)
if (-not (Test-Path '.clasp.json')) {
  Write-Host '4) Criando a planilha "Bingo IBGS" e o projeto do Apps Script...'
  $bak = Join-Path $env:TEMP ('bingo-bak-' + [guid]::NewGuid())
  New-Item -ItemType Directory $bak | Out-Null
  Copy-Item *.gs, *.html, appsscript.json $bak
  Invoke-Expression "$clasp create-script --type sheets --title 'Bingo IBGS' --rootDir ."
  Get-ChildItem *.js | Remove-Item            # arquivos vazios que o Google cria
  Copy-Item "$bak\*" . -Force                  # mantém os nossos arquivos
}

Write-Host '5) Enviando os arquivos...'
Invoke-Expression "$clasp push -f"

Write-Host '6) Publicando o app da Web...'
if (Test-Path '.deployment-id') {
  $id = (Get-Content '.deployment-id').Trim()
  Invoke-Expression "$clasp create-deployment -i $id -d 'Bingo IBGS'"
} else {
  $out = Invoke-Expression "$clasp create-deployment -d 'Bingo IBGS'" | Out-String
  Write-Host $out
  $m = [regex]::Match($out, 'AKfy[\w-]+')
  if (-not $m.Success) { throw 'Não achei o ID da implantação na saída acima.' }
  $id = $m.Value
  Set-Content '.deployment-id' $id
}

$url = "https://script.google.com/macros/s/$id/exec"
Write-Host "`n== PRONTO! ==" -ForegroundColor Green
Write-Host "Jogadores:     $url"
Write-Host "Apresentador:  $url`?p=host   (PIN: $pin)"
Write-Host "Cartaz QR:     $url`?p=qr"
Write-Host "`nIMPORTANTE: abra o link do apresentador UMA vez e autorize o acesso (só você precisa fazer isso)."
Write-Host 'Se aparecer "O Google não verificou este app": Avançado > Acessar Bingo IBGS.'
Start-Process "$url`?p=host"
