"use server";

import { revalidatePath } from "next/cache";

import { getAppSession } from "@/auth/session";
import { requireAdminSession } from "@/server/auth/requireAdmin";
import { db } from "@/server/db/prisma";
import { newDeposit } from "@/server/db/queries/deposit";
import { InvalidSessionError, ValueError } from "@/server/exceptions/exception";
import { DepositMethod } from "@prisma/client";

/**
 * Record a MobilePay top-up the user reports having paid. Card payments go
 * through `confirmStripeDepositAction`, which verifies them with Stripe.
 */
export const addMobilePayFundsAction = async (amount: number) => {
  try {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new ValueError({
        message: "Amount must be greater than 0",
        cause: "invalid_value",
      });
    }
    const session = await getAppSession();
    if (!session) {
      throw new InvalidSessionError({
        message: "Session is invalid",
        cause: "missing_session",
      });
    }
    if (!session.user) {
      throw new InvalidSessionError({
        message: "User role is missing",
        cause: "missing_role",
      });
    }
    const userId = session.user.userId;

    await db.$transaction(async (tx) => {
      await newDeposit(tx, userId, amount, DepositMethod.MANUAL_MOBILEPAY);
    });
    revalidatePath("/shop");
  } catch (error: any) {
    const message = error?.message || "Unknown error when adding funds";
    return { error: message };
  }
};

export const adminAddFundsAction = async (amount: number, userId: number) => {
  try {
    await requireAdminSession();
    await db.$transaction(async (tx) => {
      await newDeposit(tx, userId, amount, DepositMethod.ADMIN);
    });
  } catch (error: any) {
    const message = error?.message || "Unknown error when adding funds";
    return { error: message };
  }
};
