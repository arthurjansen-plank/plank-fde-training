# Dia 26: Auditoria de arquitetura e 2 migrações

## O que o curso pedia

O curso pedia que o WorkBot fosse medido contra 7 princípios: os 5 hábitos de arquitetura a desaprender
(microsserviços, bancos de documentos, RAG por padrão, camadas, agentes que rodam agentes), mais configuração para o
que varia e tecnologia chata. A entrega: um diagrama do sistema como ele é, uma tabela com o custo contado de cada
princípio, as 2 migrações mais caras feitas, e as decisões e os princípios escritos no brain. Fizemos as 2: o cliente
virou configuração, e o analista com 2 especialistas virou um agente só, porque uma medição disse que a delegação não
pagava o que custava.

> **23–24 de dez** · PRs [#349](https://github.com/arthurjansen-plank/plank-fde-training/pull/349)–[#358](https://github.com/arthurjansen-plank/plank-fde-training/pull/358) · Linear WB-136 a WB-146
>
> A auditoria contou o custo de cada princípio em arquivos, deploys e falhas. Um cliente novo mexia em 13 arquivos; agora
> mexe em 1. O agente de pesquisa único no Haiku tirou 0.98 contra 1.00 da delegação, abaixo do ruído (0.04), por 13
> vezes menos. D20 registra as duas decisões, e `brain/architecture/principles.md` guarda os 7 princípios com um teste
> cada.

**Conteúdo**

1. [O que construímos](#1-o-que-construímos)
2. [A auditoria (WB-139)](#2-a-auditoria-wb-139)
3. [O cliente como configuração (WB-140, WB-142)](#3-o-cliente-como-configuração-wb-140-wb-142)
4. [Um agente ou vários (WB-141, WB-143)](#4-um-agente-ou-vários-wb-141-wb-143)
5. [Um agente só (WB-144, WB-145)](#5-um-agente-só-wb-144-wb-145)
6. [As decisões e os princípios (WB-146)](#6-as-decisões-e-os-princípios-wb-146)
7. [Números](#7-números)
8. [O que aprendemos](#8-o-que-aprendemos)
9. [Em aberto](#9-em-aberto)

---

## 1. O que construímos

| Ticket | O quê                                                                                              | PRs  |
| ------ | -------------------------------------------------------------------------------------------------- | ---- |
| WB-139 | O diagrama com tudo que roda e de que depende, e a tabela de custos dos 7 princípios               | #349 |
| WB-140 | `content/customer.json` e o seu schema em `customer.ts`                                            | #351 |
| WB-141 | `npm run compare:agents`: 3 desenhos nos 13 casos de resposta, com nota, dólares, segundos e ruído | #352 |
| WB-142 | Prompts, triagem, times, arquivamento e textos leem o cliente da configuração                      | #353 |
| WB-143 | A regra escrita antes, a execução e a escolha                                                      | #355 |
| WB-144 | `investigate` vira um agente só; 5 casos roteirizados; o teste real numa loja pública              | #357 |
| WB-145 | A rota `research` no Haiku; o script de comparação apagado no mesmo commit                         | #357 |
| WB-146 | Antes e depois das 2 migrações, D20 e `principles.md`                                              | #358 |

Também: #347 e #348 fecharam o WB-135 do Dia 25, e #356 traduziu o diário para português.

## 2. A auditoria (WB-139)

O diagrama no topo de `docs/architecture.md` agora mostra os 2 deployables (o app e o site), o terminal, a
configuração, o Inngest, o Postgres com pgvector, os modelos e os serviços de fora, o GitHub Actions e os servidores
MCP que os CLIs de código usam. Cada custo da tabela foi contado no código, não estimado:

| Princípio               | Custo contado                                                                  |
| ----------------------- | ------------------------------------------------------------------------------ |
| Sem microsserviços      | 1 deploy a mais e 11 arquivos de configuração do site                          |
| Sem banco de documentos | Nada (9 colunas JSONB)                                                         |
| Sem RAG por padrão      | 1 serviço opcional (Voyage), pgvector e 4 arquivos de vetores                  |
| Sem camadas             | Um campo de pedido mexe em 10 arquivos, cada um com trabalho próprio; só 1 sai |
| Sem agentes de agentes  | O analista: 3 prompts, 3 loops, um custo por agente que nenhum eval pediu      |
| Configuração primeiro   | Um cliente novo mexe em 13 arquivos                                            |
| Tecnologia chata        | 7 pacotes de frameworks de agente entre 31 dependências                        |

As 2 maiores: o cliente no código (13 arquivos, e um esquecido falha em silêncio) e a delegação do analista (custa em
toda pergunta, em dólares e segundos). Um revisor achou 4 erros de fato na primeira versão, todos corrigidos.

## 3. O cliente como configuração (WB-140, WB-142)

`content/customer.json` guarda o nome da empresa e o que ela é, o nome do assistente, os times (com o que cada um
recebe), o arquivamento por tipo de documento e as seções que o cliente pode ler. `customer.ts` o valida ao carregar:
ids de time únicos de a a z, toda regra de arquivamento num time que recebe pedidos, e nenhum tipo coberto por 2
regras. `systemPromptFor(customer)` monta o prompt do chat para qualquer cliente, e um teste o monta para outro.

`grep -rn Fieldstone src cli` não acha mais nada fora dos testes. O eval smoke ficou dentro do ruído: chat 0.98 (11
casos), triagem 0.88 ± 0.21 (4), extração 1.00 (4), 0 violações.

## 4. Um agente ou vários (WB-141, WB-143)

`npm run compare:agents` rodou os 13 casos de resposta do golden set em 3 desenhos, com o juiz no Sonnet. A regra foi
escrita antes da execução: uma diferença abaixo do ruído (1.96 · sd · √(2/n)) não é motivo para manter o desenho mais
caro.

| Desenho                                     | Nota | $/pergunta | s/pergunta | Ruído |
| ------------------------------------------- | ---: | ---------: | ---------: | ----: |
| Analista (Sonnet) + 2 especialistas (Haiku) | 1.00 |    $0.0302 |         46 |  0.00 |
| Um agente, Sonnet                           | 0.99 |    $0.0378 |         19 |  0.02 |
| Um agente, Haiku                            | 0.98 |    $0.0023 |         20 |  0.04 |

0.02 de diferença, abaixo da margem de 0.04: um agente no Haiku ganha, 13 vezes mais barato. A busca na web estava
desligada (sem chave do Brave), e os 429 do Voyage deixam os segundos ruidosos.

## 5. Um agente só (WB-144, WB-145)

`investigate(question, model, options)` é um loop só, com as ferramentas do conhecimento, `read_url`, `browse_site`,
`web_search`, `save_finding` e `write_report`. O log perdeu a coluna de agente e a conta virou um `usage` só, com as
chamadas do navegador incluídas e contadas no limite de dólares. Cada chamador passa um modelo: a página do pedido
(`modelFor("research")`, agora Haiku), o `/investigate` do terminal e o `compare-retrieval`.

Os testes viraram os 5 casos que o curso pedia: uma busca que salva e reporta, o navegador que desiste e cai no texto
da página, uma nova tentativa depois de o navegador cair no meio, um endereço privado recusado, e os limites. O teste
real pergunta o preço de um livro em books.toscrape.com e como comprar de um fornecedor novo: leu a página e a política
de compras e reportou com as fontes, em 5 passos, por $0.0035. A base não tem um documento de "onboarding de
fornecedor"; a seção "How to buy" da política de compras é o que cobre isso.

A revisão de segurança achou um problema que a mudança criou: com as ferramentas da web no mesmo contexto dos
documentos internos, uma injeção de prompt num pedido (a página não tem login) poderia mandar texto interno numa URL.
A página do pedido agora lê só as seções do cliente (FAQ e políticas), como o chat da web.

## 6. As decisões e os princípios (WB-146)

A seção da auditoria ganhou o antes e depois das 2 migrações. D20 registra a decisão, a evidência, o que ficou e o seu
custo (os 3 subagentes do pipeline de resposta, que não foram medidos; a página do pedido lendo só seções públicas; o
Haiku mais baixo em 3 de 13 casos) e como reverter. `brain/architecture/principles.md` tem os 7 princípios, um teste
para cada e as 4 perguntas, com as respostas de hoje.

## 7. Números

| O quê                         | Valor                                   |
| ----------------------------- | --------------------------------------- |
| Arquivos para um cliente novo | 13 → 1                                  |
| Prompts e loops da pesquisa   | 3 e 3 → 1 e 1                           |
| `investigate.ts`              | 422 → 244 linhas                        |
| Nota da pesquisa (13 casos)   | 1.00 → 0.98 (ruído 0.04)                |
| Dólares por pergunta          | $0.0302 → $0.0023                       |
| Segundos por pergunta         | 46 → 20                                 |
| Custo da comparação           | cerca de $0.92, 39 relatórios, 0 falhas |
| Testes                        | 1,310 → 1,316                           |

## 8. O que aprendemos

- **Escreva a regra antes de olhar a tabela.** Com a regra pronta, 0.98 contra 1.00 virou uma decisão em vez de uma
  discussão. Sem ela, o 1.00 pareceria melhor.
- **Juntar agentes junta também o que eles veem.** A delegação separava os documentos internos das ferramentas da web
  sem que ninguém tivesse planejado isso; um agente só precisa dessa fronteira de outro jeito.
- **Contar arquivos mostra o que estimar esconde.** "O cliente está em alguns lugares" virou 13 arquivos, e só a
  contagem disse qual migração fazer primeiro.
- **13 casos é pouco para ver uma queda pequena.** O Haiku foi mais baixo em 3 casos e nunca mais alto; a regra chama
  isso de ruído, e D20 guarda os números ao lado da decisão.

## 9. Em aberto

- O pipeline de resposta (`explainer.ts`) ainda tem 3 subagentes sem medição.
- A comparação rodou sem busca na web; uma chave do Brave mudaria o que o agente consegue achar.
- O limite de 3 investigações por hora vale por pedido, não no total: quem cria muitos pedidos não tem teto.
- WB-134 (versão 3 do prompt) é do dono; o WB-130 fecha depois dele.
