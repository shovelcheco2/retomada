# Retomada

[![Versão](https://img.shields.io/github/v/release/shovelcheco2/retomada?label=vers%C3%A3o)](https://github.com/shovelcheco2/retomada/releases/latest)
[![GNOME](https://img.shields.io/badge/GNOME-50-informational)](#requisitos)
[![Licença](https://img.shields.io/badge/licen%C3%A7a-MIT-green)](LICENSE)

Extensão do GNOME que reabre os apps ao entrar na sessão, com cada janela no
lugar em que estava, como no macOS.

![Tela de encerrar sessão com a opção Reabrir janelas ao entrar novamente](docs/sair.png)

- Opção Reabrir janelas ao entrar novamente na tela de sair
- Cada janela volta no monitor, posição, tamanho e área de trabalho em que estava
- Janelas maximizadas, em tela cheia, minimizadas ou lado a lado voltam assim
- Pastas abertas no Arquivos e abas do Terminal voltam também
- Depois de falta de bateria ou travamento, uma notificação oferece reabrir as janelas

## Como funciona

Ao sair ou desligar, marque a opção: no próximo login os apps abrem de novo,
cada janela no lugar em que estava. A opção continua marcada, ou desmarcada,
nas próximas vezes.

Cada janela volta com a mesma posição, tamanho, área de trabalho e monitor. Se
estava maximizada, em tela cheia ou minimizada, volta assim. Janelas encaixadas
lado a lado pelo Tiling Assistant voltam no mesmo grupo. O Terminal (Ptyxis)
reabre as abas nas pastas em que estavam, e o Arquivos reabre cada janela na
mesma pasta.

Se a sessão terminar sem passar pela tela de sair, por falta de bateria ou
travamento, aparece no login seguinte uma notificação para reabrir as janelas.
Elas voltam como estavam no último salvamento automático, feito a cada 10
segundos.

## Instalação

```bash
curl -fsSL https://raw.githubusercontent.com/shovelcheco2/retomada/main/instalar.sh | bash
```

Depois saia e entre de novo: no Wayland, o GNOME só carrega extensões novas
no login. Rode o mesmo comando para atualizar.

Pelo repositório:

```bash
git clone https://github.com/shovelcheco2/retomada.git
cd retomada
./instalar.sh
```

Desinstalar: `./instalar.sh --remover`, ou
`curl -fsSL https://raw.githubusercontent.com/shovelcheco2/retomada/main/instalar.sh | bash -s -- --remover`.
Os dados em `~/.local/state/retomada` ficam.

### Requisitos

GNOME Shell 50 (Ubuntu 26.04).

## Limitações

- As abas do navegador são restauradas pelo próprio navegador. No Chrome e no
  Brave, ligue **Ao iniciar › Continuar de onde parou**; no Firefox,
  **Abrir janelas e abas anteriores**.
- Para as abas do Terminal voltarem, **Restaurar sessão** precisa estar ligado
  nas preferências do Ptyxis. Com mais de uma janela, só a aba ativa de cada
  uma volta no lugar certo; as outras vão para a janela da frente, porque o
  Ptyxis não diz a qual janela cada aba pertence.
- O Arquivos não abre abas pela linha de comando, então volta só a aba ativa
  de cada janela.
- Programas que estavam rodando no terminal e documentos não salvos não voltam.
- Apps sem arquivo `.desktop` não são salvos.

## Dados

Ficam em `~/.local/state/retomada/`:

| Arquivo | Conteúdo |
| --- | --- |
| `atual.json` | Janelas abertas, salvas a cada 10 segundos quando algo muda |
| `restaurar.json` | Janelas no momento de sair com a opção marcada |
| `restaurado.json` | O último `restaurar.json` usado |
| `sessao.json` | Se a sessão anterior terminou pela tela de sair |
| `config.json` | Última escolha da opção |

Logs: `journalctl --user -b -o cat | grep retomada`

## Créditos

Desenvolvido com auxílio de ferramentas de IA.

## Licença

[MIT](LICENSE)
