// A small server for trying the example with Claude:
//
//   ANTHROPIC_API_KEY=... npm run server -w skiptype-example
//   EXPO_PUBLIC_SKIPTYPE_URL=http://<your computer's address>:8787 npm start -w skiptype-example

import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { anthropic, createSkiptypeHandler } from 'react-native-skiptype/server';

const apiKey = process.env.ANTHROPIC_API_KEY;
if (!apiKey) throw new Error('Set ANTHROPIC_API_KEY first.');

const handle = createSkiptypeHandler({
  generate: anthropic({ apiKey }),
  // Fine on your own network for a demo. A real server checks who is asking.
  authorize: () => true,
  onError: console.error,
});

createServer(async (incoming, outgoing) => {
  const abort = new AbortController();
  outgoing.on('close', () => abort.abort());
  const hasBody = incoming.method !== 'GET' && incoming.method !== 'HEAD';
  const response = await handle(
    new Request(`http://localhost${incoming.url}`, {
      method: incoming.method,
      headers: incoming.headers as Record<string, string>,
      signal: abort.signal,
      ...(hasBody && { body: Readable.toWeb(incoming) as ReadableStream, duplex: 'half' }),
    } as RequestInit),
  );
  outgoing.writeHead(response.status, Object.fromEntries(response.headers));
  if (!response.body) return outgoing.end();
  for await (const chunk of response.body) outgoing.write(chunk);
  outgoing.end();
}).listen(8787, () => console.log('Skiptype server on port 8787'));
