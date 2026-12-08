// The public site's only page: what WorkBot is, in one sentence, and the
// three things it does today. Static: no data, no secrets, no API calls.

const APP_URL = "https://plank-fde-training-app.vercel.app";

const CAPABILITIES = [
  {
    title: "File a request for any team",
    body: "One short form sends work to operations, finance or support, with a priority, so nothing gets lost in a chat thread.",
  },
  {
    title: "Track every request to done",
    body: "Each request has its own page and moves from open to in progress to done in one click, and the admin console counts what is waiting.",
  },
  {
    title: "Find the rule before you ask",
    body: "Company policies for expenses, travel, equipment and more live in one place, and tell you which team to file with.",
  },
] as const;

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-16 px-6 py-24">
      <section className="space-y-6">
        <p className="text-sm font-medium tracking-wide text-zinc-500 uppercase">
          WorkBot
        </p>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
          WorkBot turns the requests your teams handle every day into tracked
          work, from the first form to done.
        </h1>
        <a
          href={APP_URL}
          className="inline-flex rounded-full bg-zinc-900 px-5 py-3 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          Open the app
        </a>
      </section>

      <section
        aria-label="What WorkBot does"
        className="grid gap-6 sm:grid-cols-3"
      >
        {CAPABILITIES.map(({ title, body }) => (
          <article
            key={title}
            className="space-y-2 rounded-2xl border border-zinc-200 p-6 dark:border-zinc-800"
          >
            <h2 className="font-semibold">{title}</h2>
            <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-400">
              {body}
            </p>
          </article>
        ))}
      </section>
    </main>
  );
}
