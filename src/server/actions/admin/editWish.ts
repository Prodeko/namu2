"use server";

import { requireAdminSession } from "@/server/auth/requireAdmin";
import { editWish } from "@/server/db/queries/wish";
import type { WishStatus } from "@prisma/client";

/** Accept, reject or reopen a wish. Admin only. */
export const editWishAction = async (
  wishId: number,
  newStatus: WishStatus,
  responseMsg = "",
): Promise<void> => {
  await requireAdminSession();
  await editWish(wishId, newStatus, responseMsg);
};
