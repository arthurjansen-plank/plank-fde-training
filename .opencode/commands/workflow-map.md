---
description: 'Explica de forma simples e visual como um fluxo do código funciona, quem chama quem, quando usa cada caminho e o que mudou. Use em "me explica esse fluxo", "o que mudou" ou após uma feature.'
---

<!-- Written by scripts/sync-commands.mjs from .claude/skills/workflow-map/SKILL.md. Edit the skill, then run npm run sync:commands. -->

# Workflow Map

Quem usa esta skill quer bater o olho uma vez, entender e conseguir explicar para outra pessoa. O resultado é um resumo no terminal e um mapa em Markdown no repositório, com um bom desenho, texto no espírito de "me explique como se eu tivesse 5 anos" e a resposta para a pergunta que sempre vem depois: **quando ele usa um caminho e quando usa o outro?**

Simples no texto, exato no fato. A pessoa programa: o que ela não tem é a visão de cima. Não use tom infantil e não arredonde a verdade para caber na explicação.

Escreva tudo em português do Brasil, inclusive dentro do desenho. Deixe em inglês só nomes do código e termos que a equipe já fala (tool, agent, RAG).

## Escolha o modo

| Pedido                                                | Modo                                                            |
| ----------------------------------------------------- | --------------------------------------------------------------- |
| "como funciona o chat?", "quem chama isso?"           | **Mapa**: um desenho, como está hoje                            |
| "o que mudou?", "saiu disso pra isso", fim de feature | **Antes/depois**: dois desenhos lado a lado                     |
| "o que eu mudei hoje / essa semana?"                  | **Resumo do período**: um mapa por fluxo que mudou, no máximo 3 |

Se o pedido não disser qual fluxo, use o que concentra as mudanças do git e avise qual escolheu.

## 1. Entenda o fluxo de verdade

O mapa é simples, a investigação não. Comece por onde o pedido chega (rota, handler, job, evento de tela) e siga até a resposta sair, lendo o código de cada salto. Nome de arquivo ou de função não prova que a chamada existe.

### Descubra o tipo de cada ligação

| Tipo                 | Como reconhecer                                                            | Seta                       |
| -------------------- | -------------------------------------------------------------------------- | -------------------------- |
| **Chama**            | uma função chama a outra                                                   | contínua `-->`             |
| **O modelo escolhe** | a tool está numa lista entregue ao LLM                                     | tracejada `-.->`           |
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

Quando o modelo decide, os exemplos são interpretação: escreva "tende a" e cite o texto que sustenta a leitura. Se nenhum texto diz quando usar cada tool, ou se duas descrições se confundem, conte isso no mapa, porque costuma ser a causa de o agente escolher errado.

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

- **Nada sem tradução.** Todo código, sigla ou nome técnico que aparecer leva o significado na mesma linha, também no desenho e no resumo do terminal. Palavra primeiro, código entre parênteses: "perguntou demais (429)", e não "429". Vale para status HTTP, códigos de saída, nomes de tool, função, tabela e variável.
- **Peças parecidas, diferença explícita.** Quando duas ou mais peças fazem coisas parecidas (tools que buscam, funções que validam, rotas irmãs), diga o que separa cada uma: que pergunta ela responde, como faz e um exemplo. Uma lista de nomes juntos ("find, grep, cat") não explica nada.
- **Nomeie o padrão.** Se o fluxo segue um padrão conhecido (RAG, fila, cache, fallback, webhook), diga o nome e em que ele difere da forma mais comum. A pessoa costuma perguntar por ele.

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

- Uma caixa que junta várias peças diz o que cada uma faz, numa linha cada: "find: acha por significado", e não "find, grep, cat".
- Cada caixa diz o que acontece, em negrito, com o arquivo embaixo. "Busca por palavra exata", e não "FileSearchTool". Caminho longo: use só o final e deixe o completo nos detalhes.
- Formas: `{{ }}` quando o modelo decide, `{ }` quando o código decide, `[( )]` para dados, `[ ]` para o resto.
- Seta que sai de uma decisão sempre diz quando aquele caminho é usado, com um exemplo curto entre aspas curvas. Uma recusa diz o motivo em palavras, com o código entre parênteses.
- Selos `NOVO` e `MUDOU` no "depois"; `SAIU` no "antes". No modo mapa, sem selos.
- No antes/depois, mantenha os mesmos ids e a mesma ordem nos dois desenhos, para as peças iguais ficarem perto do mesmo lugar.
- Texto sempre entre aspas retas, e aspas curvas dentro dele, também em código: `modelFor(“chat”)`. Não comece um texto com `+`, `-`, `*` ou número com ponto: o Mermaid lê como lista e mostra erro. Não use `end` como id.
- Nada de entidade HTML (`&quot;`, `&lt;`, `&gt;`, `&amp;`) nem de `<` e `>` soltos num rótulo: o GitHub converte a entidade antes de o Mermaid ler, e uma aspa reta fecha o texto no meio ("Parse error"). Para um marcador, use `‹id›`; para "e", escreva a palavra. Só `<br/>` e `<b>` ficam.

`sequenceDiagram` só entra se o fluxo for complexo (vários agentes conversando, muitas idas e voltas) ou se a pessoa pedir. Nesse caso, some depois do desenho principal, sem trocar.

## 4. Entregue em duas partes

A pessoa lê a primeira parte na hora, no terminal, e guarda a segunda para reler ou mostrar a alguém. As duas contam a mesma coisa; a do terminal é o resumo.

### No terminal: o resumo com o desenho em texto

O terminal não desenha Mermaid. Responda no chat com:

1. **A frase**: o que o fluxo faz, ou o que mudou.
2. **O desenho em texto**, num bloco `text`: uma caixa por linha, com quem faz o passo e o arquivo, e uma seta embaixo dizendo o que passa adiante. É o mesmo desenho do Mermaid, com as mesmas caixas.
3. **Quando ele usa cada caminho**: uma linha por caminho, com o que ele faz de diferente dos outros e um exemplo entre aspas curvas.
4. **A fala de "se alguém te perguntar".**
5. **O caminho do mapa em Markdown.**

```text
[código]  A pergunta chega                       api/chat.ts
     │ a pergunta
     ▼
[modelo]  Escolhe a busca (MUDOU)                agents/chat-agent.ts
     ├┄┄▶ pergunta aberta, “posso cancelar antes?”
     │      [código] Busca por significado (RAG)  tools/vector-search.ts
     │
     └┄┄▶ cita um termo exato, “cláusula 7”
            [código] Busca por palavra exata (NOVO)  tools/file-search.ts
```

- `│ ▼` e `├──▶` quando o código chama; `┄┄▶` quando o modelo escolhe; `──x` com "não confirmado".
- Na seta que sai de uma decisão, diga quando aquele caminho é usado, com o exemplo. Códigos e nomes, com o significado ao lado.
- Selos entre parênteses: `(NOVO)`, `(MUDOU)`, `(SAIU)`. No antes/depois, faça dois blocos, "Antes" e "Depois", com as caixas na mesma ordem.
- Até 8 caixas e até 100 colunas, para não quebrar a linha no terminal.

### No repositório: o mapa completo em Markdown

Grave em `docs/workflow-map/<pasta>/AAAA-MM-DD-nome-do-fluxo.md`. A pasta é `dia-<n>` quando o fluxo é de um dia do curso; senão, o tema em kebab-case (`chat`, `regras`). O GitHub desenha os blocos `mermaid`, e os links entre os mapas funcionam.

Na pasta, mantenha um `README.md` de índice: um título, 1 ou 2 frases sobre o que os mapas têm em comum, uma linha por mapa (link e o que ele mostra) e o commit de base. Se o índice já existir, acrescente a linha do mapa novo.

Ordem fixa do mapa:

1. **`# Título`** e uma frase: o que o fluxo faz, ou o que mudou.
2. **A comparação do dia a dia**, como citação: `> **É como** …`.
3. **O desenho**: `## Como funciona` com um bloco `mermaid`, ou `## Antes (…)` e `## Depois (…)`, um bloco cada. Embaixo, uma linha de legenda com só as setas que aparecem: "Seta contínua: um código chama o outro. Seta tracejada: o modelo lê as opções e escolhe uma; nenhum código chama direto."
4. **`## Quando ele usa cada caminho`**: um `###` por caminho, com **Usa quando**, as perguntas de exemplo em lista, **O que faz** e **Onde tropeça**. Depois, **Quem decide**, **Com base em quê** e **E na dúvida?**. Se o fluxo não se divide, tire esta parte. Se houver mais de um ponto de divisão, detalhe o principal e resuma os outros em um parágrafo, com cada recusa ou código dito em palavras. Quando há peças parecidas, comece a parte com uma tabela "Peça | Que pergunta responde | Como faz | Exemplo", antes dos `###`.
5. **`## Um exemplo: “…”`**: os passos, numerados.
6. **`## Se você mexer`**: 3 itens, **Na função**, **No arquivo** e **Na arquitetura**. Diga o que acontece e se dá erro ou se muda calado.
7. **`## Se alguém te perguntar`**: 2 a 4 frases prontas para falar em voz alta, numa citação.
8. **`## Detalhes técnicos`**: uma tabela "Passo | Onde" com `arquivo:linha`, depois **Mudanças internas**, **Pontos de atenção** e o commit de base.

Rode `npx prettier --write` nos arquivos. Não faça commit sem a pessoa pedir: o mapa entra por um PR, como qualquer documento.

Página HTML só se a pessoa pedir: o mesmo conteúdo, em `.workflow-map/AAAA-MM-DD-nome-do-fluxo.html`, fora do git.

## 5. Confira e entregue

- Abra cada `arquivo:linha` dos detalhes e confirme que mostra o que você disse.
- Cada seta contínua é uma chamada que você leu; cada seta tracejada é uma tool que está na lista entregue ao modelo.
- Os exemplos de "quando usa" batem com a condição do código ou com o texto que o modelo lê.
- Nenhuma mudança relevante do diff ficou de fora, nem que seja em uma linha nos detalhes.
- Não invente o motivo de uma mudança. Se o commit, o ticket ou a spec disserem, use; senão, conte só o efeito.
- Releia o desenho e o resumo como quem nunca viu o código. Todo código, sigla e nome tem o significado ao lado? Peças parecidas têm a diferença dita? O padrão tem nome? Se não, corrija antes de entregar.
- Renderize o Mermaid como o GitHub vê: converta as entidades HTML do bloco antes (`python3 -c "import html,sys;print(html.unescape(sys.stdin.read()))"`) e rode `npx -y @mermaid-js/mermaid-cli@11 -i mapa.mmd -o mapa.png` (se ele não achar um navegador, passe `-p` com um JSON `{"executablePath": "<caminho do Chrome>"}`). Olhe a imagem. Um erro de sintaxe estraga o desenho inteiro, e sem converter as entidades o erro não aparece.
- O desenho em texto e o Mermaid têm as mesmas caixas e as mesmas setas.

Se já existir um mapa do mesmo fluxo em `docs/workflow-map/`, parta dele: use o commit de base anotado nos detalhes, releia só o que mudou desde então e atualize o mesmo arquivo.
