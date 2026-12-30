# Dia 29: o cliente vira um arquivo

Antes, o WorkBot servia um cliente só, e parte do que muda de cliente para cliente estava no código. Agora a variável `CUSTOMER` escolhe um arquivo em `content/customers/`, e `resolve()` junta esse arquivo com o padrão do produto numa ordem fixa.

> **É como** um console e os cartuchos. O código é o console: sabe rodar qualquer cliente, mas não sabe qual é. O arquivo do cliente é o cartucho: para a Harbor Dental, troca-se o cartucho, não o console.

## Antes (Dia 28)

```mermaid
flowchart TD
  arq[("SAIU<br/><b>content/customer.json</b><br/>um cliente só")]
  cust["<b>Lê e valida o cliente</b><br/>customer.ts<br/>importado até pelo navegador"]
  def[("SAIU<br/><b>Rotas escritas no código</b><br/>routing.ts")]
  res{"<b>ROUTES põe uma rota na frente</b><br/>routing.ts"}
  rot["<b>Escolhe o modelo da tarefa</b><br/>routing.ts modelFor()"]
  url["<b>Cópia da página vale 60 min</b><br/>número fixo em tools.ts"]
  tela["<b>Telas</b><br/>“WorkBot” escrito no código"]
  arq --> cust
  def --> res
  res --> rot
  cust ~~~ url
  url ~~~ tela
  class arq,def saiu
  classDef novo fill:#e6f6eb,stroke:#2b8a4b,stroke-width:2px
  classDef mudou fill:#fff3d6,stroke:#b7791f,stroke-width:2px
  classDef saiu fill:#fdeaea,stroke:#c0392b,stroke-width:2px
```

## Depois (Dia 29)

```mermaid
flowchart TD
  env{"NOVO<br/><b>Qual cliente?</b><br/>variável CUSTOMER"}
  arq[("MUDOU<br/><b>content/customers/</b><br/>um arquivo por cliente")]
  cust["MUDOU<br/><b>Lê e valida o cliente</b><br/>customer.ts, só no servidor"]
  def[("NOVO<br/><b>Padrão do produto</b><br/>content/defaults.json")]
  res{"MUDOU<br/><b>Junta os níveis</b><br/>settings.ts resolve()"}
  rot["<b>Escolhe o modelo da tarefa</b><br/>routing.ts modelFor()"]
  url["MUDOU<br/><b>Idade da cópia da página</b><br/>tools.ts read_url"]
  tela["MUDOU<br/><b>Telas com o nome do assistente</b><br/>layout.tsx, chat/page.tsx"]
  env -->|"“harbor-dental”<br/>vazio: fieldstone"| cust
  arq --> cust
  def --> res
  cust -->|"o bloco settings"| res
  res -->|"rotas por tarefa"| rot
  res -->|"pageMaxAgeMinutes"| url
  cust -->|"nome “Pearl”, os times"| tela
  class env,def novo
  class arq,cust,res,url,tela mudou
  classDef novo fill:#e6f6eb,stroke:#2b8a4b,stroke-width:2px
  classDef mudou fill:#fff3d6,stroke:#b7791f,stroke-width:2px
  classDef saiu fill:#fdeaea,stroke:#c0392b,stroke-width:2px
```

## Quem ganha quando dois níveis dizem coisas diferentes

### Padrão do produto

**Usa quando** o arquivo do cliente não fala do campo, e a variável `ROUTES` está vazia.

- “Qual modelo triagem usa na Fieldstone?”
- “Quanto tempo vale a cópia de uma página?”

**O que faz:** `content/defaults.json` traz as rotas das 8 tarefas e `pageMaxAgeMinutes: 60`. É validado com Zod ao carregar.

**Onde tropeça:** Todas as 8 tarefas são obrigatórias nele (`EveryTask`): faltar uma impede o app de subir.

### Arquivo do cliente

**Usa quando** o bloco `settings` do cliente cita o campo.

- “A Harbor Dental quer o modelo grande no chat”
- “Este cliente quer páginas com no máximo 10 min”

**O que faz:** Para cada tarefa citada, a lista do cliente **substitui inteira** a lista padrão. As outras tarefas ficam com o padrão. `pageMaxAgeMinutes` do cliente, se existir, vence.

**Onde tropeça:** Substitui, não mistura: se o cliente listar só `["anthropic/large"]`, a tarefa perde o modelo reserva.

### Variável ROUTES

**Usa quando** alguém roda com `ROUTES=chat=anthropic/large`.

- “Ensaiar o chat no modelo grande sem mudar arquivo”
- “Trocar a rota numa emergência”

**O que faz:** Põe a rota citada em primeiro lugar na lista que resultou dos dois níveis acima. Se a tarefa só tem uma rota (o juiz), a do `ROUTES` fica sozinha.

**Onde tropeça:** Só mexe em rotas, não na idade das páginas. Um par errado (`chat=x`) faz o app não subir, listando os valores aceitos.

**Quem decide:** o código, em `resolve()` (`settings.ts`), uma vez quando o app sobe. O modelo não participa.

**Com base em quê:** padrão → cliente → `ROUTES`, campo a campo. Antes, um `if` só: `CUSTOMER` vazio vira `fieldstone`.

**E na dúvida?** Não há dúvida em tempo de execução: um arquivo inválido (time repetido, rota que não existe, texto com quebra de linha) impede o app de subir, e o erro diz o arquivo e o campo.

## Um exemplo: “CUSTOMER=harbor-dental”

1. O app sobe. `customer.ts` lê `content/customers/harbor-dental.json` e valida com Zod: 3 times (frontdesk, billing, clinical), assistente **Pearl**.
2. `config.ts` chama `resolve(defaults, customer.settings, env.routes)`. O chat fica com `[anthropic/large, anthropic/small]`, que vem do cliente. As outras 7 tarefas e os 60 min vêm do padrão.
3. A página `/chat` lê `customer.assistant` no servidor e passa “Pearl” como prop para o componente do chat, que roda no navegador.
4. Uma pergunta no chat chama `modelFor("chat")`. O modelo grande responde primeiro, e o pequeno entra se ele falhar.
5. As regras de roteamento também mudam: entram as de `harbor-dental.rules` (veja o mapa das regras).

## Se você mexer

- **Na função:** mudar a ordem em `resolve()` muda a rota de todo cliente ao mesmo tempo, **sem erro**. Quem pega isso é o `settings.test.ts`, que testa nível por nível.
- **No arquivo:** um erro no JSON de um cliente (time que não existe, campo a mais) **dá erro na subida**, com o arquivo e o campo. Um valor válido mas errado (o modelo grande no lugar do pequeno) muda calado, só custa mais.
- **Na arquitetura:** o cliente é lido quando o app sobe, e o build leva o cliente junto (`turbo.json` põe `CUSTOMER` no hash do build). Um cliente é um build: trocar `CUSTOMER` sem novo build continua mostrando o cliente antigo.

## Se alguém te perguntar

> “No Dia 29, cada cliente virou um arquivo em content/customers. A variável CUSTOMER escolhe qual; sem ela, é a Fieldstone. O código não decide nada sobre o cliente: o resolve() junta o padrão do produto, o arquivo do cliente e a variável ROUTES, nessa ordem, quando o app sobe. Para um cliente novo, você escreve um JSON e faz um build com CUSTOMER apontando para ele.”

## Detalhes técnicos

| Passo                                                       | Onde                                                                                                                                            |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| CUSTOMER lido do ambiente                                   | `src/lib/env.ts:45`; `src/lib/customer.ts:147` (vazio → `fieldstone`)                                                                           |
| Lê e valida o arquivo do cliente (erro com arquivo e campo) | `src/lib/customer.ts:123` `loadCustomer`; schema em `customer.ts:55`, com `settings: Overrides` na linha 69                                     |
| Padrão do produto e os schemas dos níveis                   | `content/defaults.json`; `src/lib/settings.ts:77` `Settings`, `:85` `Overrides`, `:91` `defaults`                                               |
| Junta os níveis                                             | `src/lib/settings.ts:95` `resolve`; chamado em `src/lib/config.ts:207`                                                                          |
| Escolhe o modelo                                            | `src/lib/routing.ts:44` `routesFor` lê `config.settings.routes`; `:152` `modelFor`                                                              |
| Idade da cópia em read_url                                  | `src/lib/tools.ts:85` (antes: `PAGE_MAX_AGE_MS = 60 * 60 * 1000`, fixo)                                                                         |
| Nome do assistente nas telas                                | `src/app/layout.tsx:20`; `src/app/chat/page.tsx:25` passa `assistant` para `Conversations`; `src/components/chat.tsx` recebe como prop (WB-174) |

**Mudanças internas:** `content/customer.json` virou `content/customers/fieldstone.json`; a Harbor Dental entrou como segundo arquivo (WB-177). `customer.ts` trocou o `import` do JSON por `readFileSync`, então só o servidor o carrega: as telas do navegador recebem o nome e os times como props. O `ROUTES` saiu de `config.routes` (texto cru) e virou parte de `config.settings`. As rotas padrão saíram de `routing.ts` para `content/defaults.json`.

**Pontos de atenção:** a lista de rotas de uma tarefa no arquivo do cliente substitui a padrão inteira, então sem reserva o fallback some. As regras de roteamento de um cliente precisam citar só times dele, senão o app não sobe (o caso que fez as regras se dividirem em 2 arquivos). A preferência por usuário, o 3º nível do curso, não existe: o WorkBot ainda não tem usuários.

Base da comparação: `48c9ea1` (fim do Dia 28, merge do diário). Depois: `876262b` (`main` em 30/12, com o diário do Dia 29; WB-168 a WB-177).
