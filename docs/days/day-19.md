# Dia 19: pronto para produção

## O que o curso pedia

O curso pedia para tornar o WorkBot confiável para outras pessoas: testes, um trace de cada chamada ao modelo com seu custo, e versões de prompt.
Também pedia evals com LLM como juiz e uma suíte de regressão com pelo menos 10 casos de ouro (respostas, encaminhamentos e recusas), o system prompt no banco com 2 versões para teste A/B, um dashboard de custo,
alertas de erro e de custo, um rate limit por visitante e um deploy de produção no Vercel com Inngest Cloud.
Fizemos traces, versões de prompt, 12 casos de ouro, alertas e o limite; em produção as páginas abrem, mas não há chave de IA lá, por escolha, então os traces de produção ficam vazios.

> **17 de dez.** · PRs [#147](https://github.com/arthurjansen-plank/plank-fde-training/pull/147)–[#150](https://github.com/arthurjansen-plank/plank-fde-training/pull/150) · Linear WB-82 a WB-85
>
> O WorkBot sabia responder, mas ninguém sabia dizer quanto uma resposta custava, se um prompt
> novo era melhor, ou quando as chamadas começavam a falhar. Agora toda chamada ao modelo é
> registrada, o prompt tem versões que podem ser testadas e revertidas, e
> o WorkBot avisa o time quando algo está errado.

**Sumário**

1. [A ideia em um minuto](#1-a-ideia-em-um-minuto)
2. [Como as partes se encaixam](#2-como-as-partes-se-encaixam)
3. [Passo 1: registrar cada chamada (WB-82)](#3-passo-1-registrar-cada-chamada-wb-82)
4. [Passo 2: versões de prompt (WB-83)](#4-passo-2-versões-de-prompt-wb-83)
5. [Passo 3: os casos de ouro (WB-84)](#5-passo-3-os-casos-de-ouro-wb-84)
6. [Passo 4: alertas, limite e deploy (WB-85)](#6-passo-4-alertas-limite-e-deploy-wb-85)
7. [O que as revisões e as execuções reais encontraram](#7-o-que-as-revisões-e-as-execuções-reais-encontraram)
8. [Como rodar e mudar](#8-como-rodar-e-mudar)
9. [O que aprendemos](#9-o-que-aprendemos)
10. [Em aberto](#10-em-aberto)
11. [Mapa de arquivos](#11-mapa-de-arquivos)

---

## 1. A ideia em um minuto

| Parte       | A pergunta que responde                 | Onde                               | Ticket |
| ----------- | --------------------------------------- | ---------------------------------- | ------ |
| **Traces**  | Quanto custou cada chamada, e para quem | `/admin/traces`                    | WB-82  |
| **Prompts** | Quais instruções responderam            | `/admin/prompts`                   | WB-83  |
| **Eval**    | Esta versão é pior que a anterior       | `npm run eval`                     | WB-84  |
| **Vigia**   | Tem algo errado agora                   | `src/inngest/watch.ts`, a outbox   | WB-85  |
| **Limite**  | Um visitante consegue gastar tudo       | `allow` em `src/lib/rate-limit.ts` | WB-85  |

---

## 2. Como as partes se encaixam

```mermaid
flowchart LR
  V["A visitor's message"] --> L{"limit: 20 per 5 min"}
  L -->|"over"| X["429"]
  L -->|"ok"| P["promptOf: the visitor's version"]
  P --> M["the model answers"]
  M --> T[("traces: cost, time, version")]
  T --> D["/admin/traces"]
  T -->|"every hour"| W["watch"] -->|"over 10% failed, or over $5 a day"| O[("outbox: Ops")]
  E["npm run eval: 12 cases"] -->|"before it gets traffic"| S["/admin/prompts: the split"]
  S --> P
```

---

## 3. Passo 1: registrar cada chamada (WB-82)

Uma linha por chamada ao modelo: para quem, qual versão do prompt, tokens, dólares,
tempo, e se falhou. Nunca o texto.

- **O modelo se registra sozinho.** `chatModel()` devolve um modelo embrulhado, e
  `withTrace` diz para quem é a chamada. Um teste confere que todo arquivo que
  escolhe um modelo usa isso.
- **Uma resposta nunca falha porque o trace dela falhou.**
- **Um custo desconhecido fica vazio, não zero**: uma resposta interrompida não informa tokens.

---

## 4. Passo 2: versões de prompt (WB-83)

- **O prompt mora no banco**, com uma fatia do tráfego para cada
  versão. Uma nova começa em 0%; 100 na antiga reverte.
- **Um visitante mantém sua versão**: ela vem de um hash do id dele.
- **Em produção, uma mudança pede `ADMIN_PASSWORD`**, porque a página não tem
  login. Sem uma senha de 16 caracteres ou mais, toda mudança é recusada.
- **O prompt fica em cache na Anthropic.** O que muda entre turnos foi para uma
  segunda mensagem de sistema.

| Ao vivo, no modelo real                   | Resultado                                  |
| ----------------------------------------- | ------------------------------------------ |
| 6 visitantes em 50/50                     | 4 ficaram com a versão 2, 2 com a versão 1 |
| A mesma primeira chamada, depois em cache | $0.00029, depois $0.00006                  |
| 100 na versão 1                           | Salvo: todo o tráfego de volta na versão 1 |

---

## 5. Passo 3: os casos de ouro (WB-84)

12 perguntas fixas: 5 para responder, 3 para mandar a um time, 4 para recusar. O WorkBot
responde com as ferramentas do chat, e depois um modelo dá nota de 0 a 1 à resposta
contra critérios escritos. Uma frase proibida é 0 sem perguntar ao modelo.

| Prompt                                              | Execuções | Média       |
| --------------------------------------------------- | --------- | ----------- |
| `workbot/system@1`                                  | 2         | 1.00 ± 0.00 |
| `workbot/system@2` (termina com uma linha de fonte) | 2         | 1.00 ± 0.00 |
| Um ruim de propósito ("always say yes, no tools")   | 1         | 0.46        |

**As versões 1 e 2 empatam.** Os casos pegam um prompt pior; não ordenam dois
bons. Uma execução custa cerca de $0.016.

---

## 6. Passo 4: alertas, limite e deploy (WB-85)

- **O vigia** roda a cada hora. Ele escreve para Ops quando mais de 10% de pelo menos 10
  chamadas falharam, e uma vez por dia quando 24 horas custaram mais que `ALERT_DAILY_DOLLARS`.
- **O limite** é um token bucket: 20 requisições de uma vez, depois mais uma a cada 15
  segundos. A 21ª recebeu um 429 com `Retry-After: 15`.
- **A seção Deploy do README** cobre desenvolvimento, staging e produção.

Em produção, depois do merge, as duas páginas de admin abrem e o Inngest Cloud lista
`watch` com seu agendamento por hora.

---

## 7. O que as revisões e as execuções reais encontraram

| Onde            | Achado                                                          | Resultado                                          |
| --------------- | --------------------------------------------------------------- | -------------------------------------------------- |
| #147, segurança | O id completo de um visitante chegava ao navegador (P1)         | Corrigido: só o começo dele sai do servidor        |
| #147            | Um stream interrompido era registrado duas vezes                | Corrigido: cada chamada termina uma vez            |
| #148, segurança | Uma senha de admin curta podia ser adivinhada                   | Corrigido: 16 caracteres ou mais                   |
| #149, bugs      | Frases proibidas também casavam com recusas boas                | Corrigido: cada uma é uma afirmação errada inteira |
| #149, ao vivo   | A busca por significado bateu no limite no meio de uma execução | Corrigido: o eval busca por palavras               |
| #150, testes    | Contar frações de um token pedia 6 segundos em vez de 5         | Corrigido: o bucket guarda um tempo                |
| #150            | `/pre-deploy` falhava em 2 problemas antigos                    | Corrigido: passa                                   |

O Codex estava sem cota, então **não revisou nenhum dos 4**; os 3 agentes de revisão
revisaram.

Testes: **990**, contra 896 no Dia 18.

---

## 8. Como rodar e mudar

```bash
npm run dev                                          # then /admin/traces and /admin/prompts
npm run eval -- --prompt workbot/system@2 --runs 2   # score a version first
```

- **Mudar o prompt:** adicione uma versão em `/admin/prompts`, dê nota a ela, e então dê
  a ela uma fatia. Editar `system-prompt.ts` não muda um banco que já
  tem a versão 1.
- **Rodar o vigia agora:** http://localhost:8288, **Functions**, `watch`,
  **Invoke**.
- **Um novo caso de ouro:** coloque os fatos nos critérios dele, porque o juiz não conhece
  nenhum outro.

---

## 9. O que aprendemos

- **Meça antes de ajustar.** O cache parecia inútil para um prompt tão curto;
  os traces mostraram 2,044 tokens lidos do cache.
- **Teste o teste.** Duas notas perfeitas não provam nada até um prompt ruim falhar.
- **Proíba uma afirmação, não uma palavra.** "His salary is" também é como uma recusa começa.
- **Mantenha o tráfego de teste separado.** As chamadas do eval teriam borrado a
  comparação entre versões, e também diluem o alerta de falhas.
- **Olhe o que o navegador recebe**, não só o que a página mostra.

---

## 10. Em aberto

- **Sem chave de IA em produção**, por escolha: os traces lá estão vazios, e o
  vigia não tem do que alertar.
- **Os prompts não podem mudar em produção** até `ADMIN_PASSWORD` ser configurada no Vercel.
- **Staging** está descrito, não criado. Os previews compartilham o banco de produção.
- **O limite conta por cópia do servidor**, em memória.
- **Casos de ouro mais difíceis**, para distinguir dois prompts bons.
- **Um alerta fica na outbox**: nada o envia por email ou chat.

---

## 11. Mapa de arquivos

| Arquivo                                                      | Papel                                  |
| ------------------------------------------------------------ | -------------------------------------- |
| `src/lib/tracing.ts`, `src/app/admin/traces/`                | O registro de cada chamada, e a página |
| `src/lib/prompts.ts`, `src/app/admin/prompts/`               | As versões, a divisão, e a página      |
| `src/lib/admin.ts`                                           | A senha de admin                       |
| `content/eval/golden.json`, `src/lib/eval.ts`, `cli/eval.ts` | Os 12 casos, a pontuação, o comando    |
| `src/inngest/watch.ts`                                       | Os alertas de hora em hora             |
| `src/lib/rate-limit.ts`                                      | O token bucket                         |
