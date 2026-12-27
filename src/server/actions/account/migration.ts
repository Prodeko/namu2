"use server";

import { revalidatePath } from "next/cache";

import { getAppSession } from "@/auth/session";
import { ClientLegacyUser } from "@/common/types";
import { db } from "@/server/db/prisma";
import { newDeposit } from "@/server/db/queries/deposit";
import { ValueError } from "@/server/exceptions/exception";
import { Prisma, PrismaClient } from "@prisma/client";

export const getUnmigratedAccounts = async (): Promise<ClientLegacyUser[]> => {
  const users = await db.legacyUser.findMany({
    where: {
      newAccountId: null,
    },
  });
  return users.map((user) => ({
    id: user.id,
    name: user.name,
  }));
};

export const migrateAccountAction = async (
  prevState: any,
  formData: FormData,
) => {
  try {
    const session = await getAppSession();
    const currentUserId = session?.user?.userId;
    if (!currentUserId) {
      throw new Error("Unauthorized");
    }
    const formUserId = formData.get("legacyAccountId") as string;
    const legacyId = parseInt(formUserId);
    if (!legacyId) {
      throw new ValueError({
        cause: "invalid_value",
        message: "Couldn't find legacy user to migrate",
      });
    }

    await db.$transaction(async (tx) => {
      const legacyUser = await tx.legacyUser.update({
        where: {
          id: legacyId,
          // An account that has been migrated once cannot be claimed again.
          AND: { newAccountId: null },
        },
        data: {
          newAccountId: currentUserId,
        },
      });
      if (!legacyUser) {
        throw new ValueError({
          cause: "invalid_value",
          message: "Couldn't find legacy user to migrate",
        });
      }
      const legacyBalance = legacyUser.balance.toNumber();
      await newDeposit(
        tx as PrismaClient,
        currentUserId,
        legacyBalance,
        "ACCOUNT_MIGRATION",
      );
    });
    revalidatePath("/account");
    return { success: true };
  } catch (error: any) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") {
        return {
          error: "You've already migrated a legacy account!",
        };
      }
      if (error.code === "P2025") {
        return { error: "Couldn't find legacy user to migrate" };
      }
    }
    return { error: error?.message || "Unknown error occurred" };
  }
};
