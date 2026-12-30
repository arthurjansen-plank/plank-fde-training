---
description: 'Explica de forma simples e visual como um fluxo do código funciona, quem chama quem, quando usa cada caminho e o que mudou. Use em "me explica esse fluxo", "o que mudou" ou após uma feature.'
---

<!-- Written by scripts/sync-commands.mjs from .claude/skills/workflow-map/SKILL.md. Edit the skill, then run npm run sync:commands. -->

# Workflow Map

Quem usa esta skill quer bater o olho uma vez, entender e conseguir explicar para outra pessoa. O resultado é uma página com um bom desenho, texto no espírito de "me explique como se eu tivesse 5 anos" e a resposta para a pergunta que sempre vem depois: **quando ele usa um caminho e quando usa o outro?**

Simples no texto, exato no fato. A pessoa programa: o que ela não tem é a visão de cima. Não use tom infantil e não arredonde a verdade para caber na explicação.

Escreva tudo em português do Brasil, inclusive dentro do desenho. Deixe em inglês só nomes do código e termos que a equipe já fala (tool, agent, RAG).

## Escolha o modo

| Pedido                                                | Modo                                                               |
| ----------------------------------------------------- | ------------------------------------------------------------------ |
| "como funciona o chat?", "quem chama isso?"           | **Mapa**: um desenho, como está hoje                               |
| "o que mudou?", "saiu disso pra isso", fim de feature | **Antes/depois**: dois desenhos lado a lado                        |
| "o que eu mudei hoje / essa semana?"                  | **Resumo do período**: uma página por fluxo que mudou, no máximo 3 |

Se o pedido não disser qual fluxo, use o que concentra as mudanças do git e avise qual escolheu.

## 1. Entenda o fluxo de verdade

A página é simples, a investigação não. Comece por onde o pedido chega (rota, handler, job, evento de tela) e siga até a resposta sair, lendo o código de cada salto. Nome de arquivo ou de função não prova que a chamada existe.

### Descubra o tipo de cada ligação

| Tipo                 | Como reconhecer                                                            | Seta                       |
| -------------------- | -------------------------------------------------------------------------- | -------------------------- |
| **Chama**            | uma função chama a outra                                                   | contínua `-->`             |
| **O modelo escolhe** | a tool está numa lista entregue ao LLM                                     | azul tracejada `-.->`      |
| **Não confirmada**   | fila, evento, registry, webhook ou MCP em que só um lado aparece no código | `--x` com "não confirmado" |

O segundo tipo é o que mais confunde, porque buscar referências no código não acha a ligação: nenhuma função chama a tool pelo nome. O modelo recebe uma lista, lê as descrições e escolhe. Encontre onde a lista é montada, o código que executa a tool escolhida e o que a tool faz de verdade, lendo o corpo dela.

A existência de uma ligação não se interpreta: ou foi lida no código, ou é não confirmada.

### Descubra quando cada caminho é usado

Para cada ponto em que o fluxo se divide, responda:

1. **Quem decide?** Um `if` no código ou o modelo.
2. **Com base em quê?** No `if`, a condição exata. No modelo, o texto que ele lê: descrição da tool, parâmetros e system prompt.
3. **Que pedidos caem em cada caminho?** Escreva 2 ou 3 exemplos reais por caminho, do jeito que um usuário escreveria.
4. **O que cada caminho faz bem e onde tropeça?** Tire do corpo do código. Exemplo: um `grep` sem `-i` não acha a palavra se a maiúscula for diferente.
5. **E na dúvida?** Um pedido que poderia ir para os dois lados, e o que acontece com ele. Veja se o código deixa usar os dois caminhos em sequência.

Quando o modelo decide, os exemplos são interpretação: escreva "tende a" e cite o texto que sustenta a leitura. Se nenhum texto diz quando usar cada tool, ou se duas descrições se confundem, conte isso na página, porque costuma ser a causa de o agente escolher errado.

### Para comparar

Base, nesta ordem: a que a pessoa indicou; o merge-base com a branch principal; o último commit, se só houver mudança local. Para um período, o último commit anterior a ele.

```bash
git merge-base HEAD origin/main           # confira o nome da branch principal
git log -1 --format=%H --before=midnight  # base de "hoje"
git diff --stat <base>                    # inclui o que ainda não foi commitado
git status --short                        # arquivos novos não rastreados
git show <base>:caminho/do/arquivo        # versão antiga, sem trocar de branch
```

Não faça checkout, stash nem reset: pode haver trabalho em andamento. Leia a versão antiga dos arquivos em vez de deduzir pelo diff. Se o fluxo não mudou e só o interior de alguma peça mudou, diga isso em uma frase e faça um desenho só.

## 2. Escreva simples

- **Frases curtas, uma ideia em cada.** Termo técnico só se for indispensável, e explicado na mesma frase.
- **Uma comparação do dia a dia**, em duas frases, que combine com o que o código faz. Se ela falhar em algo importante, troque de comparação ou deixe sem.
- **Um exemplo só**, seguido do começo ao fim em 3 a 5 passos. No antes/depois, escolha um que mostre a diferença.

Enriquecer é responder a próxima pergunta da pessoa, não acrescentar volume. Se um trecho não ajuda a entender, a decidir ou a explicar, mande para os detalhes ou corte.

## 3. Desenhe

Use Mermaid `flowchart TD`, com até 8 caixas por desenho. O desenho sozinho já precisa contar quem faz o quê e quando cada caminho é usado:

```
flowchart TD
  entrada["<b>A pergunta chega</b><br/>api/chat.ts"]
  agente{{"MUDOU<br/><b>O modelo escolhe a busca</b><br/>agents/chat-agent.ts"}}
  rag["<b>Busca por significado (RAG)</b><br/>tools/vector-search.ts"]
  exata["NOVO<br/><b>Busca por palavra exata</b><br/>tools/file-search.ts"]
  banco[("Trechos salvos<br/>no banco")]
  docs[("Arquivos da<br/>pasta docs/")]
  entrada --> agente
  agente -.->|"pergunta aberta<br/>“posso cancelar antes?”"| rag
  agente -.->|"cita um termo exato<br/>“cláusula 7”"| exata
  rag --> banco
  exata --> docs
  class agente mudou
  class exata novo
  classDef novo fill:#e6f6eb,stroke:#2b8a4b,stroke-width:2px
  classDef mudou fill:#fff3d6,stroke:#b7791f,stroke-width:2px
  classDef saiu fill:#fdeaea,stroke:#c0392b,stroke-width:2px
```

- Cada caixa diz o que acontece, em negrito, com o arquivo embaixo. "Busca por palavra exata", e não "FileSearchTool". Caminho longo: use só o final e deixe o completo nos detalhes.
- Formas: `{{ }}` quando o modelo decide, `{ }` quando o código decide, `[( )]` para dados, `[ ]` para o resto.
- Seta que sai de uma decisão sempre diz quando aquele caminho é usado, com um exemplo curto entre aspas curvas.
- Selos `NOVO` e `MUDOU` no "depois"; `SAIU` no "antes". No modo mapa, sem selos.
- No antes/depois, mantenha os mesmos ids e a mesma ordem nos dois desenhos, para as peças iguais ficarem perto do mesmo lugar.
- Texto sempre entre aspas retas, e aspas curvas dentro dele. Não comece um texto com `+`, `-`, `*` ou número com ponto: o Mermaid lê como lista e mostra erro. Não use `end` como id.

`sequenceDiagram` só entra se o fluxo for complexo (vários agentes conversando, muitas idas e voltas) ou se a pessoa pedir. Nesse caso, some depois do desenho principal, sem trocar.

## 4. Monte a página

Crie `.workflow-map/AAAA-MM-DD-nome-do-fluxo.html` na raiz do repositório, com o modelo abaixo. O desenho precisa de internet; o texto abre sem ela. Não faça commit nem altere o `.gitignore` sem a pessoa pedir.

Ordem fixa:

1. **Título e uma frase**: o que o fluxo faz, ou o que mudou.
2. **Comparação do dia a dia.**
3. **Desenho**: um, ou antes e depois.
4. **Quando ele usa cada caminho**: um cartão por caminho, com quando usa, perguntas de exemplo, o que faz e onde tropeça. Embaixo, quem decide, com base em quê e o que acontece na dúvida. Se o fluxo não se divide, tire esta parte. Se houver mais de um ponto de divisão, faça os cartões do principal e resuma os outros em uma linha.
5. **Um exemplo**: os passos.
6. **Se você mexer**: 3 linhas, uma para função, uma para arquivo e uma para arquitetura. Diga o que acontece e se dá erro ou se muda calado.
7. **Se alguém te perguntar**: 2 a 4 frases prontas para falar em voz alta, dizendo o que é, quando usa cada caminho, quem decide e onde mexer.
8. **Detalhes técnicos**, recolhido: cada passo com `arquivo:linha`, mudanças internas, pontos de atenção e o commit de base.

```html
<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>TITULO</title>
    <style>
      * {
        box-sizing: border-box;
      }
      body {
        margin: 0 auto;
        padding: 36px 20px 56px;
        max-width: 1120px;
        background: #fff;
        color: #1b1f24;
        font:
          17px/1.5 system-ui,
          sans-serif;
      }
      h1 {
        font-size: 30px;
        line-height: 1.2;
        margin: 0 0 8px;
      }
      h2 {
        font-size: 21px;
        margin: 0 0 12px;
      }
      h3 {
        font-size: 18px;
        margin: 0 0 8px;
      }
      .frase {
        font-size: 20px;
        margin: 0 0 14px;
        max-width: 64ch;
      }
      .comparacao {
        margin: 0 0 24px;
        padding: 14px 18px;
        background: #fff6dc;
        border-radius: 10px;
      }
      .lado {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr));
        gap: 20px;
      }
      .quadro {
        border: 1px solid #dde1e6;
        border-radius: 12px;
        padding: 16px 18px;
        overflow-x: auto;
      }
      .quadro > h3 {
        color: #5b636d;
        font-size: 16px;
      }
      .mermaid {
        margin: 0;
        text-align: center;
        font-size: 16px;
      }
      .mermaid:not([data-processed]) {
        visibility: hidden;
      }
      .aviso {
        display: none;
        color: #5b636d;
      }
      .sem-internet .aviso {
        display: block;
      }
      .sem-internet .mermaid {
        display: none;
      }
      .legenda {
        margin: 12px 0 34px;
        font-size: 15px;
        color: #5b636d;
      }
      .legenda b {
        color: #1a56b0;
      }
      .caminho {
        border: 1px solid #dde1e6;
        border-top: 5px solid #1a56b0;
        border-radius: 12px;
        padding: 16px 18px;
      }
      .caminho p {
        margin: 8px 0 0;
      }
      .caminho ul {
        margin: 4px 0 0;
      }
      .decide {
        margin: 16px 0 34px;
        padding: 14px 18px;
        background: #eef4fd;
        border-radius: 10px;
      }
      .decide p {
        margin: 0 0 6px;
      }
      .decide p:last-child {
        margin: 0;
      }
      .duas {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr));
        gap: 28px;
        margin: 0 0 32px;
      }
      ol,
      ul {
        margin: 0;
        padding-left: 24px;
      }
      li {
        margin: 6px 0;
      }
      .fala {
        margin: 0;
        padding: 16px 20px;
        border-left: 5px solid #1a56b0;
        background: #eef4fd;
        border-radius: 0 10px 10px 0;
        font-size: 18px;
      }
      details {
        margin-top: 30px;
        border-top: 1px solid #dde1e6;
        padding-top: 14px;
        font-size: 15px;
      }
      summary {
        cursor: pointer;
        font-weight: 600;
      }
      .tabela {
        overflow-x: auto;
      }
      table {
        border-collapse: collapse;
        width: 100%;
        min-width: 560px;
        margin: 14px 0;
      }
      th,
      td {
        text-align: left;
        vertical-align: top;
        padding: 7px 10px;
        border-bottom: 1px solid #dde1e6;
      }
      code {
        font:
          0.88em ui-monospace,
          monospace;
        background: #f1f3f5;
        padding: 1px 5px;
        border-radius: 4px;
      }
    </style>
  </head>
  <body>
    <h1>TITULO</h1>
    <p class="frase">UMA FRASE</p>
    <p class="comparacao"><b>É como</b> COMPARACAO</p>

    <div class="lado">
      <section class="quadro">
        <h3>Antes</h3>
        <p class="aviso">O desenho precisa de internet para aparecer.</p>
        <pre class="mermaid">DESENHO</pre>
      </section>
      <section class="quadro">
        <h3>Depois</h3>
        <p class="aviso">O desenho precisa de internet para aparecer.</p>
        <pre class="mermaid">DESENHO</pre>
      </section>
    </div>
    <p class="legenda">
      Seta cinza: um código chama o outro.
      <b
        >Seta azul tracejada: o modelo lê as opções e escolhe uma. Nenhum código
        chama direto.</b
      >
    </p>

    <h2>Quando ele usa cada CAMINHO</h2>
    <div class="lado">
      <section class="caminho">
        <h3>NOME DO CAMINHO</h3>
        <p><b>Usa quando</b> SITUACAO</p>
        <ul>
          <li>“PERGUNTA DE EXEMPLO”</li>
        </ul>
        <p><b>O que faz:</b> …</p>
        <p><b>Onde tropeça:</b> …</p>
      </section>
    </div>
    <div class="decide">
      <p><b>Quem decide:</b> …</p>
      <p><b>Com base em quê:</b> …</p>
      <p><b>E na dúvida?</b> …</p>
    </div>

    <div class="duas">
      <section>
        <h2>Um exemplo: “PERGUNTA”</h2>
        <ol>
          <li>PASSO</li>
        </ol>
      </section>
      <section>
        <h2>Se você mexer</h2>
        <ul>
          <li><b>Na função:</b> …</li>
          <li><b>No arquivo:</b> …</li>
          <li><b>Na arquitetura:</b> …</li>
        </ul>
      </section>
    </div>
    <h2>Se alguém te perguntar</h2>
    <p class="fala">“FALA PRONTA”</p>

    <details>
      <summary>Detalhes técnicos</summary>
      CONTEUDO
    </details>

    <script
      src="https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.min.js"
      onerror="document.body.classList.add('sem-internet')"
    ></script>
    <script>
      window.mermaid &&
        mermaid.initialize({
          startOnLoad: true,
          theme: "base",
          themeVariables: {
            fontFamily: "system-ui,sans-serif",
            fontSize: "16px",
            primaryColor: "#f7f8fa",
            primaryBorderColor: "#aeb6c0",
            primaryTextColor: "#1b1f24",
            lineColor: "#6b737d",
            edgeLabelBackground: "#ffffff",
          },
          flowchart: {
            useMaxWidth: true,
            wrappingWidth: 260,
            nodeSpacing: 36,
            rankSpacing: 56,
          },
          themeCSS:
            ".edge-pattern-dotted{stroke:#1a56b0!important;stroke-width:3px!important;stroke-dasharray:8 5!important}",
        });
    </script>
  </body>
</html>
```

Dentro de `<pre class="mermaid">`, escreva `<` e `>` como `&lt;` e `&gt;`. No modo mapa, use um `.quadro` só, com o título "Como funciona". Na legenda, deixe só as setas que aparecem no desenho. Se não der para gravar arquivo, entregue a mesma ordem em texto no chat, com o desenho em um bloco `mermaid`.

## 5. Confira e entregue

- Abra cada `arquivo:linha` dos detalhes e confirme que mostra o que você disse.
- Cada seta contínua é uma chamada que você leu; cada seta azul é uma tool que está na lista entregue ao modelo.
- Os exemplos de "quando usa" batem com a condição do código ou com o texto que o modelo lê.
- Nenhuma mudança relevante do diff ficou de fora, nem que seja em uma linha nos detalhes.
- Não invente o motivo de uma mudança. Se o commit, o ticket ou a spec disserem, use; senão, conte só o efeito.
- Se houver navegador ou Mermaid CLI, renderize e olhe. Um erro de sintaxe estraga o desenho inteiro.

No chat, mande a frase de resumo, a fala de "se alguém te perguntar" e o caminho do arquivo. Nada mais.

Se já existir um mapa do mesmo fluxo em `.workflow-map/`, parta dele: use o commit de base anotado nos detalhes e releia só o que mudou desde então.
