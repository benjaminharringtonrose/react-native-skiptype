# Engines

See [Choosing an engine](/guide/engines) for when to use which.

## createRemoteEngine

| Option        | Type               | Default        |                                                                     |
| ------------- | ------------------ | -------------- | ------------------------------------------------------------------- |
| `url`         | `string`           | required       | Where [your handler](/guide/server) runs                            |
| `headers`     | object or function |                | Read again for every request                                        |
| `fetch`       | function           | global `fetch` | Pass the one from `expo/fetch` to stream                            |
| `retries`     | `number`           | `1`            | Extra attempts after a dropped connection or a 429, 502, 503 or 504 |
| `speculative` | `boolean`          | `false`        | Extract during pauses                                               |
| `preconnect`  | `boolean`          | `true`         | Connect when someone starts talking                                 |

## createOnDeviceEngine

From `react-native-skiptype/on-device`. Experimental.

| Option          | Type      | Default |                                |
| --------------- | --------- | ------- | ------------------------------ |
| `allowDownload` | `boolean` | `false` | Let Android download the model |
| `speculative`   | `boolean` | `true`  | Extract during pauses          |
| `timeout` | `number` | `8000` | Milliseconds to wait for the model |

## createFallbackEngine

```ts
createFallbackEngine(engines, { onFallback: (engine, reason) => {}, timeout: 10_000 });
```

| Option       | Type       | Default |                                                                                       |
| ------------ | ---------- | ------- | ------------------------------------------------------------------------------------- |
| `onFallback` | `function` |         | Called each time an engine is skipped or fails                                        |
| `timeout`    | `number`   | `10000` | Milliseconds each engine but the last may take. Keep the total under the form's own `timeout` |

## createKeywordEngine

Takes no options.

## Building blocks

For your own engines, on the phone or a server:

| Function                     |                                                          |
| ---------------------------- | -------------------------------------------------------- |
| `SYSTEM_PROMPT`              | The rules. Always the same, so providers can cache them. |
| `buildPrompt(request)`       | The fields, context and inputs as text                   |
| `buildOutputSchema(request)` | JSON Schema for structured output                        |
| `parseReply(text, fields)`   | Reads a finished or partial reply                        |

```ts
const text = await model.complete({
  system: SYSTEM_PROMPT,
  prompt: buildPrompt(request),
  schema: buildOutputSchema(request),
});
return parseReply(text, request.fields) ?? {};
```
