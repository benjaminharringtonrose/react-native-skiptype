# Server

The app sends words to your server, which holds the API key and asks the model. This one checks who is asking, limits each person to 20 requests a minute, and only fills your form.

## Expo or Next.js

Save it as `app/api/skiptype+api.ts` in Expo Router, or `app/api/skiptype/route.ts` in Next.js.

<<< ../snippets/api-route.ts

Set `ANTHROPIC_API_KEY` on the server. Never give it a name that starts with `EXPO_PUBLIC_` or `NEXT_PUBLIC_`, because those end up inside the app.

`./auth` is your own code. It returns the signed-in user, or `null`:

```ts
export async function getUser(request: Request) {
  const token = request.headers.get('authorization')?.replace('Bearer ', '');
  return token ? await verifySession(token) : null;
}
```

For Hono and Cloudflare Workers, see [Your server](/guide/server).

## Check that it works

```sh
curl https://your.app/api/skiptype \
  -H "authorization: Bearer $TOKEN" \
  -d '{
    "v": 1,
    "fields": [{ "path": "hours", "type": "number", "label": "Hours" }],
    "inputs": [{ "id": "speech-1", "text": "It took two hours" }],
    "values": {},
    "today": "2026-01-31"
  }'
```

The answer looks like this:

```json
{ "entries": [{ "path": "hours", "quote": "two hours", "value": "2" }] }
```

A `401` means `authorize` said no. A `502` means the model failed, and `onError` has the reason.

## Your own model

`generate` can call anything that returns text. This one streams from [Ollama](https://ollama.com) on a machine you control:

<<< ../snippets/ollama.ts

```ts
createSkiptypeHandler({ generate: ollama('your-model'), authorize });
```

The three commented lines matter with any provider: pass on `signal`, use `schema` if you can, and throw when a reply is cut short.
