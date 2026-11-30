"use client";

import { cva } from "class-variance-authority";
import { useState } from "react";
import toast from "react-hot-toast";
import { AiOutlineLoading3Quarters } from "react-icons/ai";

import { cardChargeCents, eurosToCents } from "@/common/cardPayment";
import getStripe from "@/common/get-stripejs";
import {
  PAYMENT_BUTTON_HEIGHT_PX,
  PAYMENT_BUTTON_WIDTH_CLASS,
} from "@/components/ui/payment/paymentButton";
import { clientEnv } from "@/env/client.mjs";
import { cn } from "@/lib/utils";
import { createStripeDepositAction } from "@/server/actions/transaction/stripeDeposit";
import {
  Elements,
  ExpressCheckoutElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import {
  ApplePayButtonTheme,
  ApplePayButtonType,
  GooglePayButtonType,
  StripeElementsOptions,
  StripeExpressCheckoutElementConfirmEvent,
  StripeExpressCheckoutElementOptions,
  StripeExpressCheckoutElementReadyEvent,
} from "@stripe/stripe-js";

interface Props {
  /** Euros to credit to the user's balance; the card fee is added on top. */
  creditEuros: number;
  /** Called with the PaymentIntent id once Stripe reports the payment paid. */
  onPaid?: (paymentIntentId: string) => void;
}

// Charged while the credit amount is invalid (e.g. mid-typing). The button is
// mounted ahead of time but unreachable until the amount validates.
const PLACEHOLDER_CHARGE_CENTS = 100;

export const StripeExpressPayment = ({ creditEuros, onPaid }: Props) => {
  const chargeCents = cardChargeCents(eurosToCents(creditEuros));
  const stripeOptions = {
    mode: "payment",
    amount:
      Number.isInteger(chargeCents) && chargeCents > 0
        ? chargeCents
        : PLACEHOLDER_CHARGE_CENTS,
    currency: "eur",
    paymentMethodTypes: ["card"],
    appearance: {
      variables: {
        borderRadius: "2.5rem",
      },
    },
  } as StripeElementsOptions;

  return (
    <Elements stripe={getStripe()} options={stripeOptions}>
      <PaymentElement creditEuros={creditEuros} onPaid={onPaid} />
    </Elements>
  );
};

const PaymentElement = ({ creditEuros, onPaid }: Props) => {
  const [elementReady, setElementReady] = useState(false);
  const [noPaymentMethods, setNoPaymentMethods] = useState(false);
  const stripe = useStripe();
  const elements = useElements();

  const elementStyles = cva(
    cn("flex flex-col gap-4", PAYMENT_BUTTON_WIDTH_CLASS),
    {
      variants: {
        visible: {
          true: "",
          false: "hidden",
        },
      },
    },
  );

  const expressCheckoutOptions: StripeExpressCheckoutElementOptions = {
    buttonHeight: PAYMENT_BUTTON_HEIGHT_PX,
    buttonType: {
      googlePay: "buy" as GooglePayButtonType,
      applePay: "plain" as ApplePayButtonType,
    },
    buttonTheme: {
      applePay: "black" as ApplePayButtonTheme,
    },
    paymentMethods: {
      applePay: "always",
      googlePay: "always",
    },
  };

  const onReady = (e: StripeExpressCheckoutElementReadyEvent) => {
    const availablePaymentMethods = e.availablePaymentMethods;
    if (!availablePaymentMethods) {
      // No buttons will show
      console.log("error: no payment methods available", e);
      setNoPaymentMethods(true);
    } else {
      setElementReady(true);
    }
  };

  const onConfirm = async (event: StripeExpressCheckoutElementConfirmEvent) => {
    if (!stripe || !elements) return;
    const { error: submitError } = await elements.submit();

    if (submitError) {
      console.log("submitError", submitError);
      return;
    }

    const intent = await createStripeDepositAction(creditEuros);
    if ("error" in intent) {
      event.paymentFailed({ reason: "fail" });
      toast.error(intent.error);
      return;
    }

    const { error, paymentIntent } = await stripe.confirmPayment({
      // `elements` instance used to create the Express Checkout Element
      elements,
      // `clientSecret` from the created PaymentIntent
      clientSecret: intent.clientSecret,
      confirmParams: {
        return_url: `${clientEnv.NEXT_PUBLIC_URL}/shop`,
      },
      redirect: "if_required",
    });

    if (error) {
      // This point is only reached if there's an immediate error when
      // confirming the payment. Show the error to your customer (for example, payment details incomplete)
      console.log("error with payment", error);
    } else {
      onPaid?.(paymentIntent.id);
      // The payment UI automatically closes with a success animation.
      // Your customer is redirected to your `return_url`.
    }
  };

  return (
    <>
      <div className={elementStyles({ visible: elementReady })}>
        <ExpressCheckoutElement
          onConfirm={onConfirm}
          onReady={onReady}
          onLoadError={() => setNoPaymentMethods(true)}
          options={expressCheckoutOptions}
        />
        {/* <p className="text-center text-lg">
          0,25€ fee for card payments under 30€
        </p> */}
      </div>

      {!elementReady && !noPaymentMethods && (
        <div className="flex items-center justify-center gap-4 p-0">
          <span className="mb-2 animate-spin">
            {<AiOutlineLoading3Quarters size={25} />}
          </span>
        </div>
      )}
      {noPaymentMethods && (
        <div className="flex items-center justify-center gap-4 p-0">
          <span className="text-red-500">
            Failed to load card payment method
          </span>
        </div>
      )}
    </>
  );
};
