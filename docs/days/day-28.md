# Dia 28: A camada de dados por baixo das integrações

## O que o curso pedia

O curso pedia a camada que fica entre as integrações e o modelo: um formato só para cada tipo de registro, venha de onde
vier; uma cópia que se mantém atualizada por mais de um caminho, com o atraso de cada um medido em vez de adivinhado;
regras que limpam o que tem resposta certa antes de o modelo ver o registro; e um cache que diz a idade do que serve.
No fim, um documento com os números e uma decisão registrada.

> **29 de dez** · PRs [#386](https://github.com/arthurjansen-plank/plank-fde-training/pull/386)–[#413](https://github.com/arthurjansen-plank/plank-fde-training/pull/413) · Linear WB-153 a WB-164
>
> O código veio da frota, em 5 ondas (F76 a F85, 10 tarefas), na ordem das dependências entre os tickets. Na checagem
> ao vivo, os 3 caminhos apareceram no painel: o pull com 10,2 s de atraso, o webhook com 13,4 min (quase tudo espera
> até o post ser rodado à mão) e a reconciliação achando 1 mudança que os pulls ainda não tinham trazido. D22 registra
> a escolha.

**Conteúdo**

1. [O que construímos](#1-o-que-construímos)
2. [Um formato por registro (WB-153)](#2-um-formato-por-registro-wb-153)
3. [3 caminhos e o atraso de cada um (WB-156)](#3-3-caminhos-e-o-atraso-de-cada-um-wb-156)
4. [Regras antes do modelo (WB-159)](#4-regras-antes-do-modelo-wb-159)
5. [O cache com idade (WB-163)](#5-o-cache-com-idade-wb-163)
6. [A frota, em ondas](#6-a-frota-em-ondas)
7. [Números](#7-números)
8. [O que aprendemos](#8-o-que-aprendemos)
9. [Em aberto](#9-em-aberto)

---

## 1. O que construímos

| Ticket                  | O quê                                                                                                          | PRs        |
| ----------------------- | -------------------------------------------------------------------------------------------------------------- | ---------- |
| WB-154                  | `Ticket` em `src/lib/unified.ts`, `upsertTickets`, a migração da tabela do Dia 27                              | #389       |
| WB-155                  | `Contact`, `fromLogin`, `fromDocument`, a tabela `contacts` e `find_contact`                                   | #393       |
| WB-161                  | `content/rules.json` (6 regras) e `src/lib/rules.ts`                                                           | #387       |
| WB-162                  | As regras no mapeamento de tickets e contatos, o telefone em `find_contact`, a fatura acima de $5.000 retida   | #401, #402 |
| WB-157                  | `ticket_events`, o atraso por caminho, a reconciliação às 03:00, requests e contatos mapeados na sincronização | #403, #408 |
| WB-158                  | `POST /api/github-webhook`, com a assinatura conferida antes de tudo                                           | #392, #407 |
| WB-160, WB-163 (cartão) | Os 4 cartões e o Reconcile now em `/admin/tickets`                                                             | #411       |
| WB-163                  | `src/lib/cache.ts` e o `read_url` que diz a idade da página                                                    | #388       |
| WB-164                  | `docs/data-layer.md`, D22, README, arquitetura e os 2 AGENTS                                                   | #413       |

Também: #386, #391, #397, #404 e #409 guardaram os briefs de cada onda; #395 fez o `/brief` provar a lista de arquivos;
#394 deu 20 s aos testes no CI; #396 e #412 fizeram uma migração chegar a um servidor de dev já rodando.

## 2. Um formato por registro (WB-153)

Tudo que vem de fora vira um `Ticket` ou um `Contact` antes de ser gravado, com o registro original inteiro em `raw`. Uma
issue do GitHub, listada ou entregue por webhook, passa pelo mesmo `fromIssue`, então vira a mesma linha; um request do
próprio WorkBot vira `workbot:<id>`. Um remetente visto 2 vezes é um contato só, pela chave do email em minúsculas, e um
login nunca se funde com um remetente. As ferramentas, as regras e o painel leem só esses 2 formatos.

## 3. 3 caminhos e o atraso de cada um (WB-156)

| Caminho    | Quando                            | Registra          |
| ---------- | --------------------------------- | ----------------- |
| Pull       | A cada 15 min, e no Sync now      | `pull` `lag`      |
| Webhook    | Quando o GitHub posta uma entrega | `webhook` `lag`   |
| Reconcilia | Às 03:00 UTC, e no Reconcile now  | `missed` e `gone` |

O atraso é o tempo entre a última mudança da issue no GitHub e a linha na cópia. O primeiro pull de um repositório (a
carga inicial) não conta como atraso. Ao vivo, em `workbot-tickets`:

- **Pull:** editei o #1 e apertei Sync now: 10,2 s, o tempo de apertar o botão. No agendamento, até 15 min.
- **Webhook:** editei o #2 e o dono rodou um script que assina uma cópia da issue com o segredo e posta em
  `/api/github-webhook`: 200 e 13,4 min, quase tudo a espera até o comando rodar. O laptop não tem endereço público,
  então o GitHub não consegue entregar sozinho.
- **Reconcilia:** mudei o #1 de novo sem sincronizar e apertei Reconcile now: 1 `missed`, 8,2 s atrás.

O painel mostrou os 3: a cópia com 2 tickets, a mediana do webhook (13 min) ao lado da do pull (10,2 s) e a
reconciliação do último dia (1 missed, 0 gone).

## 4. Regras antes do modelo (WB-159)

O que tem resposta certa não vai para o modelo: vira uma regra em `content/rules.json`, em ordem, que roda no
mapeamento. Um telefone vira E.164 (`(555) 123-4567` → `+15551234567`), e `find_contact` acha o contato com o número
digitado de qualquer jeito; uma empresa sai do domínio do email, menos os pessoais; o time de um ticket sai das palavras
do título, gravado com o id da regra (`team_rule`); uma fatura acima de $5.000 espera no inbox, com `total` para
conferir, e o pedido vai para o líder de finanças. Uma regra que não muda nada não registra mudança.

Um remetente de documento só preenche o que o contato não tem: qualquer um pode enviar um documento dizendo vir de
qualquer pessoa, e não pode trocar o telefone que o WorkBot já conhece.

## 5. O cache com idade (WB-163)

`cached(key, maxAgeMs, fetch)` guarda um valor por tenant e chave e registra cada leitura como hit, stale ou miss, com a
idade. Uma leitura velha devolve o valor antigo na hora e busca o novo por trás. `read_url` guarda uma página por uma
hora e começa a resposta com `As of HH:MM UTC:`. Medido: 2 páginas públicas lidas 3 vezes cada, a primeira leitura em 92
a 99 ms, as 4 seguintes em menos de 1 ms; acerto de 67%.

## 6. A frota, em ondas

Os tickets dependem uns dos outros, e a frota não tem ordem entre tarefas, então elas foram em 5 ondas, cada uma depois
da anterior entrar no `main`:

| Onda | Tarefas       | O que aconteceu                                                                                          |
| ---- | ------------- | -------------------------------------------------------------------------------------------------------- |
| 1    | F76, F77, F78 | F76 e F77 na primeira revisão; F78 ficou para uma pessoa porque o CI estourou o tempo em outro teste     |
| 2    | F79           | O agente parou em 3 fixtures fora do brief; uma pessoa terminou                                          |
| 3    | F80, F81, F82 | Primeira onda com a lista de arquivos provada por um ensaio; F82 corrigido pela sessão de nova tentativa |
| 4    | F83, F84      | F84 ficou para uma pessoa: mapeava tudo 96 vezes por dia e deixava um documento falso trocar um contato  |
| 5    | F85           | A sessão de nova tentativa escreveu os testes que faltavam e não fez commit; uma pessoa fez              |

De 10 tarefas, 6 entraram sozinhas e 4 precisaram de uma pessoa; nenhuma foi revertida.

## 7. Números

| O quê                        | Valor                                            |
| ---------------------------- | ------------------------------------------------ |
| Atraso medido, pull          | 10,2 s (um botão; até 15 min no agendamento)     |
| Atraso medido, webhook       | 13,4 min (um post rodado à mão)                  |
| Reconciliação                | 1 missed, 8,2 s atrás                            |
| Cache                        | 92–99 ms → menos de 1 ms; 67% de acerto          |
| Extração depois do `Contact` | 30 de 30 tipos, 171 de 174 campos (98%; era 97%) |
| Regras                       | 6                                                |
| Tarefas da frota             | 10 (F76 a F85), 6 sem pessoa, 0 revertidas       |
| Tabelas novas                | 2 (`contacts`, `ticket_events`) e 4 colunas      |
| Testes                       | 1.371 → 1.474                                    |

## 8. O que aprendemos

- **Um brief que muda um formato precisa de um ensaio.** F71 e F79 pararam em arquivos que a mudança quebrava e o
  brief não listava. Depois de #395, cada brief foi provado fazendo só a mudança de formato numa cópia e rodando os
  testes; nas ondas 3 a 5, nenhum agente parou por isso.
- **O brief também carrega o custo.** F84 fez o que o brief pedia: mapear requests e contatos em toda sincronização. A
  revisão viu o que o brief não disse: 96 vezes por dia, reescrevendo as mesmas linhas, e um documento qualquer
  trocando o telefone de um contato.
- **Um erro que acontece antes da promessa escapa do `.catch`.** #396 marcava o schema como aplicado e só depois
  chamava `exec`; uma conexão antiga sem `exec` jogou o erro na hora, a marca ficou, e a tabela nova nunca foi criada,
  com o health check verde. #412 corrigiu, com um teste que falha sem a correção.
- **Leia antes de apagar.** Um `git reset --hard` no worktree do F84 apagou o trabalho não commitado da sessão de nova
  tentativa antes de alguém ler. No F85, o mesmo trabalho não commitado era exatamente o que faltava.

## 9. Em aberto

- Uma entrega de verdade do GitHub, e o atraso dela, esperam uma URL pública com o segredo configurado lá.
- Nada avisa quando a cópia atrasa demais; o painel só mostra.
- O painel conta todos os repositórios: se `GITHUB_REPO` mudar, as linhas do antigo continuam nos números.
- Só a regra do time fica gravada com o registro; as outras mudanças voltam de `applyRules` mas não são guardadas.
- Negócios (deals) e um segundo fornecedor esperam um CRM e uma conta.
