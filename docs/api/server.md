# Server

From `react-native-skiptype/server`. See [Your server](/guide/server) for examples.

## createSkiptypeHandler

```ts
function createSkiptypeHandler(options): (request: Request) => Promise<Response>;
```

| Option         | Type                                           |                                              |
| -------------- | ---------------------------------------------- | -------------------------------------------- |
| `generate`     | `(request) => string \| AsyncIterable<string>` | Required. Calls your model. May be async.    |
| `authorize`    | `(request) => boolean \| Response`             | Required. May be async.                      |
| `fields`       | `Field[]`, or a function that returns them     | Use these, and ignore the ones the app sends |
| `instructions` | `string`                                       | Replaces the app's instructions              |
| `limits`       | `Partial<Limits>`                              | [Sizes to accept](/guide/server#limits)      |
| `onError`      | `(error) => void`                              | Told about model failures                    |

`generate` receives:

| Property |                                       |
| -------- | ------------------------------------- |
| `system` | The rules, the same for every request |
| `prompt` | The fields and inputs                 |
| `photos` | `{ id, base64, mimeType }[]`          |
| `schema` | JSON Schema for the reply             |
| `signal` | Aborts when the app hangs up          |

`HEAD` requests get an empty reply, which lets the app connect early.

## anthropic

| Option      | Default              |                                 |
| ----------- | -------------------- | ------------------------------- |
| `apiKey`    | required             |                                 |
| `model`     | `'claude-haiku-5-5'` |                                 |
| `effort`    | `'low'`              | `'low'`, `'medium'` or `'high'` |
| `maxTokens` | `8192`               |                                 |
| `baseUrl`   | Anthropic's API      | For a gateway                   |
| `fetch`     | global `fetch`       |                                 |
