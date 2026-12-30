# Dia 29: A configuração como o comportamento

## O que o curso pedia

O curso pedia que o comportamento de WorkBot morasse em configuração, e o código só a interpretasse: configurações em
níveis com uma ordem de precedência só, uma linguagem pequena para as regras, com gramática, que uma pessoa lê num diff
e um modelo consegue escrever; um gerador que transforma a descrição curta de um registro em tabela, rota, página e
teste; e a checagem rodando como um grafo de tarefas com cache. No fim, um documento de como fazer e uma decisão
registrada.

> **29–30 de dez** · PRs [#415](https://github.com/arthurjansen-plank/plank-fde-training/pull/415)–[#437](https://github.com/arthurjansen-plank/plank-fde-training/pull/437) · Linear WB-165 a WB-177
>
> Um segundo cliente, Harbor Dental, subiu com 2 arquivos e nenhuma linha de código: o build com
> `CUSTOMER=harbor-dental` serviu a assistente Pearl, com as equipes da clínica. 37 linhas de descrição viraram 16
> arquivos e 848 linhas de código, e a checagem sem mudança nenhuma volta do cache em 258 ms no CI. D23 registra a
> escolha.

**Conteúdo**

1. [O que construímos](#1-o-que-construímos)
2. [Níveis de configuração (WB-165)](#2-níveis-de-configuração-wb-165)
3. [Uma linguagem para as regras (WB-166, WB-168)](#3-uma-linguagem-para-as-regras-wb-166-wb-168)
4. [Registros a partir de descrições (WB-167)](#4-registros-a-partir-de-descrições-wb-167)
5. [A checagem como grafo de tarefas (WB-169)](#5-a-checagem-como-grafo-de-tarefas-wb-169)
6. [A frota, em ondas](#6-a-frota-em-ondas)
7. [Números](#7-números)
8. [O que aprendemos](#8-o-que-aprendemos)
9. [Em aberto](#9-em-aberto)

---

## 1. O que construímos

| Ticket               | O quê                                                                                               | PRs              |
| -------------------- | --------------------------------------------------------------------------------------------------- | ---------------- |
| WB-165 (WB-171)      | `content/defaults.json`, `src/lib/settings.ts` e `resolve`: padrões, o arquivo do cliente, `ROUTES` | #420             |
| WB-165 (WB-174)      | `request-model.ts` sem o cliente; o nome da assistente e as equipes passados do servidor como props | #429             |
| WB-165 (WB-177)      | `CUSTOMER` escolhe `content/customers/<id>.json`; Harbor Dental com 2 arquivos                      | #431             |
| WB-166 (WB-172, 175) | A gramática em Ohm, `parseRules` e `printRules`, as regras em `.rules`; `content/rules.json` saiu   | #415, #421, #427 |
| WB-168               | `npm run rule`: o modelo propõe uma linha, o parser e um ensaio conferem, uma pessoa aprova         | #437             |
| WB-167 (WB-173, 176) | `entity-model.ts`, `entity-generator.ts`, `npm run generate` e `--check`; fornecedores e locais     | #422, #428, #430 |
| WB-169               | `turbo.json`: 9 tarefas em paralelo, com cache local e no CI                                        | #432             |
| WB-170               | `docs/config.md`, D23, README, os 2 AGENTS, roteamento e camada de dados                            | #436             |

## 2. Níveis de configuração (WB-165)

Uma configuração é lida numa ordem só, escrita uma vez em `resolve(defaults, overrides, routes)`:

| Nível       | Onde                                        | Guarda                                     |
| ----------- | ------------------------------------------- | ------------------------------------------ |
| 1. Produto  | `content/defaults.json`                     | As rotas de cada tarefa e a idade do cache |
| 2. Cliente  | `settings` em `content/customers/<id>.json` | Os mesmos campos, cada um opcional         |
| 3. Ambiente | `ROUTES`                                    | Uma rota na frente, numa implantação       |

O passo mais caro não foi a precedência, foi tirar o cliente do código de cliente. `request-model.ts` importava o
cliente para checar a equipe, e componentes do navegador importavam esse arquivo; um ensaio mostrou umas 40 quebras,
grande demais para um agente, e a mudança foi feita à mão (#429): `requestModel(teams)` monta os esquemas para qualquer
lista de equipes, e as páginas passam o nome da assistente e das equipes como props.

Harbor Dental é o segundo cliente: a assistente Pearl, 3 equipes (recepção, faturamento, clínica), as próprias regras
de roteamento e o modelo grande primeiro no chat. Com `CUSTOMER=harbor-dental npm run build` e `next start`, o título
virou "Pearl", o chat "Ask Pearl…" e a lista de equipes "Front desk". Um teste roda sob `CUSTOMER=harbor-dental` e fica
no CI.

## 3. Uma linguagem para as regras (WB-166, WB-168)

As 6 regras do Dia 28 eram JSON. Agora são linhas:

```
rule route-finance on ticket: route to finance when "invoice", "payment", "refund", "billing"
```

A gramática está em Ohm, com o BNF em `docs/config.md`. Uma tabela impressa e lida de novo é a mesma tabela, e um erro
de digitação para o servidor com linha e coluna ("Line 2, column 11: expected invoice, ticket, or contact"). As 3
regras do produto ficam em `content/rules.rules`; as de roteamento são do cliente, em `<id>.rules` ao lado do arquivo
dele.

Com a gramática, o modelo pode propor uma regra sem perigo: `npm run rule "<frase>"` manda a gramática, os campos, as
equipes e as regras atuais, e recebe uma linha. Se ela não passa no parser, repete um id ou cita uma equipe que o
cliente não tem, volta ao modelo uma vez com o erro. Depois um ensaio aplica a regra sozinha em até 100 registros
guardados e mostra o que mudaria. Nada é escrito sem `--approve`.

## 4. Registros a partir de descrições (WB-167)

`content/entities/vendor.json` tem 19 linhas: nome, plural, rótulo, quem pode criar e os campos, cada um com tipo e
validação. `npm run generate` escreve 8 arquivos por entidade (a tabela, o módulo com Zod e consultas, a rota e os
tipos dela, a página com o formulário e a ação, e um teste da rota) e 2 índices que o schema e a navegação leem. Cada
arquivo começa com "Generated from … Do not edit.", e `npm run generate -- --check` falha numa edição à mão, num arquivo
que falta ou num arquivo sem descrição.

O gerador criava pastas novas, e a frota recusa uma tarefa que cria mais de uma pasta. A divisão foi: F90 fez só o
comando, e uma pessoa rodou o comando e ligou o resultado (#430).

## 5. A checagem como grafo de tarefas (WB-169)

`npm run check` agora é `turbo run` sobre 9 tarefas: as 6 do app (incluindo `generate:check`) e as 3 do site, em
paralelo, com cada build esperando o seu typecheck, porque os dois escrevem `.next`.

| Execução               | Onde     | Tempo  |
| ---------------------- | -------- | ------ |
| Fria                   | CI       | 2m 35s |
| Quente, nada mudou     | CI       | 258 ms |
| Fria                   | Notebook | 45,0 s |
| Quente, nada mudou     | Notebook | 0,32 s |
| A mesma coisa em série | Notebook | 48,3 s |

A comparação fria contra a série no notebook não vale: a carga da máquina estava entre 15 e 86 por processos do macOS,
e duas rodadas frias forçadas estouraram o tempo de 2 testes de banco.

## 6. A frota, em ondas

| Onda | Tarefas       | O que aconteceu                                                                                             |
| ---- | ------------- | ----------------------------------------------------------------------------------------------------------- |
| 1    | F86, F87, F88 | As 3 entraram sozinhas, depois do PR de preparação com `ohm-js`                                             |
| 2    | F89, F90      | Sozinhas; uma queda de rede parou a fila de merge uma vez, e reiniciar terminou                             |
| 3    | F91           | O agente terminou, mas o CI ficou 27 min na fila do GitHub; o runner parou e uma pessoa revisou e fez merge |

De 6 tarefas, 5 entraram sem pessoa, e nenhuma foi revertida. WB-174 e o uso do gerador (#429 a #431) foram feitos por
uma pessoa, porque não cabiam num brief.

## 7. Números

| O quê                         | Valor                                                |
| ----------------------------- | ---------------------------------------------------- |
| Arquivos para um cliente novo | 2 (`<id>.json` e `<id>.rules`), 0 de código          |
| Regras                        | 3 do produto + 3 de roteamento por cliente           |
| Descrição → código gerado     | 37 linhas → 16 arquivos, 848 linhas                  |
| Gerador                       | 725 linhas, o esquema da descrição 145, o comando 89 |
| Checagem                      | CI 2m 35s fria, 258 ms quente (9 de 9 do cache)      |
| Tarefas da frota              | 6 (F86 a F91), 5 sem pessoa, 0 revertidas            |
| Testes                        | 1.474 → 1.603                                        |

## 8. O que aprendemos

- **Um ensaio mede o tamanho de uma tarefa antes do agente.** Tirar o cliente de `request-model.ts` parecia pequeno; o
  ensaio quebrou uns 40 arquivos. Isso virou trabalho de uma pessoa, e não um agente parado no meio.
- **A configuração precisa de um esquema, ou é só código espalhado.** Cada arquivo (`defaults.json`, o cliente, as
  regras, as entidades) é lido por um esquema quando o servidor sobe, e um erro diz o arquivo e o campo. O erro aparece
  no build, não no primeiro pedido.
- **Um teste de documento prende o formato do documento.** O teste que roda os exemplos de `docs/config.md` também
  exigia que ele começasse pela linguagem; ao virar o guia inteiro, o teste caiu. Ele agora pede só a seção.
- **Quem espera o CI precisa distinguir "lento" de "parado".** Todas as execuções, até a da `main`, ficaram na fila do
  GitHub por 27 minutos, com o GitHub dizendo que estava tudo normal. O runner da frota parou depois de 10 rodadas sem
  mudança, como deve.

## 9. Em aberto

- `SAFETY`, no prompt do chat, ainda cita Security e People, as equipes da Fieldstone; mudar exige uma versão nova do
  prompt e uma rodada de eval.
- Uma implantação serve um cliente: banco, base de conhecimento e traces não são separados por cliente.
- O gerador cria e lista; editar e apagar um registro gerado não existem.
- O teste ao vivo de `npm run rule` (o modelo de verdade, menos de US$ 0,01) está no repositório, mas ainda não rodou.
