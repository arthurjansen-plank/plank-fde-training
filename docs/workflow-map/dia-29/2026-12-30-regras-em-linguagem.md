# Dia 29: as regras viram uma linguagem pequena

As regras do Dia 28 saíram do JSON e viraram linhas de texto que uma gramática lê. O motor que aplica as regras não mudou: mudou como elas são escritas, onde moram e quem pode escrevê-las. Agora o modelo propõe uma linha, e ela só entra no arquivo depois que uma pessoa vê o efeito e aprova.

> **É como** trocar um formulário de várias caixas por uma frase com regra de escrita. A frase cabe numa linha, uma pessoa lê num diff, e a gramática recusa uma frase mal escrita apontando a linha e a coluna.

## Antes (Dia 28)

```mermaid
flowchart TD
  arq[("SAIU<br/><b>content/rules.json</b><br/>as 6 regras em JSON")]
  cli[("<b>Arquivo do cliente</b><br/>não existia")]
  parse["<b>Valida o JSON</b><br/>rules.ts, Zod"]
  check{"<b>Confere ids e times</b><br/>rules.ts"}
  apply["<b>Aplica as regras em ordem</b><br/>rules.ts applyRules()"]
  usa["<b>Ticket, contato e fatura</b><br/>unified.ts, contacts.ts, document-approval.ts"]
  prop[("<b>Regra escrita pelo modelo</b><br/>não existia")]
  pessoa[("<b>Aprovação de uma pessoa</b><br/>não existia")]
  arq --> parse
  parse --> check
  check --> apply
  apply --> usa
  class arq saiu
  classDef novo fill:#e6f6eb,stroke:#2b8a4b,stroke-width:2px
  classDef mudou fill:#fff3d6,stroke:#b7791f,stroke-width:2px
  classDef saiu fill:#fdeaea,stroke:#c0392b,stroke-width:2px
```

## Depois (Dia 29)

```mermaid
flowchart TD
  arq[("NOVO<br/><b>content/rules.rules</b><br/>3 regras do produto")]
  cli[("NOVO<br/><b>content/customers/&lt;id&gt;.rules</b><br/>roteamento do cliente")]
  parse["NOVO<br/><b>Lê o texto pela gramática</b><br/>rule-language.ts, Ohm"]
  check{"<b>Confere ids e times</b><br/>rule-language.ts checkRules()"}
  apply["<b>Aplica as regras em ordem</b><br/>rules.ts applyRules()"]
  usa["<b>Ticket, contato e fatura</b><br/>unified.ts, contacts.ts, document-approval.ts"]
  prop{{"NOVO<br/><b>O modelo escreve uma linha</b><br/>rule-proposal.ts proposeRule()"}}
  pessoa{"NOVO<br/><b>Uma pessoa aprova?</b><br/>npm run rule … -- --approve"}
  arq -->|"sempre, primeiro"| parse
  cli -->|"se o arquivo existir, depois"| parse
  prop -->|"a linha proposta<br/>se não ler, volta 1 vez com o erro"| parse
  parse -->|"os mesmos objetos de regra do Dia 28"| check
  check --> apply
  apply --> usa
  apply -->|"dry run: a regra sozinha<br/>em até 100 registros"| pessoa
  pessoa -->|"sim: grava a linha"| cli
  class arq,cli,parse,prop,pessoa novo
  classDef novo fill:#e6f6eb,stroke:#2b8a4b,stroke-width:2px
  classDef mudou fill:#fff3d6,stroke:#b7791f,stroke-width:2px
  classDef saiu fill:#fdeaea,stroke:#c0392b,stroke-width:2px
```

## Quais regras entram, e qual vence

### Regras do produto

**Usa quando** sempre, para qualquer cliente. São lidas primeiro.

- “rule contact-phone on contact: phone country 1”
- “rule invoice-finance-lead on invoice: flag finance_lead when total over 5000”

**O que faz:** Telefone em E.164, empresa pelo domínio do email e a fatura acima de 5000 marcada para o líder financeiro. Nenhuma delas cita um time.

**Onde tropeça:** Uma regra de produto que cite um time quebra todo cliente que não tenha esse time.

### Regras do cliente

**Usa quando** existe `content/customers/<CUSTOMER>.rules`. São lidas depois das do produto.

- “rule route-billing on ticket: route to billing when "invoice", "payment", "insurance", "claim", "refund"”
- “rule route-clinical on ticket: route to clinical when "pain", "treatment", "implant"”

**O que faz:** Roteamento de tickets pelas palavras do título e do corpo, com os times daquele cliente.

**Onde tropeça:** Um time que o cliente não tem impede o app de subir. Um id repetido entre os 2 arquivos também.

**Quem decide:** o código, ao carregar `rules.ts`: lê o arquivo do produto e, se existir, o do cliente (`existsSync`), nessa ordem.

**Com base em quê:** no roteamento, **a primeira regra que casa vence**, porque uma regra de rota não mexe num ticket que já tem time. Então a ordem das linhas no arquivo importa.

**E na dúvida?** Um ticket que fala de “refund” e de “appointment” na Harbor Dental vai para billing, porque `route-billing` vem antes de `route-frontdesk`. Um ticket que não casa com nada fica sem time.

**O outro ponto de divisão, a regra proposta:** o **modelo** decide a linha, ou responde `NONE` se a linguagem não consegue escrever o pedido (“mande um email ao cliente”). O **código** recusa uma linha que a gramática não lê, um id repetido ou um time que não existe, e devolve o erro ao modelo uma vez. A **pessoa** decide no fim: sem `--approve`, nada é gravado.

## Um exemplo: “Patient asks for a refund after the implant”

1. O app sobe com `CUSTOMER=harbor-dental`. `rules.ts` lê `content/rules.rules` e depois `content/customers/harbor-dental.rules`.
2. `parseRules` (Ohm) transforma cada linha num objeto de regra igual ao do Dia 28. `checkRules` confere com Zod, olha se algum id se repete e se billing, clinical e frontdesk existem no cliente.
3. O ticket chega em `unified.ts`, que chama `applyRules("ticket", …)`.
4. `route-billing` é a primeira de rota e casa com “refund”: o ticket recebe `team: billing` e `teamRule: route-billing`. `route-clinical` também casaria com “implant”, mas o ticket já tem time e ela não muda nada.
5. A mudança é guardada com o registro (regra, campo, antes, depois), como no Dia 28.

## Se você mexer

- **Na função:** mexer na gramática (`rule-language.ts`) pode fazer um arquivo que funcionava **dar erro na subida**, com linha e coluna. O `rule-language.test.ts` testa cada produção e a ida e volta (`printRules` → `parseRules`).
- **No arquivo:** trocar a ordem de duas regras de rota **muda calado** o time de um ticket que casa com as duas. Um erro de digitação dá erro na subida.
- **Na arquitetura:** o motor (`applyRules`) não mudou; só a entrada. Por isso o modelo pode escrever regras: ele escreve uma linha, e a mesma gramática e a mesma checagem a recusam se estiver errada. O dry run usa o próprio `applyRules`, com a regra nova como tabela inteira, então mostra o efeito real.

## Se alguém te perguntar

> “As regras do WorkBot agora são linhas de texto numa linguagem pequena, com gramática. Há um arquivo do produto, que vale para todo cliente, e um de roteamento por cliente, lido depois. A gramática transforma as linhas nos mesmos objetos de regra do Dia 28, e o motor aplica em ordem: no roteamento, a primeira regra que casa vence. Uma linha errada impede o app de subir e aponta a linha e a coluna. Para criar uma regra, você pode pedir em inglês com npm run rule: o modelo escreve a linha, mostra o que mudaria em até 100 registros, e só grava com --approve.”

## Detalhes técnicos

| Passo                                                             | Onde                                                                                                                                                              |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lê os 2 arquivos, o do cliente só se existir                      | `src/lib/rules.ts:42` (`rules`), usando `loadRules` em `:20`; o erro leva o nome do arquivo                                                                       |
| Gramática (Ohm)                                                   | `src/lib/rule-language.ts:67` `RULE_GRAMMAR` (o mesmo texto vai no prompt do modelo); comentários com `#`; palavras-chave não podem ser nomes                     |
| Texto → regras; regras → texto                                    | `rule-language.ts:245` `parseRules`, `:299` `printRules`                                                                                                          |
| Confere ids repetidos e times do cliente                          | `rule-language.ts:65` `checkRules` (o schema Zod do Dia 28 mudou-se para cá)                                                                                      |
| Aplica em ordem e registra cada mudança                           | `src/lib/rules.ts:109` `applyRules`; a rota que não mexe em ticket com time está em `decide`, caso `route`                                                        |
| Quem chama                                                        | `src/lib/unified.ts:72` (ticket), `:221` (contato do documento); `src/lib/contacts.ts:109` (telefone da pergunta); `src/inngest/document-approval.ts:86` (fatura) |
| O modelo escreve a linha; o código confere e devolve o erro 1 vez | `src/lib/rule-proposal.ts:60` `proposeRule`; a conferência em `:40` `read`; o prompt (gramática, campos, times, regras atuais) em `:22`                           |
| Dry run: a regra sozinha nos registros guardados                  | `rule-proposal.ts:166` `dryRun` (até 100), com `:156` `applyAlone`                                                                                                |
| Grava no arquivo do cliente; desfaz se o arquivo não ler mais     | `rule-proposal.ts:190` `approve`                                                                                                                                  |
| O comando                                                         | `cli/rule.ts`: `npm run rule "<frase>" [-- --approve]`, com `modelFor("triage")`                                                                                  |

**Mudanças internas:** `content/rules.json` (6 regras) virou `content/rules.rules` (as 3 do produto) e `content/customers/fieldstone.rules` e `harbor-dental.rules` (as de rota). O motivo, segundo a página do curso: com as rotas no arquivo do produto, a Harbor Dental não subia, porque elas citavam times que ela não tem.

**Pontos de atenção:** o `approve` grava sempre no arquivo do cliente, nunca em `content/rules.rules`. No dry run, um time que uma regra pôs pode mudar, mas um time que uma pessoa escolheu não. O prompt é em inglês, então a frase também. Nas strings, `\"` e `\\` viram aspas e barra; outras barras ficam como estão.

Base da comparação: `48c9ea1` (fim do Dia 28, merge do diário). Depois: `876262b` (`main` em 30/12, com o diário do Dia 29; WB-168 a WB-177).
