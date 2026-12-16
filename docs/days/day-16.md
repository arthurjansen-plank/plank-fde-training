# Day 16: A voice interpreter and a video interpreter

> **Dec 15** · PRs [#129](https://github.com/arthurjansen-plank/plank-fde-training/pull/129)–[#132](https://github.com/arthurjansen-plank/plank-fde-training/pull/132) · Linear WB-70 to WB-73
>
> We built **2 interpreters**. The **voice interpreter** turns speech into a
> conversation: it hears the caller, answers out loud and files a request.
> The **video interpreter** turns a recording into words: a timeline of
> what happens, and answers to questions about it, each with a time.
>
> WorkBot learns to **listen, speak and watch**. A caller describes a
> problem out loud on `/voice`; WorkBot asks at most 2 questions, can be
> **cut off mid-sentence**, and files the request through Day 12's intake.
> A recording is cut into **frames by ffmpeg**, described by the small
> model and turned into a **timeline** that answers questions with a time.
> On a request's page, **Attach a recording** does it for the ticket.

**Contents**

1. [The idea in one minute](#1-the-idea-in-one-minute)
2. [How it fits together](#2-how-it-fits-together)
3. [Voice interpreter, step 1: the call as a state machine (WB-70)](#3-voice-interpreter-step-1-the-call-as-a-state-machine-wb-70)
4. [Voice interpreter, step 2: the voice line (WB-71)](#4-voice-interpreter-step-2-the-voice-line-wb-71)
5. [Video interpreter, step 1: a recording, frame by frame (WB-72)](#5-video-interpreter-step-1-a-recording-frame-by-frame-wb-72)
6. [Video interpreter, step 2: recordings on the request (WB-73)](#6-video-interpreter-step-2-recordings-on-the-request-wb-73)
7. [What the real runs and Codex found](#7-what-the-real-runs-and-codex-found)
8. [How to run it, test it and change it](#8-how-to-run-it-test-it-and-change-it)
9. [What we learned](#9-what-we-learned)
10. [Open](#10-open)
11. [File map](#11-file-map)

---

## 1. The idea in one minute

| Interpreter | Takes in                  | Gives back                                           | Where                             | Tickets      |
| ----------- | ------------------------- | ---------------------------------------------------- | --------------------------------- | ------------ |
| **Voice**   | A caller speaking         | Spoken questions, then a filed request (team, title) | `/voice`, `POST /api/voice`       | WB-70, WB-71 |
| **Video**   | A recording (MP4, MOV, …) | A timeline in m:ss spans, and answers with the time  | `npm run video`, `/requests/<id>` | WB-72, WB-73 |

Both work the same way: turn the input into what a model reads.

| Input     | What a model can read  | What turns it into that                                    |
| --------- | ---------------------- | ---------------------------------------------------------- |
| A voice   | Text                   | The browser's speech recognition (and synthesis, back out) |
| A video   | Still images           | ffmpeg: 1 frame every 2 seconds, at most 1024×1024         |
| Many PNGs | Notes with their times | The small model, 8 frames a call                           |
| Notes     | A timeline, answers    | A second call (m:ss spans), then questions on the notes    |

Neither is new model magic: each turns the input into what a model already
reads, then reuses what WorkBot has (intake, `Output.object`, Server Actions).

---

## 2. How it fits together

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

## 3. Voice interpreter, step 1: the call as a state machine (WB-70)

`src/lib/voice-model.ts` holds the conversation's rules in one pure
reducer, `next(voice, event)`, with no browser objects in it:

| State       | Event               | Next state   | What changes              |
| ----------- | ------------------- | ------------ | ------------------------- |
| `idle`      | `start`             | `listening`  | A new transcript          |
| `listening` | `heard` (not final) | `listening`  | `interim` shows the words |
| `listening` | `heard` (final)     | `thinking`   | A caller turn             |
| `thinking`  | `reply`             | `speaking`   | A WorkBot turn            |
| `speaking`  | `spoken`            | `listening`  |                           |
| `speaking`  | `heard`             | as listening | **The interruption**      |
| any         | `stop`              | `idle`       | The turns stay            |

The interruption is **one branch**: `heard` while `speaking` is handled as
if `listening`. The page runs the side effects when the state changes, so
leaving `speaking` is what cancels the speech.

---

## 4. Voice interpreter, step 2: the voice line (WB-71)

- **Speech behind 2 interfaces.** `Listener { start(on), stop() }` and
  `Speaker { speak(text), stop() }`, filled by the Web Speech API
  (`webSpeechListener`, `webSpeechSpeaker`). Deepgram, Cartesia or
  ElevenLabs could fill either one. The recognizer restarts on `end` until
  the call stops, and gives up on a fatal error (mic refused, no audio,
  Chrome's service unreachable), which switches to the **typed box**.
- **Effects follow the state.** `thinking` posts the turns to `/api/voice`
  (aborted if the caller hangs up); `speaking` speaks the last line, and
  its cleanup cancels it.
- **Echo guard.** Without headphones the recognizer hears WorkBot itself.
  `isEcho(heard, line)` ignores a run of words from the line being spoken.
- **`voiceTurn(turns, model)`** on the small model returns `say` (≤ 300
  characters) and `done`. After 2 questions it files without asking the
  model; the **caller's words only** go to intake, and the last line names
  the team and the title.
- **`POST /api/voice`** is public: a 32 KB body cap, the chat's rate limit
  (429 with `Retry-After`), turns that must alternate, caller first and
  last. A filed request is tracked with the new channel `voice`.

In Chrome (speech faked in the page, everything else real):

| Step                | Result                                                                      |
| ------------------- | --------------------------------------------------------------------------- |
| Start the call      | Listening; the waveform drew 6 different pictures in 3 s                    |
| First line          | "Is anyone blocked from working, or is there a deadline coming up soon?"    |
| Cut in ("it's the") | Listening at once, speech cancelled, the words in the dashed interim bubble |
| After 2 questions   | Filed: "HP LaserJet by finance desks prints blank pages…", Operations, High |
| No speech services  | The same call by typing filed the Zebra label printer request               |

The live test filed the finance printer as open, high priority, for $0.0004.

---

## 5. Video interpreter, step 1: a recording, frame by frame (WB-72)

- **`extractFrames(file, { every = 2, limit = 60 })`** runs ffmpeg with
  `fps=1/every` and a scale that fits 1024×1024, writing PNGs to standard
  output (`image2pipe`): nothing touches the disk. **`splitPngs`** cuts the
  stream by reading each PNG's chunks up to `IEND`, which can't be fooled by
  the 8-byte signature turning up inside compressed data.
- **`describeFrames`** sends 8 frames a call, **each image right after a
  text part with its time**, so the model can tell them apart and say what
  changed. A skipped frame keeps its time ("(not described)").
- **`summarize`** merges frames that show the same thing into m:ss spans,
  held to the recording's length; **`askRecording`** answers from the notes
  only, with the time, or says the notes don't show it.
- **`npm run video <file> [-- --every n --ask "…"]`** prints it all, with
  tokens and dollars. CI installs ffmpeg: the tests run the real one.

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

`walk.mp4` comes from `src/test/labeled-video.ts`: Chrome draws each slide,
ffmpeg joins them. The live test uses the same recording ($0.0010).

---

## 6. Video interpreter, step 2: recordings on the request (WB-73)

- **The `recordings` table** keeps what a video became (`scenes`, one note
  per frame; `summary`, the spans), never the video. Questions read the
  notes, so a video is read once.
- **`attachRecording`** checks the file (video, ≤ 50 MB), writes it to a
  `mkdtemp` folder, reads it, saves, tracks `recording_attached` and calls
  `refresh()`. A **`finally` removes the folder**, success or not.
- **`askAboutRecording`** returns `{ question, answer }` for
  `useActionState`.
- **Caps per request:** 3 recordings and 20 questions an hour, with a
  message when one refuses.
- **`PendingButton`** (disabled, spinner, busy label) replaces Day 15's
  Investigate button and serves Attach and Ask. The upload's button opens a
  hidden file input; choosing a file submits.
- **50 MB in two places:** `serverActions.bodySizeLimit`, and
  `proxyClientMaxBodySize`, because `proxy.ts` runs on the request page and
  keeps only the first 10 MB of a body by default.

In Chrome, everything real:

| Step              | Result                                                                      |
| ----------------- | --------------------------------------------------------------------------- |
| Choose `walk.mp4` | The button disabled with "Reading the recording…"                           |
| 4.4 s later       | 0:12 · 6 frames · `0:00–0:04` ALPHA, `0:04–0:08` BRAVO, `0:08–0:12` CHARLIE |
| Ask about scene 2 | "At 0:04, the second scene's title card read "BRAVO"…"                      |
| A `notes.txt`     | "notes.txt isn't a video. Attach an MP4, MOV or WebM file."                 |
| A 19.8 MB video   | Read whole in 11.6 s: 0:20, 10 frames                                       |

---

## 7. What the real runs and Codex found

| Where       | Finding                                                                    | Outcome                                                    |
| ----------- | -------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Chrome      | The Start/End button animated its colour when it swapped                   | Fixed: 2 keyed buttons                                     |
| Chrome      | A failed recognition service (`network`) restarted forever                 | Fixed: a fatal error, the typed box takes over             |
| `check`     | x264 on every core timed out 7 unrelated tests                             | Fixed: the test encodes on 1 thread, `ultrafast`           |
| Next.js     | A `"use server"` file may only export async functions                      | The caps stay private constants                            |
| #130, Codex | The waveform reopened the microphone on every render (P2)                  | Fixed: 5 `getUserMedia` calls for 4 results, now 1         |
| #130, Codex | Typed input from idle is dropped (P1)                                      | Disproved in Chrome                                        |
| #130, Codex | The shared chat limit can cut a call short (P1)                            | Kept: a call is 3 requests against 10 a minute             |
| #131, Codex | Made-up WorkBot turns skip the questions (P1)                              | Fixed: turns must alternate                                |
| #131, Codex | `getUserMedia` rejection unhandled (P2)                                    | It had a `catch`; fixed the missing `mediaDevices` case    |
| #132, Codex | ffmpeg time and memory unbounded (P1, P2)                                  | Fixed: 120 s, 200 MB of output, `-t`, 1024×1024            |
| #132, Codex | 3 recordings per request in all (P1); forged turns; empty caller text (P2) | Declined: the ticket says an hour; no gain; blank is a 400 |

The merge also taught one: deleting `feature-voice-model` with #129's merge
**closed** #130 instead of retargeting it. Pushing the branch back,
reopening and pointing it at `main` recovered it; #131 and #132 were moved
to `main` before their turn.

---

## 8. How to run it, test it and change it

- **Voice:** open `/voice` in Chrome, with headphones, and press Start the
  call. Without a microphone, type in the box.
- **Video:** `brew install ffmpeg`, then `npm run video <file> -- --ask "…"`.
- **On a request:** open `/requests/<id>`, Attach a recording. A running
  `next dev` needs a restart for the new `recordings` table and the 50 MB
  limits.
- **Tests:** `npm test -- voice video recordings` (the filter matches
  paths); live: `npm run test:live -- src/lib/__tests__/voice.live.test.ts`
  and `src/lib/__tests__/video.live.test.ts` (about $0.001 each).
- **Another speech service:** a new `Listener` or `Speaker`, passed to
  `VoiceLine` as `makeListener` or `makeSpeaker`. The reducer doesn't change.
- **Frames at scene changes:** swap `fps` for `select='gt(scene,0.3)'` in
  `extractFrames`; the rest of the pipeline is the same.

---

## 9. What we learned

- **Put the rules where no browser is.** A pure reducer made the
  interruption a single tested branch before any microphone existed.
- **Let effects follow state.** Cancelling speech is a cleanup that runs
  when the state leaves `speaking`, not a special case.
- **Never trust the client's history.** A stateless API that counts turns
  must at least check their order.
- **Models read pictures, not video.** Sampling, sizing and labelling the
  frames with their times decides what the model can say.
- **Bound what a stranger's file can cost.** Time, memory and calls: each
  needs its own limit, and a message when it says no.
- **Every layer has a size limit.** The Server Action's and the proxy's
  differed, and only a real upload over 10 MB showed it.
- **Retarget a stack before merging it.**

---

## 10. Open

- **ffmpeg isn't on Vercel's functions**: recordings work in dev. A static
  ffmpeg build or a worker would carry them to production.
- **A real microphone test** remains to be done by hand.
- **The caps are per server instance**, in memory, like Investigate's.
- **The browser's speech services** are best in Chrome; other browsers
  fall back to typing.

---

## 11. File map

| File                                            | Role                                                                        |
| ----------------------------------------------- | --------------------------------------------------------------------------- |
| `src/lib/voice-model.ts`                        | `Voice`, `next`, `statusLabel`, `isEcho`                                    |
| `src/lib/voice.ts`                              | `voiceTurn`, `VoiceReply`, `filedLine`, `clip`                              |
| `src/app/api/voice/`                            | `POST /api/voice`: schemas, route, tests                                    |
| `src/components/voice-line.tsx`                 | `/voice`: `Listener`, `Speaker`, waveform, transcript                       |
| `src/web-speech.d.ts`                           | Types for `SpeechRecognition`                                               |
| `src/lib/video.ts`                              | `extractFrames`, `splitPngs`, `describeFrames`, `summarize`, `askRecording` |
| `cli/video.ts`                                  | `npm run video`                                                             |
| `src/test/labeled-video.ts`                     | A labeled test recording, drawn by Chrome                                   |
| `src/lib/recordings.ts`                         | `saveRecording`, `listRecordings`, `getRecording`                           |
| `src/app/requests/[id]/actions.ts`              | `attachRecording`, `askAboutRecording`, with their caps                     |
| `src/app/requests/[id]/recordings-section.tsx`  | The Recordings section                                                      |
| `src/app/requests/[id]/recording-upload.tsx`    | The hidden file input that submits on choice                                |
| `src/app/requests/[id]/recording-question.tsx`  | The question box and its answer                                             |
| `src/components/pending-button.tsx`             | Disabled, spinner, busy label (Investigate, Attach, Ask)                    |
| `docs/design/*voice-line*.html`, `*recordings*` | The 2 screens' designs (also in Figma)                                      |
