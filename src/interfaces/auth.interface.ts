/**
 * Identity shape that `requireAuthentication` assigns to `req.authenticatedUser`
 * after verifying a JWT and reloading the user from the database.
 * Role rules live in `middleware/access-policy.ts`. Nothing in this codebase reads an
 * actor from request bodies, query strings, or headers.
 */
export interface AuthenticatedUser {
  id: string;
  role: string;
  email?: string;
  isActive?: boolean;
}
