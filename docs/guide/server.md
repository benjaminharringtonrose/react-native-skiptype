# Your server

A model's API key must never be part of an app, because anyone can read it out of the download. Skiptype gives you a handler that runs on your server and holds the key. [The server example](/examples/server) adds sign-in and limits.

::: code-group

```ts [Expo API route]
// app/api/skiptype+api.ts
import { anthropic, createSkiptypeHandler } from 'react-native-skiptype/server';

export const POST = createSkiptypeHandler({
  generate: anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! }),
  authorize: async (request) => Boolean(await getUser(request)),
});
```

```ts [Next.js]
// app/api/skiptype/route.ts
import { anthropic, createSkiptypeHandler } from 'react-native-skiptype/server';

export const POST = createSkiptypeHandler({
  generate: anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! }),
  authorize: async (request) => Boolean(await getUser(request)),
});
```

```ts [Hono]
import { Hono } from 'hono';
import { anthropic, createSkiptypeHandler } from 'react-native-skiptype/server';

const handle = createSkiptypeHandler({
  generate: anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! }),
  authorize: async (request) => Boolean(await getUser(request)),
});

export default new Hono().post('/skiptype', (c) => handle(c.req.raw));
```

```ts [Cloudflare Workers]
import { anthropic, createSkiptypeHandler } from 'react-native-skiptype/server';

export default {
  fetch(request: Request, env: Env) {
    return createSkiptypeHandler({
      generate: anthropic({ apiKey: env.ANTHROPIC_API_KEY }),
      authorize: async (request) => Boolean(await getUser(request)),
    })(request);
  },
};
```

:::

It's a plain function from `Request` to `Response`, so it runs anywhere that supports those.

## Decide who may use it

`authorize` is required. Without it, anyone who finds the address can spend your money. Check your session there, and return your own `Response` to say more:

```ts
authorize: async (request) => {
  const user = await getUser(request);
  if (!user) return false;
  if (await isOverLimit(user.id)) return new Response(null, { status: 429 });
  return true;
},
```

Forgetting to return a value refuses the request.

Requests must be sent as JSON. That keeps other websites from using your endpoint with a visitor's cookies.

## Keep clients to your form

The app normally sends its list of fields. Pin them on the server so that nobody can use your endpoint to extract anything else. The client's `instructions` are then ignored, so set those here too:

```ts
import { getFields } from 'react-native-skiptype/core';

createSkiptypeHandler({
  fields: getFields(profileSchema),
  instructions: 'Someone is signing up and describes themselves.',
  // …
});
```

## Limits

Requests over these limits are refused before any model is called.

| Limit    | Default           |
| -------- | ----------------- |
| `body`| 1 MB |
| `text`   | 20,000 characters |
| `fields` | 100               |

Change them with `limits`. A request can also have at most 100 inputs, and 100,000 characters of fields and options unless you pin them.

## Claude

`anthropic()` streams from Claude without an SDK. It uses `claude-haiku-5-5` at low effort by default, because people are waiting for the answer.

```ts
anthropic({ apiKey, model: 'claude-sonnet-5-6', effort: 'medium' });
```

## Any other model

`generate` receives a prompt and returns text, or a stream of text.

```ts
createSkiptypeHandler({
  authorize,
  async *generate({ system, prompt, schema, signal }) {
    const stream = await yourModel.stream({ system, prompt, schema, signal });
    for await (const chunk of stream) yield chunk.text;
  },
});
```

- Pass `schema` to the provider's structured output option if it has one.
- Pass `signal` on, so that you stop paying when someone cancels.
- Throw if the model stops early. A cut-off reply would otherwise lose fields.

## Errors

The app only sees a status code. Use `onError` to log the real reason.

| Status | Meaning                  |
| ------ | ------------------------ |
| 400    | The request is malformed |
| 401    | `authorize` said no      |
| 413    | Over a limit             |
| 415    | Not sent as JSON         |
| 502    | The model failed         |
