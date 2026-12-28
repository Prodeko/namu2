"use server";

import { requireSession } from "@/server/auth/requireSession";
import { createWish } from "@/server/db/queries/wish";

/** Submit a new wish. Any signed-in user. */
export const createWishAction = async (
  title: string,
  description: string,
  webUrl?: string,
): Promise<void> => {
  await requireSession();
  await createWish(title, description, webUrl);
};
