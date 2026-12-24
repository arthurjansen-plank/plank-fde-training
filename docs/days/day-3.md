# Dia 3: Linear, servidores MCP e o fluxo de solicitações

## O que o curso pedia

- Rodar o ciclo de vida completo de desenvolvimento com IA (do ticket ao deploy),
  com o Claude Code ligado ao Linear, GitHub e Figma por servidores MCP.
- Entregas: um backlog no Linear com critérios de aceite, tamanho e frames do
  Figma, copiado em `docs/backlog.md`; um `.mcp.json`; as correções da revisão
  do Dia 2; e os primeiros 7 tickets do fluxo de solicitações em produção.
- Fizemos as correções, o backlog de 24 tickets, o `.mcp.json` e os 7 tickets
  (WB-17 a WB-23, numerados diferente do curso).

7 de dez. · PRs #25–#37 · Linear WB-17 a WB-23

## O que construímos

- **Correções da revisão** (#25, #26): `/api/health` roda a cada requisição; as
  ferramentas foram para `devDependencies`; o CI só lê o repositório.
- **Um backlog no Linear**: 24 tickets (time WB), cada um com 2 a 4 critérios de
  aceite e um tamanho (S abaixo de uma hora, M de 2 a 4 horas), alguns com um
  frame do Figma. `docs/backlog.md` copia todos (#27, #37).
- **Um padrão de commit** (#28): `[TYPE] Short message (WB-<n>)`.
- **Servidores MCP** (#29): `.mcp.json` conecta Linear, GitHub e Figma.
- **O fluxo de solicitações**, um ticket por PR, cada um lido do Linear:

  | Ticket | O quê                                                   | PR  |
  | ------ | ------------------------------------------------------- | --- |
  | WB-17  | Modelo de dados da solicitação (Zod) e store em memória | #30 |
  | WB-18  | `GET` e `POST /api/requests`                            | #31 |
  | WB-20  | Lista `/requests` com badges                            | #32 |
  | WB-19  | Formulário `/requests/new` com uma Server Action        | #33 |
  | WB-22  | Estrutura do admin com navegação lateral                | #34 |
  | WB-23  | Configurações movidas para `/admin/settings`            | #35 |
  | WB-21  | Visão geral do admin: uma contagem por status           | #36 |

## Números

- 7 tickets entregues em cerca de 50 minutos (#30 a #36).
- Do pull request aberto ao merge: 1 a 4 minutos cada, incluindo a espera pela
  aprovação do dono.
- Testes: de 20 para 43.

## O que aprendemos

- **Não reinstale com o servidor de dev rodando.** `npm ci` apagou o
  `node_modules` enquanto o `next dev` rodava, e o Turbopack perdeu um módulo.
  Reiniciar não bastou: o cache dele em `.next/` guardou o erro. A solução é
  parar, `rm -rf .next`, iniciar. Testes, CI e Vercel passaram, porque cada um
  começa um processo novo.
- **Um store em memória é um por processo de servidor.** Localmente um processo
  atende tudo; na Vercel cada rota pode rodar no seu, então uma solicitação
  enviada pelo formulário não aparece na lista. Aceito até o Postgres do Dia 5
  (WB-12). O "pronto quando" do dia foi checado num servidor de produção local.
- **Cache Components exige dados da requisição dentro de `<Suspense>`.** As
  páginas leem o store por `io()` e renderizam a cada requisição atrás de uma
  casca estática.
- **Revise a branch, não a árvore de trabalho.** O Codex apontou arquivos não
  rastreados do próximo ticket; deixá-los de lado antes resolveu.
- **Números de ticket são permanentes.** Os nossos diferem da execução de
  referência do curso porque os tickets do Dia 3 foram criados por último; as
  notas de cada ticket dizem a qual ticket do curso ele corresponde.
- **Planos gratuitos têm limites.** O plano Starter do Figma permite poucas
  chamadas MCP por mês, então alguns frames ainda faltam desenhar.

## Em aberto

- Na Vercel, as páginas de lista, detalhe e admin veem só as solicitações do
  próprio processo até o WB-12 (Postgres).
- Os frames do Figma de algumas telas estão desatualizados ou faltando (limite
  do plano).
