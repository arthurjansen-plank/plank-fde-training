# Dia 12: Os primeiros workflows

## O que o curso pedia

Sistemas multiagente em dois workflows do WorkBot. O intake é uma função
simples: um modelo pequeno define título, time e prioridade, exposto como
`POST /api/intake`. A resposta ao cliente usa quatro agentes (pesquisador,
redator, editor de segurança e orquestrador) no Claude Agent SDK, com
guardrails em hooks, handoffs e trace. Entregas: a rota de intake funcionando e
um `npm run explain` que devolve uma resposta aprovada e rastreada. Construímos
as duas, mais as ferramentas de conhecimento compartilhadas entre os agentes.

> **14 dez** · PRs [#102](https://github.com/arthurjansen-plank/plank-fde-training/pull/102)–[#106](https://github.com/arthurjansen-plank/plank-fde-training/pull/106) · Linear WB-54 a WB-57
>
> Dois trabalhos que pedem mais estrutura que um agente só. Uma mensagem
> enviada ao WorkBot vira uma **solicitação triada** na fila: uma função
> simples com 2 passos fixos, porque uma tarefa cujos passos nunca mudam não
> precisa de agente. A pergunta de um cliente vira uma **resposta aprovada**:
> 4 agentes no Claude Agent SDK, em que um pesquisador, um redator e um editor
> de segurança fazem cada um uma parte, um orquestrador os executa e devolve
> rascunhos, e guardrails escritos como código rejeitam um resultado ruim.

**Conteúdo**

1. [A ideia em um minuto](#1-a-ideia-em-um-minuto)
2. [Como as peças se encaixam](#2-como-as-peças-se-encaixam)
3. [Passo 1: ferramentas de conhecimento compartilhadas (WB-54)](#3-passo-1-ferramentas-de-conhecimento-compartilhadas-wb-54)
4. [Passo 2: intake, um workflow sem agente (WB-55)](#4-passo-2-intake-um-workflow-sem-agente-wb-55)
5. [Passo 3: agentes, hooks e guardrails (WB-56)](#5-passo-3-agentes-hooks-e-guardrails-wb-56)
6. [Passo 4: npm run explain (WB-57)](#6-passo-4-npm-run-explain-wb-57)
7. [Também hoje](#7-também-hoje)
8. [O que o Codex encontrou](#8-o-que-o-codex-encontrou)
9. [Como rodar, testar e mudar](#9-como-rodar-testar-e-mudar)
10. [Números](#10-números)
11. [O que aprendemos](#11-o-que-aprendemos)
12. [Em aberto](#12-em-aberto)
13. [Mapa de arquivos](#13-mapa-de-arquivos)

---

## 1. A ideia em um minuto

| Trabalho                                   | Passos conhecidos de antemão?                              | Construído como                        | Por quê                                                       |
| ------------------------------------------ | ---------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------- |
| Uma mensagem vira uma solicitação          | Sim: triar, depois registrar                               | Uma função simples (`intake`)          | Não há nada para um modelo decidir sobre _o que_ acontece     |
| A pergunta de um ticket é investigada      | Não                                                        | Um agente, nosso próprio loop (Dia 11) | O caminho depende do que ele encontra                         |
| A pergunta de um cliente vira uma resposta | Mais ou menos: pesquisar, escrever, checar, talvez revisar | 4 agentes no Claude Agent SDK          | Especialistas, modelos diferentes, uma checagem antes de sair |

O padrão multiagente aqui é um **orquestrador** rodando um **pipeline**: o
agente gerente entrega cada parte a um especialista, e a saída de um agente
alimenta o próximo. Os outros padrões do curso (swarm: muitos em paralelo;
debate: agentes discutem, um juiz escolhe) não foram construídos.

**Framework ou loop próprio?** O Dia 11 escreveu o loop à mão para aprender.
Hoje o SDK roda os agentes, e nosso código só os define e os observa: hooks,
guardrails e o trace já vêm prontos.

---

## 2. Como as peças se encaixam

```mermaid
flowchart LR
  M["POST /api/intake { message }"] --> T["triage: o Haiku preenche o schema Triage"]
  T --> N["NewRequest (o schema do formulário)"]
  N --> C["createRequest"]
  C --> R["201 { request } e request_submitted (channel: api)"]
```

```mermaid
sequenceDiagram
  participant O as Orquestrador (Haiku)
  participant R as researcher (Haiku)
  participant K as servidor MCP knowledge
  participant W as writer (Sonnet)
  participant E as editor (Sonnet)
  O->>R: a pergunta
  R->>K: search_knowledge_base, read_policy
  R-->>O: fatos, cada um com uma [source]
  Note over O: guardrail: todo fato tem fonte?
  O->>W: pergunta + fatos
  W-->>O: rascunho
  O->>E: pergunta + fatos + rascunho
  E-->>O: REVISE + edições numeradas
  Note over O: guardrail: edições numeradas?
  O->>W: rascunho + edições
  W-->>O: novo rascunho
  O->>E: novo rascunho
  E-->>O: APPROVED
```

---

## 3. Passo 1: ferramentas de conhecimento compartilhadas (WB-54)

O pesquisador do pipeline precisa das mesmas ferramentas do agente de
investigação do Dia 11, então `searchKnowledgeBase` e `readPolicy` foram para
`src/lib/knowledge-tools.ts`. O agente de investigação as importa, e o arquivo
dele define 2 ferramentas em vez de 4. Os testes passaram sem mudança.

A entrada de `Tool` virou um `z.ZodObject` (genérico sobre seu shape), porque
o Agent SDK monta uma ferramenta a partir do `.shape` de um schema, o mapa dos
seus campos. Toda ferramenta já tinha entrada de objeto; um tipo no web chat
mudou.

---

## 4. Passo 2: intake, um workflow sem agente (WB-55)

`src/lib/intake.ts`:

| Função                   | Faz                                                                                                         |
| ------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `Triage`                 | `title`, `body`, `team`, `priority`; a descrição de cada campo guarda a regra                               |
| `triage(message, model)` | `generateText` com `Output.object({ schema: Triage })` no modelo pequeno                                    |
| `toNewRequest(result)`   | Passa por `NewRequest`, o schema do formulário; um título acima de 120 ou um corpo acima de 2.000 é cortado |
| `intake(message, model)` | `triage`, depois `createRequest`                                                                            |

**As regras de negócio ficam nas descrições dos campos**, as instruções que o
modelo lê para cada campo:

- **team:** finance cuida de dinheiro (despesas, faturas, compras, reembolsos
  acima do limite de um agente de suporte); support cuida do caso de um
  cliente; operations cuida de todo o resto, o padrão.
- **priority:** high quando o trabalho ou um cliente está bloqueado agora, low
  para algo desejável, medium nos outros casos.
- **body:** as palavras de quem enviou, sem a saudação, a despedida e a
  assinatura.

`POST /api/intake` recebe `{ message }` de 10 a 10.000 caracteres. Responde:

- 201 com a solicitação;
- 400 com os problemas;
- 413 para um corpo acima de 64 KB;
- 429 sob o limite por visitante do chat, já que a rota é pública e chama um
  modelo;
- 502 quando a triagem não serve, caso em que nada é registrado.

`request_submitted` agora leva `channel: "api"` (o formulário envia `"form"`).

```text
$ curl -X POST localhost:3000/api/intake -H 'content-type: application/json' \
  -d '{"message":"Good morning,\n\nMy laptop screen ... goes black every few minutes, so I cannot finish the month-end reports due Friday...\n\nBest regards,\nSam Lee"}'
201 {"request":{"title":"Laptop screen flickers and goes black every few minutes, blocking month-end reports",
     "team":"operations","priority":"high", ...}}
```

O curso diz "high ou normal"; nossa escala é low/medium/high, então normal é
medium.

---

## 5. Passo 3: agentes, hooks e guardrails (WB-56)

`src/lib/explainer.ts`, sobre `@anthropic-ai/claude-agent-sdk`.

### Os agentes

| Agente       | Modelo | Ferramentas                            | Prompt em uma linha                                                                        |
| ------------ | ------ | -------------------------------------- | ------------------------------------------------------------------------------------------ |
| orchestrator | Haiku  | só `Agent`                             | Rodar researcher → writer → editor; revisar no máximo duas vezes; terminar com um veredito |
| researcher   | Haiku  | `search_knowledge_base`, `read_policy` | Um fato por linha, cada um terminando com sua `[source]`                                   |
| writer       | Sonnet | nenhuma                                | Só os fatos; ficar na pergunta; explicar a regra da política                               |
| editor       | Sonnet | nenhuma                                | `APPROVED` sozinho, ou `REVISE` com edições numeradas                                      |

As ferramentas de conhecimento chegam ao SDK por um **servidor MCP em
processo** chamado `knowledge` (`createSdkMcpServer`, o protocolo do Dia 5
dentro do nosso próprio processo); `sdkToolFrom` transforma uma `Tool` em
ferramenta do SDK a partir do seu `.shape`.

### Os hooks: código na porta entre os agentes

O orquestrador inicia cada subagente pela ferramenta `Agent` do SDK, então um
hook nessa ferramenta vê cada handoff.

| Hook         | Quando                            | Faz                                                                                                |
| ------------ | --------------------------------- | -------------------------------------------------------------------------------------------------- |
| `foreground` | Antes de cada chamada a `Agent`   | `updatedInput` com `run_in_background: false`: o orquestrador recebe a resposta, não uma tarefa    |
| `guardrail`  | Depois de cada chamada a `Agent`  | `decision: "block"` com um motivo para um fato sem `[source]` ou um `REVISE` sem edições numeradas |
| `recorder`   | Antes e depois de toda ferramenta | Um evento de trace: hora, agente, handoff / retorno / ferramenta / resultado                       |

Um resultado bloqueado volta ao orquestrador com o motivo, e ele roda aquele
subagente de novo. Os guardrails são código, não um modelo: não dá para
convencê-los a abrir mão de uma regra.

### As configurações da execução

`explainerOptions()` desliga toda ferramenta embutida exceto `Agent`, permite
só as ferramentas de conhecimento e não carrega nenhuma configuração do
projeto (`settingSources: []`), então o CLAUDE.md do repo e seu hook do
Prettier ficam fora do pipeline. `model` põe todos os agentes em um só modelo,
para uma execução barata.

### A primeira resposta deixou a resposta de fora

A primeira execução real foi aprovada, mas nunca disse _por que_ o reembolso
foi de $200: o prompt do redator proibia "detalhes internos", e os limites de
aprovação de reembolso caíam nisso. Os prompts do redator e do editor agora
dizem que explicar a regra da política (seus limites, quem aprova) é
esperado; só nomes de pessoas e ferramentas internas ficam de fora.

---

## 6. Passo 4: npm run explain (WB-57)

`explain(question, on, run = query, model?)` devolve
`{ approved, reply, trace, cost, turns }`, mais `error` quando a execução para
em um limite. `run` é o `query` do SDK, ou, nos testes, um gerador
roteirizado que faz o papel do SDK e roda os hooks reais a partir das opções.

```text
$ npm run explain "Why was my refund only $200 when I paid $250?"
  2.3s  orchestrator → researcher
  3.5s  researcher   ⚙ search_knowledge_base
  5.2s  researcher   ⚙ read_policy
  8.0s  orchestrator ← researcher
 12.4s  orchestrator → writer
 22.7s  orchestrator → editor
 33.2s  orchestrator → writer
 38.4s  orchestrator → editor

APPROVED

Hello, ... The $200 figure does appear in our policy, but only as an
approval limit. Support agents can refund up to US$200 per order without
approval. Refunds from US$200.01 to US$1,000 need a team lead's approval ...

(6 turns · $0.0646)
```

`parseVerdict` só aprova `APPROVED` sozinho na primeira linha seguido de uma
resposta; qualquer outra coisa é `NOT APPROVED`, para uma pessoa conferir.

---

## 7. Também hoje

- **#101:** `/admin/assistant` removido. Era o mesmo `Chat` no mesmo
  `/api/chat` que `/chat`, com uma conversa que não era guardada.
- **#103:** todo teste foi para uma pasta `__tests__/` ao lado do seu código
  (69 arquivos, `git mv`); o código ficou onde estava. O Next.js ignora pastas
  que começam com `_`, então nenhum teste vira rota.
- **Linear:** os critérios de aceite de WB-46 a WB-55 foram marcados (35
  caixas), e tickets concluídos agora têm suas caixas marcadas ao fechar.

---

## 8. O que o Codex encontrou

| PR   | Achado                                                                            | Resultado                                                                       |
| ---- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| #104 | A descrição do título dizia menos de 80 caracteres, o código cortava em 120       | Corrigido: a descrição diz os 120 que o código aplica                           |
| #104 | JSON quebrado responderia 413                                                     | Falso positivo: `readJsonBody` devolve `null` para ele; um teste recebe 400     |
| #105 | Um fato do pesquisador escrito como frase simples passava sem fonte               | Corrigido: toda linha que não é título precisa de uma `[source]`                |
| #105 | `claude-haiku-5-5` e `claude-sonnet-5-5` são ids de modelo inválidos (duas vezes) | Falso positivo: os mesmos ids de `providers.ts`; as execuções reais funcionaram |
| #106 | Qualquer texto começando com `APPROVED` contava como aprovado                     | Corrigido: `APPROVED` sozinho, depois uma resposta não vazia                    |

---

## 9. Como rodar, testar e mudar

- **Intake:** `npm run dev`, depois o `curl` acima (mantenha o JSON em uma
  linha, ou escreva as quebras de linha como `\n`).
- **O pipeline:** `npm run explain "<question>"`, ou
  `npm run explain -- --model claude-haiku-5-5 "<question>"` por cerca de
  $0.03.
- **Os testes dos hooks:** `npm test -- src/lib/__tests__/explainer.test.ts --reporter=verbose`.
- **Ao vivo:** `npm run test:live -- src/lib/__tests__/intake.live.test.ts src/lib/__tests__/explainer.live.test.ts`.
- **Uma nova regra de time ou prioridade:** mude a descrição em `Triage`.
- **Um novo guardrail:** uma checagem em `guardrail` que devolve
  `{ decision: "block", reason }`, e um teste que a chama diretamente.

---

## 10. Números

| Loop (branch → merge)             | Código | Total  | Rodadas de review |
| --------------------------------- | ------ | ------ | ----------------- |
| WB-54 ferramentas de conhecimento | 3:33   | 5:15   | 1                 |
| WB-55 intake                      | 5:46   | 8:42   | 2 (Codex: 2)      |
| WB-56 pipeline                    | 2:48\* | 4:50\* | 2 (Codex: 2)      |
| WB-57 explain                     | 7:02   | 9:51   | 2 (Codex: 1)      |
| **Média**                         | 4:47   | 7:10   |                   |

\* A branch do WB-56 foi criada depois que o código já estava escrito, então o
relógio dela perdeu a maior parte da codificação; o tempo real foi maior.

- Tickets dentro da meta de 6:00: 2 de 4, como medido (WB-54, WB-56\*).
- Testes: **602** offline no fim do dia; 14 testes ao vivo.
- Custos: uma triagem no Haiku **$0.0003**; o pipeline **$0.03** todo no
  Haiku, **$0.065** com o Sonnet escrevendo e editando (6 turnos, cerca de 40
  segundos).
- Código: cerca de 1.700 linhas adicionadas em `src/` e `cli/` (86 arquivos,
  a mudança dos testes incluída).
- Codex: 5 achados; 3 corrigidos, 2 falsos positivos.

---

## 11. O que aprendemos

- **Nada de agente onde os passos são fixos.** O intake são 2 passos
  conhecidos; uma função simples é mais barata, mais rápida e mais fácil de
  testar que um agente.
- **As descrições de um schema são as regras.** Com saída estruturada, o
  modelo lê a descrição de cada campo; é ali que vai "quem cuida do quê".
- **Guardrails pertencem ao código.** Com um modelo dá para argumentar; com
  uma expressão regular que exige uma `[source]`, não. O orquestrador recebe o
  motivo e corrige o passo.
- **Hooks na ferramenta de handoff veem tudo.** Um matcher em `Agent` dá a
  troca para primeiro plano, o guardrail e o trace.
- **Uma regra de segurança pode esconder a resposta.** "Sem detalhes
  internos" removeu o limite de reembolso, justamente o que o cliente
  perguntou. Diga o que _é_ permitido, não só o que não é.
- **Aceite só a forma exata.** "Começa com APPROVED" deixou passar uma
  resposta malformada; um cabeçalho exato e uma resposta não vazia, não.

---

## 12. Em aberto

- **O pipeline é só de terminal:** nenhuma rota envia uma resposta a um
  cliente.
- **O intake não tem UI:** é uma API; nada no app posta nela ainda.
- **Os guardrails checam a forma, não a verdade:** uma `[source]` precisa
  existir, mas nenhum código confere que o fato está naquela política (o
  editor confere, como modelo).
- **O Dia 23** constrói o mesmo pipeline em LangGraph.js e no OpenAI Agents
  SDK, para comparar.
- Um corpo JSON malformado em `/api/intake` ainda diz "expected object,
  received null"; uma mensagem mais clara foi proposta, não construída.
- Produção ainda precisa de `ANTHROPIC_API_KEY` e de um Postgres hospedado na
  Vercel.

---

## 13. Mapa de arquivos

| Arquivo                               | Papel                                                                               |
| ------------------------------------- | ----------------------------------------------------------------------------------- |
| `src/lib/knowledge-tools.ts`          | `searchKnowledgeBase`, `readPolicy`, compartilhados por todos os agentes            |
| `src/lib/tools.ts`                    | `Tool<Shape>`: a entrada é sempre um `z.ZodObject`                                  |
| `src/lib/intake.ts`                   | `Triage`, `triage`, `toNewRequest`, `intake`                                        |
| `src/app/api/intake/`                 | `route.ts` e `types.ts`: `POST /api/intake`                                         |
| `src/lib/analytics.tsx`               | `request_submitted` ganha `channel`                                                 |
| `src/lib/explainer.ts`                | Agentes, prompts, servidor MCP, hooks, `explainerOptions`, `explain`, `formatTrace` |
| `cli/explain.ts`                      | `npm run explain`                                                                   |
| `src/lib/__tests__/explainer.test.ts` | Os hooks, chamados diretamente                                                      |
| `src/lib/__tests__/explain.test.ts`   | Ponta a ponta em uma execução roteirizada                                           |
| `src/lib/__tests__/*.live.test.ts`    | `intake.live` e `explainer.live` no Haiku                                           |
