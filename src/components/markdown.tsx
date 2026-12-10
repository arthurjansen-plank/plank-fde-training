import Link from "next/link";
import { isValidElement, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeHighlight from "rehype-highlight";

import { CodeBlock } from "@/components/code-block";

// The language of a fenced block, from its code element's "language-x" class.
function languageOf(children: ReactNode): string | undefined {
  if (!isValidElement<{ className?: string }>(children)) return undefined;
  return /language-(\S+)/.exec(children.props.className ?? "")?.[1];
}

// Tailwind classes for each Markdown element, since the app has no
// typography plugin. Links inside the app use next/link.
const components: Components = {
  h2: ({ children }) => (
    <h2 className="mt-8 text-xl font-semibold tracking-tight first:mt-0">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mt-6 text-lg font-semibold">{children}</h3>
  ),
  p: ({ children }) => <p className="leading-7">{children}</p>,
  ul: ({ children }) => (
    <ul className="ml-6 list-disc space-y-1 leading-7">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="ml-6 list-decimal space-y-1 leading-7">{children}</ol>
  ),
  strong: ({ children }) => (
    <strong className="font-semibold">{children}</strong>
  ),
  // A fenced block: highlighted, with a copy button. Inline code stays small.
  pre: ({ children }) => (
    <CodeBlock language={languageOf(children)}>{children}</CodeBlock>
  ),
  code: ({ className, children }) => (
    <code
      className={
        className ?? "rounded bg-muted px-1 py-0.5 font-mono text-[0.9em]"
      }
    >
      {children}
    </code>
  ),
  a: ({ href = "", children }) => {
    const className =
      "font-medium text-primary underline underline-offset-4 hover:no-underline";
    // "//host/path" starts with "/" but leaves the site: it is external.
    const internal = href.startsWith("/") && !href.startsWith("//");
    return internal ? (
      <Link href={href} className={className}>
        {children}
      </Link>
    ) : (
      <a href={href} className={className} rel="noreferrer">
        {children}
      </a>
    );
  },
};

// Renders Markdown as React elements, on the server (policies) or in the
// browser (chat replies, which may be half-written while they stream). Raw
// HTML in the source is not rendered, so text cannot inject scripts.
export function Markdown({ children }: { children: string }) {
  return (
    <div className="space-y-4">
      <ReactMarkdown components={components} rehypePlugins={[rehypeHighlight]}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
