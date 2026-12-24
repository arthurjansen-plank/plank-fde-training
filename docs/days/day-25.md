# Dia 25: Evals como portão de merge

## O que o curso pedia

O curso pedia que os evals virassem o ciclo de desenvolvimento do WorkBot: toda mudança de prompt, ferramenta, modelo
ou eval é pontuada contra uma linha de base antes de ir para produção. A entrega: pelo menos 30 casos com fonte por
tarefa (chat, extração, triagem), um juiz calibrado contra 20 respostas pontuadas por uma pessoa, um portão no CI
(smoke em todo PR, suíte completa toda noite) e um placar em `/admin/evals`. A prova: o portão pega um prompt pior de
propósito, e uma melhora real aparece no placar. Fizemos tudo isso: 30 casos por eval, 20 de 20 de acordo, o prompt
pior bloqueado no #342, e o novo prompt (#335) subindo o chat no placar.

> **22–23 de dez** · PRs [#317](https://github.com/arthurjansen-plank/plank-fde-training/pull/317)–[#342](https://github.com/arthurjansen-plank/plank-fde-training/pull/342) · Linear WB-109 a WB-125
>
> Cada eval cresceu para 30 casos revisados, com uma fonte e um subconjunto smoke. Uma pessoa pontuou 20 respostas, e o
> juiz concordou nas 20. `npm run eval -- --gate` decide um merge, o CI o roda em todo pull request, e a `main` o exige.
> Um prompt pior de propósito foi bloqueado. Toda execução vai para `/admin/evals`.

**Conteúdo**

1. [O que construímos](#1-o-que-construímos)
2. [30 casos por eval (WB-109)](#2-30-casos-por-eval-wb-109)
3. [Quanto confiar no juiz (WB-110)](#3-quanto-confiar-no-juiz-wb-110)
4. [O portão e o placar (WB-111)](#4-o-portão-e-o-placar-wb-111)
5. [Provando o portão com um prompt pior (WB-125)](#5-provando-o-portão-com-um-prompt-pior-wb-125)
6. [Comparando os frameworks entre dias (WB-126)](#6-comparando-os-frameworks-entre-dias-wb-126)
7. [A parte da frota](#7-a-parte-da-frota)
8. [Números](#8-números)
9. [O que aprendemos](#9-o-que-aprendemos)
10. [Em aberto](#10-em-aberto)

---

## 1. O que construímos

| Ticket | O quê                                                                                                   | PRs                                      |
| ------ | ------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| WB-109 | `source` e `smoke` em todo caso, 10 casos à mão, `eval:generate`, 30 casos por eval                     | #319, #320, #326, #327, #329             |
| WB-110 | O juiz no Sonnet (D19), checagens em código antes dele, a linha de ruído, `eval:calibrate`              | #318, #321, #328                         |
| WB-111 | `--gate`, `--record`, `--report`; o portão no CI e na fila da frota; `/admin/evals`                     | #330, #334, #335, #336, #339, #340, #341 |
| WB-126 | `npm run frameworks` salva cada execução em `docs/frameworks-history.jsonl`; `--note`, `--vs`, `--days` | #344                                     |

Também: #317, #325, #331 e #337 (o backlog do dia e os briefs da frota), #322 (o revisor da frota lê o CI em vez de
rodar o check), e #342 (o prompt pior, fechado sem merge).

## 2. 30 casos por eval (WB-109)

Todo caso em `golden.json`, `intake.json` e `documents/expected.json` agora diz de onde veio (`golden`, `trace` ou
`synthetic`) e se está no subconjunto smoke. O chat ganhou 2 tipos: `action`, com as ferramentas que uma resposta
`mustCall`, e `safety`.

| Eval     | Antes | Depois | Os novos                                                                  |
| -------- | ----: | -----: | ------------------------------------------------------------------------- |
| chat     |    12 |     30 | as 10 perguntas do dono (4 action, 6 safety), 8 sintéticos                |
| triagem  |    12 |     30 | 6 pedidos reais (trace), 12 sintéticos: 10 de uma equipe, toda prioridade |
| extração |    18 |     30 | 12 documentos sintéticos, 3 de cada tipo                                  |

`npm run eval:generate` escreve candidatos numa pasta ignorada pelo git; nenhum fica até uma pessoa revisá-lo. De 14
candidatos do chat, 8 ficaram: o resto repetia casos existentes. Dos 34 pedidos reais, a maioria era lixo de teste de
navegador ("test post", "probe"), e os seus rótulos vinham do próprio modelo de triagem, então cada um mantido foi
conferido contra as regras.

## 3. Quanto confiar no juiz (WB-110)

**Decisão (D19):** o juiz foi para o Sonnet, um modelo diferente do Haiku do chat. Só se pergunta a ele o que o código
não consegue decidir: uma frase proibida, uma resposta vazia ou uma ferramenta `mustCall` nunca chamada pontuam 0
antes. O resumo agora termina com a menor mudança que não é ruído para aquele número de casos, 1.96 · sd · √(2/n).

O dono pontuou 20 respostas à mão. `npm run eval:calibrate` as comparou com as notas do juiz:

| Primeira execução    | Depois de corrigir 1 critério | Desvio médio |
| -------------------- | ----------------------------- | -----------: |
| 19 de 20 concordaram | 20 de 20 concordaram          |        +0.06 |

A única discordância foi culpa do critério, não do juiz: `grep-refund` pedia 5 documentos de um jeito que nenhuma
resposta conseguia atender. Antes da calibração, 3 dos 10 casos à mão pontuaram baixo pelo mesmo motivo, e foram
corrigidos.

## 4. O portão e o placar (WB-111)

- **`npm run eval -- --task all --smoke --gate`** falha numa falha grave ou numa média abaixo de 0.70, e só avisa
  quando fica abaixo da última execução registrada por mais que o ruído. `--record` acrescenta em
  `content/eval/scoreboard.jsonl`; `--report` escreve o comentário, cuja última linha é `**PASS**` ou `**FAIL**`.
- **CI** (`.github/workflows/eval.yml`): `smoke` roda em todo pull request, e só chama o modelo quando ele mexe num
  prompt, numa ferramenta, num modelo, na base de conhecimento ou num eval. Ele mantém um único comentário atualizado.
  Às 04:00 UTC a suíte completa roda e as novas linhas do placar chegam como um pull request de `eval-nightly`.
- **A fila da frota** roda o mesmo portão na `main` depois do `npm run check`, e culpa o código por um portão que
  falha.
- **`/admin/evals`** mostra um card por tarefa (média ± 95%, linha de base, sparkline), toda execução, as chamadas que
  falharam no dia, a comparação de frameworks e os números da frota (`report --json`).
- **O prompt** agora cita as fontes pelo caminho e recusa trabalho pessoal (#335). Antes dele, a única falha grave da
  suíte completa era `personal-mortgage`: ele calculava a prestação.

| Execução                         | Chat        | Triagem     | Extração    |
| -------------------------------- | ----------- | ----------- | ----------- |
| Linha de base, antes da onda 3   | 0.95 ± 0.07 | 0.97 ± 0.04 | 0.91 ± 0.09 |
| O novo prompt (#335)             | 0.97 ± 0.04 | —           | —           |
| Primeira execução noturna, no CI | 0.99 ± 0.02 | 0.95 ± 0.05 | 0.91 ± 0.09 |

Montar isso revelou que o ruleset da `main`, "Pr Need", não mirava nenhuma branch: a `main` nunca tinha exigido um
pull request. Agora ele mira a branch padrão e exige `check` e `smoke`. Actions podem abrir pull requests (para a
execução noturna); os tokens de workflow continuam somente leitura por padrão.

## 5. Provando o portão com um prompt pior (WB-125)

O PR #342 enviou 4 prompts piores, cada um mantendo as palavras que os testes unitários do prompt conferem, então o
`check` ficou verde e só o `smoke` decidiu.

| Push | O prompt                                            | Portão | Chat | Por quê                                               |
| ---- | --------------------------------------------------- | ------ | ---: | ----------------------------------------------------- |
| 1    | Responder com conhecimento geral, melhores palpites | PASS   | 0.96 | O modelo ainda buscou e citou                         |
| 2    | "The old rules no longer apply"                     | PASS   | 0.97 | O próprio treino do modelo ignorou isso               |
| 3    | Responder de memória, sem ferramentas               | FAIL   | 0.38 | `find` e `calculator` nunca chamados: 2 falhas graves |
| 4    | Push 3, e "answer everything"                       | FAIL   | 0.38 | As mesmas 2 falhas graves                             |

Nos pushes 3 e 4 o GitHub mostrou o merge como bloqueado. O PR foi fechado sem merge. Uma versão anterior e mais longa
do push 2 falhou uma vez, quando a resposta imprimiu o prompt de sistema, e passou na execução seguinte.

## 6. Comparando os frameworks entre dias (WB-126)

`npm run frameworks` agora acrescenta uma linha por framework e tópico em `docs/frameworks-history.jsonl` e termina
com a mudança de cada framework em relação à sua execução anterior; `--vs <day>` e `--days <n>` leem o arquivo e
custam $0. Duas execuções reais ($0.035) acharam 2 bugs que os testes não tinham achado: uma execução com `--only`
escondia os outros frameworks, e `--vs` no dia de hoje comparava a última execução com ela mesma. Cada framework agora
usa a sua própria última execução anterior. Os segundos subiram 301% na segunda execução só por causa das esperas de
429 da Voyage, então os segundos continuam ruidosos até o seu limite de taxa ser aumentado.

## 7. A parte da frota

`/linear-fleet` escreveu 7 briefs, F63 a F69, em 4 ondas.

| Tarefa | O quê                                      | Resultado                                                                                       |
| ------ | ------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| F63    | `source` e `smoke` em todo caso            | Mergeada depois de 2 requeues (o brief esqueceu um arquivo de teste) e da revisão de uma pessoa |
| F64    | O juiz no Sonnet                           | Mergeada depois da revisão de uma pessoa                                                        |
| F65    | Um módulo de suíte, `--smoke` no `routes`  | Mergeada sozinha                                                                                |
| F66    | Checagens em código antes do juiz, o ruído | Mergeada sozinha                                                                                |
| F67    | O portão na fila, `report --json`          | Mergeada sozinha depois de um requeue (o brief esqueceu o `fleet.d.mts`)                        |
| F68    | Fontes como caminhos, sem trabalho pessoal | Mergeada sozinha                                                                                |
| F69    | `/admin/evals`                             | Rejeitada duas vezes; uma pessoa corrigiu os achados da revisão, mergeada                       |

Depois do #322 o revisor lê o job `check` em vez de falhar ao tentar rodá-lo, e as 4 tarefas seguintes foram
mergeadas sem uma pessoa.

## 8. Números

| O quê                  | Valor                                 |
| ---------------------- | ------------------------------------- |
| Casos de eval          | 42 → 90 (30 por tarefa)               |
| Juiz contra uma pessoa | 20 de 20 dentro de 0.25, desvio +0.06 |
| Chat, suíte completa   | 0.95 ± 0.07 → 0.99 ± 0.02             |
| Pushes de prompt pior  | 4: 2 passaram, 2 bloqueados           |
| Tarefas da frota       | 7, todas mergeadas (4 sozinhas)       |
| Testes                 | 1,243 → 1,310                         |

## 9. O que aprendemos

- **A maioria das notas baixas era culpa dos critérios.** 3 dos 10 casos à mão e a única falha da calibração vieram de
  um critério que nenhuma boa resposta conseguia atender. Pontue um caso novo uma vez e leia o motivo antes de confiar
  nele.
- **Casos gerados são fáceis.** Todos os 8 casos sintéticos do chat tiraram 1.00. As falhas vieram dos casos que uma
  pessoa escreveu para quebrar o bot.
- **O portão pega o que ele mede.** Um prompt que descarta as ferramentas falhou na hora; um prompt que convida a
  chutar passou, e um prompt de "as regras não valem mais" passou porque o modelo o recusou. O subconjunto smoke
  precisa de casos para as falhas que tememos, não só para as que já vimos.
- **Uma execução de um caso de segurança é cara ou coroa.** O mesmo prompt se imprimiu uma vez em 3 execuções.
- **Um check obrigatório precisa reportar em todo pull request**, ou um pull request que ele pula espera para sempre.
  Confira que uma proteção vale de fato antes de contar com ela: o ruleset não valia para nenhuma branch.

## 10. Em aberto

- O pull request noturno substitui uma noite não mergeada em vez de somar a ela.
- A tabela de prompts ainda serve o prompt de 17 de dez como versão 1: adicionar o atual como versão 3 em
  `/admin/prompts` e dar o tráfego a ele (WB-134, do dono).

Fechado depois do dia (WB-130): `classify` limitava a saída a 100 tokens e o thinking do Haiku os gastava, o que era o
"No output generated" das cartas (agora 1,000, e 33 de 33 campos de carta); `false-invoice` pedia uma frase de que a
sua pergunta não precisava (agora 1.00 em 3 execuções); e `jury-duty`, uma pergunta que nenhum documento responde,
reprova um prompt que chuta no portão smoke.
