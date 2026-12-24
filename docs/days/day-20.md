# Dia 20: o design da metade do curso

## O que o curso pedia

Na metade do curso, o pedido era documentar o WorkBot como ele está: o que roda, onde fica o estado, qual modelo faz o quê, e por quê.
A entrega: `docs/architecture.md` (2-3 páginas, com diagrama Mermaid, tabela de agentes, fluxos de dados, escolhas, tradeoffs e lacunas), e, para um de três briefs de startup, um documento de design com 5 features de IA priorizadas, um MVP e o plano de um pitch de 5 minutos.
O teste: alguém (ou um agente) deve responder perguntas sobre o sistema só com o texto.
Escrevemos os dois documentos, escolhemos a plataforma de suporte, e um agente com só a arquitetura respondeu certo as 4 perguntas do curso.

> **17 de dez.** · PRs [#152](https://github.com/arthurjansen-plank/plank-fde-training/pull/152)–[#154](https://github.com/arthurjansen-plank/plank-fde-training/pull/154) · Linear WB-86 a WB-88
>
> Nenhuma feature nova hoje. O WorkBot agora tem um documento que explica como as partes
> se encaixam, e as mesmas partes viraram um design, um plano e um pitch para uma loja
> online que quer 80% das respostas de suporte automatizadas.

**Sumário**

1. [O que escrevemos](#1-o-que-escrevemos)
2. [A arquitetura do WorkBot (WB-86)](#2-a-arquitetura-do-workbot-wb-86)
3. [A plataforma de suporte (WB-87)](#3-a-plataforma-de-suporte-wb-87)
4. [O plano e o pitch (WB-88)](#4-o-plano-e-o-pitch-wb-88)
5. [O que as revisões encontraram](#5-o-que-as-revisões-encontraram)
6. [O que aprendemos](#6-o-que-aprendemos)
7. [Em aberto](#7-em-aberto)

---

## 1. O que escrevemos

| Documento                                        | Para quem                                       | Ticket       |
| ------------------------------------------------ | ----------------------------------------------- | ------------ |
| [`docs/architecture.md`](../architecture.md)     | O engenheiro que vai mudar o WorkBot em seguida | WB-86        |
| [`docs/design/brief-a.md`](../design/brief-a.md) | O fundador da loja e seus engenheiros           | WB-87, WB-88 |

---

## 2. A arquitetura do WorkBot (WB-86)

Um diagrama, os agentes e o que encerra cada execução, os dados, o caminho de uma mensagem
do chat e de um documento, 6 tradeoffs, e o que acontece quando cada parte falha.

- **O WorkBot é um híbrido:** o chat é um agente com ferramentas, o analista de pesquisa
  delega para 2 especialistas, e os documentos passam por um workflow fixo.
- **O provedor de modelo não tem fallback.** É a maior lacuna depois do login.
- **Testado, não suposto:** com o banco inacessível, o chat ainda respondeu em
  0.9 s, sem memória.

Um agente que recebeu só este arquivo respondeu certo as 4 perguntas do curso.

---

## 3. A plataforma de suporte (WB-87)

O brief: 10,000 tickets por dia, 80% das respostas automatizadas, qualidade mantida.

- **3 workflows** (resolver, escalar, aprender) e **4 agentes** (triagem, resolvedor,
  executor, juiz). Só o resolvedor escolhe os próprios passos.
- **A IA propõe, o código decide.** Reembolsos, o limite de aprovação e a barra de
  confiança são regras no código.
- **Um tipo de ticket ganha respostas automáticas** com 300 rascunhos seguidos e nenhum
  errado. Um tipo que erra de verdade 1% das vezes só passa nisso 4.9% das vezes.

---

## 4. O plano e o pitch (WB-88)

5 features em 8 semanas; as 3 primeiras são a primeira versão. O pitch tem 6 partes e
300 segundos, cerca de 107 palavras por minuto.

| Caso                                                   | Custo de IA por dia |
| ------------------------------------------------------ | ------------------- |
| Como suposto: 20% de tickets difíceis, 1 mensagem cada | $98                 |
| 35% de tickets difíceis                                | $163                |
| 2 mensagens por ticket                                 | $196                |
| Os dois                                                | $326                |

O orçamento é $250, então o último caso passa dele, e o documento diz isso. São
estimativas a partir de contagens de tokens supostas, não medições.

---

## 5. O que as revisões encontraram

Agentes que leram só o documento, no papel de CTO da loja e de fundador. Os
revisores de código não rodaram, porque nenhum código mudou, e o Codex estava sem cota.

| Onde           | Achado                                                                             | Resultado                                          |
| -------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------- |
| #152           | Ninguém sabia dizer quem são os revisores, nem o que quebra se o Postgres falhar   | Esclarecido                                        |
| #153, rodada 1 | A segunda mensagem de um cliente era descartada como duplicada                     | Corrigido: as respostas têm chave por mensagem     |
| #153, rodada 1 | Uma caixa de email roubada poderia redirecionar uma encomenda                      | Corrigido: uma troca de endereço espera uma pessoa |
| #153, rodada 2 | Essa correção deixava uma segunda mensagem reembolsar a mesma devolução duas vezes | Corrigido: as ações têm chave por linha do pedido  |
| #154           | O plano precisava de mais horas de conferência do que pedia                        | Corrigido: o pedido diz quantas                    |
| #154           | "$440 with the large model" usava contagens diferentes das da tabela               | Corrigido: cerca de $290                           |

As últimas correções do #153 e do #154 não foram revisadas de novo.

Testes: **990**, os mesmos do Dia 19.

---

## 6. O que aprendemos

- **Entregue o documento a alguém que não tem mais nada.** Essa pessoa acha as lacunas que o
  autor preenche sem perceber.
- **Uma correção também precisa de revisão.** O pior achado da rodada 2 veio da correção da rodada 1.
- **Diga o que o código não pode prometer.** "Sempre vai para uma pessoa" é falso quando um modelo
  decide do que se trata a mensagem.
- **Faça a conta da afirmação.** Os $440 pareciam certos até serem contados como na tabela.
- **80% é uma meta, não uma data.** Com a divisão suposta, só os tickets simples ficam
  abaixo disso.

---

## 7. Em aberto

- **O pitch ainda não foi apresentado em voz alta.** O tempo dele vem de uma contagem de palavras.
- **O design está no papel.** A divisão de tickets, as contagens de tokens e os limites precisam dos
  tickets reais da loja.
- **As lacunas do WorkBot,** na ordem em que devem entrar: login, uma cadeia de fallback, um circuit
  breaker, um rate limit compartilhado, transcrições, um cache de respostas.
- **O Dia 40** relê os dois documentos.
