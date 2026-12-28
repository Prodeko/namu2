import { AdminTitle } from "@/components/ui/AdminTitle";
import { requireSuperadminPage } from "@/server/auth/requireAdminPage";
import { getAllUsers } from "@/server/db/queries/account";

import { AdminList } from "./AdminList";

const Restock = async () => {
  await requireSuperadminPage();
  const users = await getAllUsers();
  return (
    <div className="no-scrollbar flex h-fit w-full max-w-screen-lg flex-col gap-8 overflow-y-scroll px-0 lg:w-[80%]">
      <AdminTitle title="Manage administrators" />
      <AdminList users={users} />
      {/* <NewAdminForm users={users}/> */}
    </div>
  );
};

export default Restock;
