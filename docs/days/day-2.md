# Dia 2: um ciclo de PR cronometrado, testes e ferramentas do Claude Code

## O que o curso pedia

- Dar ao WorkBot rotinas reutilizáveis do Claude Code, para que código novo,
  checagens antes do deploy e formatação não dependam da memória de alguém.
- Entregas: Vitest dentro do check; as skills `/component`, `/api-route` e
  `/pre-deploy`; 3 subagentes revisores atrás de `/pr-review`; um hook que roda
  o Prettier; tudo em `.claude/` e descrito no `AGENTS.md`.
- Fizemos tudo isso e, antes, um script que roda e cronometra o ciclo de PR
  inteiro (`npm run loop`).

4 de dez. · PRs #5–#24

## O que construímos

- **`npm run loop`** (#5): um script roda branch → check → push → PR →
  revisão do Codex → CI → merge, e cronometra cada etapa.
- **Acabamento, pelo ciclo** (#6–#11): página 404, favicon, `robots.txt`,
  metadados das páginas, rodapé e um build do Next.js em cache no CI. Depois,
  os tempos e as regras de aprovação por escrito (#12).
- **Testes** (#13–#17): Vitest com o alias `@/`, testes para `config` e o
  `SiteHeader`, e `npm test` dentro de `npm run check`, para o CI rodá-los.
- **Skills**, comandos do Claude Code que seguem os padrões do projeto:
  - `/component <Name>` (#18): um componente feito com primitivos do shadcn/ui, com teste.
  - `/api-route <name> [methods]` (#19): schemas Zod, handlers que respondem 400
    e testes.
  - `/pre-deploy` (#20): tipos, testes, nenhum `console.log`, toda variável definida.
  - `/pr-review [number]` (#22): roda os agentes de revisão e junta o que encontraram.
- **Agentes de revisão** (#21): `bug-hunter`, `performance-reviewer` e
  `security-reviewer`, um ângulo cada.
- **Um hook** (#23): o Prettier formata cada arquivo que o Claude Code edita.

## Quão rápido é o ciclo?

Cada PR é cronometrado da branch ao merge. A meta do curso é 6 minutos por PR
(10 PRs por hora).

**À mão**: eu digitei cada comando.

| PR  | Mudança            | Tempo |
| --- | ------------------ | ----- |
| #1  | Endpoint de health | 15:47 |
| #2  | Ambiente e commit  | 5:11  |
| #3  | Landing page       | 3:30  |
| #4  | Badge de ambiente  | 6:31  |
|     | **Média**          | 7:45  |

Esses tempos começam no primeiro commit (o horário da branch não foi
registrado), então os tempos reais são um pouco maiores.

**Com o Claude Code**: ele rodou o ciclo inteiro com `npm run loop`, depois do meu ok.

| PR  | Mudança              | Tempo |
| --- | -------------------- | ----- |
| #6  | Página 404           | 0:55  |
| #7  | Favicon              | 0:57  |
| #8  | robots.txt           | 1:10  |
| #9  | Metadados da página  | 0:50  |
| #10 | Rodapé               | 0:58  |
| #11 | Cache de build no CI | 1:07  |
|     | **Média (#6–#10)**   | 0:58  |

O #8 rodou `ship` duas vezes porque a sessão reiniciou. Todas eram mudanças
pequenas, então a maior parte do ganho está nas etapas em volta do código.

Tempo médio por etapa para #6–#10, de `npm run loop -- report`:

| Etapa  | O que acontece                                   | Tempo |
| ------ | ------------------------------------------------ | ----- |
| check  | lint, formatação, tipos e build na minha máquina | 0:05  |
| push   | envia a branch para o GitHub                     | 0:02  |
| pr     | abre o pull request                              | 0:04  |
| review | o Codex revisa o diff                            | 0:09  |
| ci     | espera o GitHub Actions e a Vercel               | 0:17  |
| merge  | merge, apaga a branch, volta para `main`         | 0:07  |
| coding | escrever a mudança, fora das etapas acima        | 0:14  |

Toda etapa já era rápida. A mais lenta, `ci`, é a espera pelo GitHub
Actions (uns 20 a 30 segundos por execução) e pelo deploy na Vercel.

**O que deixou mais rápido**

- **Um script, não sete comandos.** `npm run loop` roda todas as etapas, então
  não se perde tempo digitando comandos nem lembrando o próximo.
- **Problemas pegos cedo.** `npm run check` roda antes do push e a revisão do
  Codex antes do merge, então o CI raramente falha e nada é feito duas vezes.
- **Um build em cache no CI (#11).** O CI guarda `.next/cache` entre execuções,
  então `next build` não começa do zero. Um PR só consegue ler o cache salvo
  pela `main`, então o ganho começa no PR depois do #11.

## O que aprendemos

- **O ganho está em volta do código, não nele.** As mudanças eram pequenas; o
  tempo ia para digitar comandos e lembrar o próximo. Um script tirou isso:
  cerca de 8× mais rápido por PR.
- **Pegue os problemas antes do push.** `npm run check` roda localmente e o
  Codex revisa antes do merge, então o CI raramente falha e nada roda duas vezes.
- **Regras de aprovação ficam por escrito.** O Claude pergunta antes de cada
  commit e só faz merge de um PR aprovado; o `AGENTS.md` diz isso (#12).
- **Um teste precisa poder falhar.** Toda skill termina quebrando um valor que
  o teste checa, vendo-o falhar e restaurando o valor. Um teste que nunca falha
  não prova nada.
- **Escreva o padrão uma vez.** Uma skill transforma "como fazemos uma rota de
  API" em passos que o Claude segue sempre do mesmo jeito, então o código novo
  combina com o antigo.
- **Revisões funcionam melhor divididas por ângulo.** Três revisores estreitos
  (bugs, velocidade, segurança) encontram mais que um amplo, e `/pr-review`
  junta as respostas por severidade.
- **Deixe as ferramentas resolverem o que as pessoas discutem.** O hook do
  Prettier acaba com as discussões de formatação e mantém o `format:check` verde.
- **Chaves de query repetidas se perdem fácil.** `Object.fromEntries` guarda só
  o último `?tag=`; a skill `/api-route` lê todos os valores (#19).

## Em aberto

- Nada bloqueando. O ciclo, as skills e os agentes são usados a partir do Dia 3.
