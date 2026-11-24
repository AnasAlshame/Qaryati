/**
 * Minimal identity contract that Person 4's audit trail consumes.
 *
 * Person 5 owns authentication. Their middleware is expected to verify the JWT and set
 * `req.user` with at least these fields. Nothing in this codebase reads an actor from
 * request bodies, query strings, or headers.
 */
export interface AuthenticatedUser {
  id: string;
  role?: string;
}
