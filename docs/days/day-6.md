# Dia 6: Provedores de modelo, um system prompt e um chat no terminal

## O que o curso pedia

Dar ao WorkBot o núcleo de conversa: falar com um modelo pelo terminal, com
Anthropic ou OpenAI atrás de uma interface só, e escrever o system prompt do
WorkBot (persona, política de fontes, regras de segurança). A entrega era um
chatbot de terminal com streaming, histórico, troca de modelo no meio da
sessão, `/cost`, testes offline e um teste live barato. Fizemos isso em
WB-27 a WB-30: `Provider`, system prompt, `npm run chat` e `npm run test:live`.

8–9 dez · PRs #58–#65 · Linear WB-27 a WB-30

## O que construímos

| Ticket | O quê                                                                     | PR  |
| ------ | ------------------------------------------------------------------------- | --- |
| —      | `/linear-issue`, uma skill que rascunha issues do Linear, pergunta e cria | #58 |
| —      | As issues do Dia 6 no backlog                                             | #59 |
| WB-27  | Anthropic e OpenAI atrás de um `Provider` só (`src/lib/providers.ts`)     | #60 |
| WB-28  | O system prompt do WorkBot (`src/lib/system-prompt.ts`)                   | #61 |
| —      | Backlog atualizado: WB-28 concluído, WB-25 e WB-26 adicionados            | #62 |
| WB-29  | Um chat no terminal, `npm run chat`, com `/model`, `/system` e `/cost`    | #64 |
| WB-30  | Testes live na API real, `npm run test:live`                              | #65 |

- **Provedores** (#60): `anthropic()` e `openai()` retornam o mesmo
  `Provider`: `stream(completion, onText)` faz o streaming da resposta e
  resolve com os tokens usados. Cada um lista seus modelos com o preço
  publicado por milhão de tokens. Os SDKs repetem 3 vezes em caso de rate
  limit. Os testes rodam cada SDK de verdade sobre um `fetch` falso que
  responde com Server-Sent Events gravados.
- **System prompt** (#61): 169 palavras em 4 partes: quem o WorkBot é, de
  onde vêm as respostas (documentos da empresa, citados, ou a equipe a quem
  perguntar), o que ele nunca faz (um limite sem fonte, dados pessoais de um
  funcionário para outro, uma aprovação) e como ele escreve. Um teste
  confere que ele cita a equipe dona de cada política.
- **Chat no terminal** (#64): uma `Session` guarda o histórico e o custo de
  cada turno; `cli/chat.ts` é só o loop em volta dela. Um turno que falha
  não deixa nada no histórico; `/model openai gpt-5.4-mini` troca de
  provedor e mantém a conversa; `/cost` precifica cada turno pelo modelo que
  respondeu e aponta qualquer modelo sem preço.
- **Testes live** (#65): `vitest.live.config.ts` roda só
  `src/**/*.live.test.ts`, com apenas as chaves de modelo do `.env.local`.
  `npm test` e a CI os pulam, então continuam offline e de graça.
- **`/linear-issue`** (#58): transforma uma tarefa em issues com 2 a 4
  critérios, um tamanho, um rótulo de dia e uma data de entrega, mostra
  para aprovação, depois cria no Linear e copia para `docs/backlog.md`. As
  issues do Dia 6 e do Dia 7 foram feitas com ela.

## Números

| Loop (branch → merge)      | Código | Total    |
| -------------------------- | ------ | -------- |
| Skill `/linear-issue`      | 1:29   | **3:00** |
| Issues do Dia 6 no backlog | 0:27   | **1:45** |
| WB-27 provedores           | 4:36   | 6:33     |
| WB-28 system prompt        | 4:07   | **5:29** |
| Backlog: WB-28 concluído   | 0:26   | **2:07** |
| Backlog: WB-25 e WB-26     | 1:27   | **2:57** |
| WB-29 chat no terminal     | 3:49   | **5:17** |
| WB-30 testes live          | 1:49   | **3:07** |
| **Média**                  | 2:16   | **3:47** |

- 7 de 8 loops dentro da meta de 6:00; os 4 loops de ticket tiveram média
  de 5:07.
- Testes: de 230 para 261 offline, mais 3 live.
- Chamadas reais quase não custam nada: a primeira resposta do Haiku
  ("Blue") $0.000005, as duas recusas do system prompt $0.000167, um chat
  com troca de modelo $0.000130.
- A revisão do Codex pegou um bug: o SDK da OpenAI lança erro quando é
  criado sem chave, então listar os modelos também falhava. Agora os
  clientes são criados na primeira chamada (#60).

## O que aprendemos

- **Uma chave de API precisa passar por três portões.** Ela tem que
  pertencer a um workspace (não o Default), a organização precisa de
  créditos e o limite mensal de gasto tem que estar acima do que foi usado.
  Cada portão falha com sua própria mensagem; uma chave revogada ou digitada
  errado falha com `401 invalid x-api-key`. Testamos sete chaves;
  conferimos cada uma só pelo prefixo e pelo tamanho, nunca imprimindo.
- **Não julgue uma chave pelo prefixo.** Chamamos chaves `sk-ant-usr…` de
  inválidas; a próxima com esse prefixo funcionou. Só a resposta da API diz.
- **Os modelos atuais do Claude recusam `temperature`.** `anthropic()` lança
  erro antes de enviar e pede um esforço (`low`, `medium`, `high`) no lugar.
  Temperature ainda funciona na OpenAI.
- **Merge, limpeza e Linear são passos separados.** Um comando encadeado
  continuou depois que a CI falhou: apagou a branch, o que fechou o PR #61,
  e marcou WB-28 como concluído. O PR foi reaberto e passou por merge
  depois de uma nova execução verde. Agora a limpeza só roda depois que o
  PR aparece como `MERGED`.
- **O primeiro teste de banco pode estourar o tempo num runner de CI
  frio.** Ele abre o Postgres embutido dentro do limite de 5 s; passou na
  nova execução.

## Em aberto

- **A OpenAI nunca foi chamada ao vivo.** `OPENAI_API_KEY` não está
  definida, então os testes live da OpenAI são pulados; streams gravados
  cobrem essa parte.
- **O teste de saúde instável** (`/api/health with a real database`) ainda
  tem um limite de 5 s na CI.
