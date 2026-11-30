/**
 * mates.config.ts — Mates Jira.
 *
 * SPA only (ssr: false). Security defaults stay on; auth turns on because
 * AUTH_JWT_SECRET is set in .env.
 */

import type { MatesAppConfig } from "mates-fullstack";

globalThis.matesConfig = {
  bundleAllCss: false,
  ssr: false,

  server: {
    // Behind a reverse proxy, set trustProxy: true and trustedProxyCount: N.
    trustProxy: false,
    timeout: 30,
    bodyLimit: 8 * 1024 * 1024,
  },

  rpc: {
    maxJsonBytes: 2 * 1024 * 1024,
    maxUploadBytes: 8 * 1024 * 1024,
  },

  cors: {
    origins: [process.env.APP_ORIGIN ?? "http://localhost:3070"],
    credentials: true,
  },

  httpsRedirect: false,
  hsts: false,

  auth: {
    accessTtl: "15m",
    refreshTtl: "30d",
    throwErrorIfTokensExpired: false,
    secureConnectionOnly: false,
  },

  requestLogger: {
    skip: ["/health*", "/_mates/*", "/rest/files/*"],
  },
} satisfies MatesAppConfig;
