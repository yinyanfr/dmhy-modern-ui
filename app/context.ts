import { createContext, RouterContextProvider } from 'react-router';
import type { DMHYClient } from 'dmhy-get-api-unofficial';

export interface HostContext {
  client: DMHYClient;
  nonce: string;
  requestId: string;
}

export const hostContext = createContext<HostContext>();

export function createLoadContext(
  value: HostContext,
  // The Express host supplies its own class instance to satisfy RR8's runtime
  // instanceof check even when Vite evaluates another copy of react-router.
  context = new RouterContextProvider(),
) {
  context.set(hostContext, value);
  return context;
}
