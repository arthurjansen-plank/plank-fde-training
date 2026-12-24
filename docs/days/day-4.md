# Dia 4: sessões em paralelo em git worktrees

## O que o curso pedia

- Rodar várias sessões do Claude Code em paralelo no mesmo repositório, para
  entregar mais features por hora do que uma sessão por vez.
- Entregas: 4 ou mais features em paralelo, cada uma na sua worktree e PR; um
  site público como segundo app no mesmo repositório, checado pelo `check` da
  raiz; arquivos CLAUDE.md por pasta; e o tempo por feature em paralelo contra
  sequencial.
- Entregamos as 4 features, o site e os CLAUDE.md; nesta medição, o paralelo
  saiu mais lento por feature (12:58 contra 6:36).

7–8 de dez. · PRs #38–#46 · Linear WB-5 a WB-11, WB-24

## O que construímos

- **Quatro tickets ao mesmo tempo**, cada um na sua git worktree
  (`../workbot-wb-<n>`) com sua branch e seu `npm install`:

  | Ticket (curso) | O quê                                                 | PR  |
  | -------------- | ----------------------------------------------------- | --- |
  | WB-5 (WB-12)   | Página de detalhe `/requests/<id>`, 404 se não existe | #38 |
  | WB-6 (WB-13)   | Botões que mudam o status de uma solicitação          | #41 |
  | WB-7 (WB-14)   | Filtros de time e status no endereço                  | #39 |
  | WB-8 (WB-15)   | 8 políticas da empresa em Markdown, `/policies`       | #40 |

- **Regras por pasta** (#42, WB-9): `src/app/api/CLAUDE.md` e
  `content/policies/CLAUDE.md`, carregados só onde se aplicam.
- **Testes que checam regras, não exemplos** (#43): testes de propriedade em
  milhares de entradas com semente, contratos formulário ↔ schema, payloads de
  XSS, abuso da API e consistência docs ↔ rotas. No dia, os testes foram de 43
  para 142.
- **Diário** (#44, #45): estas notas, e os tempos do ciclo movidos para o Dia 2.
- **O site público** (#46, WB-10): `site/` é o `workbot-site`, um segundo app
  Next.js feito com `create-next-app`, na porta 3001. É um workspace do npm com
  um único lockfile; o tsconfig e o ESLint da raiz o ignoram, e o
  `npm run check` da raiz roda o check do site por último. `site/AGENTS.md` diz
  o que ele é e o que não é. Construído em sequência, no relógio do ciclo.

## Números

Paralelo contra sequencial (WB-11), incluindo o merge:

| Trabalho                   | De                                              | Até                          | Total | Por feature |
| -------------------------- | ----------------------------------------------- | ---------------------------- | ----- | ----------- |
| 4 tickets em 4 worktrees   | worktrees criadas, 7 de dez. 19:25:10 UTC       | último merge (#41), 20:17:03 | 51:53 | **12:58**   |
| O site público, uma sessão | `npm run loop -- start`, 8 de dez. 14:25:47 UTC | merge (#46), 14:32:20        | 6:36  | **6:36**    |

- **O paralelo foi mais lento por feature desta vez.** Três dos quatro PRs
  tiveram merge a até 3 minutos um do outro (19:56–19:59 UTC); o quarto definiu
  o total.
- **Etapa mais lenta, paralelo: WB-6.** A sessão dele parou com o trabalho sem
  commit; ele foi movido para cima da main depois que os outros três tiveram
  merge, o conflito em `src/lib/requests.ts` foi resolvido, e o merge saiu 18
  minutos depois dos outros.
- **Etapa mais lenta, sequencial: coding (5:27 de 6:36),** que inclui criar o
  app e esperar as aprovações do dono. As outras etapas somaram 1:09.
- Do pull request aberto ao merge: 1 a 7 minutos cada.
- Checagem de mutação: 11 bugs plantados de propósito, 11 pegos pelos testes novos.

## O que aprendemos

- **Uma branch vive em uma worktree por vez.** Para trabalhar nela, entre
  naquela worktree em vez de fazer checkout de novo.
- **As worktrees compartilham um único git stash.** Um `git stash pop` puro pode
  pegar as mudanças de outra sessão; deixe o trabalho de lado com um commit ou
  um stash nomeado.
- **Scripts não podem assumir a pasta principal.** Nosso script de ship fazia
  `cd` no checkout principal, o que teria feito commit na `main` a partir de uma
  worktree.
- **Tickets em paralelo colidem onde o ticket diz que vão colidir.** O WB-6
  tinha construído a própria página de detalhe enquanto o WB-5 construía a de
  verdade; ele foi movido para cima da main e ficou só com os botões de status.
  `src/lib/requests.ts` teve conflito, como esperado.
- **A ordem de merge desviou.** O plano era WB-12 → 15 em ordem, com rebase em
  cada um; os PRs tiveram merge como #38, #40, #39, #41, e o WB-8 usou um merge
  commit. O resultado na main é o mesmo; o histórico não.
- **O streaming fixa o status code cedo.** Com Cache Components a casca é
  enviada primeiro, então `notFound()` dentro de `<Suspense>` mostra a página
  404 com HTTP 200 e `noindex`.
- **Um arquivo de notas pode virar dado.** `content/policies/CLAUDE.md` foi lido
  como uma política e quebrou o build; o leitor agora o ignora.
- **O paralelo só compensa se toda sessão terminar.** Quatro sessões são tão
  rápidas quanto a mais lenta, e a última a ter merge ainda paga pelos conflitos
  que as outras deixaram. Instrua cada sessão a fazer commit cedo e confira as
  que ficam em silêncio.
- **Docs desatualizam; links apodrecem.** O "Live demo" do README ainda apontava
  para um preview do Dia 1, agora atrás do login da Vercel. O Codex achou isso
  ao revisar o link do site para o app (#46).
- **Bons testes acham bugs.** Os testes novos acharam que as leituras devolviam
  os objetos guardados (quem chamava podia editar o store) e que links Markdown
  `//host` contavam como internos do app. Ambos corrigidos.

## Em aberto

- Os dois apps carregam fontes com `next/font/google`, que as baixa no build. O
  Codex apontou isso (P1) para o site; todo build do CI e da Vercel tem rede,
  então fica, mas um build sem rede falharia nos dois.
- O site ainda não tem deploy próprio; roda localmente na porta 3001.
