import type { RelayApi } from '../core/messages';

declare global {
  interface Window {
    relay: RelayApi;
  }
}
