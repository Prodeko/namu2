"use server";

import { revalidatePath } from "next/cache";
import { RedirectType, redirect } from "next/navigation";

import { requireAdminSession } from "@/server/auth/requireAdmin";
import { db } from "@/server/db/prisma";

/** Remove a product from sale. Admin only. */
export const deactivateProduct = async (productId: number) => {
  await requireAdminSession();
  const product = await db.product.update({
    where: {
      id: productId,
    },
    data: {
      isActive: false,
    },
  });

  revalidatePath("/admin");
  redirect("/admin/edit-products", RedirectType.push);
};
