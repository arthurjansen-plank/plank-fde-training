# Dia 27: Um sistema de tickets pelo servidor MCP do fornecedor

## O que o curso pedia

O curso pedia que o WorkBot falasse com um sistema que o cliente já usa, e que a rota fosse escolhida com evidência:
o servidor MCP do próprio fornecedor, uma plataforma de integração (Composio, Nango) ou código nosso. A entrega: um
cliente MCP, uma cópia dos tickets no Postgres atualizada sozinha, 3 ferramentas para o chat que escrevem uma vez só por
chave, e um documento que compara as 3 rotas, cada número marcado como medido, da documentação ou desconhecido.
Escolhemos o servidor MCP do GitHub (issues), com a sincronização feita aqui.

> **28 de dez** · PRs [#361](https://github.com/arthurjansen-plank/plank-fde-training/pull/361)–[#378](https://github.com/arthurjansen-plank/plank-fde-training/pull/378) · Linear WB-147 a WB-152
>
> O código foi feito pela frota (F70 a F75, 6 PRs) a partir de briefs; o resto foi preparo, revisão e as checagens ao
> vivo. Conectar ao servidor do GitHub leva menos de 1 s, e uma página de 100 issues outro meio segundo. No chat, o
> WorkBot procurou, abriu o ticket #2 e, pedido de novo com a mesma chave, devolveu o mesmo #2. D21 registra a escolha.

**Conteúdo**

1. [O que construímos](#1-o-que-construímos)
2. [A conexão (WB-147)](#2-a-conexão-wb-147)
3. [A cópia dos tickets (WB-148)](#3-a-cópia-dos-tickets-wb-148)
4. [Uma escrita por chave (WB-149, WB-151, WB-152)](#4-uma-escrita-por-chave-wb-149-wb-151-wb-152)
5. [As 3 rotas comparadas (WB-150)](#5-as-3-rotas-comparadas-wb-150)
6. [Números](#6-números)
7. [O que aprendemos](#7-o-que-aprendemos)
8. [Em aberto](#8-em-aberto)

---

## 1. O que construímos

| Ticket | O quê                                                                                                          | PRs              |
| ------ | -------------------------------------------------------------------------------------------------------------- | ---------------- |
| WB-147 | `src/lib/mcp.ts` (o cliente MCP), `src/lib/github.ts` e `npm run github:probe`                                 | #362, #364, #378 |
| WB-148 | As tabelas `tickets` e `syncs`, `pullTickets`, a função Inngest a cada 15 min, `/admin/tickets`                | #367, #371, #372 |
| WB-151 | `once(kind, key, write, find)` em `src/lib/filings.ts` e a tabela `filings`                                    | #374             |
| WB-152 | `find_ticket`, `file_ticket` e `comment_on_ticket` no chat do terminal; os evals rodam quando `github.ts` muda | #375, #377, #378 |
| WB-149 | O ticket das 2 partes acima, provado no chat                                                                   | #374, #377       |
| WB-150 | `docs/integrations.md`, D21, a arquitetura                                                                     | #378             |

Também: #361 fez o `/linear-issue` criar sub-issues só quando um ticket não cabe em um PR de 2 horas, e #370 guardou
os briefs F71 a F75.

## 2. A conexão (WB-147)

Antes de qualquer código de produto, `npm run github:probe` testou a rota: conecta em
`https://api.githubcopilot.com/mcp/` com o token, lista as ferramentas (11, só o conjunto `issues`), lê uma página de
issues e tenta um token falso. O token falso volta como "unauthorized: token authentication failed" antes de qualquer
ferramenta rodar, que é o que acontece quando um token vence.

O probe nunca tinha rodado de verdade: o `tsx` compila `cli/` para CommonJS, sem `await` no topo, e o script falhava
antes de conectar. Os testes passavam porque testam o cliente numa conexão em memória, não o script. #378 corrigiu.

## 3. A cópia dos tickets (WB-148)

O chat não pergunta ao GitHub a cada busca: lê uma cópia no Postgres. `pullTickets` pede só o que mudou desde o último
`updated_at` guardado, 100 por página, e grava cada issue (upsert). Uma função Inngest faz isso a cada 15 minutos e
quando alguém aperta Sync now, uma execução por vez (`concurrency: 1`), com 3 tentativas. Sem token nem repositório,
ela não faz nada e a página diz como configurar.

Ao vivo, depois do Sync now: o repositório `workbot-tickets`, 2 tickets, "2 changes": o #2 aberto (o do chat) e o #1
fechado (o do teste ao vivo).

## 4. Uma escrita por chave (WB-149, WB-151, WB-152)

O modelo vê 3 ferramentas, não as 11 do GitHub, com nomes do WorkBot: `find_ticket` lê a cópia, `file_ticket` abre um
ticket e `comment_on_ticket` comenta. As 2 que escrevem pedem uma chave e um `dry_run`, e terminam o texto com
`Filed by WorkBot (<chave>).`, para quem estiver no GitHub saber de onde veio. Nenhuma fecha, reatribui ou apaga.

`once` reserva a chave numa linha de `filings` antes de escrever. A mesma chave de novo devolve o primeiro resultado;
uma reserva sem resultado depois de 5 minutos, ou uma escrita cuja resposta se perdeu, é procurada no GitHub pela linha
de assinatura antes de escrever outra vez.

No chat do terminal (`npm run chat`):

```text
⚙ find_ticket {"words":"VPN Lisbon"} → No ticket matched "VPN Lisbon".
⚙ file_ticket {"title":"VPN drops every hour at Lisbon office", …} → The ticket was made: ticket #2, …/issues/2
(de novo, mesma chave REQ-2701)
⚙ file_ticket {…} → The ticket was already made: ticket #2, …/issues/2
```

A última linha do #2 é `Filed by WorkBot (REQ-2701).`. O teste ao vivo abre, repete, comenta e fecha um ticket em 7 s.

## 5. As 3 rotas comparadas (WB-150)

`docs/integrations.md` compara as rotas em 7 perguntas. O servidor do GitHub foi medido; Composio e Nango vêm da
documentação deles, porque cada um pede uma conta, e o que a documentação não diz ficou "unknown".

| Pergunta                   | Servidor do GitHub                     | Composio (docs)                         | Nango (docs)                 |
| -------------------------- | -------------------------------------- | --------------------------------------- | ---------------------------- |
| Até a primeira chamada     | cerca de 2 s a partir de um token      | desconhecido                            | desconhecido                 |
| Login por pessoa           | nenhum: um token, tudo em nome do dono | OAuth gerenciado, uma conta por usuário | OAuth gerenciado por conexão |
| Quem define as ferramentas | o fornecedor; as 3 nossas por cima     | o catálogo deles                        | nós, em TypeScript           |
| Cópia sincronizada         | nossa, 287 linhas                      | nenhuma                                 | é o produto principal        |

A escolha (D21): o servidor do próprio fornecedor quando existe, com a sincronização feita aqui; uma plataforma para o
resto. Uma plataforma volta quando for preciso sincronizar um sistema que ninguém quer manter (Nango), ou quando cada
pessoa precisar entrar com a própria conta (Composio). Ficaram de fora: um CRM pelo Composio, lembretes por calendário
e o login de cada pessoa, que espera contas no próprio WorkBot (D4).

## 6. Números

| O quê                                            | Valor                             |
| ------------------------------------------------ | --------------------------------- |
| Conectar ao servidor do GitHub                   | 0.7–0.8 s                         |
| Listar as ferramentas (11)                       | 0.4–0.5 s                         |
| Uma página de issues                             | 0.5–0.8 s                         |
| Teste ao vivo (abrir, repetir, comentar, fechar) | 7.2 s                             |
| Tarefas da frota                                 | 6 (F70 a F75), 6 PRs              |
| Ferramentas que o modelo vê                      | 3 das 11 do GitHub                |
| Tabelas novas                                    | 3 (`tickets`, `syncs`, `filings`) |
| Testes                                           | 1,316 → 1,371                     |

## 7. O que aprendemos

- **Um script testado só por dentro pode nunca ter rodado.** Os testes do cliente MCP passavam numa conexão em memória
  enquanto `npm run github:probe` falhava antes de conectar. Rodar o comando faz parte do critério.
- **Um 403 diz qual permissão falta.** O token lia o repositório porque ele é público, mas não escrevia; o cabeçalho
  `x-accepted-github-permissions: issues=write` disse exatamente o quê, sem adivinhar.
- **A cópia atrasa as escritas.** Logo depois de abrir o #2, `find_ticket` não o achava: a cópia só o pega no próximo
  pull. O modelo, sem achar o próprio ticket, chegou a dizer que não tinha procurado antes, o que era falso: o log de
  ferramentas mostra que procurou. Confie no log, não no resumo do modelo.
- **Brief que esquece um arquivo vira retrabalho.** F71 quebrou o teste do MCP do banco (que lista toda tabela) e F72
  precisou mexer num teste fora do brief; os 2 arquivos deveriam estar no `changes:`.

## 8. Em aberto

- `file_ticket` poderia gravar o ticket novo na cópia logo depois de abri-lo, para `find_ticket` achá-lo na hora.
- Produção não tem o token: a sincronização e as ferramentas só funcionam localmente, como as outras funções de IA.
- O conjunto `issues` é o único ligado; os outros do servidor do GitHub ficam para quando um ticket pedir.
- Composio e Nango foram julgados pela documentação; uma conta de teste trocaria essas linhas por medições.
