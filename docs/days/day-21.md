# Dia 21: Uma política para 3 agentes

## O que o curso pedia

O curso pedia uma única política de desenvolvimento com agentes para Claude Code, Codex CLI e OpenCode, e um "cérebro
da empresa" em notas que os agentes leem quando precisam. A entrega: um guia de uma página no repositório e 3 tarefas
mergeadas, uma por CLI, com tempo e resultado de cada uma. Fizemos o guia, o `brain/` e as 3 tarefas, mas a tarefa do
Codex foi para o Claude Code headless: o Codex estava sem cota até 2027-01-02.

> **18 de dez** · PRs [#156](https://github.com/arthurjansen-plank/plank-fde-training/pull/156)–[#163](https://github.com/arthurjansen-plank/plank-fde-training/pull/163) · Linear WB-89 a WB-93
>
> Claude Code, Codex e OpenCode agora trabalham com as mesmas regras, servidores e skills,
> escritos no repositório. Uma pasta `brain/` guarda o que continua verdade de uma tarefa
> para outra, e cada tarefa foi para um agente diferente, com tempo medido.

**Conteúdo**

1. [O que construímos](#1-o-que-construímos)
2. [Uma política (WB-89)](#2-uma-política-wb-89)
3. [O cérebro da empresa (WB-90)](#3-o-cérebro-da-empresa-wb-90)
4. [Issues, PRs e 3 agentes (WB-91 a WB-93)](#4-issues-prs-e-3-agentes-wb-91-a-wb-93)
5. [Números](#5-números)
6. [O que aprendemos](#6-o-que-aprendemos)
7. [Em aberto](#7-em-aberto)

---

## 1. O que construímos

| Ticket | O quê                                                                            | Agente                    | PR   |
| ------ | -------------------------------------------------------------------------------- | ------------------------- | ---- |
| WB-89  | Uma política: `AGENTS.md` + `CLAUDE.md`, `.claude/`, `.codex/`, `opencode.jsonc` | Claude Code, interativo   | #156 |
| WB-90  | [O cérebro da empresa](../../brain/README.md): 5 notas, 16 decisões              | Claude Code, interativo   | #157 |
| WB-91  | O formulário de issue de tarefa e o template de PR, com uma seção Session        | Claude Code, headless     | #161 |
| WB-92  | Um teste de que as 3 configs andam juntas                                        | OpenCode, modelo gratuito | #162 |
| WB-93  | [O guia de desenvolvimento com agentes](../agentic-development.md)               | Claude Code, interativo   | #163 |

---

## 2. Uma política (WB-89)

- **`AGENTS.md` é a fonte.** Cada pasta com regras tem um `AGENTS.md` e um
  `CLAUDE.md` de uma linha (`@AGENTS.md`), que o Claude Code lê.
- **O arquivo da raiz tinha 34,5 KB; o Codex lê 32 KB.** O Codex avisou e cortou o
  final. As notas dos módulos foram para `src/AGENTS.md`; a raiz agora tem 16 KB.
- **Os mesmos 5 servidores MCP e 6 skills** nos 3 agentes; `npm run sync:commands`
  escreve os comandos do OpenCode a partir das skills.
- **Segredos negados a todos os agentes:** ler ou editar qualquer arquivo `.env`, exceto
  `.env.example`, e `rm -rf`.

---

## 3. O cérebro da empresa (WB-90)

`brain/README.md` é um índice com uma data de revisão (Reviewed) por nota: o produto, as
decisões (D1 a D16, cada uma com o porquê, o custo e como desfazer), a Fieldstone
Supply, e o estilo de escrita e de código. Uma nota sem revisão por 90 dias é arquivada;
decisões nunca são. Perguntado por que o WorkBot não tem login, o Claude Code respondeu
só com o cérebro e citou a D4.

---

## 4. Issues, PRs e 3 agentes (WB-91 a WB-93)

- **Issues:** um formulário com Goal e Acceptance criteria obrigatórios; issues em branco desligadas.
  As tarefas do dia viraram as issues #158 a #160, fechadas pelos seus PRs.
- **PRs:** Brief (`Closes #`), Plan, Session (uma linha por agente: versão, modelo,
  link ou id) e Checks.
- **Os templates** foram escritos pelo Claude Code headless (`claude -p`, sem shell) em
  30 s por $0.42. O curso dá essa tarefa ao Codex, que estava sem cota até
  2027-01-02.
- **O teste de config** foi escrito pelo OpenCode num modelo gratuito em 234 s. A primeira
  execução falhou, com razão: a config do Codex mergeada no #156 não era TOML válido.

---

## 5. Números

| O quê                                     | Valor                                         |
| ----------------------------------------- | --------------------------------------------- |
| PRs mergeados                             | 5 (#156, #157, #161, #162, #163)              |
| Da branch ao merge                        | 10:06, 7:41, 3:54, 10:30, 4:42                |
| `AGENTS.md` da raiz                       | 34,562 → cerca de 16,000 bytes                |
| Achados de segurança (#156)               | 6: 5 corrigidos, 1 recusado com motivo        |
| Afirmações do cérebro sem apoio no código | 5, todas corrigidas antes do merge            |
| Teste de config                           | 245 linhas do OpenCode → 89 depois da revisão |
| Testes                                    | **993** (990 no Dia 20, + 3)                  |

Medido, não estimado: os tempos vêm de `npm run loop -- report` e das
execuções dos agentes.

---

## 6. O que aprendemos

- **Uma config que ninguém verifica está quebrada.** O arquivo do Codex parecia certo e não era
  TOML; só o teste, que o lê inteiro, viu isso.
- **Um brief fechado roda sozinho.** Os templates levaram 30 s sem conversa;
  o trabalho aberto da política precisou de rodadas de revisão.
- **Confira o que um agente escreve sobre o código.** 5 afirmações no cérebro soavam bem
  e estavam erradas.
- **Limites de tamanho são silenciosos até deixarem de ser.** O corte de 32 KB do Codex teria escondido
  as últimas regras do `AGENTS.md`.

---

## 7. Em aberto

- **O Codex está configurado, não comprovado:** o projeto precisa ser marcado como confiável em
  `~/.codex/config.toml`, e então rodar `codex mcp list` e
  `codex sandbox -P workbot -C . -- cat .env.local` (guia, seção 5).
- **O bloqueio próprio do OpenCode não foi demonstrado:** ele recusou `.env.local` citando o
  `AGENTS.md`, não pelo seu motor de permissões.
- **O servidor MCP do GitHub falha** nos 3 agentes: `GITHUB_PAT` está ausente ou
  malformado no shell.
