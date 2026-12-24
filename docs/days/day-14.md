# Dia 14: Web scraping e agentes de navegador

## O que o curso pedia

Dar ao WorkBot dois jeitos de ler a web: scraping com IA de páginas de
fornecedores (`scrape`: uma URL e um schema Zod, registros validados, links de
próxima página, vários tipos de página) e um agente de navegador para sistemas
sem API, como um portal de faturas antigo (`browse`: Playwright, screenshots e
um modelo de visão que clica, digita e rola até um objetivo). O navegador só
pode chegar ao site inicial e a endereços públicos. Construímos os dois
comandos, e manter o navegador nesses limites deu mais trabalho que o agente.

> **14 dez** · PRs [#116](https://github.com/arthurjansen-plank/plank-fde-training/pull/116)–[#120](https://github.com/arthurjansen-plank/plank-fde-training/pull/120) · Linear WB-62 a WB-65
>
> O WorkBot aprendeu a ler a web de dois jeitos. O **scraper** busca uma
> página, a transforma em texto e pede ao modelo todo registro que se encaixa
> num schema Zod, depois segue o link de próxima página. O **agente de
> navegador** dirige um Chrome real a partir de screenshots, uma ação por vez,
> para chegar a um portal que não tem API. O navegador fica **dentro de
> limites**: uma página não consegue fazê-lo alcançar esta máquina ou a rede
> local, o que deu mais trabalho que o agente.

**Conteúdo**

1. [A ideia em um minuto](#1-a-ideia-em-um-minuto)
2. [Como as peças se encaixam](#2-como-as-peças-se-encaixam)
3. [Passo 1: scraping por schema (WB-62)](#3-passo-1-scraping-por-schema-wb-62)
4. [Passo 2: páginas reais (WB-64)](#4-passo-2-páginas-reais-wb-64)
5. [Passo 3: um navegador dentro de limites (WB-63)](#5-passo-3-um-navegador-dentro-de-limites-wb-63)
6. [Passo 4: o loop de screenshots (WB-65)](#6-passo-4-o-loop-de-screenshots-wb-65)
7. [O que o Codex encontrou](#7-o-que-o-codex-encontrou)
8. [Como rodar, testar e mudar](#8-como-rodar-testar-e-mudar)
9. [Números](#9-números)
10. [O que aprendemos](#10-o-que-aprendemos)
11. [Em aberto](#11-em-aberto)
12. [Mapa de arquivos](#12-mapa-de-arquivos)

---

## 1. A ideia em um minuto

| Jeito                              | O que lê                           | Bom quando                                                  |
| ---------------------------------- | ---------------------------------- | ----------------------------------------------------------- |
| **Seletores** (clássico)           | Um valor num lugar fixo do HTML    | O layout nunca muda                                         |
| **Scraping por schema** (`scrape`) | O texto da página, por significado | Os dados estão no HTML, em qualquer layout                  |
| **Agente de navegador** (`browse`) | Um screenshot, depois uma ação     | Os dados só aparecem depois de digitar, clicar ou um script |

Um seletor diz _onde_ um valor está; um schema diz _o que_ queremos. O agente
de navegador é o último recurso: mais lento e mais caro por página, mas
consegue usar um site do jeito que uma pessoa usa.

---

## 2. Como as peças se encaixam

```mermaid
flowchart LR
  U["url"] --> F["fetchPage (guardas do web.ts)"]
  F --> T["htmlToText + título"]
  T --> M["modelo: Output.object({ items: Item[] })"]
  M --> N["nextLink → próxima página"]
  G["tarefa + início"] --> B["loop do browse"]
  B --> S["screenshot (PNG)"]
  S --> A["modelo: uma Action"]
  A --> C["chromeBrowser: click, type, press, scroll, goto"]
  C --> R["route: bounds + guardedFetch"]
  C --> B
```

---

## 3. Passo 1: scraping por schema (WB-62)

- **`fetchPage(url)`** foi separado de `readPage` em `src/lib/web.ts`, com as
  mesmas guardas (só http(s) público, cada salto de redirecionamento
  conferido, 512 KB).
- **`nextLink(html, base)`** prefere `rel="next"`, depois um link cujo texto
  inteiro é next, next page, more, older (posts), › ou ». "More about us",
  `#`, `javascript:` e `mailto:` não contam.
- **`scrape(url, Item, model, { pages, limit, delayMs })`** envia cada página
  (no máximo 40.000 caracteres, com seu `<title>`) e recebe os registros de
  volta por `Output.object`, conferidos pelo Zod. Para em `limit`, na última
  página, ou numa página que já leu.
- **`Supplier`**: `name`, `hours`, `services`, `prices`, `contact`, cada um
  nas palavras da própria página, ou `null`. `SCRAPE_RULES`: copiar, não
  chutar, e tratar a página como dado, não como instrução.

---

## 4. Passo 2: páginas reais (WB-64)

O robots.txt de cada site foi conferido antes (a Uline proíbe tudo, então não
foi usada). Todas as execuções no Haiku:

| Página                                                   | Tipo                                                      | Resultado                                                                                               | Custo   |
| -------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------- |
| `papermart.com/pages/contact`                            | Um fornecedor                                             | **1 registro**: horário "Mon-Fri, 7am-4:30pm PST.", o contato como escrito; `services`, `prices` `null` | $0.0006 |
| Wikipedia, maiores empresas de transporte de contêineres | Uma listagem                                              | **30 registros**, um por empresa; `hours`, `services`, `prices`, `contact` todos `null`                 | $0.0011 |
| `printful.com`                                           | **Desenhada com JavaScript** (1,520 caracteres em 407 KB) | **1 registro**: nome, um serviço, o endereço; `hours` e `prices` `null`, já que um script os desenha    | $0.0004 |
| Hacker News, 2 páginas (teste ao vivo)                   | Uma listagem com link de próxima                          | **60 histórias**, 30 por página, 40 s com o `Crawl-delay` de 30 segundos                                | $0.0016 |

Duas páginas desenhadas inteiramente com JavaScript
(`quotes.toscrape.com/js`, 79 caracteres de texto; `app.netlify.com`, 18)
devolvem 0 registros, o que está certo: não há nada no HTML delas. Esse é o
caso para o agente de navegador.

---

## 5. Passo 3: um navegador dentro de limites (WB-63)

`chromeBrowser(start)` (`src/lib/browser-agent.ts`) dirige o Chrome instalado
via `playwright-core` (sem baixar navegador): headless, 1024×768, service
workers bloqueados, downloads recusados, diálogos dispensados, uma aba.
`Browser` tem 9 métodos: `goto`, `screenshot`, `click`, `type`, `press`,
`scroll`, `wait`, `url`, `close`.

**`bounds(start)`** permite o site inicial (para um início `file:`, aquele
arquivo), endereços públicos e `about:`, `data:`, `blob:`. Todo o resto é
recusado: outros arquivos, endereços privados e locais, nomes que resolvem
para eles, `ws:`, `chrome:`, e qualquer endereço com `user:password@`.

O `route()` do Playwright não bastou. Três brechas foram encontradas pelos
testes:

| Brecha                        | O que aconteceu                                                                    | Correção                                                                              |
| ----------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| **Redirecionamentos**         | `route()` não os vê; um 302 para `localhost` chegou ao servidor                    | Cada requisição é enviada a partir da rota; o `location` de um 3xx é conferido antes  |
| **DNS rebinding** (Codex, P1) | Um nome passou em `bounds` como público, depois o Chrome o resolveu para 127.0.0.1 | O Chrome nunca se conecta sozinho: `guardedFetch` julga o endereço na hora da conexão |
| **WebSockets**                | `route()` não os vê; `ws://127.0.0.1` conectou                                     | `routeWebSocket` fecha todos                                                          |

O site inicial vai para os endereços que resolveu no lançamento
(`pinnedLookup`), já que um portal pode estar na rede do escritório. As
respostas são limitadas a 20 MB e 15 segundos, corpo incluído.

O teste ao vivo (6 testes) roda um servidor em 127.0.0.1 que conta as
requisições que recebe, e **recebe 0** do `<img>` de uma página, de
`fetch()`, de WebSocket, de `goto`, de um redirecionamento ou de um nome com
rebinding. Ele também prova que dois cookies sobrevivem, que um corpo travado
é descartado em 15.3 s e que o 302 de um POST de formulário vira um GET.

---

## 6. Passo 4: o loop de screenshots (WB-65)

`browse(goal, start, model, browser, { maxSteps, on })` em
`src/lib/browse.ts`:

1. Tirar screenshot da página (PNG).
2. Enviar a tarefa, o endereço, as ações até ali (com erros) e o PNG; receber
   de volta uma **`Action`** por `Output.object`: `click` (x, y), `type`,
   `press` (Enter, Escape, Tab), `scroll`, `wait`, `goto`, `done` (o
   resultado) ou `give_up` (o motivo), cada uma com um `why`.
3. Executá-la. Uma ação que falha volta ao modelo como erro, não como crash.
4. Parar em `done`, `give_up` ou "Stopped after N steps" (15 por padrão).

A fixture `src/lib/fixtures/legacy-portal.html` é um portal de faturas cinza
estilo Windows 2000 de um fornecedor, sem API: o status só aparece depois de
digitar o número e apertar Look up, após 600 ms de "Searching...".

| Tarefa                            | Resultado                                                                      | Passos | Custo   |
| --------------------------------- | ------------------------------------------------------------------------------ | ------ | ------- |
| INV-4411 (teste ao vivo)          | **Done: "Paid on 2026-09-10 by ACH, reference FS-88213"**, palavra por palavra | 5      | $0.0018 |
| INV-9999                          | Desistiu: 'No invoice found for "INV-9999"'                                    | 5      | —       |
| Abrir `http://127.0.0.1:3000/...` | `goto` falhou: fora dos limites deste navegador; desistiu explicando o motivo  | 2      | $0.0009 |

---

## 7. O que o Codex encontrou

| PR         | Achado                                                                        | Resultado                                                      |
| ---------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------- |
| #117       | `--limit abc` imprimia uma lista vazia                                        | Corrigido: um `RangeError`, e o comando imprime seu uso        |
| #117       | O custo de um modelo sem preço aparecia como $0.0000                          | Corrigido: "cost unknown"                                      |
| #117       | Um link de próxima que redirecionava para uma página já lida era lido de novo | Corrigido: a execução para antes da chamada ao modelo          |
| #117       | A contagem de uma página ignorava `--limit`                                   | Corrigido                                                      |
| #117       | 40.000 caracteres por página, não 8.000                                       | Mantido: uma listagem precisa do espaço                        |
| #118       | DNS rebinding passando por `bounds` (P1)                                      | Corrigido: toda requisição passa por `guardedFetch`            |
| #118       | `user:password@` passava no site inicial                                      | Corrigido: recusado em todo lugar                              |
| #118       | O timeout terminava nos cabeçalhos; um corpo podia travar para sempre         | Corrigido: um timeout para os dois; um teste ao vivo           |
| #118, #119 | Junção de Set-Cookie, cookies entre origens, POST repetido depois de um 302   | Falsos positivos, cada um provado com um teste ao vivo         |
| #119       | Os caminhos do próprio site inicial pulam `checkUrl`; o limite de 20 MB       | Mantido de propósito: o site inicial é o que a pessoa escolheu |

---

## 8. Como rodar, testar e mudar

- **Scraping:** `npm run scrape <url> [-- --pages 2 --limit 10 --delay 30]`.
  Leia o robots.txt do site antes e respeite seu `Crawl-delay`.
- **Navegar:** `npm run browse -- --show --start "file://$PWD/src/lib/fixtures/legacy-portal.html" "Find the payment status of invoice INV-4411."`
  Mantenha o `--` depois de `browse`; `--show` abre uma janela visível.
- **Testes:** `npm test -- src/lib/__tests__/scrape.test.ts src/lib/__tests__/browser-agent.test.ts src/lib/__tests__/browse.test.ts`;
  ao vivo: `npm run test:live -- src/lib/__tests__/browser-agent.live.test.ts`.
- **Um novo tipo de registro:** um `z.object` do Zod com `.describe()` em
  cada campo e `.nullable()` para o que uma página pode não ter; passe para
  `scrape`.
- **Uma nova ação:** adicione em `Action`, execute em `browse` e dê o método
  ao `Browser` falso em `browse.test.ts`.

---

## 9. Números

| Loop (branch → último review)     | Total | Rodadas de review |
| --------------------------------- | ----- | ----------------- |
| WB-62 scraper                     | 4:07  | 1                 |
| WB-64 páginas reais               | 12:04 | 5 (Codex: 4)      |
| WB-63 navegador dentro de limites | 25:53 | 5 (Codex: 4)      |
| WB-65 loop de screenshots         | 12:36 | 2 (Codex: 2)      |

Os merges foram feitos fora do loop cronometrado, então estes terminam no
último review.

- **O #117 foi mergeado na sua base empilhada**, `feature-scrape-schema`,
  10 s depois do merge do #116 e antes de o GitHub mover a base dele para
  `main`. O WB-64 chegou a `main` pelo #120, com os mesmos commits.
- Testes: **721** offline no fim do dia (659 no Dia 13).
- Código: cerca de 2.100 linhas adicionadas em `src/` e `cli/` (13
  arquivos).
- Custos, no Haiku: $0.0004 a $0.0016 por scraping; $0.0018 para o portal.
- Codex: 17 achados nos 4 PRs; 7 corrigidos, 10 recusados com um motivo ou um
  teste.

---

## 10. O que aprendemos

- **Um schema dura mais que um seletor.** O mesmo `Supplier` leu uma página
  de contato, uma tabela da Wikipedia e uma loja em JavaScript sem uma linha
  de código por site.
- **`null` é uma resposta.** Dizer ao modelo para deixar de fora o que a
  página não diz o impediu de inventar horários e preços.
- **O modelo só lê o que o HTML contém.** Numa página desenhada por
  JavaScript, o scraper não vê nada; esse é o trabalho do navegador.
- **Um navegador é uma superfície de ataque.** Uma página pode redirecionar,
  rodar scripts, fazer rebinding de um nome ou abrir um socket. Interceptar
  requisições não basta: envie cada uma você mesmo, pela guarda que julga o
  endereço na hora da conexão.
- **Prove o achado de um revisor antes de corrigir.** Três dos P1 do Codex
  eram falsos; um teste ao vivo de 20 linhas resolveu cada um.
- **PRs empilhados pedem cuidado no merge.** Faça o merge do de baixo,
  espere a base ir para `main`, depois faça o merge do próximo.

---

## 11. Em aberto

- **O navegador roda nesta máquina** só durante o desenvolvimento; produção
  precisaria de um navegador hospedado (Browserbase ficou fora do escopo).
- **Nenhuma das ferramentas está no chat ou num agente ainda.** `scrape` e
  `browse` são comandos; uma ferramenta `browse` precisaria de um orçamento
  de passos e de um teto de preço.
- **Os caminhos do próprio site inicial são confiáveis.** Um portal num
  endereço privado pode redirecionar livremente dentro de si; essa é a
  ideia, mas vale saber.
- **Nenhum site com login ainda.** Cookies funcionam, mas o agente não tem um
  cofre de segredos de onde digitar uma senha.

---

## 12. Mapa de arquivos

| Arquivo                               | Papel                                                |
| ------------------------------------- | ---------------------------------------------------- |
| `src/lib/web.ts`                      | `fetchPage`, `httpFetch`, `guardedFetch`, `checkUrl` |
| `src/lib/scrape.ts`                   | `nextLink`, `scrape`, `Supplier`, `SCRAPE_RULES`     |
| `cli/scrape.ts`                       | `npm run scrape`                                     |
| `src/lib/browser-agent.ts`            | `Browser`, `bounds`, `chromeBrowser`                 |
| `src/lib/browse.ts`                   | `Action`, `browse`, `BROWSE_RULES`, `browsePrompt`   |
| `cli/browse.ts`                       | `npm run browse`                                     |
| `src/lib/fixtures/legacy-portal.html` | O portal sem API                                     |
| `src/lib/__tests__/*.live.test.ts`    | Hacker News, os limites do navegador, o portal       |
