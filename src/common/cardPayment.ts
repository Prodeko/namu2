/** Card top-ups under this amount carry a service fee. */
const CARD_FEE_THRESHOLD_CENTS = 3000;
const CARD_FEE_CENTS = 25;

export const eurosToCents = (euros: number) => Math.round(euros * 100);

/**
 * Total a card payment charges, in cents, for crediting `creditCents` to the
 * user's balance. Shared by the payment UI and the server so both agree.
 */
export const cardChargeCents = (creditCents: number) =>
  creditCents < CARD_FEE_THRESHOLD_CENTS
    ? creditCents + CARD_FEE_CENTS
    : creditCents;
