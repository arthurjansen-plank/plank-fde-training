# Dia 8: O chat web no AI SDK

## O que o curso pedia

Levar o assistente do WorkBot do terminal para o navegador: um chat em
Next.js no AI SDK da Vercel, com uma rota de streaming que reusa as
ferramentas do Dia 7, Markdown e blocos de código, chamadas de ferramenta
visíveis, conversas no `localStorage` e o mesmo assistente num painel do
console admin, publicado na Vercel. Fizemos isso em WB-35 a WB-40, e
acrescentamos limites de gasto para a rota pública (WB-40).

9–10 dez · PRs #72–#78 · Linear WB-35 a WB-40

## O que construímos

| Ticket | O quê                                                                           | PR  |
| ------ | ------------------------------------------------------------------------------- | --- |
| WB-35  | `/api/chat` faz streaming das respostas no AI SDK da Vercel, com as ferramentas | #73 |
| WB-36  | `/chat`: Markdown, código destacado e chamadas de ferramenta recolhíveis        | #74 |
| WB-37  | Conversas guardadas no `localStorage`, com uma barra lateral                    | #75 |
| WB-38  | `/admin/assistant`, o mesmo chat no console                                     | #76 |
| WB-40  | Limites para o que o chat público pode gastar                                   | #77 |
| WB-39  | `maxDuration = 60` e as checagens de deploy                                     | #78 |

- **Login pelo navegador** (#72, antes dos tickets): `ANTHROPIC_AUTH=login`
  usa o token do `ant auth login` em vez de uma chave, no terminal e,
  depois, na rota web. O `.env.local` local não guarda mais uma chave.
- **Rota** (#73): `src/lib/web-chat.ts` mapeia o registro de ferramentas do
  Dia 7 para o formato `tool()` do SDK, então o terminal e a web
  compartilham um conjunto só. `streamText` roda até 8 passos e responde
  com `createUIMessageStreamResponse`; as mensagens são conferidas com
  `safeValidateUIMessages`. `CHAT_MODEL` tem que estar na lista do provedor.
- **Janela** (#74): `useChat` controla o `Chat`; cada parte de ferramenta é
  um `ToolCall` rotulado pelo seu estado (Calculating…, Done, Failed). As
  regras (rótulos, Enter para enviar, acompanhar o stream) ficam em
  `src/lib/chat-ui.ts`, testadas sem React; um teste passa os snapshots de
  um stream real para o renderizador.
- **Conversas** (#75): `useSyncExternalStore` sobre o `localStorage`; o
  título é a primeira pergunta. Um id novo vem de `crypto.randomUUID()`
  depois de `io()`, dentro de `<Suspense>`: o `/chat` pré-renderizado tem só
  um placeholder, nunca um id compartilhado por todos os visitantes.
- **Console** (#76): o mesmo `Chat` com o id fixo `admin-assistant`, para
  nunca se misturar com os ids aleatórios do `/chat`.
- **Limites de gasto** (#77): 10 requisições por minuto por cookie
  `visitor` e 30 por IP (429 com `Retry-After`), 2,000 tokens de saída por
  resposta, as últimas 20 mensagens, um corpo de 200 KB (413, lido como um
  stream com limite) e uma pergunta de 4,000 caracteres. Cada resposta
  registra uma linha `chat cost`, nunca o texto. `save_note` grava no banco,
  então a web o deixa de fora.
- **Deploy** (#78): `maxDuration = 60`, já que um loop de ferramentas pode
  passar do tempo padrão de uma função.

## Números

| Loop (branch → merge)  | Código | Total    |
| ---------------------- | ------ | -------- |
| WB-35 rota do chat     | 12:24  | 14:45    |
| WB-36 janela do chat   | 958:54 | 961:48   |
| WB-37 conversas        | 5:25   | 7:20     |
| WB-38 console          | 2:02   | **3:38** |
| WB-40 limites de gasto | 7:15   | 10:28    |
| WB-39 deploy           | 27:54  | 28:41    |
| **Média, sem WB-36**   | 11:00  | 12:58    |

- 1 de 6 loops dentro de 6:00. WB-36 esperou a noite toda por aprovação;
  WB-39 esperou as configurações da Vercel e uma checagem de preview à mão.
- Testes: 435 offline no fim do dia (385 depois do Dia 7).
- O Codex levantou 9 achados: no WB-35, gasto público (virou o WB-40) e um
  `CHAT_MODEL` sem checagem; uma falha no celular no WB-37 (sem apagar num
  telefone); no WB-40, tamanho de mensagem sem limite e um corpo lido
  inteiro antes da checagem de tamanho. Dois eram falsos positivos (um erro
  de ferramenta parando o stream, e o Jump to latest não rolando); um foi
  mantido de propósito (requisições inválidas contam para o rate limit,
  então não podem inundá-lo).
- Produção: `/api/health` responde `database: ok` no último commit.

## O que aprendemos

- **Uma rota pública precisa de um orçamento antes de ir ao ar.** Cada
  requisição chama um modelo pago com até 8 passos; um rate limit, um teto
  de tokens, um teto de histórico e um teto de tamanho fecham, cada um, um
  jeito diferente de inflar a conta.
- **Conte os bytes enquanto lê, não depois.** `request.text()` guarda o
  corpo inteiro antes de qualquer checagem; ler o stream para no teto mesmo
  quando o `Content-Length` mente.
- **Valores aleatórios e pré-renderização não combinam.** Com Cache
  Components, um `randomUUID()` no render ficaria gravado na página
  estática para todos os visitantes; `io()` dentro de `<Suspense>` mantém
  um por visitante, e a saída do build prova isso.
- **Mantenha as regras de UI fora do React.** Rótulos, teclas e a conta de
  rolagem como funções simples são testados em milissegundos; os
  componentes ficam enxutos.
- **Os previews da Vercel são privados.** A proteção de deploy responde um
  302 para quem não está logado, então a checagem de preview é do dono, num
  navegador.

## Em aberto

- **O chat de produção espera uma chave:** o projeto na Vercel não tem
  `ANTHROPIC_API_KEY` para Production, então `/api/chat` falha lá.
  Adicione-a (e `CHAT_MODEL=claude-haiku-5-5`), faça redeploy e faça uma
  pergunta que use ferramenta.
- Os rate limits ficam em memória, uma contagem por instância de servidor;
  um armazenamento compartilhado (Postgres ou Vercel KV) é a correção
  durável.
- `/admin/assistant` ainda não tem login, então usa as ferramentas
  públicas.
- Ainda sem `OPENAI_API_KEY` ou `BRAVE_SEARCH_KEY`.
