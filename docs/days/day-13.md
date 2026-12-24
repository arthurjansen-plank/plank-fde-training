# Dia 13: Recuperação agêntica

## O que o curso pedia

Trocar a recuperação top-5 de uma chamada por recuperação agêntica: um agente
que busca, navega, lê e faz grep numa base de conhecimento maior até achar a
resposta. Entregas: uma base de 52 documentos em 5 seções, indexada por
palavras e por vetores; 4 ferramentas no estilo de sistema de arquivos
(`find`, `ls`, `cat`, `grep`), com conjuntos de cliente e de funcionário
limitados por seção; e um script `compare:retrieval` com 10 perguntas pelos
dois caminhos, tokens e as 20 respostas avaliadas. Construímos tudo isso; os
dois caminhos acertaram 10 de 10.

> **14 dez** · PRs [#108](https://github.com/arthurjansen-plank/plank-fde-training/pull/108)–[#114](https://github.com/arthurjansen-plank/plank-fde-training/pull/114) · Linear WB-58 a WB-61
>
> As 9 políticas viraram uma **base de conhecimento de 52 documentos** em 5
> seções, indexada para busca **por palavras e por significado**. Os modelos
> agora a leem como um **sistema de arquivos** (`find`, `ls`, `cat`, `grep`),
> e cada leitor vê só as suas seções. Depois, as mesmas 10 perguntas foram
> respondidas de dois jeitos: os **5 chunks mais próximos em uma chamada**, e
> o **agente de investigação explorando** com as ferramentas. Os dois
> acertaram todas as perguntas; o agente custou cerca de 18× os tokens.

**Conteúdo**

1. [A ideia em um minuto](#1-a-ideia-em-um-minuto)
2. [Como as peças se encaixam](#2-como-as-peças-se-encaixam)
3. [Passo 1: uma base de conhecimento de 52 documentos (WB-58)](#3-passo-1-uma-base-de-conhecimento-de-52-documentos-wb-58)
4. [Passo 2: palavras e significado (WB-59)](#4-passo-2-palavras-e-significado-wb-59)
5. [Passo 3: a base de conhecimento como sistema de arquivos (WB-60)](#5-passo-3-a-base-de-conhecimento-como-sistema-de-arquivos-wb-60)
6. [Passo 4: top-5 contra o agente (WB-61)](#6-passo-4-top-5-contra-o-agente-wb-61)
7. [As 20 respostas avaliadas](#7-as-20-respostas-avaliadas)
8. [O que o Codex encontrou](#8-o-que-o-codex-encontrou)
9. [Como rodar, testar e mudar](#9-como-rodar-testar-e-mudar)
10. [Números](#10-números)
11. [O que aprendemos](#11-o-que-aprendemos)
12. [Em aberto](#12-em-aberto)
13. [Mapa de arquivos](#13-mapa-de-arquivos)

---

## 1. A ideia em um minuto

| Jeito                    | O que o modelo recebe                                            | Chamadas | Bom quando                                                           |
| ------------------------ | ---------------------------------------------------------------- | -------- | -------------------------------------------------------------------- |
| **Top-k** (RAG clássico) | Os k chunks mais próximos da pergunta, colados no prompt         | 1        | Cada resposta está em poucas seções autossuficientes                 |
| **Recuperação agêntica** | Ferramentas para buscar, listar, ler e fazer grep, e um objetivo | 3 a 5    | A resposta está espalhada, enterrada, ou exige seguir uma referência |

A busca roda de dois jeitos por baixo dos dois:

- **Por palavras:** busca full-text do Postgres (`tsvector`), qualquer
  palavra da pergunta, ordenada por quantas batem.
- **Por significado:** o embedding de cada chunk vindo da Voyage AI
  (`voyage-3.5`, 1.024 números), comparado por distância de cosseno no
  pgvector. "My parcel got smashed" acha "damaged on arrival", que não
  compartilha nenhuma palavra com ela.

---

## 2. Como as peças se encaixam

```mermaid
flowchart LR
  D["content/knowledge/<section>/<slug>.md (52)"] --> C["chunksOf: um chunk por seção ## (206)"]
  C --> I["indexKnowledge: tabela chunks (tsvector + vector(1024))"]
  I --> F["find(question, embedder, sections)"]
  F --> T["top-5: 5 chunks, uma chamada"]
  F --> K["knowledgeTools: find, ls, cat, grep"]
  K --> A["agente de investigação (as 5 seções)"]
  K --> W["web chat, pipeline de resposta (faq + policies)"]
```

---

## 3. Passo 1: uma base de conhecimento de 52 documentos (WB-58)

`content/knowledge/<section>/<slug>.md`, front matter `title`, `summary`,
`owner`, `updated`:

| Seção      | Documentos | Contém                                                                      |
| ---------- | ---------- | --------------------------------------------------------------------------- |
| `policies` | 9          | As 8 do Dia 4 e a de reembolsos do Dia 10, movidas com `git mv`             |
| `manuals`  | 12         | Ferramenta de cobrança, devoluções, envio, escalonamento, faturas…          |
| `it`       | 12         | Configuração do laptop, VPN, gerenciador de senhas, aparelho perdido…       |
| `faq`      | 10         | Perguntas de clientes: pedidos, devoluções, reembolsos, garantia…           |
| `people`   | 9          | Primeira semana, benefícios, salário, período de experiência, desligamento… |

- Os números batem em todo lugar: reembolsos de $200, 60 dias, 1 hora para
  avisar de um aparelho perdido, 25 dias de férias.
- Algumas respostas atravessam documentos de propósito, para o passo 4: um
  reembolso é menor que o preço por causa da taxa de reposição de estoque de
  15% (manual de devoluções, FAQ de reembolsos), enquanto o limite de $200
  está na política.
- **Uma regra para quem escreve: um título precisa se sustentar sozinho.** Um
  chunk é uma seção, e o título é todo o contexto que ele leva. 13 títulos de
  política foram renomeados ("Hotels" → "Hotels and nightly limits").
- `src/lib/knowledge.ts` os lê (`listDocuments`, `getDocument`);
  `policies.ts` virou sua visão de uma seção para as páginas `/policies`.

---

## 4. Passo 2: palavras e significado (WB-59)

| Função                                | Faz                                                                                                        |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `chunksOf(document)`                  | Um chunk por seção `##`, id `<path>#<anchor>`; o título do documento e o da seção vão na frente            |
| `indexKnowledge(embedder?)`           | Faz upsert de cada chunk em `chunks`, com o vetor quando há um embedder                                    |
| `find(question, embedder, sections?)` | Por significado quando o índice tem os vetores daquele embedder, senão por palavras; monta um índice vazio |
| `grep(pattern, path?, sections?)`     | Uma regex sem diferenciar maiúsculas sobre o texto bruto, cada resultado com seu título e linha            |

```text
$ npm run knowledge:index
Indexed 52 documents into 206 chunks, with voyage-3.5 embeddings, in 3.2s.
```

**O plano gratuito da Voyage permite 3 requisições e 10.000 tokens por
minuto** (#110). O primeiro índice real era um lote de cerca de 20.000 tokens
e recebeu um 429. Agora os lotes param em cerca de 6.000 tokens, e um 429
espera (`Retry-After`, ou 20 segundos × a tentativa) e pede de novo: 6
tentativas para indexar, 1 para uma pergunta. Se ainda assim uma pergunta não
puder virar embedding, `find` busca por palavras.

| Pergunta                                      | Primeiro resultado por palavras               | Por significado                                 |
| --------------------------------------------- | --------------------------------------------- | ----------------------------------------------- |
| "my parcel got smashed in transit"            | `faq/damaged-items#my-parcel-never-arrived` ✗ | `manuals/damaged-shipments#damaged-on-arrival…` |
| "How long do I have to report a lost laptop?" | a seção certa vem em 4º                       | 3º                                              |

O PGlite (o Postgres em memória dos testes) carrega o pgvector de
`@electric-sql/pglite-pgvector`; o Postgres local precisa de
`brew install pgvector`.

---

## 5. Passo 3: a base de conhecimento como sistema de arquivos (WB-60)

`knowledgeTools({ sections, embedder })`, do mais grosso ao mais fino:

| Ferramenta | Entrada                 | Devolve                                                                    |
| ---------- | ----------------------- | -------------------------------------------------------------------------- |
| `find`     | `query`, `limit` (≤ 10) | As melhores seções: caminho, pontuação, primeiras palavras                 |
| `ls`       | `path` (padrão `/`)     | Seções → documentos com resumos → os caminhos das seções de um documento   |
| `cat`      | `path`                  | Uma seção (`policies/refunds#who-can-refund-what`) ou um documento inteiro |
| `grep`     | `pattern`, `path?`      | Linhas que batem, como `path#heading:line: text`                           |

**Quem lê o quê é imposto nas ferramentas, não no prompt.** Um caminho fora
das seções do leitor responde "Nothing at …", exatamente como um que não
existe, então um cliente nem consegue saber que `manuals/billing-tool`
existe.

| Conjunto          | Usado por                                | Seções de conhecimento | Também                                                             |
| ----------------- | ---------------------------------------- | ---------------------- | ------------------------------------------------------------------ |
| `employeeTools()` | `npm run chat`, o agente de investigação | as 5                   | calculadora, `read_url`, `save_note`, `web_search` com chave Brave |
| `customerTools()` | o web chat público                       | `faq`, `policies`      | calculadora, `read_url`                                            |

O pesquisador do pipeline de resposta também recebe as seções de cliente, já
que seus fatos vão para um cliente. `search_knowledge_base` e `read_policy`
saíram.

**`grep` roda uma regex que o modelo escreve, numa rota pública.** O `RegExp`
do JavaScript não tem limite de tempo, e `(a+)+$` pode fazer backtracking por
horas (ReDoS). `grep` agora usa [re2js](https://github.com/le0pard/re2js), um
port do RE2 do Google que casa em tempo linear qualquer que seja o padrão
(#112). Numa linha de 1.000 `a`s, `(a+)+$` leva 2 ms. Backreferences e
lookarounds são recusados.

---

## 6. Passo 4: top-5 contra o agente (WB-61)

`npm run compare:retrieval` (`src/lib/compare-retrieval.ts`) responde 10
perguntas dos dois jeitos, no Haiku, a partir do mesmo índice da Voyage:

- **top-5:** `find` dos 5 chunks mais próximos, colados sob seus caminhos em
  uma chamada (`TOP_K_SYSTEM`: citar a seção depois de cada fato).
- **agente:** o agente de investigação com `find`, `ls`, `cat`, `grep`, até
  12 passos, sem web.

Cada pergunta foi escrita para derrubar um dos jeitos: as palavras do
documento diferem das da pergunta, os fatos estão em duas seções ou dois
documentos, é preciso aplicar um limite, ou o número certo está ao lado de um
parecido.

**Uma regra de avaliação** (`grade`): uma resposta está correta quando traz
todo fato que os documentos dão **e** cita uma seção real (`<doc>#<anchor>`,
conferida contra o índice) de um documento que o contém. Só o caminho de um
documento, ou uma âncora que não existe, não é citação (#114).

---

## 7. As 20 respostas avaliadas

Rodado em 14 dez com embeddings da Voyage (Q1 a Q8 numa execução; Q9 e Q10
de novo, sozinhas, depois que uma segunda execução em paralelo as empurrou
para além do limite de taxa da Voyage).

| Q   | Pergunta (o que testa)                                                                 | Precisa de          | top-5                              | agente                               |
| --- | -------------------------------------------------------------------------------------- | ------------------- | ---------------------------------- | ------------------------------------ |
| 1   | Reembolso sem aprovação? (um fato, uma seção)                                          | US$200              | ✓ 1,059 tokens                     | ✓ 16,274 tokens, 4 passos            |
| 2   | Impressora aberta, quanto volta? (taxa de reposição, outras palavras)                  | 15%                 | ✓ 1,169                            | ✓ 18,993, 4 passos                   |
| 3   | Laptop perdido: avisar até quando, substituto quando? (duas seções)                    | 1 hora, mesmo dia   | ✓ 1,076                            | ✓ 18,350, 4 passos                   |
| 4   | Academia é paga? ("wellbeing allowance")                                               | US$50               | ✓ 866                              | ✓ 17,067, 4 passos                   |
| 5   | Fatura não paga: multa, bloqueio depois? (4 documentos)                                | 1.5%, 45 dias       | ✓ 1,003                            | ✓ 16,796, 4 passos                   |
| 6   | Nome do app de VPN, duração da sessão? (duas seções)                                   | FieldLink, 12 horas | ✓ 803                              | ✓ 13,675, 4 passos                   |
| 7   | Dias de férias; dias de recesso contam? (política + guia de pessoas)                   | 25, recesso à parte | ✓ 814                              | ✓ 16,791, 4 passos                   |
| 8   | Laptop de 3 anos; quem aprova um dock de US$120? (um limite)                           | 3 anos, Operations  | ✓ 973                              | ✓ 18,798, 4 passos                   |
| 9   | Rastreio parado há uma semana: e agora, quando é perdido? ("uma semana" vs dias úteis) | 5 e 10 dias úteis   | ✓ 1,126                            | ✓ 18,824, 4 passos                   |
| 10  | Maior desconto que um líder de time pode dar? (20% ao lado de 10%)                     | 20%                 | ✓ 817                              | ✓ 18,415, 4 passos                   |
|     | **Total**                                                                              |                     | **10/10 · 9,706 tokens · $0.0021** | **10/10 · 173,983 tokens · $0.0218** |

**Perguntas que um dos jeitos errou: nenhuma.** O top-5 respondeu as 10 com
uma chamada cada; o agente levou 4 chamadas ao modelo cada (2 `find`s ou um
`grep`, 2 ou 3 `cat`s, depois o relatório) e usou **cerca de 18× os tokens** e
10× os dólares para a mesma nota.

Onde as respostas do agente diferiram foi na **abrangência**: ele acrescentou
a regra seguinte (o Financeiro responde em até 2 dias, o depósito confere
devoluções em até 2 dias úteis) e apontou o que as fontes não dizem ("whether
the once-per-90-days limit also applies to team leads"). O top-5 ficou na
pergunta. Nenhum dos dois inventou um número.

---

## 8. O que o Codex encontrou

| PR   | Achado                                                                                | Resultado                                                     |
| ---- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| #111 | `grep` roda qualquer regex que o modelo escreve: `(a+)+$` trava o servidor (ReDoS)    | Corrigido no #112 com RE2 (a correção perdeu o merge do #111) |
| #112 | A primeira correção, uma lista de padrões proibidos, ainda deixava passar `a*a*a*a*b` | Corrigido: a lista saiu, o RE2 a tornou desnecessária         |
| #113 | O caminho de um documento sem seção contava como citação                              | Corrigido no #114: uma citação precisa de `#<anchor>`         |
| #113 | Uma âncora inventada (`policies/refunds#anything`) contava como citação               | Corrigido no #114: a âncora precisa ser uma seção real        |

---

## 9. Como rodar, testar e mudar

- **Reconstruir o índice:** `npm run knowledge:index` (com `VOYAGE_API_KEY`
  para os vetores; sem ela, só palavras).
- **A comparação:** `npm run compare:retrieval` (cerca de 10 minutos, $0.03),
  `-- --only 3` para uma pergunta, `-- --words` para comparar sem a Voyage.
  **Rode uma de cada vez:** duas execuções dividem as 3 requisições por
  minuto da Voyage, e a perdedora cai para busca por palavras sem parar.
- **Explorar como cliente:** `npm run dev`, depois pergunte "ls /" no
  `/chat`: você vê só `policies/` e `faq/`.
- **Testes:** `npm test -- src/lib/__tests__/knowledge-tools.test.ts src/lib/__tests__/compare-retrieval.test.ts`.
- **Um novo documento:** um `.md` na sua seção, com os 4 campos de front
  matter e títulos que se sustentam sozinhos (`content/knowledge/CLAUDE.md`),
  depois `npm run knowledge:index`. O teste de conteúdo confere.
- **Uma nova pergunta:** adicione em `QUESTIONS` com seus fatos como padrões
  e os documentos que os contêm.

---

## 10. Números

| Loop (branch → merge)                    | Código | Total | Rodadas de review |
| ---------------------------------------- | ------ | ----- | ----------------- |
| WB-58 base de conhecimento               | 6:17   | 8:09  | 1                 |
| WB-59 índice                             | 10:25  | 12:38 | 1                 |
| WB-59 limite de taxa da Voyage           | 4:06   | 5:39  | 1                 |
| WB-60 ferramentas de sistema de arquivos | 19:51  | 22:02 | 3 (Codex: 1)      |
| WB-61 comparação                         | 13:33  | 15:40 | 3 (Codex: 2)      |
| **Média**                                | 10:50  | 12:50 |                   |

Os dois complementos (#112 RE2, #114 avaliação) entraram fora do loop
cronometrado.

- Tickets dentro da meta de 6:00: 1 de 5 loops (a correção do limite de
  taxa).
- Base de conhecimento: 52 documentos, 206 chunks; indexação com Voyage,
  3.2 s.
- Testes: **659** offline no fim do dia (602 no Dia 12).
- Código: cerca de 2.600 linhas adicionadas em `src/` e `cli/` (39
  arquivos), mais os 43 documentos novos.
- Comparação: top-5 10/10, 9,706 tokens, $0.0021; agente 10/10,
  173,983 tokens, $0.0218 (Haiku; cerca de 10 minutos, com a Voyage
  cadenciada).
- Codex: 4 achados, 4 corrigidos.

---

## 11. O que aprendemos

- **Escreva os documentos para o chunker.** Um assunto por seção e um título
  que se sustenta sozinho fizeram de cada chunk uma resposta completa, então
  o top-5 simples respondeu toda pergunta, até as escritas para derrotá-lo.
- **Recuperação agêntica compra alcance, não precisão, num corpus
  arrumado.** O agente tirou a mesma nota por cerca de 18× os tokens. Ele
  paga o preço quando a resposta está fora do top 5: enterrada, muito
  espalhada, ou atrás de uma referência a seguir.
- **Significado vence palavras em paráfrase.** "Smashed" acha "damaged" só
  por significado; busca por palavras ainda importa para números e nomes
  exatos (`grep`).
- **Ponha o acesso nas ferramentas.** Um caminho fora das suas seções
  responde como um que não existe; nenhum prompt contorna isso.
- **Uma regex vinda de um modelo é entrada não confiável.** Use um motor de
  tempo linear (RE2), não uma lista de padrões ruins.
- **Avalie a citação, não só o número.** Uma regra que aceita o caminho de
  um documento ou qualquer âncora premia um modelo que chuta.
- **Um limite de taxa é compartilhado.** Duas execuções numa mesma chave
  gratuita se degradaram em silêncio; o fallback escondeu isso até lermos o
  log.

---

## 12. Em aberto

- **A política de reembolsos se contradiz:** "Who can refund what" manda
  US$200.01 a US$1,000 para um líder de time; "How to refund" manda qualquer
  coisa acima do seu limite para o Financeiro. Encontrado pelo agente de
  investigação; não corrigido.
- **Perguntas mais difíceis:** este conjunto nunca empurrou uma resposta
  para fora do top 5. Perguntas que exigem seguir uma referência, ou um
  número enterrado numa seção longa, mostrariam onde o agente vale seus
  tokens.
- **O fallback para palavras é silencioso** para quem chama: uma execução de
  comparação não sabe que algumas respostas usaram busca por palavras. Só
  fica no log.
- **A Voyage sem forma de pagamento** permite 3 requisições por minuto; uma
  execução de 10 perguntas leva cerca de 10 minutos.
- Produção ainda precisa de `ANTHROPIC_API_KEY`, `VOYAGE_API_KEY` e de um
  Postgres hospedado com pgvector na Vercel.

---

## 13. Mapa de arquivos

| Arquivo                                 | Papel                                                                 |
| --------------------------------------- | --------------------------------------------------------------------- |
| `content/knowledge/<section>/<slug>.md` | Os 52 documentos                                                      |
| `content/knowledge/CLAUDE.md`           | Seções, front matter, títulos que se sustentam sozinhos               |
| `src/lib/knowledge.ts`                  | Ler, dividir em chunks, indexar, `find`, `grep`                       |
| `src/lib/policies.ts`                   | A seção `policies` para as páginas `/policies`                        |
| `src/lib/embeddings.ts`                 | `voyage-3.5` via HTTP: lotes, novas tentativas, `paced`               |
| `src/lib/schema.ts`                     | Extensão `vector` e a tabela `chunks`                                 |
| `src/lib/knowledge-tools.ts`            | `find`, `ls`, `cat`, `grep` por seção; `customerSections`             |
| `src/lib/tool.ts`, `src/lib/tools.ts`   | O que é uma ferramenta; `employeeTools()` e `customerTools()`         |
| `src/lib/compare-retrieval.ts`          | `QUESTIONS`, `grade`, `answerTopK`, `answerAgent`, `compareRetrieval` |
| `cli/knowledge-index.ts`                | `npm run knowledge:index`                                             |
| `cli/compare-retrieval.ts`              | `npm run compare:retrieval`                                           |
