---
description: 'Explica de forma simples como um fluxo do código funciona - a ordem em que as coisas acontecem, o que tem dentro de cada arquivo, dado ou mensagem que ele usa (com o mínimo real), quem lê o quê, quando usa cada caminho e o que mudou - com um desenho Mermaid só quando ajuda. Use em "me explica esse fluxo", "como funciona X", "não entendi como funciona", "o que mudou" ou após uma feature.'
---

<!-- Written by scripts/sync-commands.mjs from .claude/skills/workflow-map/SKILL.md. Edit the skill, then run npm run sync:commands. -->

# Workflow Map

Quem usa esta skill quer entender um fluxo uma vez e conseguir explicar para outra pessoa. O que funciona é mostrar
**as coisas de verdade**: a ordem em que acontecem, o que tem dentro de cada arquivo ou mensagem (com um exemplo mínimo
copiado do repositório) e uma tabela dizendo para que serve cada campo. Um desenho entra só quando o fluxo se divide ou
tem várias partes conversando, e o texto sozinho não mostra isso.

Simples no texto, exato no fato. A pessoa programa: o que ela não tem é a visão de cima. Não use tom infantil e não
arredonde a verdade para caber na explicação.

Escreva tudo em português do Brasil. Deixe em inglês só nomes do código e termos que a equipe já fala (tool, agent, RAG).

## Escolha o modo

| Pedido                                                  | Modo                                                         |
| ------------------------------------------------------- | ------------------------------------------------------------ |
| "como funciona X?", "não entendi X", "quem chama isso?" | **Como funciona**: o fluxo como está hoje                    |
| "o que mudou?", "saiu disso pra isso", fim de feature   | **Antes/depois**: o que era, o que é, e a diferença          |
| "o que eu mudei hoje / essa semana?"                    | **Resumo do período**: uma explicação por fluxo, no máximo 3 |

Se o pedido não disser qual fluxo, use o que concentra as mudanças do git e avise qual escolheu.

## 1. Investigue de verdade

A explicação é simples; a investigação não. Comece por onde o fluxo começa (o servidor ligando, uma rota, um comando, um
job, um clique) e siga até o fim, lendo o código de cada salto. Nome de arquivo ou de função não prova que a chamada
existe.

**Abra as peças concretas.** Liste cada coisa que o fluxo lê ou passa adiante: arquivos de configuração, variáveis de
ambiente, tabelas, o corpo de uma requisição, a mensagem para o modelo, a saída de um comando. Para cada uma, descubra
lendo o código (o esquema Zod, o parser, o `if`):

- **Quem lê, e quando**: ao ligar o servidor, a cada pedido, ou só quando alguém roda um comando. Se é lida uma vez e
  guardada, diga que mudar o arquivo pede reiniciar.
- **O mínimo que funciona**: os campos obrigatórios, tirados do esquema, não do exemplo. Um exemplo do repositório pode
  ter campos opcionais.
- **Para que serve cada campo**, e o que acontece se faltar ou estiver errado: dá erro (qual, e quando), usa um padrão
  (qual) ou muda calado.
- **Quais valores existem**, quando são poucos (os tipos de regra, os status, as tarefas).

**Descubra o tipo de cada ligação.** Uma função chama a outra; ou o modelo escolhe uma tool de uma lista que recebeu
(nenhuma função a chama pelo nome: ache onde a lista é montada, quem executa a escolhida e o que ela faz); ou só um lado
aparece no código (fila, evento, webhook, MCP), e então é "não confirmado". Uma ligação ou foi lida no código, ou é não
confirmada.

**Descubra quando cada caminho é usado**, em cada ponto em que o fluxo se divide:

1. **Quem decide?** Um `if` no código ou o modelo.
2. **Com base em quê?** No `if`, a condição exata. No modelo, o texto que ele lê: descrição da tool, parâmetros, prompt.
3. **Que casos caem em cada caminho?** 2 ou 3 exemplos reais por caminho, como um usuário escreveria.
4. **Onde tropeça?** Tire do corpo do código. Exemplo: um `grep` sem `-i` não acha a palavra com outra maiúscula.
5. **E na dúvida?** Um caso que poderia ir para os dois lados, e o que acontece com ele.

Quando o modelo decide, os exemplos são interpretação: escreva "tende a" e cite o texto que sustenta a leitura.

**Para comparar**, a base é, nesta ordem: a que a pessoa indicou; o merge-base com a branch principal; o último commit,
se só houver mudança local. Para um período, o último commit anterior a ele.

```bash
git merge-base HEAD origin/main           # confira o nome da branch principal
git log -1 --format=%H --before=midnight  # base de "hoje"
git diff --stat <base>                    # inclui o que ainda não foi commitado
git show <base>:caminho/do/arquivo        # versão antiga, sem trocar de branch
```

Não faça checkout, stash nem reset: pode haver trabalho em andamento.

## 2. Escreva a explicação

A mesma explicação vai para o terminal (a resposta) e para o arquivo (seção 4). A ordem:

1. **Como funciona, em 2 ou 3 frases.** Quem faz o quê, e uma consequência prática que a pessoa não adivinharia ("só lê
   ao ligar: mudou o arquivo, reinicie").
2. **A ordem em que acontece**, num bloco `text` numerado: um passo por linha, com o arquivo de código que age, o que
   ele lê e o que guarda ou passa adiante. Depois do bloco, o que muda quando falta algo ("se `CUSTOMER` estiver vazio,
   o passo 2 abre `fieldstone.json`").
3. **O que tem em cada peça**, um `###` por peça, na ordem em que ela entra no fluxo:
   - Uma frase: o que ela é e quem a lê.
   - **O exemplo mínimo que funciona**, num bloco com a linguagem certa (`json`, `text`, `bash`). Copie do repositório
     e corte até o mínimo; se cortou, diga o que o arquivo real tem a mais ("o arquivo real lista as 8 tarefas").
   - **Uma tabela `Campo | Para que serve`**, com obrigatório ou opcional, e o que acontece se errar. Um campo opcional
     ganha um exemplo de uso real ("o Harbor Dental usa só para trocar o modelo do chat").
   - Quando os valores possíveis são poucos, liste todos, um por linha, com o que cada um faz.
   - Peças que se parecem (2 arquivos de regras, 2 rotas irmãs) ganham a diferença dita: qual responde o quê, e qual
     vem primeiro.
4. **Quando ele usa cada caminho**, se o fluxo se divide: uma linha por caminho, com o que decide, o que o separa dos
   outros e um exemplo entre aspas curvas.
5. **O resumo numa tabela**: uma linha por peça, com `Peça | Quem lê | Quando | Obrigatório?` (ou as colunas que
   resumem este fluxo).
6. **O desenho**, só se ajudar (seção 3).

Regras do texto:

- Frases curtas, uma ideia em cada. Todo código, sigla ou nome técnico leva o significado na mesma linha: "perguntou
  demais (429)", "`small` é o modelo pequeno e barato".
- Mostre antes de descrever: um trecho de 5 linhas do arquivo real explica mais que um parágrafo sobre ele.
- Um exemplo que atravessa tudo, com nomes reais do projeto (um cliente, um ticket, um comando), é melhor que vários
  soltos.
- Nomeie o padrão quando houver (RAG, fila, cache, fallback, webhook) e diga em que ele difere do comum.
- Corte o que não ajuda a entender, decidir ou explicar.

## 3. O desenho, quando ajuda

Desenhe quando o fluxo **se divide** (o código ou o modelo escolhe um caminho) ou quando **várias partes conversam** e o
bloco `text` numerado não deixa isso claro. Um fluxo que é uma sequência de leituras não precisa de desenho: a lista
numerada já é o desenho. No antes/depois, desenhe se a forma do fluxo mudou; se só o interior de uma peça mudou, diga
isso em uma frase.

Use Mermaid `flowchart TD`, com até 8 caixas:

```
flowchart TD
  entrada["<b>A pergunta chega</b><br/>api/chat.ts"]
  agente{{"<b>O modelo escolhe a busca</b><br/>agents/chat-agent.ts"}}
  rag["<b>Busca por significado (RAG)</b><br/>tools/vector-search.ts"]
  exata["NOVO<br/><b>Busca por palavra exata</b><br/>tools/file-search.ts"]
  entrada --> agente
  agente -.->|"pergunta aberta<br/>“posso cancelar antes?”"| rag
  agente -.->|"cita um termo exato<br/>“cláusula 7”"| exata
  class exata novo
  classDef novo fill:#e6f6eb,stroke:#2b8a4b,stroke-width:2px
  classDef mudou fill:#fff3d6,stroke:#b7791f,stroke-width:2px
  classDef saiu fill:#fdeaea,stroke:#c0392b,stroke-width:2px
```

- Cada caixa diz o que acontece, em negrito, com o arquivo embaixo.
- Formas: `{{ }}` quando o modelo decide, `{ }` quando o código decide, `[( )]` para dados, `[ ]` para o resto.
- Setas: `-->` quando o código chama, `-.->` quando o modelo escolhe, `--x` com "não confirmado". A seta que sai de uma
  decisão diz quando aquele caminho é usado, com um exemplo curto entre aspas curvas.
- Selos `NOVO` e `MUDOU` no "depois", `SAIU` no "antes"; no antes/depois, os mesmos ids na mesma ordem.
- Texto entre aspas retas, e aspas curvas dentro dele, também em código: `modelFor(“chat”)`. Não comece um texto com
  `+`, `-`, `*` ou número com ponto. Não use `end` como id.
- Nada de entidade HTML (`&quot;`, `&lt;`, `&gt;`, `&amp;`) nem de `<` e `>` soltos num rótulo: o GitHub converte a
  entidade antes de o Mermaid ler, e uma aspa reta fecha o texto no meio ("Parse error"). Para um marcador, use `‹id›`;
  para "e", escreva a palavra. Só `<br/>` e `<b>` ficam.
- Embaixo, uma linha de legenda com só as setas que aparecem.

No terminal, que não desenha Mermaid, o desenho vira o bloco `text` da ordem em que acontece, com `├──▶` onde o código
divide e `┄┄▶` onde o modelo escolhe, cada seta com seu exemplo. Até 100 colunas.

## 4. Entregue

**No terminal:** a explicação da seção 2, inteira. Ela é a resposta, não um resumo dela. No fim, o caminho do arquivo e
uma pergunta só, se houver algo a oferecer (criar um exemplo, gerar o HTML).

**No repositório:** a mesma explicação em `docs/workflow-map/<pasta>/AAAA-MM-DD-nome-do-fluxo.md`. A pasta é `dia-<n>`
quando o fluxo é de um dia do curso; senão, o tema em kebab-case (`chat`, `regras`). Na pasta, um `README.md` de índice:
um título, 1 ou 2 frases sobre o que os mapas têm em comum, uma linha por mapa (link e o que mostra) e o commit de base;
se já existir, acrescente a linha.

O arquivo tem um `# Título` e, depois das partes da seção 2, mais três:

- **`## Se você mexer`**: o que acontece ao mudar cada peça (dá erro na hora, quebra no build, ou muda calado).
- **`## Se alguém te perguntar`**: 2 a 4 frases prontas para falar em voz alta, numa citação.
- **`## Detalhes técnicos`**: uma tabela `Passo | Onde` com `arquivo:linha`, os pontos de atenção e o commit de base.

Rode `npx prettier --write` nos arquivos. Não faça commit sem a pessoa pedir: o mapa entra por um PR, como qualquer
documento. Página HTML só se a pessoa pedir: o mesmo conteúdo, em `.workflow-map/AAAA-MM-DD-nome-do-fluxo.html`, fora do
git.

Se já existir um mapa do mesmo fluxo em `docs/workflow-map/`, parta dele: use o commit de base anotado nos detalhes,
releia só o que mudou desde então e atualize o mesmo arquivo.

## 5. Confira antes de entregar

- Cada exemplo mínimo passa no esquema que o lê: os campos obrigatórios estão lá, e nenhum campo inventado. Se der,
  rode o parser ou o teste com ele.
- Cada `arquivo:linha` dos detalhes mostra o que você disse. Cada "quem lê" e cada "quando" foram lidos no código.
- Os exemplos de "quando usa" batem com a condição do código ou com o texto que o modelo lê.
- Nenhuma mudança relevante do diff ficou de fora. Não invente o motivo de uma mudança: se o commit, o ticket ou a spec
  não disserem, conte só o efeito.
- Releia como quem nunca viu o código: todo termo tem o significado ao lado, e peças parecidas têm a diferença dita?
- Se houver desenho, renderize como o GitHub vê: converta as entidades HTML do bloco antes
  (`python3 -c "import html,sys;print(html.unescape(sys.stdin.read()))"`) e rode
  `npx -y @mermaid-js/mermaid-cli@11 -i mapa.mmd -o mapa.png` (se ele não achar um navegador, passe `-p` com um JSON
  `{"executablePath": "<caminho do Chrome>"}`). Olhe a imagem: um erro de sintaxe estraga o desenho inteiro.
