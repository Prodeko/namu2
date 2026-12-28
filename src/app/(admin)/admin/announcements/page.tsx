import { getAnnouncementStats } from "@/server/actions/announcements/getAnnouncementStats";
import { requireSuperadminPage } from "@/server/auth/requireAdminPage";
import { db } from "@/server/db/prisma";

import { AnnouncementAdminList } from "./AnnouncementAdminList";

const AnnouncementsAdminPage = async () => {
  await requireSuperadminPage();

  const [settings, stats] = await Promise.all([
    db.announcementSetting.findMany({ select: { id: true, isActive: true } }),
    getAnnouncementStats(),
  ]);

  const initialActive: Record<string, boolean> = {};
  for (const setting of settings) initialActive[setting.id] = setting.isActive;

  return (
    <div className="flex w-full justify-center">
      <AnnouncementAdminList initialActive={initialActive} stats={stats} />
    </div>
  );
};

export default AnnouncementsAdminPage;
