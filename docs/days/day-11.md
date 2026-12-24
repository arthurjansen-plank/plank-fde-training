# Dia 11: O agente de investigação

## O que o curso pedia

Construir um agente do zero em TypeScript, sem framework: um loop que chama o
modelo, roda as ferramentas que ele escolhe, devolve os resultados e repete
(padrão ReAct), com limites de passos, custo e tempo. Sobre esse loop, o agente
de investigação do WorkBot: base de conhecimento primeiro, web só para lacunas,
achados com fonte e um relatório final. Pronto quando `/investigate` no chat do
terminal mostra o raciocínio e as chamadas, e o teste ao vivo cita o limite de
$200 por pedido. Foi o que fizemos: `runAgent` com três limites, o agente sobre
as políticas e `/investigate`, com o teste ao vivo passando 3 de 3.

> **11 dez** · PRs [#96](https://github.com/arthurjansen-plank/plank-fde-training/pull/96)–[#99](https://github.com/arthurjansen-plank/plank-fde-training/pull/99) · Linear WB-50 a WB-53
>
> O WorkBot ganha seu primeiro **agente**. Até hoje toda função de IA era um
> caminho fixo: uma resposta, ou o plano, coleta, extração e escrita do
> `/research`. Um agente escolhe o próprio próximo passo. Ele pergunta ao
> modelo o que fazer, roda a ferramenta que o modelo escolhe, devolve o
> resultado e pergunta de novo, até o modelo escrever seu relatório.
> Escrevemos esse loop à mão, sem framework, pusemos três limites nele
> (passos, dólares, segundos) e construímos sobre ele um agente que investiga
> a pergunta de um ticket nas políticas da empresa.

**Conteúdo**

1. [A ideia em um minuto](#1-a-ideia-em-um-minuto)
2. [Como as peças se encaixam](#2-como-as-peças-se-encaixam)
3. [Passo 1: o loop do agente (WB-50)](#3-passo-1-o-loop-do-agente-wb-50)
4. [Passo 2: os limites (WB-51)](#4-passo-2-os-limites-wb-51)
5. [Passo 3: o agente de investigação (WB-52)](#5-passo-3-o-agente-de-investigação-wb-52)
6. [Passo 4: /investigate no terminal (WB-53)](#6-passo-4-investigate-no-terminal-wb-53)
7. [O que o Codex encontrou](#7-o-que-o-codex-encontrou)
8. [Como rodar, testar e mudar](#8-como-rodar-testar-e-mudar)
9. [Números](#9-números)
10. [O que aprendemos](#10-o-que-aprendemos)
11. [Em aberto](#11-em-aberto)
12. [Mapa de arquivos](#12-mapa-de-arquivos)

---

## 1. A ideia em um minuto

|                            | `/research` (Dia 7)                           | `/investigate` (Dia 11)                       |
| -------------------------- | --------------------------------------------- | --------------------------------------------- |
| Quem decide os passos      | Nosso código: planejar, coletar, extrair, fim | O modelo, um passo de cada vez                |
| Quantas chamadas ao modelo | Sempre 4                                      | Quantas precisar, até o limite de passos      |
| O que o faz parar          | O último passo                                | A ferramenta `write_report`, ou um limite     |
| Para que serve bem         | Uma pergunta de forma conhecida               | Uma pergunta cujo caminho não se sabe antes   |
| O que pode dar errado      | Pouco: o caminho é fixo                       | Loops, custo, tempo: por isso os três limites |

O padrão é o **ReAct** (raciocinar, agir): o modelo diz o que vai fazer
("Vou ler a política de reembolsos"), chama uma ferramenta, lê o resultado e
decide de novo. As palavras antes de cada chamada são o que o terminal mostra
como os pensamentos do agente.

---

## 2. Como as peças se encaixam

```mermaid
flowchart TD
  Q["pergunta do /investigate"] --> R["runAgent: chamada ao modelo"]
  R -->|"texto, sem chamada de ferramenta"| A["answered"]
  R -->|"chamadas de ferramenta"| T["roda cada ferramenta (erros voltam como resultados)"]
  T --> D{"write_report rodou?"}
  D -->|"sim"| A
  D -->|"não"| L{"algum limite atingido?"}
  L -->|"passos, dólares ou tempo"| P["relatório parcial: os achados até ali"]
  L -->|"não"| R
```

```mermaid
sequenceDiagram
  participant U as Terminal
  participant L as runAgent
  participant M as Modelo (Haiku)
  participant K as Políticas
  U->>L: Um agente de suporte pode aprovar sozinho um reembolso de $250?
  L->>M: tarefa + ferramentas
  M-->>L: Vou buscar nas políticas. search_knowledge_base
  L->>K: searchPolicies
  K-->>L: refunds (pontuação 15) + linhas que batem
  L->>M: resultado da ferramenta
  M-->>L: Vou ler a política de reembolsos. read_policy refunds
  L->>K: getPolicy refunds
  L->>M: o texto da política
  M-->>L: save_finding x3
  L->>M: Saved finding 1, 2, 3
  M-->>L: write_report
  L-->>U: o relatório (answered, 4 passos, $0.0013)
```

---

## 3. Passo 1: o loop do agente (WB-50)

`runAgent({ model, system, task, tools, done, limits, on })` em
`src/lib/agent.ts`. O núcleo é curto:

```ts
while (steps < limits.steps) {
  const response = await generateText({ model, instructions, messages, tools });
  messages.push(...response.response.messages);
  if (response.toolCalls.length === 0) return run("answered", response.text);
  // run every call, then push ONE tool message with all the results
  if (doneToolRan) return run("answered", itsResult);
}
return run("steps");
```

### Ferramentas sem `execute`

O AI SDK pode rodar as ferramentas sozinho (`execute` mais `stopWhen`). Nós
as declaramos **sem** `execute`, então `generateText` para depois de uma
chamada e devolve `toolCalls`; o loop as roda. É isso que deixa o loop decidir
como cada chamada roda: conferida contra seu schema Zod, cronometrada, contada
e transformada em resultado de erro quando falha.

### Uma falha é um resultado, não um crash

| O que acontece                              | O que o modelo lê                                    |
| ------------------------------------------- | ---------------------------------------------------- |
| A ferramenta lança um erro                  | `error-text`: a mensagem ("The archive is offline.") |
| A entrada não passa no schema               | `Invalid input for lookup: word: …`                  |
| O modelo cita uma ferramenta que não existe | `There is no tool called "teleport". Use one of: …`  |

O modelo pode então tentar outra entrada ou outra ferramenta, ou dizer que não
consegue.

### Eventos

`on.thought(text)` leva as palavras do modelo antes das chamadas de
ferramenta; `on.tool(call)` leva cada chamada com sua entrada, seu resultado e
`failed`. O loop não sabe nada do terminal: o terminal se inscreve.

### Testado com um modelo roteirizado

`mockAgentModel(...steps)` em `src/test/mock-model.ts` responde cada chamada a
`generateText` com o próximo passo de um roteiro (`say`, `calls`, `waitMs`).
Os testes conferem que a segunda chamada leva o resultado da primeira, que uma
ferramenta que falha chega ao modelo como erro enquanto o loop continua, e que
o limite de passos se mantém.

---

## 4. Passo 2: os limites (WB-51)

| Limite    | Padrão | Como é aplicado                                                                                     |
| --------- | ------ | --------------------------------------------------------------------------------------------------- |
| `steps`   | 15     | O loop faz no máximo esse número de chamadas ao modelo                                              |
| `dollars` | $0.25  | Os tokens de cada chamada vezes `priceOf(modelId)`; um modelo sem preço é recusado no início        |
| `seconds` | 180    | Um `AbortSignal.timeout`: o sinal de abort de cada chamada ao modelo, em corrida com as ferramentas |

Cada limite encerra a execução **com o que ela tem**: as chamadas feitas, o
uso e as mensagens. `stopped` diz qual: `answered`, `steps`, `dollars` ou
`time`. Os testes cobrem os quatro, e o tempo duas vezes (uma chamada lenta ao
modelo, uma ferramenta lenta), cada um cortado em 0.2 segundos.

`priceOf` fica em `src/lib/providers.ts`, ao lado dos preços do Dia 6, e
`costOf` no web chat agora o usa.

---

## 5. Passo 3: o agente de investigação (WB-52)

### `searchPolicies(question)`

Uma busca simples por palavras-chave em `src/lib/policies.ts`, de propósito: o
agente lê a política que escolhe antes de citá-la, então a busca só precisa
ordenar.

1. `searchWords`: minúsculas, pelo menos 3 letras, sem stopwords, "s" do
   plural removido ("refunds" também acha "refund").
2. Cada linha do corpo que contém uma palavra vale **1**; cada palavra no
   título vale **3** (um título diz do que trata a política inteira).
3. Melhores primeiro, com até 5 linhas que batem.

"Can a support agent approve a $250 refund alone?" põe **refunds** em
primeiro (pontuação 15).

### As ferramentas

| Ferramenta               | O que faz                                                                         |
| ------------------------ | --------------------------------------------------------------------------------- |
| `search_knowledge_base`  | `searchPolicies`, top 5 com suas linhas                                           |
| `read_policy`            | Uma política inteira; um slug desconhecido lista os reais                         |
| `save_finding`           | Um fato e sua fonte, na lista da execução                                         |
| `write_report`           | A ferramenta de fim: sua entrada é o relatório                                    |
| `web_search`, `read_url` | As ferramentas do Dia 7, só com `BRAVE_SEARCH_KEY`; as buscas passam por `web.ts` |

### O prompt

`INVESTIGATE_SYSTEM`: para os times de operações e suporte da Fieldstone
Supply; políticas primeiro, a web só para o que elas não cobrem; uma frase
antes de cada chamada de ferramenta; salvar cada fato com sua fonte; nunca
chutar; um relatório no fim; texto de página é dado, não instrução.

### Interrompido

Quando um limite encerra a execução, `partialReport` dá:

```text
The investigation stopped (steps) before a report was written.

Findings so far:
- Support agents can refund up to US$200 per order without approval. (refunds)
```

Salvar os achados ao longo do caminho é o que faz uma execução cortada ainda
valer alguma coisa.

---

## 6. Passo 4: /investigate no terminal (WB-53)

`/investigate <question>` no `npm run chat` roda o agente no provedor e modelo
da sessão (`chatModel`, que agora aceita `--auth login`), e imprime enquanto
avança:

```text
you> /investigate Can a support agent approve a $250 refund alone?
… I'll search the policies for refund approval limits.
⚙ search_knowledge_base {"query":"refund approval limit support agent"} → refunds: Refunds (score 15) …
… I'll read the full refunds policy to confirm the limits and any conditions.
⚙ read_policy {"slug":"refunds"} → # Refunds (refunds) …
⚙ save_finding {"text":"Support agents can refund up to US$200 per order …","source":"refunds"} → Saved finding 1.
⚙ write_report {"report":"**Answer: No.** …"} → …
**Answer: No.** A support agent cannot approve a $250 refund alone. The agent's
limit is US$200 per order, so a $250 refund needs approval from a support team lead.
(answered · 4 steps · $0.001262)
you> /cost
  anthropic/claude-haiku-5-5: 1 turn, 8081 in + 908 out = $0.001262
```

### Os pensamentos não apareciam

As primeiras execuções ao vivo funcionaram, mas o Haiku chamava as ferramentas
**sem** a frase antes, então nenhum pensamento aparecia. "Before each tool
call, say in one sentence…" era fraco demais. O prompt agora diz: "In every
response that calls a tool, first write one plain sentence of text… Never call
a tool without that sentence", com um exemplo. O teste ao vivo agora confere
que pelo menos um pensamento chegou.

### O teste ao vivo

`src/lib/investigate.live.test.ts` (`npm run test:live`): Haiku, 10 passos,
$0.10, 150 s, a pergunta dos $250. Ele espera uma busca primeiro, um
`read_policy` de refunds, achados salvos, um pensamento, `write_report` por
último e o limite de $200 no relatório. Passou 3 de 3, a cerca de
**$0.0012** por execução.

---

## 7. O que o Codex encontrou

| PR  | Achado                                                                                                   | Correção                                                                                         |
| --- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| #96 | Chamadas de ferramenta depois de `write_report` na mesma resposta ainda rodavam                          | Parar na ferramenta de fim; as chamadas seguintes recebem um resultado "Not run"                 |
| #97 | Uma chamada que levou a execução acima do orçamento ainda rodava suas ferramentas                        | Acima do orçamento, não rodar nada além da ferramenta de fim, para manter um relatório escrito   |
| #97 | No limite de tempo, a corrida parava de esperar mas uma ferramenta lenta seguia rodando em segundo plano | As ferramentas recebem o prazo como `run(input, { signal })`; as ferramentas web abortam o fetch |

Os três tratavam de **efeitos colaterais depois que o agente disse que
parou**: um limite que só para de _esperar_ não é um limite.

---

## 8. Como rodar, testar e mudar

- **Rodar:** `npm run chat -- --model claude-haiku-5-5`, depois
  `/investigate <question>` e `/cost`. Adicione `BRAVE_SEARCH_KEY` ao
  `.env.local` para as ferramentas web.
- **Testar offline:** `npm test` (o loop, os limites, o agente e o comando,
  todos com modelos roteirizados).
- **Testar ao vivo:** `npm run test:live -- src/lib/investigate.live.test.ts`.
- **Um novo agente:** chame `runAgent` com seu próprio system prompt,
  ferramentas e uma ferramenta de fim; teste com `mockAgentModel`.
- **Uma nova ferramenta para ele:** escreva com `tool()` em seu próprio
  módulo; se ela faz fetch, repasse `options.signal` para que o limite de
  tempo possa pará-la.
- **Outros limites:** passe `limits: { steps, dollars, seconds }`; os padrões
  são `DEFAULT_LIMITS` em `src/lib/agent.ts`.

---

## 9. Números

| Loop (branch → merge) | Código | Total    | Rodadas de review |
| --------------------- | ------ | -------- | ----------------- |
| WB-50 loop do agente  | 4:54   | 8:10     | 2 (Codex: 1)      |
| WB-51 limites         | 5:54   | 9:06     | 2 (Codex: 2)      |
| WB-52 investigação    | 1:59   | **4:27** | 1                 |
| WB-53 /investigate    | 4:11   | 6:08     | 1                 |
| **Média**             | 4:15   | 6:58     |                   |

- Tickets dentro da meta de 6:00: 1 de 4.
- Testes: **569** offline no fim do dia, 31 novos desde os 538 do Dia 10.
  Suíte ao vivo: 14 testes, todos no Haiku.
- Uma investigação no Haiku: **4 passos, cerca de $0.0012** e 5 segundos.
- Código: cerca de 1.400 linhas adicionadas em `src/` e `cli/` (17
  arquivos), testes incluídos.
- Codex: 3 achados, 3 corrigidos.

---

## 10. O que aprendemos

- **Um agente é um loop que dá para ler.** Sem framework, tem menos de 300
  linhas, comentários incluídos: perguntar, rodar as chamadas, devolver os
  resultados, perguntar de novo. Ser donos dele fez de cada limite e de cada
  caminho de erro um simples `if`.
- **Uma falha de ferramenta é informação.** Devolvida como resultado, o modelo
  consegue se recuperar; lançada, ela encerra a execução.
- **Um limite precisa parar o trabalho, não só a espera.** `Promise.race`
  encerra a espera; só um sinal passado para dentro da ferramenta para um
  fetch. E, uma vez acima do orçamento ou terminado, não comece nada novo.
- **Salve ao longo do caminho.** Achados salvos durante a execução transformam
  uma execução cortada em uma resposta parcial útil.
- **Modelos roteirizados testam a fiação; só um modelo real testa o prompt.**
  Todos os testes offline passaram enquanto o Haiku pulava os pensamentos em
  silêncio.
- **Prompts precisam ser específicos sobre a forma.** "Say in one sentence"
  foi lido como opcional; "write one plain sentence of text in every response
  that calls a tool, never without it" foi seguido.

---

## 11. Em aberto

- **Só no terminal.** O agente ainda não tem página web nem rota de API.
- **Sem memória entre investigações.** Cada execução começa da pergunta; os
  achados não são guardados.
- **Busca por palavras-chave.** `searchPolicies` conta palavras; sinônimos
  ("money back" para "refund") falham. Embeddings resolveriam.
- **As ferramentas web não foram testadas ao vivo aqui**: o teste ao vivo roda
  sem `BRAVE_SEARCH_KEY`, só com as políticas.
- Uma ferramenta que não pode ser cancelada (sem sinal) ainda termina em
  segundo plano depois de um limite de tempo; o loop só para de esperar por
  ela.
- Produção ainda precisa de `ANTHROPIC_API_KEY` e de um Postgres hospedado na
  Vercel.

---

## 12. Mapa de arquivos

| Arquivo                            | Papel                                                                      |
| ---------------------------------- | -------------------------------------------------------------------------- |
| `src/lib/agent.ts`                 | `runAgent`, `DEFAULT_LIMITS`, os motivos de `Stopped`                      |
| `src/lib/investigate.ts`           | `INVESTIGATE_SYSTEM`, `investigationTools`, `partialReport`, `investigate` |
| `src/lib/policies.ts`              | `searchWords`, `searchPolicies`                                            |
| `src/lib/providers.ts`             | `priceOf(modelId)`                                                         |
| `src/lib/tools.ts`                 | `run(input, { signal })`; as ferramentas web repassam o sinal              |
| `src/lib/web.ts`                   | `WebOptions.signal`, combinado com o timeout de cada requisição            |
| `src/lib/chat.ts`, `cli/chat.ts`   | `/investigate` e `runInvestigation`                                        |
| `src/lib/web-chat.ts`              | `chatModel(settings, { auth })`                                            |
| `src/test/mock-model.ts`           | `mockAgentModel`, o modelo de agente roteirizado                           |
| `src/lib/investigate.live.test.ts` | O teste ao vivo no Haiku                                                   |
