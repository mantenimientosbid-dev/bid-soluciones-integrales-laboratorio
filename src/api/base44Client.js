import { createClient } from '@base44/sdk';
import { appParams } from '@/lib/app-params';
import { isDemoMode, wrapClientForDemo } from '@/lib/demoMode';

const { appId, token, functionsVersion, appBaseUrl } = appParams;

//Create a client with authentication required
const client = createClient({
  appId,
  token,
  functionsVersion,
  serverUrl: '',
  requiresAuth: false,
  appBaseUrl
});

// MODO DEMO (?demo=1): intercepta escrituras para que nada persista.
export const base44 = isDemoMode() ? wrapClientForDemo(client) : client;