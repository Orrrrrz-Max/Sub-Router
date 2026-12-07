/**
 * Streaming call to the site's OpenAI-compatible relay.
 *
 * Same transport rules as the console chat (and the /v1 pass-through): SSE
 * lines arrive with either \n or \r\n framing depending on the upstream, and a
 * buffered proxy can answer with a plain JSON body instead of a stream. Both
 * shapes are accepted here, because "the answer appeared all at once" should
 * never be an error.
 */

export class RelayError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'RelayError';
    this.status = status;
  }
}

export async function streamChat({ key, model, messages, signal, onDelta }) {
  const res = await fetch('/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify({ model, messages, stream: true }),
    signal,
  });

  if (!res.ok) {
    const raw = await res.text();
    let message = `HTTP ${res.status}`;
    try {
      const json = JSON.parse(raw);
      message = json?.error?.message || json?.message || message;
    } catch (e) {
      if (raw) message = raw.slice(0, 240);
    }
    throw new RelayError(message, res.status);
  }

  const type = res.headers.get('content-type') || '';
  if (!type.includes('event-stream')) {
    const json = await res.json();
    const content = json?.choices?.[0]?.message?.content;
    if (typeof content === 'string' && content) onDelta(content);
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let cut = buffer.indexOf('\n');
    while (cut >= 0) {
      const line = buffer.slice(0, cut).replace(/\r$/, '');
      buffer = buffer.slice(cut + 1);
      if (line.startsWith('data:')) {
        const payload = line.slice(5).trim();
        if (payload && payload !== '[DONE]') {
          try {
            const json = JSON.parse(payload);
            const delta = json?.choices?.[0]?.delta?.content;
            if (typeof delta === 'string' && delta) onDelta(delta);
          } catch (e) {
            /* keep-alive frame or a partial chunk */
          }
        }
      }
      cut = buffer.indexOf('\n');
    }
  }
}
