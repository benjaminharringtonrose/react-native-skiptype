import type { ExtractRequest, SpeechInput } from './types';

export interface WirePhoto {
  readonly kind: 'photo';
  readonly id: string;
  readonly base64: string;
  readonly mimeType: string;
}

/** What the remote engine sends and `createSkiptypeHandler` reads. */
export interface WireRequest extends Omit<ExtractRequest, 'inputs'> {
  readonly v: 1;
  readonly inputs: ReadonlyArray<SpeechInput | WirePhoto>;
}
