/**
 * Identity contract consumed by Person 4's write endpoints and audit trail.
 *
 * Mirrors the shape Person 5's `requireAuthentication` middleware assigns to
 * `req.authenticatedUser` after verifying a JWT (branch `thaer`). Only the fields read
 * here are declared. When that middleware is merged, its declaration replaces this one.
 * Nothing in this codebase reads an actor from request bodies, query strings, or headers.
 */
export interface AuthenticatedUser {
  id: string;
  role: string;
  email?: string;
  isActive?: boolean;
}

/** Roles allowed to create history, heritage and landmark records. */
export const WRITE_ROLES: readonly string[] = ['ADMIN', 'EDITOR'];
