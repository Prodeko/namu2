import { getAppSession } from "@/auth/session";
import { requireAdminSession } from "@/server/auth/requireAdmin";
import { editWish } from "@/server/db/queries/wish";

export async function POST(req: Request) {
  const session = await getAppSession();
  if (!session) {
    return new Response("Unauthorized", { status: 401 });
  }
  try {
    await requireAdminSession();
  } catch {
    return new Response("Forbidden", { status: 403 });
  }

  const { wishId, decision, message } = await req.json();
  const updatedWish = await editWish(wishId, decision, message);

  return Response.json({ data: { status: updatedWish.status } });
}
