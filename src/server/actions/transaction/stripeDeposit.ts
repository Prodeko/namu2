"use server";

import { revalidatePath } from "next/cache";
import Stripe from "stripe";

import { getAppSession } from "@/auth/session";
import { cardChargeCents, eurosToCents } from "@/common/cardPayment";
import { serverEnv } from "@/env/server.mjs";
import { db } from "@/server/db/prisma";
import { newDeposit } from "@/server/db/queries/deposit";
import { InvalidSessionError, ValueError } from "@/server/exceptions/exception";
import { Prisma } from "@prisma/client";

// Needs only the "PaymentIntents: Write" permission on a restricted key.
const stripe = new Stripe(serverEnv.STRIPE_TESTMODE_SECRET_KEY);

const PAYMENT_SOURCE = "namukilke";
const PAYMENT_INTENT_ID = /^pi_[A-Za-z0-9]+$/;

const errorMessage = (error: unknown, fallback: string) =>
  (error instanceof Error && error.message) || fallback;

const requireUserId = async () => {
  const session = await getAppSession();
  if (!session?.user) {
    throw new InvalidSessionError({
      message: "Session is invalid",
      cause: "missing_session",
    });
  }
  return session.user.userId;
};

/**
 * Create a PaymentIntent that, once paid, credits `creditEuros` to the
 * signed-in user. The server sets the charged amount (credit plus card fee)
 * and records who and how much to credit in the intent's metadata.
 */
export const createStripeDepositAction = async (
  creditEuros: number,
): Promise<{ clientSecret: string } | { error: string }> => {
  try {
    const userId = await requireUserId();
    const creditCents = eurosToCents(creditEuros);
    if (!Number.isFinite(creditCents) || creditCents < 1) {
      throw new ValueError({
        message: "Amount must be at least 0.01€",
        cause: "invalid_value",
      });
    }

    const paymentIntent = await stripe.paymentIntents.create({
      amount: cardChargeCents(creditCents),
      currency: "eur",
      payment_method_types: ["card"],
      statement_descriptor_suffix: "NAMU",
      metadata: {
        source: PAYMENT_SOURCE,
        userId: String(userId),
        creditCents: String(creditCents),
      },
    });
    if (!paymentIntent.client_secret) {
      throw new Error("Stripe returned no client secret");
    }
    return { clientSecret: paymentIntent.client_secret };
  } catch (error) {
    return { error: errorMessage(error, "Failed to start card payment") };
  }
};

/**
 * Credit a Stripe payment to the signed-in user after confirming with Stripe
 * that it succeeded and was created for them. Each PaymentIntent is credited
 * at most once; repeating the call for a credited payment is a no-op.
 */
export const confirmStripeDepositAction = async (
  paymentIntentId: string,
): Promise<{ error?: string }> => {
  try {
    const userId = await requireUserId();
    if (!PAYMENT_INTENT_ID.test(paymentIntentId)) {
      throw new ValueError({
        message: "Invalid payment reference",
        cause: "invalid_value",
      });
    }
    const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
    const { metadata } = paymentIntent;
    const creditCents = Number(metadata.creditCents);

    if (
      metadata.source !== PAYMENT_SOURCE ||
      metadata.userId !== String(userId) ||
      !Number.isInteger(creditCents) ||
      creditCents < 1
    ) {
      throw new ValueError({
        message: "Payment does not match this account",
        cause: "invalid_value",
      });
    }
    if (paymentIntent.status !== "succeeded") {
      throw new ValueError({
        message: "Payment has not completed",
        cause: "invalid_value",
      });
    }
    if (
      paymentIntent.currency !== "eur" ||
      paymentIntent.amount_received !== cardChargeCents(creditCents)
    ) {
      throw new ValueError({
        message: "Paid amount does not match the top-up",
        cause: "invalid_value",
      });
    }

    await db.$transaction(async (tx) => {
      await newDeposit(tx, userId, creditCents / 100, "STRIPE", {
        stripePaymentIntentId: paymentIntent.id,
      });
    });
    revalidatePath("/shop");
    return {};
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      // Already credited, e.g. the client retried after a lost response.
      return {};
    }
    return { error: errorMessage(error, "Failed to add funds") };
  }
};
