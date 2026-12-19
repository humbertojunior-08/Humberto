# Bingo IBGS — versão Google Sheets

Tudo fica numa planilha do Google, e o próprio Google publica as telas do jogo de graça.
Não precisa de servidor, Supabase nem computador ligado.

## Jeito rápido: publicar com o clasp (recomendado)

Precisa do [Node.js](https://nodejs.org) instalado e do [Git](https://git-scm.com).
No seu computador, rode:

```bash
git clone -b claude/gracious-faraday-3egysd https://github.com/humbertojunior-08/Humberto.git
cd Humberto/sheets
```

Depois:

- **Windows (PowerShell):** `powershell -ExecutionPolicy Bypass -File publicar.ps1`
- **Mac/Linux:** `bash publicar.sh`

O script:
1. abre a página para você **ligar a API do Apps Script** (uma vez só);
2. pede a **senha do apresentador**;
3. abre o navegador para você **entrar na conta Google** (uma vez só);
4. cria a planilha **Bingo IBGS** no seu Drive, envia os arquivos e publica o app;
5. mostra os **3 links** (jogadores, apresentador e cartaz com QR code).

No fim, abra o link do apresentador **uma vez** e autorize o acesso. Se aparecer
"O Google não verificou este app", clique em **Avançado → Acessar Bingo IBGS** (é o seu próprio script).

Para atualizar depois de mudar algo, é só rodar o script de novo: os links continuam os mesmos.

## Instalação manual, sem clasp (uns 10 minutos, uma vez só)

1. Abra o [Google Sheets](https://sheets.new) e crie uma planilha em branco. Dê o nome **Bingo IBGS**.
2. No menu, vá em **Extensões → Apps Script**.
3. No editor que abrir:
   - Apague o conteúdo de `Código.gs` e cole o conteúdo de [`Code.gs`](Code.gs).
     **Troque a senha** na linha `const PIN = '1234';`.
   - Para cada arquivo abaixo, clique em **+ → HTML**, digite o nome **exatamente** como está
     (sem `.html`, o Google completa) e cole o conteúdo do arquivo correspondente:

     | Nome no Apps Script | Arquivo desta pasta |
     |---|---|
     | `Jogador` | [`Jogador.html`](Jogador.html) |
     | `Apresentador` | [`Apresentador.html`](Apresentador.html) |
     | `Cartaz` | [`Cartaz.html`](Cartaz.html) |
     | `Logo` | [`Logo.html`](Logo.html) |
     | `Qrcode` | [`Qrcode.html`](Qrcode.html) |

     Dica: no GitHub, abra o arquivo e clique no botão **Copy raw file** (ícone de copiar) para
     copiar tudo de uma vez.
   - Clique em **Salvar** (ícone de disquete).
4. Clique em **Implantar → Nova implantação**:
   - Engrenagem ⚙️ → **App da Web**.
   - **Executar como:** Eu.
   - **Quem pode acessar:** **Qualquer pessoa**.
   - Clique em **Implantar** e autorize com sua conta Google. Se aparecer "O Google não verificou
     este app", clique em **Avançado → Acessar Bingo IBGS (não seguro)**. É o seu próprio script.
5. Copie a **URL do app da Web** (termina em `/exec`). Pronto!

## Os links

- **Jogadores:** `URL-DO-APP` (é a URL que você copiou)
- **Apresentador / telão:** `URL-DO-APP?p=host` (pede a senha)
- **Cartaz com QR code para imprimir:** `URL-DO-APP?p=qr`

O QR code aparece também no canto do telão, para quem chegar atrasado.

## Durante o jogo

- A planilha ganha as abas **Jogadores**, **Prêmios** e **Sorteio**, atualizadas a cada mudança.
  A aba oculta `_estado` guarda o jogo: não mexa nela.
- Os celulares atualizam a cada ~2 segundos (não é instantâneo, mas é rápido).
- No painel do apresentador, em ⚙️ Configurações: nome do evento, quantidade de prêmios
  (padrão: 8 de linha ou coluna + 6 de cartela cheia), novo jogo, encerrar e zerar.

## Se mudar o código depois

Depois de editar qualquer arquivo no Apps Script, vá em **Implantar → Gerenciar implantações →
✏️ Editar → Versão: Nova versão → Implantar**. Assim a URL continua a mesma.
