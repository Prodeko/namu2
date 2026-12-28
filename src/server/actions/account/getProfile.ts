"use server";

import {
  getCurrentUser,
  getCurrentUserMigrationStatus,
} from "@/server/db/queries/account";

/** The caller's own profile, limited to what the UI shows. */
export const getOwnProfile = async (): Promise<
  { ok: true; firstName: string; hasRfidTag: boolean } | { ok: false }
> => {
  const result = await getCurrentUser();
  if (!result.ok) return { ok: false };
  return {
    ok: true,
    firstName: result.user.firstName,
    hasRfidTag: result.user.nfcSerialHash !== null,
  };
};

/** Whether the caller has already migrated a legacy account. */
export const getOwnMigrationStatus = async (): Promise<boolean> =>
  getCurrentUserMigrationStatus();
