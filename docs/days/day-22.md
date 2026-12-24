# Dia 22: Uma frota de agentes de código

## O que o curso pedia

O curso pedia rodar uma frota de cerca de 50 agentes de código ao mesmo tempo, em tarefas pequenas e bem
especificadas, e mergear o trabalho com segurança: revisão automática, CI e uma fila de merge em lotes. A entrega: 50
tarefas viradas issues com label, um `scripts/fleet.mjs` que despacha, revisa, mergeia e reporta, e um `docs/fleet.md`
com merges por hora, reverts e tempo do brief ao merge. Fizemos as 50 tarefas e todas foram mergeadas; os briefs
ficaram em `docs/fleet/batch-1.md`, e a via na nuvem não rodou (o dono escolheu rodar só local).

> **18–21 de dez** · PRs [#219](https://github.com/arthurjansen-plank/plank-fde-training/pull/219)–[#278](https://github.com/arthurjansen-plank/plank-fde-training/pull/278) · Linear WB-94 a WB-98
>
> 50 tarefas pequenas viraram 50 issues no GitHub. Agentes, cada um na sua worktree, abriram um PR cada, e uma fila de
> merge os revisou com 4 revisores, mergeou os aprovados e conferiu a `main`. Os 50 estão mergeados: 43 só pela frota,
> e 7 pelo dono.

**Conteúdo**

1. [O que construímos](#1-o-que-construímos)
2. [Briefs e issues (WB-94)](#2-briefs-e-issues-wb-94)
3. [O revisor de brief (WB-95)](#3-o-revisor-de-brief-wb-95)
4. [Despacho (WB-96)](#4-despacho-wb-96)
5. [A fila de merge (WB-97)](#5-a-fila-de-merge-wb-97)
6. [A execução (WB-98)](#6-a-execução-wb-98)
7. [Números](#7-números)
8. [O que aprendemos](#8-o-que-aprendemos)
9. [Em aberto](#9-em-aberto)

---

## 1. O que construímos

| Ticket | O quê                                                                                             | PRs                                |
| ------ | ------------------------------------------------------------------------------------------------- | ---------------------------------- |
| WB-94  | A skill `/brief`, [50 briefs](../fleet/batch-1.md) e `fleet.mjs file`: uma issue por brief        | #219                               |
| WB-95  | O agente `brief-reviewer`; `/pr-review` roda 4 revisores e termina com `Verdict:`                 | #220                               |
| WB-96  | `fleet.mjs dispatch` e `status`: um agente por issue, na sua própria worktree                     | #222                               |
| WB-97  | `fleet.mjs merge` e `run`: o ciclo de revisão, merge e revert; depois `requeue` e `/linear-fleet` | #224, #235, #239, #276, #278       |
| WB-98  | A execução das 50 tarefas, e [o que ela nos ensinou](../fleet.md)                                 | 50 PRs da frota, #277, este jornal |

---

## 2. Briefs e issues (WB-94)

- **`/brief`** escreve uma tarefa que um agente consegue terminar sozinho: um objetivo, critérios que passam ou falham,
  restrições, os arquivos que ela muda e lê, e o teste a escrever primeiro.
- **50 briefs a partir de um levantamento de 3 áreas:** bibliotecas e rotas, CLIs e scripts, e páginas e componentes.
  Um segundo modelo leu todos antes de qualquer agente começar, e achou 9 problemas, todos corrigidos.
- **`fleet.mjs file`** recusa um brief com campo faltando, 2 briefs que mudam o mesmo arquivo, e qualquer arquivo que
  uma tarefa da frota não pode tocar (`package.json`, `.env*`, `.github/`, `.claude/`). A primeira reexecução criou 3
  duplicatas, porque a busca do GitHub tem atraso. O script agora lê as issues pela API REST.

---

## 3. O revisor de brief (WB-95)

O 4º revisor lê a issue que o PR fecha, depois os testes, depois o código. Ele reporta cada critério como
`[met and tested]`, `[met but untested]` ou `[not met]`. A última linha do `/pr-review` é exatamente `Verdict: approve`
ou `Verdict: request changes`, para que um script consiga ler. No #161 ele marcou 3 de 3 critérios como
`[met but untested]`, o que estava certo, em 16 s por $0.24.

---

## 4. Despacho (WB-96)

- Cada issue `fleet` aberta ganha uma worktree em `fleet/<issue>` e um `claude -p` headless no Sonnet, sem servidores
  MCP.
- **A revisão de segurança achou 2 problemas graves.** Um agente podia ler o `.env.local` do checkout principal, e todo
  o ambiente do despachante chegava aos agentes. Os dois estão corrigidos. As ferramentas do agente ficam restritas à
  sua worktree, os arquivos env são negados por caminho absoluto (testado ao vivo), e só 9 variáveis passam para o
  agente. Só o despachante abre o PR, depois de conferir que o agente não mudou nada fora do seu brief.
- **A via na nuvem nunca rodou.** `claude --cloud` pede para enviar o repo, e o dono escolheu rodar só local.

---

## 5. A fila de merge (WB-97)

A merge queue do GitHub exige um repo de organização, então `fleet.mjs merge` é nossa:

- Ela revisa até 6 PRs com CI verde em paralelo, e comenta cada revisão.
- Ela faz squash-merge de um PR aprovado só no commit que foi revisado.
- Ela confere a `main` depois do lote: `npm run check`, mais o smoke do eval (5 casos de resposta).
- Uma falha real, vista duas vezes, reverte o último merge por um PR e reabre a sua issue.
- Um pedido de mudanças ganha 1 sessão de nova tentativa. Um segundo põe no PR o label `needs-person`.
- `run` repete dispatch, merge e status a cada 2 minutos, e depois imprime o relatório.

A execução achou 6 problemas na própria fila, cada um corrigido com um teste:

| Problema                                                        | Correção                                                                         |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Um `git fetch` sem limite de tempo travou a execução por 70 min | 2 minutos para toda chamada de `gh` e `git`                                      |
| Agentes terminados ficavam como zumbis e seguravam suas vagas   | `ps` decide quem está vivo, e a execução recolhe seus agentes                    |
| Os testes da `main` só davam timeout, e a fila reverteu a F12   | Quando toda falha é timeout, é a máquina: nada é revertido (#239)                |
| Um agente fez push de uma branch sem commit                     | Conta como início falho, e a tarefa é tentada de novo                            |
| 6 agentes rodando o check completo levaram a carga a 150        | Os agentes rodam seu próprio teste, lint e typecheck; o CI roda o check completo |
| O limite de deploy da Vercel aparecia como CI vermelho          | Só o job `check` conta como CI (#276)                                            |

As 3 saídas do `needs-person` no curso são: mergear, enviar uma correção, ou fechar em troca de um brief melhor. A 3ª
não tinha comando, então `requeue F07` foi adicionado (#235). `/linear-fleet` (#278) agora transforma tickets abertos
do Linear em briefs e issues em ondas, como porta de entrada do próximo lote.

---

## 6. A execução (WB-98)

- **Piloto de 10:** 9 mergeados sozinhos, e 1 foi para uma pessoa (F36). Os outros 40 rodaram em seguida, com
  `--local 6`.
- **9 PRs foram para uma pessoa.** 5 eram código correto, travado só por critérios `[met but untested]` que nenhum
  teste unitário consegue cobrir, e o dono os mergeou. 4 tinham problemas reais:
  - F49 esperava a string de erro errada, então seu teste passava enquanto a funcionalidade não funcionava;
  - o critério da F48 era estreito demais para a correção certa;
  - F38 não anunciava nada para um leitor de tela;
  - F11 estava bloqueada por uma falha antiga no MCP do banco de dados.

  O dono mandou corrigi-los, 2 deles corrigindo o brief, e a fila então os aprovou e mergeou.

- **As revisões pegaram o que o CI não pegou:** 3 bugs reais, e um jeito de sair da transação somente leitura do MCP do
  banco. Essa falha agora é o WB-104, que está no próximo lote.
- [O relato completo](../fleet.md) cobre os formatos que funcionaram, os que não funcionaram, e como os próximos 50
  devem ser.

---

## 7. Números

| O quê                 | Valor                                                                |
| --------------------- | -------------------------------------------------------------------- |
| Tarefas mergeadas     | **50 de 50**: 43 pela fila, 7 pelo dono                              |
| Do início ao merge    | mediana 48 min, p90 107 min                                          |
| Merges por hora       | 0.7, com 70 min parados num `git fetch` travado                      |
| Reverts               | 1, falso (timeouts de teste), e a mudança voltou                     |
| Novas tentativas      | 18 tarefas ganharam uma                                              |
| Sessões de agente     | 78, **$22.17** no total                                              |
| PRs do próprio Dia 22 | 9, da branch ao merge de 3:52 a 12:23 (o PR do WB-96 esperou 3 dias) |
| Testes                | **1,175** (993 no Dia 21)                                            |

Medido, não estimado: `node scripts/fleet.mjs report`, os logs de sessão dos agentes e `npm run loop -- report`.

---

## 8. O que aprendemos

- **O brief é o contrato, e ele pode estar errado.** Em metade dos PRs que foram para uma pessoa, a correção estava no
  brief, não no código. Um brief que espera o valor errado faz passar o teste de uma funcionalidade quebrada.
- **Um critério precisa de um teste, ou ele bloqueia.** "Nada mais mudou" e "`npm run check` passa" soam bem, e o
  revisor não consegue marcá-los como testados.
- **Um laptop não é 6 runners de CI.** A carga da própria frota causou os timeouts, o revert falso e os loops de check
  de 30 minutos.
- **Tarefas pequenas e fechadas rodam sozinhas.** Com uma função, um teste falhando e um arquivo, o trabalho levou de 1
  a 2 minutos de tempo de agente e passou na primeira revisão.
- **A revisão vale o que custa.** 4 revisores pegaram bugs que o CI verde deixou passar, e uma falha de segurança mais
  antiga que a frota.

---

## 9. Em aberto

- **A via na nuvem** precisa do repo conectado ao Claude Code na web. Até lá, `--cloud 12` não roda.
- **O limite diário de deploy da Vercel** bloqueou deploys de produção por 24 h: os PRs da frota o esgotaram.
- **WB-104** (só um comando por vez no MCP do banco) está rodando no próximo lote da frota, com o WB-99.
- **`brief to merge`** marca 67.7 h porque as issues esperaram 3 dias para rodar. O lote 2 vai mostrar o número real.
