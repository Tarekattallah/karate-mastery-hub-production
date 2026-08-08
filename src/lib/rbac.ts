// Shared RBAC helpers.
//
// Roles: "superadmin" | "admin" | "referee".
//   - superadmin: full admin access + audit export (see audit-log-service).
//   - admin:      standard administrator access.
//   - referee:    regular verified account.
//
// A helper returns true for the target role so a superadmin can pass every
// admin gate without rewriting all the `role === "admin"` checks.

export type Role = string;

export function isAdminRole(role: Role | undefined | null): boolean {
  return role === "admin" || role === "superadmin";
}

export function isSuperAdminRole(role: Role | undefined | null): boolean {
  return role === "superadmin";
}
