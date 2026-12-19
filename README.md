# Bingo IBGS

Bingo em tempo real para os eventos da Igreja Batista Graça Soberana. Cada pessoa entra pelo celular,
digita o nome e recebe uma cartela. O apresentador sorteia as bolas num computador ligado ao telão.

## Como rodar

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
- Prêmios configuráveis no painel: cada **linha**, cada **coluna** e **cartela cheia** (1 a 5 lugares).
- O servidor confere as cartelas sozinho a cada bola. Marcar no celular é só para acompanhar.
- Cada pessoa leva no máximo **uma** linha/coluna, mas continua concorrendo à cartela cheia.
- **Empate** (duas ou mais pessoas completam o mesmo prêmio na mesma bola): o apresentador faz o
  desempate ao vivo e toca no vencedor, ou deixa o sistema sortear.
- Se quem já tem linha/coluna completar a cartela cheia, escolhe no celular qual presente quer levar.
  Se ficar com a cartela cheia, o presente da linha/coluna vira um lugar a mais na cartela cheia.

## Personalizar

- Logo: `public/logo.png`.
- Nome do evento: em ⚙️ Configurações, no painel do apresentador.
- Cores: variáveis `--bg`, `--yellow` etc. no topo de `public/index.html` e `public/host.html`,
  e a lista `COL` (cores das letras B-I-N-G-O) no script das duas páginas.
