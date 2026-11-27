import type { ProfileRow } from "@/server/repositories/profile-repository";

/**
 * A student, as the admin's filter needs them.
 *
 * Deliberately not the whole profile: a dropdown needs an id and something to
 * display. Publishing the full row here would put every column of every
 * student into a response whose only job is to populate a select.
 */
export type StudentOptionResource = {
  id: string;
  fullName: string;
  email: string;
};

export function studentOptionResource(
  profile: ProfileRow,
): StudentOptionResource {
  const fullName = `${profile.first_name} ${profile.last_name}`.trim();

  return {
    id: profile.id,
    // Falls back to the email so an account that signed up without a name is
    // still selectable rather than a blank row.
    fullName: fullName || profile.email,
    email: profile.email,
  };
}

export function studentOptionCollection(
  profiles: ProfileRow[],
): StudentOptionResource[] {
  return profiles.map(studentOptionResource);
}
