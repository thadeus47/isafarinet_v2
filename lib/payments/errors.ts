/** A payment gateway refused or failed. 5xx means the gateway itself is in trouble, so a backup may be tried. */
export class GatewayError extends Error {
  constructor(message: string, readonly status = 502) { super(message); }
}
