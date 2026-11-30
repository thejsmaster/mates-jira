/** Ambient declaration for the server env surface (globalThis.env). */
declare global {
  // eslint-disable-next-line no-var
  var env: Record<string, string | undefined>;
}

export {};
