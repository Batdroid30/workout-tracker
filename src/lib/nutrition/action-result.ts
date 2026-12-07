// Server actions return this instead of throwing: Next.js hides thrown messages
// from the client in production, so the toast text has to travel as data.
export type ActionResult<T = void> =
  | { success: true; data: T }
  | { success: false; error: string }
