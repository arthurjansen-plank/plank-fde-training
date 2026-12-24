# Dia 17: um intérprete de documentos

## O que o curso pedia

O curso pedia para tirar dados tipados e validados de documentos (faturas, emails, formulários) com schemas Zod, nova tentativa quando falha e uma confiança por campo.
A entrega: um motor de extração com 4 schemas (vagas, faturas, emails, cartas ou formulários), medido em 18 documentos rotulados,
e o WorkBot recebendo um documento e registrando como pedido para o time certo, com os campos duvidosos marcados para revisão humana.
Fizemos as quatro partes: os schemas, o motor com validação e nova tentativa, o eval (87 de 90 campos) e **File it from a document** em `/requests/new`.

> **16 de dez.** · PRs [#136](https://github.com/arthurjansen-plank/plank-fde-training/pull/136)–[#139](https://github.com/arthurjansen-plank/plank-fde-training/pull/139) · Linear WB-74 a WB-77
>
> Depois dos intérpretes de voz e de vídeo, um **intérprete de documentos**: uma
> fatura, um email, uma carta ou uma vaga, em PDF, imagem, texto
> ou página, vira um **registro tipado**. Cada campo tem uma confiança, e
> os duvidosos vão para uma pessoa.
>
> O modelo preenche um **schema Zod**, não texto livre. Quando o registro não
> encaixa, o erro de validação volta para ele, até 3 tentativas. Um **eval em
> 18 documentos rotulados** coloca um número nisso. Em `/requests/new`, **File it
> from a document** transforma um PDF num pedido para o time certo, com o
> registro no pedido e **Check** nos campos a revisar.

**Sumário**

1. [A ideia em um minuto](#1-a-ideia-em-um-minuto)
2. [Como as partes se encaixam](#2-como-as-partes-se-encaixam)
3. [Passo 1: os 4 schemas (WB-74)](#3-passo-1-os-4-schemas-wb-74)
4. [Passo 2: o motor, com validação e nova tentativa (WB-75)](#4-passo-2-o-motor-com-validação-e-nova-tentativa-wb-75)
5. [Passo 3: o eval em 18 documentos (WB-76)](#5-passo-3-o-eval-em-18-documentos-wb-76)
6. [Passo 4: documentos registrados como pedidos (WB-77)](#6-passo-4-documentos-registrados-como-pedidos-wb-77)
7. [O que as execuções reais e o Codex encontraram](#7-o-que-as-execuções-reais-e-o-codex-encontraram)
8. [Como rodar, testar e mudar](#8-como-rodar-testar-e-mudar)
9. [O que aprendemos](#9-o-que-aprendemos)
10. [Em aberto](#10-em-aberto)
11. [Mapa de arquivos](#11-mapa-de-arquivos)

---

## 1. A ideia em um minuto

| Passo       | Recebe                                  | Devolve                                                | Onde                   | Ticket |
| ----------- | --------------------------------------- | ------------------------------------------------------ | ---------------------- | ------ |
| **Schemas** | —                                       | 4 schemas Zod que o modelo preenche                    | `document-model.ts`    | WB-74  |
| **Motor**   | Um texto, uma URL, um PDF ou uma imagem | O tipo, um registro, uma confiança por campo, `review` | `npm run extract`      | WB-75  |
| **Eval**    | 18 documentos rotulados                 | Tipos certos e campos certos, com a porcentagem        | `npm run extract:eval` | WB-76  |
| **Intake**  | Um PDF ou imagem em `/requests/new`     | Um pedido para o time certo, com seu registro          | `POST /api/documents`  | WB-77  |

O próprio modelo lê PDFs e imagens, então **não há OCR nem
pdf-parse**: um arquivo entra como file part.

---

## 2. Como as partes se encaixam

```mermaid
flowchart LR
  S["text · URL · PDF · image"] --> P["prepare (a page fetched once)"]
  P --> C["classify: invoice | email | letter | job"]
  C --> E["extract(schemas[kind])"]
  E -->|"doesn't fit"| R["error back to the model (≤ 3 calls)"]
  R --> E
  E --> D["data + confidence → review (< 0.7)"]
  D --> T["toRequest: team, priority, title"]
  T --> Q[("requests + documents")]
  Q --> V["/requests/&lt;id&gt;: Documents, Check"]
```

É o workflow de roteamento: uma primeira chamada barata diz o tipo, e o tipo
escolhe o schema da segunda chamada.

---

## 3. Passo 1: os 4 schemas (WB-74)

`src/lib/document-model.ts` guarda `Invoice`, `Email`, `Letter` (cartas e
formulários preenchidos) e `JobPosting`, por tipo em `schemas`.

- **Todo campo tem um `describe()`**, que o modelo lê como a descrição do JSON
  Schema. Um teste percorre cada schema e falha em qualquer campo
  sem descrição. Ele pegou um deslize real: `describe()` antes de `nullable()` colocava
  a descrição dentro do `anyOf`, onde ela não pertence ao campo.
- **`nullable()` onde um documento pode não dizer** (uma data de vencimento, um imposto), para
  o modelo ter uma resposta honesta em vez de inventar uma.
- **Os enums dizem o que cada valor significa.** "complaint: something went wrong …
  even if it also asks for a fix or a refund" mantém uma entrega danificada como
  reclamação.
- **O Zod confere o formato:** datas como `YYYY-MM-DD`, moedas como ISO 4217,
  valores como números.

---

## 4. Passo 2: o motor, com validação e nova tentativa (WB-75)

`extract(source, schema, model, { attempts, threshold })` em
`src/lib/extract.ts` embrulha o schema como `{ data, confidence: [{ field,
score }] }` e chama `Output.object`.

- **Nova tentativa com o erro.** Num `NoObjectGeneratedError`, o texto bruto volta
  como mensagem do assistente, depois "That did not match the schema:
  `<reason>`", onde o motivo lista cada problema do Zod com seu caminho. Depois de 3
  chamadas, lança `ExtractionError`. Qualquer outro erro (um 529, a rede)
  passa direto depois de 1 chamada.
- **`review`** lista os campos abaixo de 0.7, ou sem nota.
- **`classify`** é um enum de um campo só cujas descrições são `KIND_LABELS`.
- **`prepare`** busca uma URL uma vez só através de `web.ts`, então classify e
  extract leem a mesma página.

```text
$ npm run extract content/eval/documents/email-1.txt
email (classified)
{ "from": "marta.kowalski@brightpath-dental.example", "intent": "complaint", "urgency": "high", … }
1 attempt · $0.0005
```

O teste ao vivo renderizou uma fatura em PDF e um formulário em PNG com o Chrome;
todos os campos voltaram certos, por $0.0014.

---

## 5. Passo 3: o eval em 18 documentos (WB-76)

`content/eval/documents` guarda 18 documentos e `expected.json`:

| Tipo    | Documentos                                                                                               |
| ------- | -------------------------------------------------------------------------------------------------------- |
| Faturas | Uma tabela (USD), prosa (EUR), datas no formato do Reino Unido (GBP), um recibo pago, uma bilíngue (BRL) |
| Emails  | Uma reclamação, um FYI, uma pergunta, um lembrete de atraso, um pedido de férias                         |
| Vagas   | Por hora (USD, NOK), mensal (BRL), anual (EUR, GBP); remota, híbrida, presencial                         |
| Cartas  | Uma renovação de aluguel, um formulário de acesso de TI preenchido, um aviso de inspeção de incêndio     |

`npm run extract:eval` faz o Chrome renderizar cada um (um PDF para uma fatura, um
PNG nos outros casos, para o repositório não guardar binários), classifica, extrai
com **o schema do tipo esperado** (para um tipo errado não esconder a nota dos
campos) e compara campo a campo com `same`.

Cada documento pontua 5 campos, 90 no total, com títulos de vagas rotulados inteiros
e a lista de pedidos de cada email (`actions`) pontuada.

| Execução | Tipos certos    | Campos certos  | Custo   | Tempo |
| -------- | --------------- | -------------- | ------- | ----- |
| 1        | 18 de 18 (100%) | 87 de 90 (97%) | $0.0121 | 23 s  |
| 2        | 18 de 18 (100%) | 87 de 90 (97%) | $0.0123 | 22 s  |

Igual à execução de referência do curso (87 de 90). Os 3 erros são listas de pedidos
em texto livre: o modelo escreve "Approve annual leave from Monday 4 January
… in the HR system" para "approve the leave in the HR system", o mesmo
pedido em outras palavras, que a comparação por contenção não consegue casar.

**Os rótulos vieram primeiro.** A primeira versão do conjunto pontuava 95 campos
e dava 100%: títulos casados por um rótulo mais curto, e nenhuma lista em texto livre. Ela
media menos, não melhor. Rotulado de novo com as regras da referência, mais um
rótulo falhou (o `requested` de um formulário: "access", que o formulário nunca diz)
e foi trocado por um que ele diz.

---

## 6. Passo 4: documentos registrados como pedidos (WB-77)

- **`toRequest`**:
  - uma fatura vai para **finance**, com o título "Pay Acme Supplies Co. invoice INV-4471, USD 1,551.35";
  - a reclamação ou pergunta de um email vai para **support**, com a urgência do email;
  - todo o resto vai para **operations**.
- **`ingest`** roda prepare, classify, extract, `createRequest` e `saveDocument`. Se o documento não puder ser salvo, o pedido é apagado, então nenhum pedido fica sem seu registro.
- **A tabela `documents`** guarda o tipo, nome, dados, confiança e revisão (cascade on delete). O arquivo em si não é guardado.
- **`POST /api/documents`** recebe `{text}`, `{url}` ou form-data `document`, com o rate limit do chat e um prazo de 110 s. Responde 201, 400, 413, 429, 502 ou 504.
- **`FileUpload`** é o upload de gravação do Dia 16, generalizado. Serve tanto Attach a recording quanto **File it from a document**, cuja Server Action redireciona para o novo pedido.
- **A seção Documents** mostra cada campo, sua confiança, e **Check** em cada campo de `review`.

No Chrome, tudo real:

| Passo                       | Resultado                                                                          |
| --------------------------- | ---------------------------------------------------------------------------------- |
| Escolher `invoice-1.pdf`    | O botão desabilitado com "Reading the document…"                                   |
| 3.9 s depois                | `/requests/<id>`: "Pay Acme Supplies Co. invoice INV-4471, USD 1,551.35" · Finance |
| Documents                   | 9 campos, 96–98%: nada a conferir numa fatura limpa                                |
| `POST {text}` da reclamação | 201: "Order 88213 arrived damaged - clinic opens Thursday" · support · high        |
| `POST {url}` em localhost   | 400                                                                                |

---

## 7. O que as execuções reais e o Codex encontraram

| Onde        | Achado                                                                          | Resultado                                                        |
| ----------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Teste       | `describe()` antes de `nullable()` escondia a descrição no `anyOf`              | Corrigido: `describe()` por último; um teste confere todo campo  |
| #137, Codex | Uma URL era buscada duas vezes, para classify e extract (P2)                    | Corrigido: `prepare` busca uma vez                               |
| #137, Codex | `attempts: 0` lançava um `ExtractionError` enganoso (P2)                        | Corrigido: um `RangeError` antes de qualquer chamada             |
| #137, Codex | Erros do provedor e da rede eram repetidos e mascarados (P1)                    | Refutado: um teste mostra que um 529 passa direto após 1 chamada |
| Chrome      | Um dev server rodando não tinha a nova tabela; um pedido ficou sem seu registro | Corrigido: `ingest` apaga o pedido quando o save falha           |
| #139, Codex | A Server Action não tinha prazo para até 4 chamadas ao modelo (P1)              | Corrigido: 110 s; uma mensagem, ou 504 na rota                   |
| #139, Codex | Confiava-se no tipo declarado de um arquivo (P2)                                | Corrigido: `sniff` lê os primeiros bytes                         |

O Codex não achou nada no #136 nem no #138: 5 achados no total, 4 corrigidos e 1
refutado.

---

## 8. Como rodar, testar e mudar

- **Um documento:** `npm run extract <file or url> [-- --as invoice]`.
- **O eval:** `npm run extract:eval [-- --only invoice-2]`, cerca de $0.012.
- **No site:** `/requests/new`, File it from a document. Um `next dev`
  rodando precisa reiniciar (ou de uma conexão nova) por causa da tabela
  `documents`.
- **Testes:** `npm test -- document extract` (o filtro casa com caminhos, e
  os testes ficam em `__tests__/`); ao vivo: `npm run test:live --
src/lib/__tests__/extract.live.test.ts`.
- **Um novo tipo:** um schema em `document-model.ts` (descrito, com
  `nullable()` onde o documento pode não dizer), uma linha em `KIND_LABELS`, um caso em
  `toRequest`, e documentos rotulados no eval.

---

## 9. O que aprendemos

- **As descrições são o prompt.** O modelo lê o schema; um campo
  sem descrição é um campo que ele chuta.
- **Deixe o modelo dizer "não informado".** `nullable()` é melhor que uma data inventada.
- **Devolva o erro.** Um erro de validação com seu caminho é uma instrução
  precisa para a próxima tentativa.
- **Um avaliador precisa reprovar coisas.** Testes do que `same` recusa impedem
  o eval de aprovar tudo.
- **Saiba o que o número mede.** Rótulos tolerantes davam 95 de 95; rótulos
  tão rígidos quanto os da referência dão 87 de 90. O motor não mudou.
- **Duas escritas que andam juntas precisam falhar juntas.**
- **Confie nos bytes, não nos nomes.** O tipo de um arquivo é o que seus primeiros bytes dizem.

---

## 10. Em aberto

- **O selo Check num documento real**: a fatura limpa não tinha nada
  duvidoso. Uma foto borrada ou um formulário escrito à mão mostrariam.
- **Um conjunto de eval mais difícil**: digitalizações, letra à mão, PDFs de várias páginas; um
  avaliador por modelo para listas em texto livre.
- **O limite de 0.7** é um chute; o eval poderia ajustá-lo.
- **O rate limit** é por instância do servidor, em memória, como o do chat.

---

## 11. Mapa de arquivos

| Arquivo                                                              | Papel                                                              |
| -------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `src/lib/document-model.ts`                                          | Os 4 schemas, `KINDS`, `KIND_LABELS`                               |
| `src/lib/extract.ts`                                                 | `Source`, `prepare`, `content`, `extract`, `classify`, `reasonOf`  |
| `cli/extract.ts`                                                     | `npm run extract`                                                  |
| `content/eval/documents/`                                            | 18 documentos rotulados e `expected.json`                          |
| `src/lib/extract-eval.ts`, `cli/extract-eval.ts`                     | `same`, `score`, as linhas e os totais; `npm run extract:eval`     |
| `src/lib/documents.ts`                                               | `toRequest`, `sniff`, `fileSource`, `ingest`, a tabela `documents` |
| `src/app/api/documents/`                                             | `POST /api/documents`: schemas, rota, testes                       |
| `src/app/requests/new/actions.ts`                                    | `submitDocument`                                                   |
| `src/components/file-upload.tsx`                                     | `FileUpload` (gravações e documentos)                              |
| `src/app/requests/[id]/documents-section.tsx`, `document-fields.tsx` | A seção Documents, selos Check                                     |
| `docs/design/file-documents-as-requests.html`                        | O design das telas (também no Figma)                               |
