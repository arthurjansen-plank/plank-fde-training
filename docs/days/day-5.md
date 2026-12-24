# Dia 5: Postgres, health checks, analytics e servidores MCP

## O que o curso pedia

- Fazer as solicitações sobreviverem a reinícios, levando-as para o Postgres, e
  dar ao Claude Code acesso seguro aos dados e ao analytics por servidores MCP
  próprios.
- Entregas: um servidor MCP do banco só de leitura (garantido na conexão, não no
  prompt); um servidor MCP do PostHog com `get-events`, `get-event-definitions`
  e `check-event-fired`; 4 eventos do funil de entrada; testes, `/api/health`,
  páginas de erro e 404.
- Entregamos tudo isso, e o servidor do PostHog achou falhas reais no funil, que
  corrigimos (#56). Produção ainda não tem Postgres.

8 de dez. · PRs #49–#56 · Linear WB-12 a WB-16, WB-25, WB-26

## O que construímos

| Ticket | O quê                                                                      | PR       |
| ------ | -------------------------------------------------------------------------- | -------- |
| WB-12  | Solicitações guardadas no Postgres: `src/lib/db.ts`, `schema.ts`, PG local | #49      |
| WB-13  | `/api/health` checa o banco (200 ou 503); `error.tsx`                      | #50      |
| WB-25  | Uma página `/health` e `npm run health` para o terminal                    | #51      |
| WB-14  | Um servidor MCP do banco só de leitura (feito por uma sessão paralela)     | #52      |
| WB-15  | O funil de entrada no PostHog: um cookie `visitor` e `track()`             | #53      |
| WB-26  | Editar uma solicitação em `/requests/<id>/edit`                            | #54      |
| WB-16  | Um servidor MCP do PostHog; as falhas do funil que ele achou, corrigidas   | #55, #56 |

- **Postgres** (#49): um arquivo fala com o banco, `query(text, params)`.
  Ele usa um servidor Postgres quando `DATABASE_URL` é uma URL `postgres://`, e
  um embutido (PGlite, em `.data/pg`) caso contrário. Os testes usam um banco
  novo em memória a cada execução. A tabela é criada na conexão, e é seguro
  rodar de novo.
- **Health** (#50, #51): `/api/health` faz uma chamada ao banco (`select 1`,
  timeout de 5 s). Responde 503 quando o banco está fora; `error.tsx` mostra um
  id de erro, nunca a mensagem. `/health` mostra a mesma checagem como página,
  e `npm run health` a imprime em uma linha, com exit code 1 quando falha.
- **Analytics** (#53): `src/proxy.ts` dá a cada visitante um id anônimo num
  cookie. `track()` envia `request_form_viewed`, `request_submitted`,
  `request_viewed` e `request_status_changed` ao PostHog depois que a página é
  enviada, só com ids e categorias, nunca texto digitado. Um tipo lista todos os
  eventos, então um evento ou propriedade novo que não foi declarado não compila.
- **Servidores MCP** (#52, #55): `database` lê o Postgres numa transação
  `READ ONLY` desfeita com rollback; `posthog` lê eventos pela API do PostHog
  com 3 ferramentas (`get-events`, `get-event-definitions`, `check-event-fired`).
  Os dois são funções que recebem suas dependências, então os testes falam com
  eles em memória.
- **O servidor MCP achou falhas reais** (#56): no projeto real do PostHog ele
  mostrou um `request_viewed` a mais por mudança de status: `refresh()`
  renderiza a página de novo na resposta da Server Action, e essa renderização
  contava como visita. Renderizações que respondem a uma action (header
  `Next-Action`) não contam mais. `request_status_changed` agora leva `from`.
  Uma segunda rodada, lida pelo servidor, mostrou uma visualização e as duas
  mudanças de status.

## Números

| Ciclo (branch → merge)        | Coding | Total    |
| ----------------------------- | ------ | -------- |
| WB-12 store no Postgres       | 16:20  | 17:06    |
| WB-13 health e erros          | 4:47   | 6:43     |
| WB-25 página de health e CLI  | 3:06   | **4:33** |
| WB-15 funil no PostHog        | 8:39   | 9:59     |
| WB-26 editar uma solicitação  | 5:11   | **5:59** |
| WB-16 servidor MCP do PostHog | 3:46   | 6:06     |
| WB-16 falhas do funil         | 2:34   | **4:15** |
| **Média**                     | 6:20   | **7:49** |

- 3 de 7 ciclos dentro da meta de 6:00. Coding foi a etapa mais lenta todas as
  vezes (inclui esperar aprovações e chaves de API); as etapas do script levaram
  1:29 em média, com o CI o mais lento delas (até 1:35).
- Testes: de 142 para 230. As suítes novas foram checadas plantando bugs de
  propósito; o único não pego removia uma proteção que uma segunda camada também
  garante.
- A revisão do Codex pegou um driver de banco que responde `"1"` em vez de `1`
  (#50) e um cliente do PostHog que mandaria a chave pessoal para qualquer host
  (#55); ambos corrigidos. Um apontamento (#54) era falso positivo, provado no
  app compilado antes do merge.

## O que aprendemos

- **`.env.local` vence `.env`, mesmo vazio.** Um `POSTHOG_KEY=` vazio no
  `.env.local` escondeu a chave real do `.env`. Agora um único arquivo guarda
  todas.
- **Detecte a Vercel com `VERCEL=1`.** `VERCEL_ENV` também aparece num `.env`
  local copiado da Vercel, o que fez o app local usar um banco em memória.
- **Nunca chame um componente de `Error`.** Ele escondeu o `Error` global dentro
  de `error.tsx`, e o id do erro nunca aparecia.
- **O PostHog tem três tipos de chave.** `phc_` é a chave do projeto (envia
  eventos, pública); `phx_` é uma chave pessoal (lê dados, secreta, precisa de
  escopos de leitura); `phs_` é um segredo do projeto (não usado aqui). O tipo
  errado falhou duas vezes antes do certo.
- **Segredos escorregam para o arquivo errado.** As chaves pessoais foram coladas
  no `.env.example`, que vai para o commit. Uma checagem por prefixo e tamanho,
  sem nunca imprimir os valores, as achou antes de qualquer commit.
- **Analytics precisa de testes próprios contra dados reais.** Os testes de
  unidade passavam enquanto cada mudança de status contava uma visualização a
  mais; só ler os eventos reais, pelo servidor MCP, mostrou isso.
- **Testes locais mandam eventos reais.** Um app compilado iniciado para um
  teste lê o `.env.local`, então envia para o projeto real do PostHog. Deixe
  `POSTHOG_KEY` vazio ao testar.
- **Uma sessão paralela pode pegar um ticket.** O WB-14 foi feito e teve merge
  por outra sessão enquanto esta trabalhava no funil; o ciclo só percebeu no
  pull seguinte.

## Em aberto

- **Produção ainda não tem Postgres.** A Vercel não tem `DATABASE_URL`, então
  cada função usa seu próprio banco em memória e as páginas podem discordar, como
  no Dia 3. Precisa de um Postgres hospedado, o que é decisão do dono.
- `POSTHOG_KEY` ainda não está definido na Vercel, então produção não envia
  eventos.
