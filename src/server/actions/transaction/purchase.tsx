"use server";

import { revalidatePath } from "next/cache";

import { getAppSession } from "@/auth/session";
import { type CartProduct, purchaseItemsParser } from "@/common/types";
import { Balance } from "@/server/db/ledger";
import { db } from "@/server/db/prisma";
import type { GenericClient } from "@/server/db/utils/dbTypes";
import {
  InvalidSessionError,
  InventoryError,
  ValueError,
} from "@/server/exceptions/exception";
import { Prisma, TransactionItem } from "@prisma/client";

type PurchaseItem = Pick<CartProduct, "id" | "price" | "quantity">;

/**
 * Buy the given items with the caller's own balance. Prices come from the
 * database; the cart's prices are only compared, so that nobody is charged
 * something other than what they were shown.
 */
export const purchaseAction = async (shoppingCart: PurchaseItem[]) => {
  try {
    const session = await getAppSession();
    if (!session) {
      throw new InvalidSessionError({
        message: "Session is invalid",
        cause: "missing_session",
      });
    }
    if (!session.user) {
      throw new InvalidSessionError({
        message: "Session user is missing",
        cause: "missing_role",
      });
    }
    const userId = session.user.userId;

    const input = purchaseItemsParser.safeParse(shoppingCart);
    if (!input.success) {
      throw new ValueError({
        message: "Invalid shopping cart",
        cause: "invalid_value",
      });
    }

    let transactionId = "";
    await db.$transaction(async (tx) => {
      const newTransaction = await makePurchase(tx, userId, input.data);
      transactionId = String(newTransaction.id);
      revalidatePath("/shop");
    });
    return { transactionId };
  } catch (error: any) {
    return { error: error?.message || "Unknown error with purchase" };
  }
};

const makePurchase = async (
  tx: GenericClient,
  userId: number,
  items: PurchaseItem[],
) => {
  const order = await priceOrder(tx, items);
  const orderTotal = order.reduce(
    (total, item) => total.plus(item.totalPrice),
    new Prisma.Decimal(0),
  );

  // Debit the buyer first: this owns the balance lookup and the
  // insufficient-balance rule, and rolls back the whole transaction if it fails.
  await Balance.debit(tx, userId, orderTotal);

  // Create transaction
  const newTransaction = await tx.transaction.create({
    data: {
      userId,
      totalPrice: orderTotal,
    },
  });
  const transactionItems: TransactionItem[] = [];

  // Update product inventory
  for (const item of order) {
    const productInventory = await tx.productInventory.findFirst({
      where: {
        productId: item.id,
        isActive: true,
      },
    });
    if (productInventory == null) {
      throw new InventoryError({
        cause: "product_not_found",
        message: "Product inventory not found",
      });
    }

    const newQuantity = productInventory.quantity - item.quantity;

    await tx.productInventory.update({
      where: {
        productId_validStart: {
          productId: productInventory.productId,
          validStart: productInventory.validStart,
        },
      },
      data: {
        validEnd: new Date(),
        isActive: false,
      },
    });

    await tx.productInventory.create({
      data: {
        productId: productInventory.productId,
        quantity: newQuantity,
      },
    });
    transactionItems.push({
      transactionId: newTransaction.id,
      productId: item.id,
      quantity: item.quantity,
      singleItemPrice: item.price,
      totalPrice: item.totalPrice,
    });
  }
  await tx.transactionItem.createMany({
    data: transactionItems,
  });

  return newTransaction;
};

/** Look up the current price of each item that is still for sale. */
const priceOrder = async (tx: GenericClient, items: PurchaseItem[]) => {
  const products = await tx.product.findMany({
    where: {
      id: { in: items.map((item) => item.id) },
      // Guards against a stale cart buying a deleted or hidden product.
      isActive: true,
      isDisabled: false,
    },
    select: {
      id: true,
      name: true,
      Prices: { select: { price: true }, where: { isActive: true } },
    },
  });

  return items.map((item) => {
    const product = products.find(({ id }) => id === item.id);
    const price = product?.Prices[0]?.price;
    if (!product || !price) {
      throw new InventoryError({
        cause: "product_not_found",
        message: "A product in your cart is no longer available",
      });
    }
    if (!price.equals(item.price)) {
      throw new ValueError({
        cause: "invalid_value",
        message: `The price of ${product.name} has changed. Remove it from your cart and add it again.`,
      });
    }
    return { ...item, price, totalPrice: price.times(item.quantity) };
  });
};
