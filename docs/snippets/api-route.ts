import { getFields } from 'react-native-skiptype/core';
import { anthropic, createSkiptypeHandler } from 'react-native-skiptype/server';
import { getUser } from './auth';
import { profileSchema } from './schema';

const PER_MINUTE = 20;
// One server's memory is enough to start with. Use Redis or similar once you have several.
const recent = new Map<string, number[]>();

function isOverLimit(userId: string): boolean {
  const now = Date.now();
  const calls = (recent.get(userId) ?? []).filter((time) => now - time < 60_000);
  recent.set(userId, [...calls, now]);
  return calls.length >= PER_MINUTE;
}

export const POST = createSkiptypeHandler({
  generate: anthropic({ apiKey: process.env.ANTHROPIC_API_KEY ?? '' }),
  authorize: async (request) => {
    const user = await getUser(request);
    if (!user) return false;
    if (isOverLimit(user.id)) return new Response(null, { status: 429 });
    return true;
  },
  // Pinned here, so the endpoint can't be used to extract anything else.
  fields: getFields(profileSchema),
  instructions: 'Someone is signing up and describes themselves.',
  // Clients only see a status code. The reason stays here.
  onError: (error) => console.error('Skiptype:', error),
});
