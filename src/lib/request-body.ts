// Reads a request's JSON body with a size cap, for the public AI routes
// (/api/chat, /api/generate). It reads the stream and stops past the cap, so
// a body with no Content-Length (or a false one) is never held whole in memory.
//
// Returns the parsed JSON, null when it is broken, or undefined when the body
// is larger than `maxBytes`.
export async function readJsonBody(
  request: Request,
  maxBytes: number,
): Promise<unknown> {
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes)
    return undefined;
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (request.body) {
    const reader = request.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return undefined;
      }
      chunks.push(value);
    }
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    return null;
  }
}

// The 413 answer when readJsonBody gives undefined.
export function tooLarge(maxBytes: number): Response {
  return Response.json(
    {
      error: "Request too large",
      issues: [
        {
          code: "custom",
          path: [],
          message: `The body is larger than ${maxBytes} bytes.`,
        },
      ],
    },
    { status: 413 },
  );
}
