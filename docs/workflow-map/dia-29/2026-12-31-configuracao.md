# Como a configuração vira comportamento

## Como funciona

O código do WorkBot é o mesmo para todo cliente. Alguns arquivos em `content/` decidem o nome do assistente, as equipes,
o modelo de cada tarefa e para que equipe vai cada ticket. Eles são lidos **uma vez, quando o servidor liga**. Se você
mudar um desses arquivos, reinicie. Em produção, refaça também o build, porque as páginas são geradas com o cliente
dentro.

Os comandos `npm run rule` e `npm run generate` não mudam o comportamento na hora. Eles só **escrevem mais arquivos**
desse tipo, que valem na próxima subida.

## A ordem em que acontece

```text
Quando o servidor liga (next dev, npm start, ou o build):
 1. customer.ts   lê CUSTOMER (vazio = "fieldstone")
                  abre content/customers/<CUSTOMER>.json e confere com o esquema Customer
                  guarda: customer (empresa, assistente, equipes, filing, settings)
 2. config.ts     junta 3 níveis: content/defaults.json → settings do cliente → ROUTES
                  guarda: config.settings (as rotas de cada tarefa e a idade do cache de páginas)
 3. rules.ts      lê content/rules.rules, depois content/customers/<CUSTOMER>.rules (se existir)
                  traduz o texto em objetos de regra e confere ids e equipes
                  guarda: rules (a lista, na ordem dos arquivos)

A cada pedido:
 4. routing.ts    modelFor("chat") devolve o 1º modelo de config.settings.routes.chat;
                  se ele falhar, usa o próximo da lista (fallback)
 5. rules.ts      applyRules("ticket", registro) passa o registro pelas regras, em ordem,
                  antes de qualquer modelo; a 1ª regra de rota que bate define a equipe

Só quando alguém roda um comando:
 6. npm run rule "<frase>"   o modelo escreve uma linha de regra e o parser confere;
                             mostra o que ela mudaria nos 100 últimos registros;
                             com -- --approve, acrescenta a linha em <CUSTOMER>.rules
 7. npm run generate         lê content/entities/*.json e escreve a tabela, o módulo,
                             a rota, a página e o teste de cada entidade
 8. npm run check            roda generate:check, lint, format:check, typecheck, test e
                             build pelo Turborepo, em paralelo e com cache
```

O que muda quando falta algo:

- `CUSTOMER` vazio: o passo 1 abre `fieldstone.json`.
- Sem `<CUSTOMER>.rules`: o passo 3 carrega só as 3 regras do produto, e nenhum ticket ganha equipe por regra.
- `ROUTES` vazio: o passo 2 para no arquivo do cliente.
- Um arquivo com erro: o servidor **não sobe**. A mensagem diz o arquivo e o campo, ou a linha e a coluna, no caso das
  regras. É de propósito: melhor quebrar ao ligar do que no primeiro pedido.

## O que tem em cada peça

### `CUSTOMER` e `ROUTES`: as variáveis de ambiente

São duas variáveis opcionais, lidas em `src/lib/env.ts` como todas as outras. `customer.ts` lê `CUSTOMER`; `config.ts`
passa `ROUTES` para `resolve`.

```bash
CUSTOMER=harbor-dental npm run build && CUSTOMER=harbor-dental npm start
ROUTES=chat=anthropic/large,judge=openai/large npm run dev
```

| Variável   | Para que serve                                                                      | Se faltar ou errar                                                                                      |
| ---------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `CUSTOMER` | Opcional. O nome do arquivo em `content/customers/`, sem `.json`.                   | Vazia: `fieldstone`. Um nome com `/` ou maiúscula: recusa na subida. Um arquivo que não existe: recusa. |
| `ROUTES`   | Opcional. Pares `tarefa=rota`, separados por vírgula, para trocar um modelo sem PR. | Vazia: nada muda. Uma tarefa ou rota que não existe: o servidor não sobe e a mensagem lista as válidas. |

Existem 4 rotas: `anthropic/small` (o modelo pequeno e barato), `anthropic/large` (o grande), `openai/small` e
`openai/large`.

### `content/defaults.json`: o padrão do produto

É o que vale para todo cliente que não diz outra coisa. `settings.ts` importa este arquivo e o confere com o esquema
`Settings`. Como é um `import`, ele entra no build: se mudar, refaça o build.

```json
{
  "routes": {
    "chat": ["anthropic/small", "anthropic/large"],
    "judge": ["anthropic/large"]
  },
  "pageMaxAgeMinutes": 60
}
```

O arquivo real lista as 8 tarefas, e todas são obrigatórias: `chat`, `generate`, `research`, `summarize`, `extract`,
`triage`, `read` e `judge`.

| Campo               | Para que serve                                                                                                                           |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `routes.<tarefa>`   | Obrigatório, para as 8 tarefas. Os modelos da tarefa, em ordem: o 1º é usado e os outros entram se ele falhar. Repetir uma rota dá erro. |
| `pageMaxAgeMinutes` | Obrigatório. Por quantos minutos a tool `read_url` reusa a cópia salva de uma página antes de buscar de novo.                            |

O `judge` é o modelo que dá nota nas evals. Ele tem uma rota só, de propósito: a nota não pode vir de outro modelo sem
ninguém perceber.

### `content/customers/<id>.json`: o cliente

Diz quem é a empresa e como ela se organiza. Só `customer.ts` lê este arquivo, e o confere com o esquema `Customer`.

Este é o mínimo que passa no esquema (conferido rodando o esquema com ele):

```json
{
  "company": { "name": "Acme", "is": "a company that sells tools" },
  "assistant": "Max",
  "teams": [
    {
      "id": "support",
      "name": "Support",
      "asks": "everything",
      "files": "everything"
    }
  ],
  "filing": [],
  "defaultTeam": "support",
  "customerSections": ["faq"]
}
```

| Campo              | Para que serve                                                                                                                                       |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `company.name`     | Obrigatório. O nome da empresa, nas páginas e nos prompts.                                                                                           |
| `company.is`       | Obrigatório. O que a empresa é, numa frase, para o prompt do assistente.                                                                             |
| `assistant`        | Obrigatório. O nome do assistente em todas as telas ("Pearl" no Harbor Dental).                                                                      |
| `teams`            | Obrigatório, pelo menos 1. Cada equipe tem `id` (só letras minúsculas), `name` e `asks` (sobre o que se pergunta a ela).                             |
| `teams[].files`    | Opcional. O que se abre como pedido para essa equipe. **Só equipes com `files` recebem pedidos**: são elas que aparecem no seletor de "New request". |
| `filing`           | Obrigatório, pode ser vazio. Para que equipe vai cada documento lido: `invoice`, `letter`, `job`, ou `email` (com `intents` opcionais).              |
| `defaultTeam`      | Obrigatório. Para onde vai o documento que nenhuma linha de `filing` pega. Tem de ser uma equipe com `files`.                                        |
| `customerSections` | Obrigatório, pelo menos 1. As seções da base de conhecimento que o chat público pode ler: `policies`, `manuals`, `it`, `faq`, `people`.              |
| `settings`         | Opcional. O que o cliente muda do padrão: as mesmas chaves de `defaults.json`, todas opcionais.                                                      |

As `intents` de um e-mail são 4: `question` (pergunta), `request` (pedido), `information` (aviso) e `complaint`
(reclamação). O Harbor Dental manda só as reclamações para `clinical`:
`{ "kind": "email", "intents": ["complaint"], "team": "clinical" }`.

Um uso real do `settings`: o Harbor Dental só troca a ordem do chat, para usar o modelo grande primeiro.

```json
"settings": { "routes": { "chat": ["anthropic/large", "anthropic/small"] } }
```

O esquema recusa:

- uma equipe repetida;
- uma equipe em `filing` ou em `defaultTeam` que não existe ou não tem `files` ("The team "support" takes no requests:
  give it "files"");
- o mesmo tipo de documento em 2 linhas de `filing`.

### `content/rules.rules` e `content/customers/<id>.rules`: as regras

São as decisões que têm resposta certa, escritas numa linguagem pequena, uma regra por linha. `rules.ts` lê os 2
arquivos ao ligar, nesta ordem, e o resultado é uma lista só.

| Arquivo                        | Responde                                                     | Vem      |
| ------------------------------ | ------------------------------------------------------------ | -------- |
| `content/rules.rules`          | O que vale para todo cliente: telefone, empresa, fatura alta | primeiro |
| `content/customers/<id>.rules` | Para que equipe vai um ticket, pelas palavras dele           | depois   |

O mínimo de um arquivo do cliente é uma linha:

```text
rule route-support on ticket: route to support when "error"
```

Cada linha tem a forma `rule <id> on <tipo de registro>: <o que faz>`. Existem 4 tipos de regra, e cada um vale para um
tipo de registro:

```text
rule contact-phone on contact: phone country 1
rule contact-company on contact: company from email except "gmail.com", "outlook.com"
rule route-billing on ticket: route to billing when "invoice", "payment", "insurance"
rule invoice-finance-lead on invoice: flag finance_lead when total over 5000
```

| Tipo                 | O que faz                                                                                                        |
| -------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `phone`              | Escreve o telefone do contato no formato internacional, com o código do país: `(555) 123-4567` → `+15551234567`. |
| `company from email` | Um contato sem empresa ganha o domínio do e-mail, menos os da lista `except` (e-mails pessoais).                 |
| `route to`           | Um ticket sem equipe ganha essa equipe, se o título ou o texto tiver uma das palavras.                           |
| `flag … over`        | Uma fatura com total acima do número ganha a marca (`finance_lead`: o líder de finanças precisa olhar).          |

O que costuma pegar na linguagem:

- Linhas que começam com `#` são comentários.
- As palavras de uma regra de rota têm só letras minúsculas. Elas batem com a palavra inteira, ignorando maiúsculas e
  aceitando o plural simples: `"invoice"` acha "Invoices", mas não acha "invoiced".
- Uma regra de rota não troca uma equipe que já existe. Por isso **a primeira que bate vence**, e a ordem das linhas
  importa.
- O servidor recusa na subida um id repetido (mesmo entre os 2 arquivos) e uma equipe que o cliente não tem. Um erro de
  digitação também é recusado, com a linha e a coluna: `on tiket` dá "Line 1, column 11: expected invoice, ticket, or
  contact".

### `content/entities/<nome>.json`: a descrição de um tipo de registro

É um cadastro simples (fornecedores, locais) descrito em dados. Só o `npm run generate` lê este arquivo, e ele escreve o
código.

```json
{
  "name": "vendor",
  "plural": "vendors",
  "label": "Vendors",
  "access": "admin",
  "fields": [{ "name": "name", "type": "text", "required": true }]
}
```

O `vendor.json` real tem 6 campos: nome, e-mail, telefone, categoria, ativo e observações.

| Campo                | Para que serve                                                                                                 |
| -------------------- | -------------------------------------------------------------------------------------------------------------- |
| `name`, `plural`     | Obrigatórios, só letras minúsculas, e diferentes entre si. Viram o nome da tabela, das rotas e dos arquivos.   |
| `label`              | Obrigatório. O título da página e do link no menu de admin.                                                    |
| `access`             | Obrigatório: `admin` (só quem entrou no admin cria registros) ou `public`.                                     |
| `fields`             | Obrigatório, pelo menos 1, e **pelo menos 1 com `required: true`**.                                            |
| `fields[].type`      | Obrigatório: `text`, `number`, `boolean`, `date`, `email` ou `choice`.                                         |
| `max`, `multiline`   | Opcionais, só em `text`: o tamanho máximo (200 por padrão, 2000 com `multiline`) e a caixa de várias linhas.   |
| `options`, `default` | `options` é obrigatório num `choice` e proibido nos outros tipos; `default` tem de caber no tipo e nas opções. |

Cada descrição gera 7 arquivos, todos com a 1ª linha "Generated from … Do not edit.":

- a tabela SQL;
- o módulo com o esquema Zod e as consultas;
- a rota da API e os tipos dela;
- a página de admin e a action dela;
- um teste.

Também são gerados 2 índices com todas as entidades: a lista de tabelas e a lista de páginas do menu.

## Quando ele usa cada caminho

- **Qual arquivo de cliente:** o código decide, pela `CUSTOMER`. Vazia → `fieldstone.json`; “harbor-dental” →
  `harbor-dental.json`.
- **Qual lista de modelos de uma tarefa:** o código decide. Se o cliente lista a tarefa em `settings.routes`, a lista
  dele substitui a do padrão, só naquela tarefa. Se não lista, vale a do `defaults.json`. Depois disso, um par em
  `ROUTES` põe aquela rota em primeiro. Numa tarefa de uma rota só (o `judge`), o par **substitui** a rota, porque não há
  alternativa.
- **Qual equipe de um ticket:** o código decide, pelas regras. Isso acontece quando um ticket do GitHub entra, quando um
  contato é limpo ou quando uma fatura é lida. “Insurance invoice was rejected” no Harbor Dental → `route-billing` →
  `billing`, sem chamar modelo. “Hello” → nenhuma regra bate, e a equipe fica vazia.
- **Uma regra nova:** o modelo escreve, o parser aceita ou recusa, e a pessoa grava (veja o desenho abaixo).
- **O gerador:** não se divide. `npm run generate` escreve os arquivos. `-- --check` não escreve nada e sai com erro
  (código 1) se um arquivo gerado foi editado à mão, está faltando ou sobrou sem descrição.

## O resumo

| Peça                   | Quem lê                   | Quando                   | Obrigatório?                         |
| ---------------------- | ------------------------- | ------------------------ | ------------------------------------ |
| `CUSTOMER`             | `customer.ts`             | ao ligar                 | não: vazia é `fieldstone`            |
| `ROUTES`               | `settings.ts` (`resolve`) | ao ligar                 | não                                  |
| `defaults.json`        | `settings.ts`             | no build (é um `import`) | sim, com as 8 tarefas                |
| `customers/<id>.json`  | `customer.ts`             | ao ligar                 | sim, um por cliente                  |
| `rules.rules`          | `rules.ts`                | ao ligar                 | sim                                  |
| `customers/<id>.rules` | `rules.ts`                | ao ligar                 | não: sem ele, nada de rota por regra |
| `entities/<nome>.json` | `npm run generate`        | só quando alguém roda    | não: só para quem quer um cadastro   |

## O desenho: uma regra nova

A única parte que se divide é o `npm run rule`, porque o modelo entra nela e a resposta dele pode ir por mais de um
caminho.

```mermaid
flowchart TD
  frase["<b>A pessoa escreve uma frase</b><br/>npm run rule “x-ray questions go to clinical”<br/>cli/rule.ts"]
  modelo{{"<b>O modelo escreve uma linha</b><br/>recebe a gramática, as equipes e as regras atuais<br/>rule-proposal.ts"}}
  parser{"<b>O parser confere a linha</b><br/>rule-language.ts"}
  ensaio["<b>Ensaio nos 100 últimos registros</b><br/>mostra o que mudaria, sem gravar<br/>dryRun"]
  grava["<b>Acrescenta a linha</b><br/>customers/‹id›.rules<br/>approve"]
  desiste["<b>Desiste e diz por quê</b><br/>nada é gravado"]
  frase --> modelo
  modelo -.->|"responde uma linha"| parser
  modelo -.->|"a frase não cabe na linguagem<br/>responde NONE"| desiste
  parser -->|"passa"| ensaio
  parser -->|"erro, 1ª vez<br/>volta com a mensagem do erro"| modelo
  parser -->|"erro, 2ª vez"| desiste
  ensaio -->|"com -- --approve"| grava
```

Seta contínua: um código chama o outro. Seta tracejada: o modelo escreve a resposta, e o código confere o que veio.

Depois de gravar, o arquivo inteiro passa de novo pelo parser. Se não passar, o arquivo volta a ser o que era. A regra
nova vale na próxima subida do servidor.

## Um exemplo: “Harbor Dental recebe um ticket de cobrança”

1. A implantação sobe com `CUSTOMER=harbor-dental`. `customer.ts` lê `harbor-dental.json`: assistente Pearl, equipes
   frontdesk, billing e clinical.
2. `config.ts` junta os níveis. O chat do Harbor Dental usa o modelo grande primeiro (pelo `settings` dele); as outras 7
   tarefas usam o padrão.
3. `rules.ts` carrega as 3 regras do produto e as 3 de `harbor-dental.rules`.
4. Chega o ticket “Insurance invoice was rejected”. `route-billing` é a 1ª regra que bate, e a equipe vira `billing`,
   sem chamar modelo.
5. Alguém roda `npm run rule "x-ray questions go to clinical"`. Aparecem a linha e o ensaio. Com `-- --approve`, a linha
   entra em `harbor-dental.rules` e vale na próxima subida.

## Se você mexer

- **No arquivo do cliente ou num `.rules`:** o comportamento muda sem código, na próxima subida. Um erro impede a
  subida, com o arquivo e o campo, ou a linha e a coluna.
- **No `defaults.json`:** vale para todo cliente que não sobrescreve a tarefa. Precisa de build novo.
- **Numa descrição de entidade:** rode `npm run generate`. Se esquecer, o `npm run check` (e o CI) falha no
  `generate:check`. Editar à mão um arquivo gerado também quebra o check.
- **Na ordem das linhas de um `.rules`:** muda sem aviso a equipe de um ticket que bate em 2 regras.
- **Na ordem de `resolve` (`settings.ts`):** muda sem aviso o modelo de cada tarefa; os testes por nível
  (`settings.test.ts`) pegam.
- **Um tipo novo de regra:** pede mudar juntos a gramática, a tradução, a impressão e o BNF de `docs/config.md`.

## Se alguém te perguntar

> O código é o mesmo para todo cliente. O que muda é um arquivo JSON por cliente, escolhido pela variável `CUSTOMER` e
> lido quando o servidor liga. As configurações vêm em 3 camadas: o padrão do produto, o cliente e, por cima, a variável
> `ROUTES`. As regras são linhas de uma linguagem pequena que rodam antes do modelo, e a primeira que bate decide a
> equipe. O modelo pode propor uma regra, mas ela só entra se passar no parser e uma pessoa aprovar.

## Detalhes técnicos

| Passo                                    | Onde                                                                                                       |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Escolhe o cliente                        | `src/lib/customer.ts:147`                                                                                  |
| Lê e confere o arquivo do cliente        | `src/lib/customer.ts:123`; o esquema em `:55`                                                              |
| Os esquemas do padrão e do cliente       | `src/lib/settings.ts:77` (`Settings`), `:85` (`Overrides`)                                                 |
| Junta os 3 níveis                        | `src/lib/settings.ts:95`, chamado em `src/lib/config.ts:207`                                               |
| Rotas de uma tarefa                      | `src/lib/routing.ts:44`; `modelFor` em `:152`                                                              |
| Carrega as regras (produto e cliente)    | `src/lib/rules.ts:42`                                                                                      |
| Aplica as regras                         | `src/lib/rules.ts:109`; a de rota em `:95`                                                                 |
| Regras no ticket, no contato e na fatura | `src/lib/unified.ts:72`, `:221`; `src/lib/contacts.ts:109`; `src/inngest/document-approval.ts:86`          |
| Propõe, com uma nova tentativa           | `src/lib/rule-proposal.ts:60` (laço em `:68`, `NONE` em `:75`)                                             |
| Ensaio e aprovação                       | `src/lib/rule-proposal.ts:166`, `:190`; comando em `cli/rule.ts`                                           |
| Os esquemas da entidade                  | `src/lib/entity-model.ts`                                                                                  |
| Gera e confere                           | `src/lib/entity-generator.ts:559` (os 7 arquivos), `:575` (índices), `:674` (`sync`); `cli/generate.ts:60` |
| A checagem como grafo                    | `package.json` (`check`), `turbo.json`                                                                     |

**Pontos de atenção:**

- O ensaio (`dryRun`) troca por um instante a lista de regras compartilhada para aplicar só a nova, porque `applyRules`
  não recebe uma lista. É seguro porque é síncrono: nada roda no meio.
- No ensaio, uma equipe que uma regra pôs fica aberta à regra nova; uma equipe que uma pessoa escolheu, não.
- `npm run rule` usa o modelo da tarefa `triage`.
- `SAFETY`, no prompt do chat, ainda cita equipes da Fieldstone.
- O `test` e o `build` do Turborepo levam `CUSTOMER` e `ROUTES` na chave do cache. Trocar uma delas faz a tarefa rodar
  de novo, em vez de reusar o resultado de outro cliente.

Base: `1a7e1fc`.
