# Bingo — cartela cheia

Bingo de cartela cheia em tempo real para qualquer evento. Cada pessoa entra pelo celular,
digita o nome e recebe uma cartela. O apresentador sorteia as bolas num computador ligado ao telão.

## Duas versões

- **Google Sheets (recomendada):** não precisa de servidor. Veja [`sheets/LEIA-ME.md`](sheets/LEIA-ME.md).
- **Servidor Node.js:** para rodar num computador ou servidor próprio (instruções abaixo).

## Como rodar (versão servidor)

Precisa do [Node.js](https://nodejs.org) 18 ou mais novo. Não há dependências para instalar.

```bash
HOST_PIN=4321 npm start
```

- **Jogadores:** `http://SEU-IP:28333/bingo/`
- **Apresentador / telão:** `http://SEU-IP:28333/bingo/host` (pede o PIN)

Variáveis opcionais: `PORT` (padrão 28333), `HOST_PIN` (padrão `1234`, **troque!**),
`DATA_FILE` (onde o jogo é salvo, padrão `state.json`; se o servidor reiniciar, o jogo continua).

No Windows (PowerShell): `$env:HOST_PIN="4321"; npm start`.

Os celulares precisam estar na mesma rede (Wi-Fi) do computador, ou o servidor precisa estar acessível
pela internet (por exemplo, com DDNS e redirecionamento de porta no roteador).

## Regras

- Cartela 5×5 com números de 1 a 75 (B 1–15, I 16–30, N 31–45, G 46–60, O 61–75).
- Ganha quem completar a **cartela cheia** (as 25 casas). Por padrão há 1 prêmio; no painel dá para
  ter 2º, 3º lugar… e também prêmios de **linha ou coluna** (antes da primeira bola).
- O servidor confere as cartelas sozinho a cada bola. Marcar no celular é só para acompanhar.
- Se houver prêmios de linha ou coluna: cada pessoa leva no máximo **um**, mas continua concorrendo à cartela cheia.
- **Empate** (duas ou mais pessoas completam o mesmo prêmio na mesma bola): o apresentador toca em
  "Desempatar", cada empatado tira uma bola e a maior vence (ou ele toca no nome do vencedor de um
  desempate feito ao vivo). Quem perdeu o desempate concorre ao próximo prêmio com a mesma bola.
- Se quem já tem linha ou coluna completar a cartela cheia, escolhe no celular qual presente quer levar.
  Se ficar com a cartela cheia, o presente da linha/coluna vira um lugar a mais na cartela cheia.

## Personalizar

- Logo (opcional): coloque um arquivo `public/logo.png` e ele aparece nas telas.
- Nome do evento: em ⚙️ Configurações, no painel do apresentador.
- Cores: variáveis `--bg`, `--yellow` etc. no topo de `public/index.html` e `public/host.html`,
  e a lista `COL` (cores das letras B-I-N-G-O) no script das duas páginas.
