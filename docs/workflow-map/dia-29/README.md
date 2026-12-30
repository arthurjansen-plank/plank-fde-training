# Dia 29: configuração em vez de código

O Dia 29 tirou do código o que muda de cliente para cliente. São 3 fluxos, um mapa cada.

A ideia é que o código vire uma máquina que interpreta arquivos: um cliente novo, uma regra nova ou um tipo novo de registro passa a ser um arquivo, validado quando o app sobe ou quando o check roda.

1. [O cliente vira um arquivo](2026-12-30-configuracao-do-cliente.md): `CUSTOMER` escolhe `content/customers/<id>.json`, e `resolve()` junta padrão → cliente → `ROUTES`.
2. [As regras viram uma linguagem](2026-12-30-regras-em-linguagem.md): linhas de texto lidas por uma gramática; o motor é o mesmo do Dia 28. O modelo propõe uma regra, e uma pessoa aprova depois de ver o efeito.
3. [Entidades geradas de uma descrição](2026-12-30-entidades-geradas.md): um JSON curto gera tabela, schemas, API, página e teste.

O documento do dia é [`docs/config.md`](../../config.md), e o diário é [`docs/days/day-29.md`](../../days/day-29.md). Os mapas foram feitos com a skill `/workflow-map`.

Base: `48c9ea1` → `876262b`.
