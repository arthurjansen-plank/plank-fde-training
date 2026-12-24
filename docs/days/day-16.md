# Dia 16: um intérprete de voz e um intérprete de vídeo

## O que o curso pedia

O curso pedia que o WorkBot, que até então só aceitava texto, passasse a receber voz e vídeo.
A entrega: uma linha de voz em `/voice`, onde quem liga descreve um problema, o WorkBot faz até 2 perguntas e para de falar quando é interrompido;
e um pipeline de vídeo que corta uma gravação em frames, descreve cada um com um modelo de visão e monta uma linha do tempo, anexada à página de um pedido, com uma caixa de perguntas.
Construímos as duas partes: `/voice` registra o pedido pela intake do Dia 12, e **Attach a recording** na página do pedido gera a linha do tempo e responde perguntas com o tempo.

> **15 de dez.** · PRs [#129](https://github.com/arthurjansen-plank/plank-fde-training/pull/129)–[#132](https://github.com/arthurjansen-plank/plank-fde-training/pull/132) · Linear WB-70 a WB-73
>
> Construímos **2 intérpretes**. O **intérprete de voz** transforma fala em
> conversa: ouve quem liga, responde em voz alta e registra um pedido.
> O **intérprete de vídeo** transforma uma gravação em palavras: uma linha do
> tempo do que acontece, e respostas a perguntas sobre ela, cada uma com um tempo.
>
> O WorkBot aprende a **ouvir, falar e assistir**. Quem liga descreve um
> problema em voz alta em `/voice`; o WorkBot faz no máximo 2 perguntas, pode ser
> **interrompido no meio da frase** e registra o pedido pela intake do Dia 12.
> Uma gravação é cortada em **frames pelo ffmpeg**, descrita pelo modelo pequeno
> e transformada numa **linha do tempo** que responde perguntas com um tempo.
> Na página de um pedido, **Attach a recording** faz isso para o ticket.

**Sumário**

1. [A ideia em um minuto](#1-a-ideia-em-um-minuto)
2. [Como as partes se encaixam](#2-como-as-partes-se-encaixam)
3. [Intérprete de voz, passo 1: a chamada como máquina de estados (WB-70)](#3-intérprete-de-voz-passo-1-a-chamada-como-máquina-de-estados-wb-70)
4. [Intérprete de voz, passo 2: a linha de voz (WB-71)](#4-intérprete-de-voz-passo-2-a-linha-de-voz-wb-71)
5. [Intérprete de vídeo, passo 1: uma gravação, frame a frame (WB-72)](#5-intérprete-de-vídeo-passo-1-uma-gravação-frame-a-frame-wb-72)
6. [Intérprete de vídeo, passo 2: gravações no pedido (WB-73)](#6-intérprete-de-vídeo-passo-2-gravações-no-pedido-wb-73)
7. [O que as execuções reais e o Codex encontraram](#7-o-que-as-execuções-reais-e-o-codex-encontraram)
8. [Como rodar, testar e mudar](#8-como-rodar-testar-e-mudar)
9. [O que aprendemos](#9-o-que-aprendemos)
10. [Em aberto](#10-em-aberto)
11. [Mapa de arquivos](#11-mapa-de-arquivos)

---

## 1. A ideia em um minuto

| Intérprete | Recebe                     | Devolve                                                       | Onde                              | Tickets      |
| ---------- | -------------------------- | ------------------------------------------------------------- | --------------------------------- | ------------ |
| **Voz**    | Alguém falando             | Perguntas faladas, depois um pedido registrado (time, título) | `/voice`, `POST /api/voice`       | WB-70, WB-71 |
| **Vídeo**  | Uma gravação (MP4, MOV, …) | Uma linha do tempo em trechos m:ss, e respostas com o tempo   | `npm run video`, `/requests/<id>` | WB-72, WB-73 |

Os dois funcionam do mesmo jeito: transformam a entrada no que um modelo lê.

| Entrada     | O que um modelo consegue ler  | O que transforma nisso                                              |
| ----------- | ----------------------------- | ------------------------------------------------------------------- |
| Uma voz     | Texto                         | O reconhecimento de fala do navegador (e a síntese, na volta)       |
| Um vídeo    | Imagens paradas               | ffmpeg: 1 frame a cada 2 segundos, no máximo 1024×1024              |
| Muitos PNGs | Notas com seus tempos         | O modelo pequeno, 8 frames por chamada                              |
| Notas       | Uma linha do tempo, respostas | Uma segunda chamada (trechos m:ss), depois perguntas sobre as notas |

Nenhum dos dois é mágica nova de modelo: cada um transforma a entrada no que um
modelo já lê, e depois reaproveita o que o WorkBot tem (intake, `Output.object`, Server Actions).

---

## 2. Como as partes se encaixam

```mermaid
flowchart LR
  subgraph Voice["Voice interpreter: /voice"]
    M["microphone → Listener"] --> R["next(voice, event)"]
    R -->|thinking| API["POST /api/voice"]
    API --> VT["voiceTurn: ask (≤ 2) or file"]
    VT -->|done| I["intake → requests"]
    VT --> R
    R -->|speaking| S["Speaker (cancelled on cut-in)"]
  end
  subgraph Video["Video interpreter: recordings"]
    F["video"] --> X["extractFrames (ffmpeg)"]
    X --> D["describeFrames (8 a call)"]
    D --> T["summarize → timeline"]
    D --> Q["askRecording (with the time)"]
    T --> DB[("recordings → /requests/&lt;id&gt;")]
  end
```

---

## 3. Intérprete de voz, passo 1: a chamada como máquina de estados (WB-70)

`src/lib/voice-model.ts` guarda as regras da conversa num único reducer
puro, `next(voice, event)`, sem nenhum objeto do navegador:

| Estado      | Evento              | Próximo estado | O que muda                   |
| ----------- | ------------------- | -------------- | ---------------------------- |
| `idle`      | `start`             | `listening`    | Uma nova transcrição         |
| `listening` | `heard` (não final) | `listening`    | `interim` mostra as palavras |
| `listening` | `heard` (final)     | `thinking`     | Um turno de quem liga        |
| `thinking`  | `reply`             | `speaking`     | Um turno do WorkBot          |
| `speaking`  | `spoken`            | `listening`    |                              |
| `speaking`  | `heard`             | como listening | **A interrupção**            |
| qualquer    | `stop`              | `idle`         | Os turnos ficam              |

A interrupção é **um único ramo**: `heard` durante `speaking` é tratado como
se fosse `listening`. A página roda os efeitos colaterais quando o estado muda, então
sair de `speaking` é o que cancela a fala.

---

## 4. Intérprete de voz, passo 2: a linha de voz (WB-71)

- **Fala atrás de 2 interfaces.** `Listener { start(on), stop() }` e
  `Speaker { speak(text), stop() }`, implementadas pela Web Speech API
  (`webSpeechListener`, `webSpeechSpeaker`). Deepgram, Cartesia ou
  ElevenLabs poderiam implementar qualquer uma. O reconhecedor reinicia no `end` até
  a chamada parar, e desiste num erro fatal (microfone recusado, sem áudio,
  serviço do Chrome inacessível), o que troca para a **caixa de digitação**.
- **Os efeitos seguem o estado.** `thinking` envia os turnos para `/api/voice`
  (abortado se quem liga desligar); `speaking` fala a última linha, e
  o cleanup dele cancela a fala.
- **Proteção contra eco.** Sem fones, o reconhecedor ouve o próprio WorkBot.
  `isEcho(heard, line)` ignora uma sequência de palavras da linha sendo falada.
- **`voiceTurn(turns, model)`** no modelo pequeno devolve `say` (≤ 300
  caracteres) e `done`. Depois de 2 perguntas, registra sem perguntar ao
  modelo; **só as palavras de quem liga** vão para a intake, e a última linha diz
  o time e o título.
- **`POST /api/voice`** é público: limite de 32 KB no corpo, o rate limit do chat
  (429 com `Retry-After`), turnos que precisam alternar, começando e terminando
  com quem liga. Um pedido registrado é rastreado com o novo canal `voice`.

No Chrome (fala simulada na página, todo o resto real):

| Passo                    | Resultado                                                                        |
| ------------------------ | -------------------------------------------------------------------------------- |
| Iniciar a chamada        | Ouvindo; a forma de onda desenhou 6 imagens diferentes em 3 s                    |
| Primeira linha           | "Is anyone blocked from working, or is there a deadline coming up soon?"         |
| Interromper ("it's the") | Ouvindo na hora, fala cancelada, as palavras no balão provisório tracejado       |
| Depois de 2 perguntas    | Registrado: "HP LaserJet by finance desks prints blank pages…", Operations, High |
| Sem serviços de fala     | A mesma chamada, digitada, registrou o pedido da impressora de etiquetas Zebra   |

O teste ao vivo registrou a impressora do financeiro como aberta, prioridade alta, por $0.0004.

---

## 5. Intérprete de vídeo, passo 1: uma gravação, frame a frame (WB-72)

- **`extractFrames(file, { every = 2, limit = 60 })`** roda o ffmpeg com
  `fps=1/every` e uma escala que cabe em 1024×1024, escrevendo PNGs na saída
  padrão (`image2pipe`): nada toca o disco. **`splitPngs`** corta o
  stream lendo os chunks de cada PNG até o `IEND`, o que não se engana com
  a assinatura de 8 bytes aparecendo dentro de dados comprimidos.
- **`describeFrames`** envia 8 frames por chamada, **cada imagem logo depois de
  uma parte de texto com seu tempo**, para o modelo conseguir distingui-las e dizer o que
  mudou. Um frame pulado mantém seu tempo ("(not described)").
- **`summarize`** junta frames que mostram a mesma coisa em trechos m:ss,
  limitados à duração da gravação; **`askRecording`** responde só a partir das notas,
  com o tempo, ou diz que as notas não mostram aquilo.
- **`npm run video <file> [-- --every n --ask "…"]`** imprime tudo, com
  tokens e dólares. A CI instala o ffmpeg: os testes rodam o ffmpeg real.

```text
$ npm run video walk.mp4 -- --ask "What did the second scene say?"
6 frames from 0:12 (1 every 2 s)

0:00-0:04: Blue title card reads "ALPHA" with "Scene 1" beneath it.
0:04-0:08: Green title card reads "BRAVO" with "Scene 2" beneath it.
0:08-0:12: Red title card reads "CHARLIE" with "Scene 3" beneath it.

Q: What did the second scene say?
A: At 0:04, the second scene's title card appeared: a green background reading "BRAVO" …
6553 in / 586 out, $0.0009
```

`walk.mp4` vem de `src/test/labeled-video.ts`: o Chrome desenha cada slide,
o ffmpeg junta. O teste ao vivo usa a mesma gravação ($0.0010).

---

## 6. Intérprete de vídeo, passo 2: gravações no pedido (WB-73)

- **A tabela `recordings`** guarda o que o vídeo virou (`scenes`, uma nota
  por frame; `summary`, os trechos), nunca o vídeo. As perguntas leem as
  notas, então um vídeo é lido uma vez só.
- **`attachRecording`** confere o arquivo (vídeo, ≤ 50 MB), grava numa
  pasta `mkdtemp`, lê, salva, rastreia `recording_attached` e chama
  `refresh()`. Um **`finally` remove a pasta**, dando certo ou não.
- **`askAboutRecording`** devolve `{ question, answer }` para o
  `useActionState`.
- **Limites por pedido:** 3 gravações e 20 perguntas por hora, com uma
  mensagem quando um deles recusa.
- **`PendingButton`** (desabilitado, spinner, rótulo de ocupado) substitui o botão
  Investigate do Dia 15 e serve Attach e Ask. O botão de upload abre um
  input de arquivo escondido; escolher um arquivo envia o formulário.
- **50 MB em dois lugares:** `serverActions.bodySizeLimit` e
  `proxyClientMaxBodySize`, porque o `proxy.ts` roda na página do pedido e,
  por padrão, mantém só os primeiros 10 MB de um corpo.

No Chrome, tudo real:

| Passo                    | Resultado                                                                   |
| ------------------------ | --------------------------------------------------------------------------- |
| Escolher `walk.mp4`      | O botão desabilitado com "Reading the recording…"                           |
| 4.4 s depois             | 0:12 · 6 frames · `0:00–0:04` ALPHA, `0:04–0:08` BRAVO, `0:08–0:12` CHARLIE |
| Perguntar sobre a cena 2 | "At 0:04, the second scene's title card read "BRAVO"…"                      |
| Um `notes.txt`           | "notes.txt isn't a video. Attach an MP4, MOV or WebM file."                 |
| Um vídeo de 19.8 MB      | Lido inteiro em 11.6 s: 0:20, 10 frames                                     |

---

## 7. O que as execuções reais e o Codex encontraram

| Onde        | Achado                                                                               | Resultado                                                         |
| ----------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| Chrome      | O botão Start/End animava a cor ao trocar                                            | Corrigido: 2 botões com key                                       |
| Chrome      | Um serviço de reconhecimento com falha (`network`) reiniciava para sempre            | Corrigido: erro fatal, a caixa de digitação assume                |
| `check`     | O x264 em todos os núcleos estourou o tempo de 7 testes sem relação                  | Corrigido: o teste codifica em 1 thread, `ultrafast`              |
| Next.js     | Um arquivo `"use server"` só pode exportar funções async                             | Os limites ficam como constantes privadas                         |
| #130, Codex | A forma de onda reabria o microfone a cada render (P2)                               | Corrigido: 5 chamadas a `getUserMedia` para 4 resultados, agora 1 |
| #130, Codex | Texto digitado a partir de idle é descartado (P1)                                    | Refutado no Chrome                                                |
| #130, Codex | O limite compartilhado do chat pode cortar uma chamada (P1)                          | Mantido: uma chamada são 3 requisições contra 10 por minuto       |
| #131, Codex | Turnos inventados do WorkBot pulam as perguntas (P1)                                 | Corrigido: os turnos precisam alternar                            |
| #131, Codex | Rejeição de `getUserMedia` sem tratamento (P2)                                       | Já tinha um `catch`; corrigido o caso sem `mediaDevices`          |
| #132, Codex | Tempo e memória do ffmpeg sem limite (P1, P2)                                        | Corrigido: 120 s, 200 MB de saída, `-t`, 1024×1024                |
| #132, Codex | 3 gravações por pedido no total (P1); turnos forjados; texto vazio de quem liga (P2) | Recusado: o ticket diz por hora; sem ganho; vazio é um 400        |

O merge também ensinou uma: apagar `feature-voice-model` junto com o merge do #129
**fechou** o #130 em vez de mudar a base dele. Subir a branch de volta,
reabrir e apontar para `main` recuperou o PR; #131 e #132 foram movidos
para `main` antes da vez deles.

---

## 8. Como rodar, testar e mudar

- **Voz:** abra `/voice` no Chrome, com fones, e aperte Start the
  call. Sem microfone, digite na caixa.
- **Vídeo:** `brew install ffmpeg`, depois `npm run video <file> -- --ask "…"`.
- **Num pedido:** abra `/requests/<id>`, Attach a recording. Um `next dev`
  rodando precisa reiniciar por causa da nova tabela `recordings` e dos limites de
  50 MB.
- **Testes:** `npm test -- voice video recordings` (o filtro casa com
  caminhos); ao vivo: `npm run test:live -- src/lib/__tests__/voice.live.test.ts`
  e `src/lib/__tests__/video.live.test.ts` (cerca de $0.001 cada).
- **Outro serviço de fala:** um novo `Listener` ou `Speaker`, passado ao
  `VoiceLine` como `makeListener` ou `makeSpeaker`. O reducer não muda.
- **Frames nas mudanças de cena:** troque `fps` por `select='gt(scene,0.3)'` em
  `extractFrames`; o resto do pipeline é igual.

---

## 9. O que aprendemos

- **Coloque as regras onde não há navegador.** Um reducer puro fez da
  interrupção um único ramo testado antes de existir qualquer microfone.
- **Deixe os efeitos seguirem o estado.** Cancelar a fala é um cleanup que roda
  quando o estado sai de `speaking`, não um caso especial.
- **Nunca confie no histórico do cliente.** Uma API sem estado que conta turnos
  precisa pelo menos conferir a ordem deles.
- **Modelos leem imagens, não vídeo.** Amostrar, dimensionar e rotular os
  frames com seus tempos decide o que o modelo consegue dizer.
- **Limite o quanto o arquivo de um estranho pode custar.** Tempo, memória e chamadas: cada
  um precisa do seu limite, e de uma mensagem quando ele diz não.
- **Toda camada tem um limite de tamanho.** O da Server Action e o do proxy
  eram diferentes, e só um upload real acima de 10 MB mostrou isso.
- **Mude a base de uma pilha de PRs antes de fazer o merge.**

---

## 10. Em aberto

- **O ffmpeg não existe nas funções da Vercel**: as gravações funcionam em dev. Um build
  estático do ffmpeg ou um worker as levaria para produção.
- **Um teste com microfone real** ainda precisa ser feito à mão.
- **Os limites são por instância do servidor**, em memória, como os do Investigate.
- **Os serviços de fala do navegador** funcionam melhor no Chrome; outros navegadores
  caem para a digitação.

---

## 11. Mapa de arquivos

| Arquivo                                         | Papel                                                                       |
| ----------------------------------------------- | --------------------------------------------------------------------------- |
| `src/lib/voice-model.ts`                        | `Voice`, `next`, `statusLabel`, `isEcho`                                    |
| `src/lib/voice.ts`                              | `voiceTurn`, `VoiceReply`, `filedLine`, `clip`                              |
| `src/app/api/voice/`                            | `POST /api/voice`: schemas, rota, testes                                    |
| `src/components/voice-line.tsx`                 | `/voice`: `Listener`, `Speaker`, forma de onda, transcrição                 |
| `src/web-speech.d.ts`                           | Tipos para `SpeechRecognition`                                              |
| `src/lib/video.ts`                              | `extractFrames`, `splitPngs`, `describeFrames`, `summarize`, `askRecording` |
| `cli/video.ts`                                  | `npm run video`                                                             |
| `src/test/labeled-video.ts`                     | Uma gravação de teste rotulada, desenhada pelo Chrome                       |
| `src/lib/recordings.ts`                         | `saveRecording`, `listRecordings`, `getRecording`                           |
| `src/app/requests/[id]/actions.ts`              | `attachRecording`, `askAboutRecording`, com seus limites                    |
| `src/app/requests/[id]/recordings-section.tsx`  | A seção Recordings                                                          |
| `src/app/requests/[id]/recording-upload.tsx`    | O input de arquivo escondido que envia ao escolher                          |
| `src/app/requests/[id]/recording-question.tsx`  | A caixa de pergunta e sua resposta                                          |
| `src/components/pending-button.tsx`             | Desabilitado, spinner, rótulo de ocupado (Investigate, Attach, Ask)         |
| `docs/design/*voice-line*.html`, `*recordings*` | Os designs das 2 telas (também no Figma)                                    |
