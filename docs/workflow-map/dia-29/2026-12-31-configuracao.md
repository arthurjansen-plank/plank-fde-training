# Como a configuração vira comportamento

Quando o WorkBot sobe, ele lê alguns arquivos e é isso que decide quem é o cliente, que modelo cada tarefa usa e
para que equipe vai cada ticket. Os comandos `npm run rule` e `npm run generate` só escrevem mais arquivos desse tipo.

> **É como** uma franquia: o manual de operação (o código) é igual em todas as lojas, e cada loja tem uma ficha com o
> nome, a equipe e as regras da casa (o arquivo do cliente). Trocar de loja é trocar a ficha, não reescrever o manual.

## Como funciona

```mermaid
flowchart TD
  cliente{"<b>Escolhe o cliente</b><br/>CUSTOMER, ou fieldstone<br/>customer.ts"}
  arquivos[("<b>Os arquivos</b><br/>defaults.json: padrões do produto<br/>customers/&lt;id&gt;.json: o cliente<br/>rules.rules e &lt;id&gt;.rules: as regras")]
  niveis["<b>Junta os 3 níveis</b><br/>padrão, depois cliente, depois ROUTES<br/>settings.ts → config.ts"]
  modelo["<b>Escolhe o modelo da tarefa</b><br/>modelFor(&quot;chat&quot;)<br/>routing.ts"]
  regras{"<b>Aplica as regras no registro</b><br/>a primeira que bate define a equipe<br/>rules.ts"}
  propoe{{"<b>O modelo propõe uma linha</b><br/>npm run rule<br/>rule-proposal.ts"}}
  aprova["<b>Ensaio, e só grava com --approve</b><br/>dryRun e approve<br/>rule-proposal.ts"]
  gera["<b>Descrição vira código</b><br/>npm run generate; --check no npm run check<br/>entity-generator.ts"]
  cliente -->|"“CUSTOMER=harbor-dental”<br/>lê harbor-dental.json"| arquivos
  arquivos --> niveis
  niveis --> modelo
  arquivos --> regras
  regras -->|"ticket “invoice not paid”<br/>vira equipe finance"| modelo
  propoe -.->|"uma linha que passa no parser,<br/>ou NONE (não dá para escrever)"| aprova
  aprova -->|"acrescenta a linha em<br/>customers/&lt;id&gt;.rules"| arquivos
  gera -->|"vendor.json → tabela, rota,<br/>página e teste"| arquivos
```

Seta contínua: um código chama o outro. Seta tracejada: o modelo escreve a resposta e o código confere; nenhum código
escolhe por ele. A seta de “Aplica as regras” para “Escolhe o modelo” é só a ordem: as regras rodam antes de o
modelo ver o registro.

## Quando ele usa cada caminho

| Peça                   | Que pergunta responde                    | Como faz                                                        | Exemplo                                     |
| ---------------------- | ---------------------------------------- | --------------------------------------------------------------- | ------------------------------------------- |
| `loadCustomer`         | Para que empresa esta instalação serve?  | Lê `content/customers/<CUSTOMER>.json` e confere com um esquema | `CUSTOMER=harbor-dental` → assistente Pearl |
| `resolve`              | Que configuração vale?                   | Começa no padrão, sobrepõe o cliente, põe `ROUTES` na frente    | chat do Harbor: modelo grande primeiro      |
| `applyRules`           | O que tem resposta certa neste registro? | Roda as regras em ordem, sem modelo                             | telefone `(555) 123-4567` → `+15551234567`  |
| `proposeRule`          | Como escrevo esta frase como regra?      | Pede uma linha ao modelo e confere com o parser                 | “resets de senha vão para operations”       |
| `generate` / `--check` | Que código esta descrição pede?          | Escreve 8 arquivos por entidade; `--check` só compara           | `vendor.json` → `/admin/vendors`            |

### Qual cliente (o código decide)

**Usa quando:** sempre, ao carregar `customer.ts`.

- `CUSTOMER` vazio → `fieldstone` (`customer.ts:147`).
- `CUSTOMER=harbor-dental` → `content/customers/harbor-dental.json`.
- `CUSTOMER=../secrets` → recusa: o nome tem de ser palavras com hífen.

**O que faz:** lê o arquivo e confere cada campo. **Onde tropeça:** um arquivo errado para o servidor na subida, com o
arquivo e o campo na mensagem. É de propósito: melhor quebrar no build do que no primeiro pedido.

### Que modelo (o código decide)

**Usa quando:** toda vez que um código pede `modelFor(tarefa)`.

- Sem nada no cliente → as rotas de `content/defaults.json`.
- O cliente lista a tarefa em `settings.routes` → a lista dele substitui a do padrão, só naquela tarefa.
- `ROUTES=chat=anthropic/large` → essa rota vai para a frente da lista do chat.

**Onde tropeça:** um par errado em `ROUTES` (tarefa ou rota que não existe) para a subida, citando os nomes. Numa tarefa
com uma rota só (o juiz), `ROUTES` substitui em vez de pôr na frente, porque não há fallback (alternativa se a primeira
cair).

### Que equipe (o código decide, pelas regras)

**Usa quando:** um ticket do GitHub entra (`fromIssue`), um contato é limpo (`fromDocument`, `find_contact`) ou uma
fatura é extraída no fluxo de aprovação.

- “Invoice 42 not paid” → `route-finance` → equipe `finance`.
- “The site shows an error” → `route-support` → equipe `support`.
- “Hello” → nenhuma regra bate, a equipe fica vazia.

**O que faz:** percorre as regras na ordem do arquivo; a regra de rota só age se a equipe ainda está vazia, então a
primeira que bate vence (`rules.ts:96`). **Onde tropeça:** acha palavras inteiras, com plural simples (`invoices`
bate, `invoiced` não).

### Uma regra nova (o modelo propõe, o código confere, a pessoa decide)

**Quem decide:** o modelo escreve, o parser recusa ou aceita, a pessoa grava. **Com base em quê:** o modelo recebe a
gramática, os campos de cada tipo, as equipes do cliente e as regras atuais. **E na dúvida?** Se a linha não passa
(erro de digitação, id repetido, equipe que não existe), ela volta ao modelo **uma vez** com o erro; na segunda falha o
comando desiste e diz por quê. Se a frase não cabe na linguagem, o modelo responde `NONE` e nada acontece.

O gerador (`npm run generate`) não tem divisão: lê as descrições e escreve. `--check` não escreve nada e sai com erro
(código 1) se um arquivo gerado foi editado à mão, está faltando ou sobrou sem descrição. Ele roda dentro do
`npm run check`, que agora é o Turborepo (`turbo run`): 9 tarefas em paralelo, e uma tarefa cujos arquivos não mudaram
volta do cache em vez de rodar.

## Um exemplo: “Harbor Dental recebe um ticket de cobrança”

1. A implantação sobe com `CUSTOMER=harbor-dental`; `customer.ts` lê `harbor-dental.json`: assistente Pearl, equipes
   frontdesk, billing e clinical.
2. `config.ts` junta os níveis: o chat do Harbor usa o modelo grande primeiro; o resto, o padrão do produto.
3. `rules.ts` carrega as 3 regras do produto e as 3 de `harbor-dental.rules`.
4. Chega um ticket “Insurance invoice was rejected”: `route-billing` bate e a equipe vira `billing`, sem chamar modelo.
5. Alguém roda `npm run rule "x-ray questions go to clinical"`: aparece a linha e o ensaio; com `-- --approve`, ela
   entra em `harbor-dental.rules` e vale na próxima subida.

## Se você mexer

- **Na função:** mudar a ordem em `resolve` muda calado qual modelo cada tarefa usa; o teste por nível
  (`settings.test.ts`) pega. Mudar `decide` muda calado a equipe de tickets já sincronizados na próxima sincronização.
- **No arquivo:** editar `content/customers/<id>.json` ou um `.rules` muda o comportamento sem código; um erro quebra a
  subida com a linha e a coluna (nas regras) ou o campo (no cliente). Editar à mão um arquivo gerado quebra o
  `npm run check`.
- **Na arquitetura:** um tipo novo de regra é gramática, semântica, impressão e o BNF de `docs/config.md` juntos. Servir
  vários clientes numa implantação só exigiria separar banco, base de conhecimento e traces por cliente: hoje é um
  por implantação.

## Se alguém te perguntar

> O código do WorkBot é o mesmo para todo cliente; o que muda é um arquivo por cliente, escolhido pela variável
> `CUSTOMER`. As configurações vêm em 3 camadas (padrão do produto, cliente, variável de ambiente) e as regras são
> linhas de uma linguagem pequena, que rodam antes do modelo. O modelo pode sugerir uma regra, mas só entra depois de
> passar no parser, de um ensaio nos dados e de uma pessoa aprovar.

## Detalhes técnicos

| Passo                                   | Onde                                                                                                        |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Escolhe o cliente                       | `src/lib/customer.ts:147`                                                                                   |
| Lê e confere o arquivo do cliente       | `src/lib/customer.ts:123`                                                                                   |
| Junta os 3 níveis                       | `src/lib/settings.ts:95`, chamado em `src/lib/config.ts:207`                                                |
| Rotas de uma tarefa                     | `src/lib/routing.ts:44`; `modelFor` em `:152`                                                               |
| Carrega as regras (produto e cliente)   | `src/lib/rules.ts:42`                                                                                       |
| Aplica as regras                        | `src/lib/rules.ts:109`; a de rota em `:95`                                                                  |
| Regras no ticket, no contato e na busca | `src/lib/unified.ts:72`, `:221`; `src/lib/contacts.ts:109`; fatura em `src/inngest/document-approval.ts:86` |
| Propõe, com uma nova tentativa          | `src/lib/rule-proposal.ts:60` (laço em `:68`, `NONE` em `:75`)                                              |
| Ensaio e aprovação                      | `src/lib/rule-proposal.ts:166`, `:190`; comando em `cli/rule.ts:27`                                         |
| Gera e confere                          | `src/lib/entity-generator.ts:559`, `:674`; `cli/generate.ts:60`                                             |
| A checagem como grafo                   | `package.json` (`check`), `turbo.json`                                                                      |

**Pontos de atenção:** o ensaio (`dryRun`) troca por um instante a tabela de regras compartilhada para aplicar só a
nova, porque `applyRules` não recebe uma tabela; é seguro porque é síncrono. `SAFETY`, no prompt do chat, ainda cita
equipes da Fieldstone.

Base: `620aecb`.
