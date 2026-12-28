"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAdminSession } from "@/server/auth/requireAdmin";
import { db } from "@/server/db/prisma";

/** Delete a wish and its likes. Admin only. */
export const deleteWish = async (wishId: number) => {
  await requireAdminSession();
  await db.wishLike.deleteMany({
    where: {
      wishId: wishId,
    },
  });
  await db.wish.delete({
    where: {
      id: wishId,
    },
    include: {
      WishLike: true,
    },
  });
  revalidatePath("/admin/wishes");
  redirect("/admin/wishes");
  return wishId;
};
