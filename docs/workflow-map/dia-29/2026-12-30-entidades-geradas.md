# Dia 29: entidades geradas de uma descrição

Um tipo novo de registro (fornecedor, local) deixou de ser escrito à mão em vários arquivos. Agora é um JSON curto em `content/entities/`, e um gerador escreve a tabela, os schemas, a API, a página do admin e o teste.

> **É como** uma planta de casa e a construtora. Você desenha a planta (a descrição); a construtora (o gerador) levanta as paredes sempre do mesmo jeito. Se alguém quebrar uma parede por conta própria, a vistoria (o `--check`) reprova.

## Antes (Dia 28)

```mermaid
flowchart TD
  desc[("<b>Descrição</b><br/>não existia")]
  cmd{"<b>Escrever ou só conferir?</b><br/>não existia"}
  valida["<b>Valida a descrição</b><br/>não existia"]
  gera["<b>Monta os arquivos</b><br/>uma pessoa, à mão"]
  arquivos[("<b>Tabela, schema, rota, página</b><br/>escritos à mão")]
  app["<b>O app usa</b><br/>schema.ts, menu do admin"]
  desc ~~~ cmd
  cmd ~~~ valida
  valida ~~~ gera
  gera --> arquivos
  arquivos --> app
  classDef novo fill:#e6f6eb,stroke:#2b8a4b,stroke-width:2px
  classDef mudou fill:#fff3d6,stroke:#b7791f,stroke-width:2px
  classDef saiu fill:#fdeaea,stroke:#c0392b,stroke-width:2px
```

## Depois (Dia 29)

```mermaid
flowchart TD
  desc[("NOVO<br/><b>Descrição da entidade</b><br/>content/entities/vendor.json")]
  cmd{"NOVO<br/><b>Escrever ou só conferir?</b><br/>cli/generate.ts"}
  valida["NOVO<br/><b>Valida a descrição</b><br/>entity-model.ts"]
  gera["NOVO<br/><b>Monta os arquivos em texto</b><br/>entity-generator.ts"]
  arquivos[("NOVO<br/><b>7 arquivos por entidade + 2 índices</b><br/>src/lib/entities, api, admin")]
  app["MUDOU<br/><b>O app usa</b><br/>schema.ts, menu do admin"]
  desc --> cmd
  cmd --> valida
  valida --> gera
  gera -->|"npm run generate<br/>grava e apaga os órfãos"| arquivos
  gera -->|"--check, dentro do npm run check<br/>só compara; diferença = erro"| arquivos
  arquivos --> app
  class desc,cmd,valida,gera,arquivos novo
  class app mudou
  classDef novo fill:#e6f6eb,stroke:#2b8a4b,stroke-width:2px
  classDef mudou fill:#fff3d6,stroke:#b7791f,stroke-width:2px
  classDef saiu fill:#fdeaea,stroke:#c0392b,stroke-width:2px
```

## Quando ele grava e quando só confere

### npm run generate

**Usa quando** você criou ou mudou uma descrição em `content/entities/`.

- “Quero uma tela de fornecedores”
- “Adicionei o telefone aos locais”

**O que faz:** Gera os 7 arquivos de cada entidade e os 2 índices, formata com o Prettier do repositório, grava o que mudou e **apaga** arquivos gerados que nenhuma descrição pede mais.

**Onde tropeça:** Recusa sobrescrever um arquivo que não tem a 1ª linha de “gerado” (um arquivo escrito à mão no mesmo caminho): pede para renomear a entidade ou mover o arquivo.

### npm run generate -- --check

**Usa quando** roda o `npm run check` (é a 1ª tarefa dele) e o CI.

- “Alguém editou à mão src/app/api/vendors/route.ts”
- “Alguém mudou vendor.json e esqueceu de gerar”

**O que faz:** Gera tudo em memória, compara com o disco e lista o que falta, o que difere e o que sobrou. Não grava nada.

**Onde tropeça:** Qualquer diferença falha o check, até uma correção boa feita à mão: a correção tem que ir para o gerador ou para a descrição.

**Quem decide:** o código, em `cli/generate.ts`: a flag `--check` sim ou não.

**Com base em quê:** o argumento de linha de comando. O `npm run check` chama `generate:check`; você chama `generate` quando muda uma descrição.

**E na dúvida?** Rode `npm run generate` e depois `git diff`: os arquivos gerados mostram exatamente o que a descrição mudou.

## Um exemplo: um campo novo em location.json

1. Você acrescenta `{ "name": "phone", "type": "text", "max": 40 }` em `content/entities/location.json`.
2. `npm run generate`: `entity-model.ts` valida (exige ao menos um campo obrigatório, sem nomes repetidos, padrão de escolha dentro das opções).
3. `entity-generator.ts` remonta `location.sql`, `location.ts` (Zod e consultas), a rota e os tipos da API, a página e as ações do admin, e o teste da rota.
4. `schema.ts` pega a tabela por `TABLES`, e o menu do admin pega a página por `PAGES`, sem mudança à mão.
5. No PR, o check roda `generate --check`: se alguém editar um desses arquivos à mão depois, o check falha.

## Se você mexer

- **Na função:** mudar um template em `entity-generator.ts` muda **todas** as entidades na próxima geração. Sem gerar de novo, o `--check` falha, então não passa calado.
- **No arquivo:** um campo a mais na descrição muda 1 arquivo seu e vários gerados. Editar um gerado à mão **dá erro** no check.
- **Na arquitetura:** a descrição é a fonte da verdade, e o código gerado é um produto dela, versionado no git para ser lido e revisado. O contrário (gerar no build) esconderia o código de quem revisa.

## Se alguém te perguntar

> “No Dia 29, um tipo novo de registro vira um JSON curto em content/entities. O npm run generate escreve a partir dele a tabela, os schemas, a API, a página do admin e um teste. O npm run check roda o mesmo gerador em modo de conferência e falha se algum arquivo gerado foi mexido à mão. Para mudar uma entidade, mude a descrição; para mudar todas, mude o gerador.”

## Detalhes técnicos

| Passo                                                          | Onde                                                                                                                            |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Lê as descrições, uma por arquivo, com o nome igual à entidade | `cli/generate.ts` (`description`, `descriptions`, `run`)                                                                        |
| Valida a descrição                                             | `src/lib/entity-model.ts` (`Entity`)                                                                                            |
| Os 7 arquivos de uma entidade                                  | `src/lib/entity-generator.ts:559` `generate`                                                                                    |
| Os 2 índices (tabelas e páginas)                               | `entity-generator.ts:575` `index`; recusa 2 entidades com o mesmo nome ou plural                                                |
| Grava, apaga órfãos, ou só compara                             | `entity-generator.ts:674` `sync`                                                                                                |
| O app usa                                                      | `src/lib/schema.ts:6` e `:275` (`TABLES`); `src/app/admin/admin-nav.tsx:7` e `:20` (`PAGES`)                                    |
| No check                                                       | `package.json`: `check` = `turbo run generate:check lint format:check typecheck test build`; entradas da tarefa em `turbo.json` |

**Mudanças internas:** 2 entidades existem só por descrição: `vendor.json` e `location.json` (WB-176, #430). As rotas geradas ficam em `/api/<plural>` e as páginas em `/admin/<plural>`.

**O check como grafo de tarefas (WB-169):** o `npm run check` agora passa pelo Turborepo, que roda em paralelo as tarefas independentes e pula as que não mudaram (cache por entradas e pelas variáveis `CUSTOMER`, `ROUTES` e `OUTAGE`). O `build` espera o `typecheck`.

Base da comparação: `48c9ea1` (fim do Dia 28, merge do diário). Depois: `876262b` (`main` em 30/12, com o diário do Dia 29; WB-168 a WB-177).
