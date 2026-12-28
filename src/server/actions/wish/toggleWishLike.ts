"use server";

import type { WishObject } from "@/common/types";
import { requireSession } from "@/server/auth/requireSession";
import { getWishById, toggleLike } from "@/server/db/queries/wish";

/**
 * Like or unlike a wish as the signed-in user, and return the updated wish.
 * The user always comes from the session, never from the caller.
 */
export const toggleWishLikeAction = async (
  wishId: number,
): Promise<{ ok: true; wish: WishObject } | { ok: false }> => {
  const session = await requireSession();
  const toggled = await toggleLike(session.user.userId, wishId);
  if (!toggled.ok) return { ok: false };
  return getWishById(wishId);
};
