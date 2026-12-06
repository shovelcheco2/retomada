# Retomada

[![Versão](https://img.shields.io/github/v/release/shovelcheco2/retomada?label=vers%C3%A3o)](https://github.com/shovelcheco2/retomada/releases/latest)
[![GNOME](https://img.shields.io/badge/GNOME-50-informational)](#requisitos)
[![Licença](https://img.shields.io/badge/licen%C3%A7a-MIT-green)](LICENSE)

Extensão do GNOME Shell que replica o "Reabrir janelas ao entrar novamente"
do macOS. Ao sair ou desligar, marque a opção: no próximo login os apps abrem
de novo, cada janela no lugar em que estava.

![Tela de encerrar sessão com a opção Reabrir janelas ao entrar novamente](docs/sair.png)

- Opção na tela de sair, desligar e reiniciar
- Posição, tamanho, área de trabalho e monitor de cada janela
- Janelas maximizadas, em tela cheia e minimizadas
- Janelas lado a lado do Tiling Assistant voltam encaixadas e agrupadas
- Abas do Terminal e janelas do Arquivos voltam nas mesmas pastas
- Se a sessão cair (bateria, travamento), oferece reabrir no login seguinte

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

## Uso

A opção **Reabrir janelas ao entrar novamente** aparece na confirmação de
sair, desligar e reiniciar, e lembra a última escolha. Com ela marcada, o
próximo login abre os apps e recoloca as janelas. Cada janela só aparece
depois de chegar ao lugar dela.

Se a sessão terminar sem passar por essa tela, o login seguinte mostra a
notificação **A sessão anterior terminou de repente**, com o botão
**Reabrir janelas**. Nesse caso vale o estado salvo a cada 10 segundos.

### O que volta

| | |
| --- | --- |
| Apps abertos | Sim |
| Posição, tamanho, área de trabalho, monitor | Sim |
| Maximizada, tela cheia, minimizada | Sim |
| Encaixes e grupos do Tiling Assistant | Sim |
| Várias janelas do mesmo app | Sim, pelo título e pela ordem |
| Abas do Terminal (Ptyxis) | Sim, com **Restaurar sessão** ligado no Ptyxis |
| Pasta de cada janela do Arquivos | Sim, a da aba ativa |
| Abas do navegador | Pelo navegador: **Ao iniciar → Continuar de onde parou** |
| Programas rodando no terminal, documentos não salvos | Não |

Com várias janelas do Terminal, a aba ativa de cada uma volta certa e as
outras vão para a janela da frente, porque o Ptyxis não informa a janela de
cada aba. O Arquivos não abre abas pela linha de comando, então volta só a
aba ativa. Apps sem arquivo `.desktop` não são salvos.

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
