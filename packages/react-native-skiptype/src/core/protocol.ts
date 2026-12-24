import type { ExtractRequest } from './types';

/** What the remote engine sends and `createSkiptypeHandler` reads. */
export interface WireRequest extends ExtractRequest {
  readonly v: 1;
}
