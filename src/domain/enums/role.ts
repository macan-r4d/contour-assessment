/**
 * Application roles.
 *
 * Mirrors the `public.app_role` Postgres enum. The database is the source of
 * truth for *which* role a user holds; this is the source of truth for what
 * the names are, so a typo cannot silently grant or deny access.
 */
export const Role = {
  Student: "student",
  Admin: "admin",
} as const;

export type Role = (typeof Role)[keyof typeof Role];

const ROLES = Object.values(Role);

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as string[]).includes(value);
}

export const ROLE_LABELS: Record<Role, string> = {
  [Role.Student]: "Student",
  [Role.Admin]: "Admin",
};
