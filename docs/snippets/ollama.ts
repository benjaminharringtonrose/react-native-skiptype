import type { GenerateRequest } from 'react-native-skiptype/server';

/** A model you host yourself with Ollama. Pass it as `generate`. */
export function ollama(model: string, url = 'http://localhost:11434') {
  return async function* ({ system, prompt, schema, signal }: GenerateRequest) {
    const response = await fetch(`${url}/api/chat`, {
      method: 'POST',
      signal, // stops the model when the person cancels
      body: JSON.stringify({
        model,
        format: schema, // makes the model stick to the reply format
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: prompt },
        ],
      }),
    });
    if (!response.ok || !response.body) throw new Error(`Ollama answered ${response.status}`);

    const decoder = new TextDecoder();
    const reader = response.body.getReader();
    let buffer = '';
    let reason: string | undefined;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines.filter(Boolean)) {
        const event = JSON.parse(line);
        if (event.error) throw new Error(`Ollama: ${event.error}`);
        if (event.done) reason = event.done_reason;
        if (event.message?.content) yield event.message.content as string;
      }
    }
    // A reply that was cut short would be missing answers.
    if (reason !== 'stop') throw new Error(`Ollama stopped early: ${reason ?? 'connection lost'}`);
  };
}
