# Dia 23: Frameworks de agentes comparados

## O que o curso pedia

O curso pedia aprender quando um framework de agentes vale o que custa: refazer o agente de pesquisa do Dia 11 em
LangGraph.js, Claude Agent SDK e OpenAI Agents SDK, com as mesmas ferramentas e o mesmo prompt. A entrega: os 3 nos
mesmos 5 tópicos (15 execuções), com tempo, chamadas de ferramenta, tokens e custo, e uma comparação de uma página em
`docs/frameworks.md` que escolhe o framework do WorkBot com 2 motivos. Fizemos as 15 execuções, e a escolha
(LangGraph.js, D17) ficou registrada; a frota do Dia 22 escreveu a maior parte do código.

> **21–22 de dez** · PRs [#283](https://github.com/arthurjansen-plank/plank-fde-training/pull/283)–[#297](https://github.com/arthurjansen-plank/plank-fde-training/pull/297) · Linear WB-99 a WB-104
>
> O agente de pesquisa do Dia 11 foi refeito em LangGraph.js, no Claude Agent SDK e no OpenAI Agents SDK, sobre um
> único conjunto de ferramentas. Quem o construiu foi a frota do Dia 22: `/linear-fleet` dividiu os tickets do Linear
> em 8 briefs em 3 ondas, e agentes os escreveram e mergearam. Uma execução real em 5 tópicos escolheu LangGraph.js
> para novos agentes (D17).

**Conteúdo**

1. [O que construímos](#1-o-que-construímos)
2. [De tickets do Linear a tarefas da frota](#2-de-tickets-do-linear-a-tarefas-da-frota)
3. [As ferramentas compartilhadas (WB-99)](#3-as-ferramentas-compartilhadas-wb-99)
4. [Os 3 frameworks (WB-100 a WB-102)](#4-os-3-frameworks-wb-100-a-wb-102)
5. [A comparação (WB-103)](#5-a-comparação-wb-103)
6. [A correção do MCP do banco (WB-104)](#6-a-correção-do-mcp-do-banco-wb-104)
7. [Números](#7-números)
8. [O que aprendemos](#8-o-que-aprendemos)
9. [Em aberto](#9-em-aberto)

---

## 1. O que construímos

| Ticket | O quê                                                                                      | PRs                      |
| ------ | ------------------------------------------------------------------------------------------ | ------------------------ |
| WB-99  | 4 ferramentas de pesquisa sobre um caderno, um prompt e um formato de resultado, 5 tópicos | #283, #284, #285         |
| WB-100 | O agente como um grafo LangGraph, com um checkpointer no Postgres                          | #288 (setup), #292       |
| WB-101 | O agente no Claude Agent SDK, com um hook que conta as chamadas de ferramenta              | #293                     |
| WB-102 | O agente no OpenAI Agents SDK: um Researcher, um Writer e um guardrail de escopo           | #294, #297               |
| WB-103 | `npm run frameworks`, [a comparação](../frameworks.md) e a escolha (D17)                   | #296, as notas deste dia |
| WB-104 | O MCP do banco recusa mais de um comando (achado pelo revisor de segurança do Dia 22)      | #286                     |

## 2. De tickets do Linear a tarefas da frota

`/linear-fleet` (#278) lê os tickets abertos, pula os bloqueados, e divide cada um em briefs que um agente consegue
terminar sozinho. Ele os registra como issues `fleet`, liga-os no ticket, roda a frota e fecha o ticket quando as suas
issues são mergeadas. Uma pessoa faz o setup que uma tarefa da frota não pode fazer: o #288 adicionou os pacotes do
LangGraph e da OpenAI e o script `npm run frameworks`.

| Onda | Tarefas   | Tickets       | Resultado                                                                        |
| ---- | --------- | ------------- | -------------------------------------------------------------------------------- |
| 1    | F51 a F54 | WB-99, WB-104 | 3 mergeadas sozinhas; F53 foi para uma pessoa (o revisor não conseguia ler o CI) |
| 2    | F55 a F57 | WB-100 a 102  | 3 mergeadas sozinhas, em 7 minutos                                               |
| 3    | F58       | WB-103        | Enviada a uma pessoa depois de 2 revisões; 2 achados reais, corrigidos à mão     |

## 3. As ferramentas compartilhadas (WB-99)

`src/lib/frameworks/tools.ts` monta web_search, read_url, save_finding e write_report uma vez, sobre um caderno. Sem
chave de busca, web_search busca na base de conhecimento, e o endereço de um documento é `knowledge://section/slug`.
`researcher.ts` guarda as instruções, o limite de passos (20) e o formato do resultado, com preço do Haiku. Cada um
dos 5 tópicos em `content/eval/topics.json` é respondido por um documento.

## 4. Os 3 frameworks (WB-100 a WB-102)

- **LangGraph.js:** nós de plano, pesquisa, ferramentas e escrita, com uma aresta condicional. Morta com `kill -9`
  depois de 6 s, a execução tinha salvo `next = ["tools"]` no Postgres. Iniciada de novo na mesma thread, terminou dali.
- **Claude Agent SDK:** as ferramentas como um servidor MCP no mesmo processo, `query()` sem ferramentas embutidas e
  20 turnos no máximo. Um hook `PreToolUse` conta cada chamada.
- **OpenAI Agents SDK:** um Researcher passa a vez para um Writer. Um guardrail com 20 assuntos recusa "What is the
  capital of France?" antes de qualquer chamada de modelo. O tracing está desligado.

Os testes da frota usam um modelo falso, então deixaram passar 2 bugs que a execução ao vivo achou (#297):

- a passagem de vez reenviava os blocos de thinking do Claude ao Writer, e o Claude os recusa sob outro prompt;
- o escopo recusava o tópico de folgas ("vacation" não estava nele).

## 5. A comparação (WB-103)

| Framework | Execuções | Tokens de entrada | Tokens de saída | Dólares | Achados | Segundos (sem travamento) |
| --------- | --------: | ----------------: | --------------: | ------: | ------: | ------------------------: |
| LangGraph |         5 |            43,530 |           6,211 | $0.0075 |      15 |                       7–9 |
| Claude    |         5 |            96,351 |           6,596 | $0.0079 |      13 |                      6–30 |
| OpenAI    |         5 |            66,921 |           8,345 | $0.0108 |      16 |                      9–33 |

**A decisão (D17):** LangGraph.js para um novo loop de agente. Ele envia menos tokens, e uma execução morta continua.
O Claude Agent SDK fica no pipeline de resposta ao cliente. A tabela completa e o que cada framework facilitou e
dificultou estão em [`docs/frameworks.md`](../frameworks.md).

## 6. A correção do MCP do banco (WB-104)

A ferramenta de consulta rodava SQL pelo protocolo simples, que aceita vários comandos, então
`SELECT 1) a; COMMIT; BEGIN READ WRITE; DELETE …` passava pelas duas proteções de somente leitura. `readOnlyQuery`
agora usa o protocolo estendido (`simple: false`): o Postgres recusa mais de um comando, e um teste mostra a tabela
`requests` sem mudança.

## 7. Números

| O quê                           | Valor                                                                 |
| ------------------------------- | --------------------------------------------------------------------- |
| Tarefas da frota                | 8, todas mergeadas (6 só pela frota)                                  |
| Do PR ao merge, ondas 2 e 3     | 7 min (F55 a F57), 33 min (F58)                                       |
| Execuções da comparação ao vivo | 15 de 15 passaram (vpn depois de um limite de tokens), cerca de $0.05 |
| Testes                          | 1,175 → 1,211                                                         |

## 8. O que aprendemos

- **Um modelo falso prova o formato, não o provedor.** 2 dos 3 frameworks passaram nos testes e mesmo assim falharam
  no Claude: blocos de thinking reenviados e um escopo que esqueceu uma palavra.
- **O setup vem primeiro, feito por uma pessoa.** Agentes não podem adicionar pacotes, então a onda 2 esperou o #288.
- **Um revisor precisa das mesmas ferramentas que o seu critério.** A revisão da F53 não conseguia rodar
  `gh pr checks`, então um PR verde foi para uma pessoa.
- **Um travamento de rede parece um framework lento.** Tempos de uma execução com travamentos medem a conexão; a tabela
  os marca e mantém os seus tokens.

## 9. Em aberto

- Uma terceira proteção de somente leitura para o MCP do banco: um papel (role) só de SELECT (fora do escopo do
  WB-104).
