# Dia 18: workflows duráveis

## O que o curso pedia

O curso pedia para mover o pipeline de documentos do WorkBot para o Inngest, para as execuções sobreviverem a crashes, deploys e longas esperas por revisão humana.
A entrega: um workflow de aprovação durável (classificar, extrair, validar, pausar para um revisor quando há dúvida, registrar e avisar),
uma página de admin que recebe lotes de até 10 documentos e mostra o status de cada um, e lembretes diários por cron, no Vercel com Inngest Cloud.
Construímos o workflow, `/admin/inbox` e os lembretes, e subimos no Inngest Cloud; em produção, porém, nenhum documento foi lido pela IA, porque o app publicado não tem chave da Anthropic.

> **16–17 de dez.** · PRs [#143](https://github.com/arthurjansen-plank/plank-fde-training/pull/143)–[#145](https://github.com/arthurjansen-plank/plank-fde-training/pull/145) · Linear WB-78 a WB-81
>
> O Dia 17 lia um documento dentro de uma única requisição web: um crash ou um deploy perdia
> o trabalho, e ninguém podia levar um dia para responder uma pergunta. Agora o
> [Inngest](https://www.inngest.com) roda isso como um **workflow durável**: cada
> passo é salvo, uma execução pode esperar 3 dias por uma pessoa, e ela continua do
> passo onde estava depois de um restart.
>
> Em `/admin/inbox` você sobe um lote, acompanha cada documento e aprova ou
> rejeita os duvidosos. Os lembretes saem toda manhã.

**Sumário**

1. [A ideia em um minuto](#1-a-ideia-em-um-minuto)
2. [Como as partes se encaixam](#2-como-as-partes-se-encaixam)
3. [Passo 1: o motor (WB-78)](#3-passo-1-o-motor-wb-78)
4. [Passo 2: o workflow de aprovação (WB-79)](#4-passo-2-o-workflow-de-aprovação-wb-79)
5. [Passo 3: a inbox e os lembretes (WB-80)](#5-passo-3-a-inbox-e-os-lembretes-wb-80)
6. [Passo 4: produção (WB-81)](#6-passo-4-produção-wb-81)
7. [O que as revisões e as execuções reais encontraram](#7-o-que-as-revisões-e-as-execuções-reais-encontraram)
8. [Como rodar e mudar](#8-como-rodar-e-mudar)
9. [O que aprendemos](#9-o-que-aprendemos)
10. [Em aberto](#10-em-aberto)
11. [Mapa de arquivos](#11-mapa-de-arquivos)

---

## 1. A ideia em um minuto

| Parte         | O que faz                                                        | Onde                               | Ticket |
| ------------- | ---------------------------------------------------------------- | ---------------------------------- | ------ |
| **Motor**     | Guarda onde cada execução está, chama o app para o próximo passo | `/api/inngest`, `npm run inngest`  | WB-78  |
| **Aprovação** | Lê um documento, espera uma pessoa quando há dúvida, registra    | `src/inngest/document-approval.ts` | WB-79  |
| **Inbox**     | Subir um lote, acompanhar, aprovar ou rejeitar, ler a outbox     | `/admin/inbox`                     | WB-80  |
| **Lembretes** | Toda manhã: revisões atrasadas e pedidos antigos                 | `src/inngest/reminders.ts`         | WB-80  |
| **Cloud**     | O mesmo motor para o app publicado                               | Inngest Cloud, no Vercel           | WB-81  |

O Inngest nunca roda o nosso código. Ele lembra onde cada execução está e chama
`/api/inngest` para um passo de cada vez, então nada precisa ficar rodando enquanto
um documento espera.

---

## 2. Como as partes se encaixam

```mermaid
flowchart LR
  U["/admin/inbox: upload"] -->|"document/received"| C["classify"]
  C --> E["extract"]
  E -->|"all sure"| F["file"]
  E -->|"doubtful"| A["ask-for-review"]
  A --> W["review: waits ≤ 3 days"]
  B["Approve or Reject"] -->|"document/reviewed"| W
  W -->|"approve"| F
  W -->|"reject"| R["reject"]
  W -->|"no answer"| X["expire"]
  F --> T["attach"] --> N["notify"]
  M["9:00 UTC, or the button"] --> L["reminders"] --> O[("outbox")]
  N --> O
```

---

## 3. Passo 1: o motor (WB-78)

- **3 eventos**, cada um com um schema Zod: `document/received`,
  `document/reviewed` e `reminders/requested`. Eles levam ids e
  decisões, nunca um arquivo.
- **O modo dev vem do `NODE_ENV`, não de uma chave ausente.** O
  `isDev: !signingKey` do ticket deixaria um deploy que perdeu a chave rodar qualquer chamada
  sem assinatura.
- **Um build de produção recusa toda chamada sem assinatura**: 500 sem chave, 401
  com chave. Isso inclui os syncs, então ninguém consegue registrar outra URL.

---

## 4. Passo 2: o workflow de aprovação (WB-79)

Um passo cujo resultado não foi registrado roda de novo, então **toda escrita é segura para
repetir**:

- o pedido e seu registro usam o id da linha da inbox, e um segundo insert
  devolve o primeiro;
- cada mensagem tem uma chave;
- um evento entregue duas vezes encontra a linha já depois de `received` e para.

A espera começa junto com o pedido de revisão, então uma resposta rápida
nunca se perde. Uma correção só pode mexer nos campos em dúvida.

---

## 5. Passo 3: a inbox e os lembretes (WB-80)

- **Tudo ou nada:** um arquivo ruim, ou um motor que não responde, não deixa
  nenhuma linha para trás.
- **A página acompanha uma execução** a cada 3 segundos, só enquanto alguma está lendo.
- **Uma linha que espera mostra os valores que foram lidos**, para o revisor saber
  o que está aprovando.
- **Nenhum id de quem subiu é mostrado.** Ele é o cookie do visitante: a identidade dele.
- **Um passo por lembrete**, então só o que falha é enviado de novo.

Ao vivo no Chrome, com `next dev`, `npm run inngest` e o modelo real:

| Verificação                               | Resultado                                                                                 |
| ----------------------------------------- | ----------------------------------------------------------------------------------------- |
| 4 documentos de uma vez                   | 3 Filed, 1 Needs review; o lote mais rápido em 5 s                                        |
| Approve                                   | Filed cerca de 1 s depois                                                                 |
| Reject                                    | Terminou sem pedido                                                                       |
| Servidor derrubado durante o `extract`    | Depois do restart, `classify` não rodou de novo; `extract` passou na 2ª tentativa, 4 de 4 |
| Lembretes                                 | 1 para uma revisão envelhecida para 30 horas, 4 para pedidos abertos antigos              |
| Um programa renomeado, 11 arquivos, 11 MB | Recusado, com o motivo                                                                    |

---

## 6. Passo 4: produção (WB-81)

A integração do Inngest com o Vercel configurou as duas chaves, e o Inngest Cloud lista as
3 funções do app. O primeiro upload ao vivo então ficou **preso em Received**:

```text
upload    ──▶ server copy A: saves the file in A's memory
Inngest   ──▶ server copy B: "what document?" → skipped
```

Sem `DATABASE_URL`, cada cópia do servidor no Vercel mantém seu próprio banco
em memória, uma lacuna aberta desde o Dia 5. Depois que a configuração do projeto foi alterada e
o deploy refeito, cada carregamento de página mostrou as mesmas linhas e um pedido registrado permaneceu.

| No app publicado                                | Resultado                                                    |
| ----------------------------------------------- | ------------------------------------------------------------ |
| `POST` e `PUT` sem assinatura em `/api/inngest` | 401                                                          |
| Um pedido registrado, e as linhas da inbox      | Mantidos                                                     |
| Rodar os lembretes agora                        | Concluído no Inngest Cloud em 0.9 s                          |
| Um passo que continua falhando                  | Repetido, depois o handler de falha marcou a linha Failed    |
| **Um documento lido pela IA**                   | **Não funciona:** o app publicado não tem chave da Anthropic |

**Decisão:** o dono escolheu deixar a chave de IA fora do site público. Então o WB-81 foi
fechado com seu segundo critério **não atendido**: nenhum documento chegou a Filed
ou Needs review em produção.

---

## 7. O que as revisões e as execuções reais encontraram

| Onde             | Achado                                                                       | Resultado                                             |
| ---------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------- |
| #143, segurança  | Modo dev a partir de chave ausente falha aberto                              | Corrigido: `!config.isProduction`                     |
| #143, segurança  | Um sync sem assinatura poderia registrar outra URL                           | Corrigido: `enableUnauthedSync: false`                |
| #144, Codex      | Um passo `file` repetido registraria um segundo pedido (P1)                  | Corrigido: o pedido usa o id da linha                 |
| #144, bugs       | Uma revisão enviada antes de a espera começar se perdia                      | Corrigido: os dois começam juntos                     |
| #144, ao vivo    | Um evento reenviado reabria um documento registrado                          | Corrigido: `classify` confere se a linha é `received` |
| #145, segurança  | O erro bruto de uma execução falha aparecia numa página pública              | Corrigido: uma mensagem fixa                          |
| #145, velocidade | Um acúmulo de revisões podia passar dos 1,000 passos por execução do Inngest | Corrigido: no máximo 100                              |
| Produção         | Cada cópia do servidor tinha seu próprio banco                               | Corrigido na configuração do projeto, não no código   |

O Codex ficou sem cota durante a terceira rodada do #144 (até 2027-01-02), então
**ele não revisou o #145**; os 3 agentes de revisão revisaram.

Testes: **896**, contra 852 no Dia 17.

---

## 8. Como rodar e mudar

```bash
npm run dev       # the app, on :3000
npm run inngest   # the engine, on :8288, with a dashboard of every run
```

- Abra `/admin/inbox` e suba alguns PDFs ou imagens.
- O motor de dev guarda suas esperas em memória: reiniciar **ele** esquece os
  documentos que esperam. Reiniciar o app não.
- **Testes:** `npm test -- inngest inbox`. Use um novo `InngestTestEngine` por
  execução: ele guarda os mocks de passo.
- **Um novo workflow:** uma função em `src/inngest/`, listada em
  `src/app/api/inngest/route.ts`, senão ela nunca roda.

---

## 9. O que aprendemos

- **Um passo pode rodar duas vezes.** Dê a toda escrita um id ou uma chave antes de contar
  com as novas tentativas.
- **Comece a esperar antes de perguntar.** Uma resposta rápida pode chegar antes da espera.
- **Uma configuração ausente precisa falhar fechada.** Uma chave que some deveria parar
  o app, não abri-lo.
- **Derrube o servidor para provar que é durável.** O trace mostrou qual passo rodou
  de novo e qual não.
- **Health checks verdes podem mentir.** `/api/health` dizia `database: ok` enquanto
  cada cópia do servidor tinha um banco diferente.
- **Teste no app publicado.** Os dois problemas de produção eram invisíveis numa
  máquina só.

---

## 10. Em aberto

- **IA em produção:** `/admin/inbox` recebe arquivos lá, mas cada um termina como
  Failed até `ANTHROPIC_API_KEY` ser configurada. O chat falha pelo mesmo motivo.
- **Sem login:** qualquer um que abra `/admin/inbox` pode ler e aprovar.
- **`/api/health` deveria dizer quando o banco está em memória.**
- **Corrigir um campo na página:** o workflow aceita correções; a
  página só aprova ou rejeita.
- **O limite do Vercel para o tamanho de uma requisição**, cerca de 4.5 MB, é menor que os
  50 MB por lote da página.

---

## 11. Mapa de arquivos

| Arquivo                                          | Papel                                           |
| ------------------------------------------------ | ----------------------------------------------- |
| `src/inngest/client.ts`, `src/inngest/events.ts` | O client e os 3 eventos                         |
| `src/app/api/inngest/route.ts`                   | Onde o motor chama o app                        |
| `src/inngest/document-approval.ts`               | O workflow de aprovação                         |
| `src/inngest/reminders.ts`                       | Os lembretes da manhã                           |
| `src/lib/inbox.ts`, `src/lib/notify.ts`          | Os documentos a caminho, e a outbox             |
| `src/app/admin/inbox/`                           | A página, sua tabela, sua outbox e suas 3 ações |
