# Dia 1: o app inicial

## O que o curso pedia

- Montar um ciclo de desenvolvimento, da mudança no código ao PR revisado e ao
  site no ar, que leve minutos. A meta é 10 PRs por hora em features pequenas.
- Criar o WorkBot (Next.js, TypeScript, Tailwind, shadcn/ui), com um script de
  check, CI no GitHub Actions e um `AGENTS.md`, e entregar `/api/health`, uma
  página de configurações e uma landing page pelo ciclo de PR.
- Nós entregamos essas três páginas em 4 PRs, digitados à mão; o ciclo rápido
  veio no Dia 2.

3–4 de dez. · PRs #1–#4 · Linear WB-1 a WB-4

## O que construímos

- **O projeto**: Next.js 16, React 19, TypeScript, Tailwind v4 e shadcn/ui,
  em Node 24, publicado na Vercel. O `AGENTS.md` guarda os comandos e as regras.
- **Configuração** (#1, #2): `src/lib/env.ts` é o único arquivo que lê
  `process.env`; `src/lib/config.ts` transforma isso em configurações tipadas.
- **`/api/health`** (#1, #2): diz que o app está no ar e qual commit está publicado.
- **Landing page** (#3) e **`/settings`** (#4): o ambiente como um badge
  e os últimos deploys da Vercel.

## Números

- 4 PRs, cada um digitado à mão, comando por comando: 7:45 por PR em média
  (15:47, 5:11, 3:30 e 6:31). O Dia 2 mediu e acelerou isso.

## O que aprendemos

- **Este Next.js é mais novo que os exemplos da internet.** Leia a página
  correspondente em `node_modules/next/dist/docs/` antes de escrever código.
- **Uma única porta para o ambiente.** Ler `process.env` só em `env.ts`
  (o ESLint garante isso) mantém os segredos num único lugar revisado.
- **Primeiros PRs pequenos.** Cada feature entrou no seu próprio PR, então
  cada uma pôde ser revisada e publicada sozinha.

## Em aberto

- `/api/health` era pré-renderizado no build, então mostrava o commit do
  build. Encontrado na revisão do Dia 3 e corrigido com `await connection()` (#25).
