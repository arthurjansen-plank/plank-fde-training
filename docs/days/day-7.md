# Dia 7: Ferramentas, um loop de ferramentas e uma cadeia de pesquisa

## O que o curso pedia

Ensinar o WorkBot a usar ferramentas e a encadear várias chamadas de modelo
num fluxo só. A entrega era um registro de ferramentas com `web_search`,
`read_url`, `calculator` e `save_note`, um loop de ferramentas que roda na
Anthropic e na OpenAI, e um comando `/research` em 4 passos (modelo pequeno
planeja, modelo grande extrai e escreve) com fontes citadas. Fizemos as três
partes em WB-31 a WB-34.

9 dez · PRs #66–#69 · Linear WB-31 a WB-34

## O que construímos

| Ticket | O quê                                                                          | PR  |
| ------ | ------------------------------------------------------------------------------ | --- |
| WB-31  | Um registro de ferramentas com `calculator` e `save_note` (`src/lib/tools.ts`) | #66 |
| WB-32  | `read_url` e `web_search`, com busca segura (`src/lib/web.ts`)                 | #67 |
| WB-33  | O loop de ferramentas na Anthropic e na OpenAI                                 | #68 |
| WB-34  | `/research`, uma cadeia que responde a partir das políticas, com citações      | #69 |

- **Registro** (#66): uma ferramenta tem um nome, uma descrição que diz
  _quando_ chamá-la, um schema Zod de entrada (enviado como JSON Schema) e
  um `run` que retorna texto. `calculator` é um parser recursivo descendente
  para `+ - * / % ^` e parênteses; ele recusa o que não consegue ler e
  resultados não finitos. `save_note` grava numa nova tabela `notes`.
- **Ferramentas web** (#67): `readPage` lê só páginas públicas http(s). Ele
  confere o endereço de novo quando o socket conecta, então um nome que muda
  de resposta (DNS rebinding) é recusado. Ele segue redirecionamentos à mão,
  conferindo cada salto, lê no máximo 512 KB e retorna no máximo 8,000
  caracteres. `web_search` (Brave) só é registrado quando `BRAVE_SEARCH_KEY`
  está definida.
- **Loop de ferramentas** (#68): o `stream` de cada provedor faz o loop até
  o modelo responder em texto. A Anthropic recebe blocos `tool_result`
  (`is_error` em caso de falha); a OpenAI recebe itens
  `function_call_output` por `call_id`, com o raciocínio criptografado
  enviado de volta. Uma ferramenta desconhecida, uma entrada ruim ou uma
  falha viram um resultado de erro para o modelo corrigir. Depois de 8
  rodadas, uma última chamada sai com as ferramentas desligadas.
  `npm run chat` mostra cada chamada, em cinza.
- **Pesquisa** (#69): o Haiku planeja quais políticas (e buscas) ler, em
  JSON conferido pelo Zod com uma nova tentativa; o código as lê; o Sonnet
  extrai os fatos de cada fonte e escreve a resposta com `[n]` depois de
  cada fato. `/cost` conta cada chamada. Uma nova política `refunds` guarda
  o limite.

```text
you> /research How much can a support agent refund without approval?
A support agent can refund up to US$200 per order without approval [1].
Sources:
[1] Refunds policy, /policies/refunds
```

## Números

| Loop (branch → merge)         | Código | Total    |
| ----------------------------- | ------ | -------- |
| WB-31 registro de ferramentas | 2:49   | **4:32** |
| WB-32 ferramentas web         | 10:08  | 12:13    |
| WB-33 loop de ferramentas     | 6:24   | 8:06     |
| WB-34 cadeia de pesquisa      | 5:07   | 6:21     |
| **Média**                     | 6:07   | 7:48     |

- 1 de 4 loops dentro de 6:00. As rodadas de revisão fizeram a diferença:
  WB-32 levou 6 rodadas do Codex, WB-33 levou 2; WB-31 e WB-34 passaram na
  primeira.
- Testes: de 261 para 385 offline; live de 3 para 6 (1 pulado sem chave da
  OpenAI).
- Execuções reais: um turno de chat com duas chamadas à calculadora e um
  `save_note` $0.000828; `/research` na pergunta de reembolso $0.006093 (o
  Haiku planeja, o Sonnet extrai e escreve).
- A revisão do Codex levantou 7 achados, 6 no WB-32: DNS rebinding, faixas
  IPv4 reservadas faltando, faixas especiais de IPv6, duas grafias IPv6 de
  um endereço IPv4 e, no WB-33, o loop descartando os últimos resultados de
  ferramenta no limite de rodadas. Todos foram corrigidos; um (outra grafia
  de IPv4 dentro de IPv6) era falso positivo, mas levou a um código mais
  simples.

## O que aprendemos

- **Uma allowlist de IPv6 é melhor que uma denylist.** Cada rodada do Codex
  achava outra faixa ou grafia de IPv6 que chegava a um endereço privado.
  Permitir só unicast global (`2000::/3`, menos suas faixas especiais)
  fechou todas.
- **Conferir uma URL não basta; confira onde você conecta.** O `fetch`
  resolve o nome de novo depois da checagem. Um lookup no `node:http` que
  recusa endereços privados roda na hora da conexão; um teste aponta um nome
  com rebinding para um servidor local e prova que ele não recebe nenhuma
  requisição.
- **O `BlockList` do Node casa IPv4 com `::ffff:0:0/96`.** Adicionar essa
  faixa IPv6 bloqueou todos os endereços IPv4; os testes pegaram na hora.
- **Não jogue fora a última rodada.** Parar no limite de rodadas perdia
  resultados que o modelo já tinha pago; uma chamada final com
  `tool_choice: none` faz ele responder com eles.
- **Modelo pequeno planeja, modelo grande escreve.** O JSON do planejador é
  conferido no código antes de qualquer leitura, então um plano ruim custa
  uma nova tentativa barata, não uma resposta errada.

## Em aberto

- **A busca na web está desligada:** ainda não há `BRAVE_SEARCH_KEY`, então
  `/research` lê só as políticas.
- **A OpenAI ainda não foi testada ao vivo:** não há `OPENAI_API_KEY`.
- As respostas do `/research` não ficam no histórico do chat, então uma
  pergunta seguinte não pode se referir a elas.
- Uma nota de teste do chat ao vivo está na tabela `notes` local.
