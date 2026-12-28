import { redirect } from "next/navigation";

import { getAppSession } from "@/auth/session";
import { Role } from "@prisma/client";

/**
 * Page counterpart of `requireAdminSession`: redirects instead of throwing.
 *
 * Call it at the top of every admin page. Next renders a page alongside its
 * layout, so a redirect in the layout does not stop the page from loading its
 * data and including it in the response.
 */
export const requireAdminPage = async () => {
  const session = await getAppSession();
  const role = session?.user.role;
  if (role !== Role.ADMIN && role !== Role.SUPERADMIN) redirect("/login");
};

/** As `requireAdminPage`, but sends plain admins to the admin landing page. */
export const requireSuperadminPage = async () => {
  await requireAdminPage();
  const session = await getAppSession();
  if (session?.user.role !== Role.SUPERADMIN) redirect("/admin/edit-products");
};
