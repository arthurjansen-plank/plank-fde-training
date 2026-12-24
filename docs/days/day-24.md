# Dia 24: Provedores, roteamento e fallbacks

## O que o curso pedia

O curso pedia colocar OpenAI e Anthropic atrás de uma camada única de provedor (o Vercel AI SDK), para o WorkBot trocar
de modelo e continuar de pé quando um provedor cai. Cada chamada é roteada por tarefa a partir de uma tabela de
config, com fallbacks, uma flag que simula uma queda, e uma tabela de notas, custo e p95 por tarefa e provedor que
justifica a escolha. Fizemos a tabela com 8 tarefas, o `OUTAGE` e o `npm run routes`, mas sem chave da OpenAI: só a
Anthropic foi medida.

> **22 de dez** · PRs [#299](https://github.com/arthurjansen-plank/plank-fde-training/pull/299)–[#312](https://github.com/arthurjansen-plank/plank-fde-training/pull/312) · Linear WB-105 a WB-108
>
> Toda chamada de modelo agora diz qual é a sua tarefa, e uma tabela escolhe o modelo. As rotas seguintes de uma tarefa
> assumem quando o seu primeiro modelo falha, e `OUTAGE` ensaia isso num laptop. `npm run routes` mediu cada tarefa nos
> dois tamanhos. Os números levaram a triagem para o Sonnet e mantiveram o resto no Haiku (D18).

**Conteúdo**

1. [O que construímos](#1-o-que-construímos)
2. [Uma tabela de roteamento (WB-105)](#2-uma-tabela-de-roteamento-wb-105)
3. [Fallbacks e o ensaio de queda (WB-106)](#3-fallbacks-e-o-ensaio-de-queda-wb-106)
4. [Medindo as rotas (WB-107)](#4-medindo-as-rotas-wb-107)
5. [A escolha (WB-108)](#5-a-escolha-wb-108)
6. [A parte da frota](#6-a-parte-da-frota)
7. [Conferido no navegador](#7-conferido-no-navegador)
8. [Números](#8-números)
9. [O que aprendemos](#9-o-que-aprendemos)
10. [Em aberto](#10-em-aberto)

---

## 1. O que construímos

| Ticket | O quê                                                                                          | PRs                    |
| ------ | ---------------------------------------------------------------------------------------------- | ---------------------- |
| WB-105 | `modelFor(task)` e uma tabela de roteamento; `ROUTES` substitui `CHAT_PROVIDER` e `CHAT_MODEL` | #299                   |
| WB-106 | `chain` faz fallback numa falha passageira; `OUTAGE`; a mensagem de queda do chat e o Retry    | #305 (frota), #310     |
| WB-107 | O eval de triagem, o eval de documentos em `src/lib`, `spend()` e `npm run routes`             | #304, #306, #309, #311 |
| WB-108 | Triagem no Sonnet, [`docs/routing.md`](../routing.md) e D18                                    | #312                   |

Também: #307 (os briefs da frota do dia, e o comando de commit dos agentes) e #308 (o timeout da OpenAI do Dia 23,
corrigido com um limite de tokens).

## 2. Uma tabela de roteamento (WB-105)

Um ponto de chamada nomeia uma de 8 tarefas: chat, generate, research, summarize, extract, triage, read ou judge.
`routes` em `src/lib/routing.ts` dá a cada tarefa as suas rotas em ordem. Uma rota é um provedor e um tamanho
(`anthropic/small`), e `MODEL_SIZES` em `providers.ts` guarda os ids, então nenhum id de modelo fica no código da
aplicação. `ROUTES` põe uma rota em primeiro lugar para uma tarefa; um par inválido para o app, listando as tarefas e
as rotas.

## 3. Fallbacks e o ensaio de queda (WB-106)

`modelFor` envolve as rotas de uma tarefa em `chain`. Um 5xx, um 429 ou uma conexão perdida vai para o próximo modelo
antes de um stream começar; um 400 ou um 401 falha na hora. `OUTAGE=claude-haiku-5-5` (ou `anthropic`) faz um modelo
falhar antes de qualquer requisição. O seu motivo, "Simulated outage of claude-haiku-5-5", é a única mensagem de erro
que os traces guardam.

| `OUTAGE`           | O que o chat fez no Chrome                                                                         |
| ------------------ | -------------------------------------------------------------------------------------------------- |
| `claude-haiku-5-5` | Respondeu "25 days"; os traces mostram cada chamada ao Haiku falhando em 0.0 s, depois a do Sonnet |
| `anthropic`        | "WorkBot cannot reach its model right now. Try again in a minute.", Retry, a pergunta mantida      |

Um turno sem resposta não vai para a memória. A revisão achou um bug real: depois de um fallback, o log de custo ainda
cobrava a resposta pelo preço do primeiro modelo. `pricedId` agora cobra pelo modelo que respondeu.

## 4. Medindo as rotas (WB-107)

`npm run routes -- --runs 2` roda 3 evals nos dois tamanhos de cada provedor. O custo e o p95 de cada célula voltam
dos traces com `spend()`, sob o tenant `routes`. O juiz é registrado nos traces como `judge`, então o seu custo não é
cobrado da rota que ele avalia.

| Tarefa  | Haiku | Sonnet | $/caso, Haiku | $/caso, Sonnet |
| ------- | ----: | -----: | ------------: | -------------: |
| chat    |  0.98 |   1.00 |       $0.0012 |        $0.0199 |
| triage  |  0.77 |   0.94 |       $0.0001 |        $0.0028 |
| extract |  0.97 |   0.97 |       $0.0007 |        $0.0120 |

A execução fez 371 chamadas por $1.04, o mesmo total que `/admin/traces` mostra. As linhas da OpenAI dizem "no key".

## 5. A escolha (WB-108)

**Decisão (D18):** a triagem foi para o Sonnet: o Haiku perdeu 23% dos pontos (equipe ou prioridade) e o Sonnet 6%,
uma diferença 8 vezes maior que a variação. Um pedido na equipe errada custa a uma pessoa muito mais que $0.0028. O
chat e a extração ficam no Haiku: dentro de uma variação do Sonnet, a um dezessete avos do custo. A D18 registra isso,
e a D15 fica substituída em parte.

## 6. A parte da frota

`/linear-fleet` dividiu o WB-106 e o WB-107 em 4 briefs, F59 a F62.

| Tarefa | O quê                             | Resultado                                                                             |
| ------ | --------------------------------- | ------------------------------------------------------------------------------------- |
| F59    | `chain` e `isTransient`           | Código e testes prontos; o commit foi recusado (um heredoc); commitado por uma pessoa |
| F60    | 12 mensagens de triagem rotuladas | O mesmo                                                                               |
| F61    | O eval de documentos movido       | Mergeado sozinho, depois que o brief deu o comando exato de commit (#307)             |
| F62    | `spend()`                         | Mergeado sozinho                                                                      |

## 7. Conferido no navegador

Depois do WB-105, o Playwright no Chrome testou cada fluxo principal contra o `next dev`: 2 respostas do chat, um
dashboard gerado, um pedido pelo formulário, uma fatura em PDF arquivada para Finance, os filtros Team e Status, uma
página de política e os traces. Os traces mostraram o chat no Haiku e o dashboard no Sonnet. As 4 falhas na primeira
tentativa eram suposições do próprio script de teste, não do app.

## 8. Números

| O quê                   | Valor                                               |
| ----------------------- | --------------------------------------------------- |
| Execução de medição     | 371 chamadas, $1.04, exit 0                         |
| Triagem, Haiku → Sonnet | 0.77 → 0.94, $0.0001 → $0.0028 por mensagem         |
| Tarefas da frota        | 4, todas mergeadas (2 sozinhas, 2 commitadas à mão) |
| Testes                  | 1,214 → 1,243                                       |

## 9. O que aprendemos

- **Um modelo barato pode ser a escolha cara.** A triagem no Haiku economizava $0.0027 por mensagem e errava 1 ponto
  em 4.
- **Meça antes de rotear.** O chat e a extração não mostraram diferença, então o Sonnet ali custaria 17 vezes mais
  por nada.
- **Um fallback muda quem respondeu.** Tudo o que é cobrado ou registrado pelo modelo chamado, e não pelo modelo que
  respondeu, fica errado depois de um fallback.
- **O brief de um agente precisa nomear o comando exato que as suas permissões aceitam.** "Make one commit" deixou 2
  agentes escreverem commits que eles não podiam rodar.

## 10. Em aberto

- Sem chave da OpenAI: as 6 linhas da OpenAI estão vazias, e uma queda da Anthropic ainda chega à pessoa.
- Summarize, read, generate, research e judge ainda não têm eval próprio; as suas rotas se apoiam em motivos, não em
  números.
