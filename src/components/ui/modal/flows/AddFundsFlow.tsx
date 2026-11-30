"use client";

import { useQRCode } from "next-qrcode";
import { Dispatch, SetStateAction, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";

import { NonEmptyArray } from "@/common/types";
import { getDeviceType } from "@/common/utils";
import { AddFundsInput } from "@/components/ui/AddFundsInput";
import { MobilePayButton } from "@/components/ui/Buttons/MobilePayButton";
import { InfoTip } from "@/components/ui/InfoTip";
import { RadioInput, RadioRefActions } from "@/components/ui/RadioInput";
import { StripeExpressPayment } from "@/components/ui/payment/StripeExpressPayment";
import { addMobilePayFundsAction } from "@/server/actions/transaction/addFunds";
import { confirmStripeDepositAction } from "@/server/actions/transaction/stripeDeposit";
import { DeviceType } from "@prisma/client";

import { Modal } from "../Modal";
import { useModalNav } from "../ModalNavContext";
import { createModalFlow } from "../modalSystem";

interface AmountProps {
  amount: number;
  setAmount: Dispatch<SetStateAction<number>>;
}

/** Digits with at most one "." or "," and two decimals, e.g. "0," or "7.50". */
const AMOUNT_INPUT_PATTERN = /^\d*([.,]\d{0,2})?$/;

const parseAmount = (text: string) => Number.parseFloat(text.replace(",", "."));

const formatAmount = (amount: number) =>
  Number.isFinite(amount) ? String(amount) : "";

/** Shows why `amount` cannot be paid and returns false, or returns true. */
const validateAmount = (amount: number) => {
  if (Number.isNaN(amount) || amount < 0.01) {
    toast.error("Amount must be greater than 0.01");
    return false;
  }
  return true;
};

const ChooseAmount = ({ amount, setAmount }: AmountProps) => {
  const nav = useModalNav();
  const inputRef = useRef<HTMLInputElement>(null);
  const radioRef = useRef<RadioRefActions<string>>(null);
  // The typed text, kept separately so partial input like "0," survives.
  const [text, setText] = useState(() => formatAmount(amount));

  const changeText = (next: string) => {
    setText(next);
    setAmount(parseAmount(next));
  };

  const presetOptions: NonEmptyArray<string> = ["5€", "10€", "15€", "Custom"];
  const getDefaultValue = () => {
    const i = presetOptions.indexOf(`${amount}€`);
    return i > -1 ? presetOptions[i] : "Custom";
  };

  const handlePresetChange = (option: string) => {
    if (option === "Custom") {
      changeText("");
      inputRef.current?.focus();
    } else {
      changeText(option.replace("€", ""));
    }
  };

  const proceed = () => {
    if (validateAmount(amount)) nav.next();
  };

  // iOS's decimal keypad has no return key; its "Done" button only blurs the
  // input. On touch devices, treat a blur as Done unless a tap, Tab/Escape or
  // the app losing focus caused it.
  const lastInteraction = useRef(0);
  useEffect(() => {
    const mark = () => {
      lastInteraction.current = performance.now();
    };
    document.addEventListener("pointerdown", mark, true);
    return () => document.removeEventListener("pointerdown", mark, true);
  }, []);
  const handleBlur = () => {
    const input = inputRef.current;
    const causedByInteraction =
      performance.now() - lastInteraction.current < 500;
    if (
      !input ||
      input.closest("[inert]") || // page already left, e.g. after Enter
      causedByInteraction ||
      !document.hasFocus() ||
      !window.matchMedia("(pointer: coarse)").matches
    ) {
      return;
    }
    proceed();
  };

  return (
    <div className="flex w-full flex-col items-center gap-6 md:gap-12">
      <RadioInput
        options={presetOptions}
        style="rounded"
        onChange={handlePresetChange}
        defaultValue={getDefaultValue()}
        ref={radioRef}
      />
      <form
        className="w-full"
        onSubmit={(event) => {
          event.preventDefault();
          proceed();
        }}
      >
        <AddFundsInput
          ref={inputRef}
          value={text}
          aria-label="Amount in euros"
          enterKeyHint="done"
          tabIndex={-1}
          onChange={(event) => {
            if (AMOUNT_INPUT_PATTERN.test(event.target.value)) {
              changeText(event.target.value);
            }
          }}
          onClick={() => radioRef.current?.setValueFromRef("Custom")}
          onKeyDown={(event) => {
            if (event.key === "Tab" || event.key === "Escape") {
              lastInteraction.current = performance.now();
            }
          }}
          onBlur={handleBlur}
        />
      </form>
    </div>
  );
};

/**
 * MobilePay app link. Once the user has left for MobilePay and come back,
 * it greys out and reminds them to press Proceed. It stays tappable for a
 * retry, and resets if the amount changes.
 */
const MobilePayDeepLink = ({
  amount,
  href,
}: {
  amount: number;
  href: string;
}) => {
  // The amount the user returned from paying, if any.
  const [returnedForAmount, setReturnedForAmount] = useState<number>();
  const pendingTrip = useRef<{ amount: number; left: boolean } | undefined>(
    undefined,
  );

  useEffect(() => {
    const onVisibilityChange = () => {
      const trip = pendingTrip.current;
      if (!trip) return;
      if (document.visibilityState === "hidden") {
        trip.left = true;
      } else if (trip.left) {
        pendingTrip.current = undefined;
        setReturnedForAmount(trip.amount);
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  const returned = returnedForAmount === amount;
  return (
    <MobilePayButton
      href={href}
      text={returned ? "Tap proceed after payment" : "MobilePay"}
      muted={returned}
      onClick={() => {
        // Only a real switch to the MobilePay app counts; if the link
        // fails, the page never hides and the button stays as it is.
        pendingTrip.current = { amount, left: false };
      }}
    />
  );
};

const MobilePayInstructions = ({ amount }: { amount: number }) => (
  <p className="text-md text-center md:text-xl">
    Pay {amount}€ to <b>43477</b> and click <b>proceed</b>
    <InfoTip
      label="About MobilePay payments"
      text="MobilePay payments require you to manually click Proceed once the payment has gone through."
    />
  </p>
);

const ConfirmPayment = ({ amount }: { amount: number }) => {
  const nav = useModalNav<boolean>();
  const getMobilePayDeepLink = `mobilepayfi://send?phone=43477&amount=${amount}&comment=Namutalletus&lock=1`;
  const getMobilePayLink = `https://mobilepay.fi/Yrityksille/Maksulinkki/maksulinkki-vastaus?phone=43477&amount=${amount}&comment=Namutalletus&lock=1`;
  const { Canvas } = useQRCode();
  // Unknown until mounted: device detection reads navigator, so render no
  // device-specific payment options during SSR or the first client render.
  const [deviceType, setDeviceType] = useState<DeviceType>();
  useEffect(() => {
    setDeviceType(getDeviceType());
  }, []);

  const commitStripe = async (paymentIntentId: string) => {
    const result = await confirmStripeDepositAction(paymentIntentId);
    if (result.error) {
      toast.error(result.error);
    } else nav.resolve(true);
  };

  return (
    <div className="flex w-full flex-col items-center gap-6 md:gap-12">
      {deviceType && deviceType !== DeviceType.MOBILE && (
        <div className="flex flex-col items-center gap-2">
          <Canvas
            text={getMobilePayLink}
            options={{
              color: {
                dark: "#303030FF",
                light: "#00000000",
              },
            }}
          />
          <MobilePayInstructions amount={amount} />
        </div>
      )}

      {/*  MobilePay deeplink only available on personal mobile devices */}
      {deviceType === DeviceType.MOBILE && (
        <div className="flex w-full flex-col items-center gap-2 px-3">
          <MobilePayDeepLink amount={amount} href={getMobilePayDeepLink} />
          <MobilePayInstructions amount={amount} />
        </div>
      )}

      {/* Stripe payment not available on guild room tablet */}
      {deviceType && deviceType !== DeviceType.GUILDROOM_TABLET && (
        <div className="flex w-full flex-col items-center gap-0 px-3">
          <StripeExpressPayment creditEuros={amount} onPaid={commitStripe} />
          <p className="text-md text-center md:text-xl">
            <b>0,25€</b> fee for card payments <b>under 30€</b>
          </p>
        </div>
      )}

      <Modal.Actions>
        <Modal.BackButton text="Back" />
        <Modal.ActionButton
          text="Proceed"
          onClick={async (nav) => {
            const result = await addMobilePayFundsAction(amount);
            if (result?.error) {
              toast.error(result.error);
            } else nav.resolve(true);
          }}
        />
      </Modal.Actions>
    </div>
  );
};

const AddFundsFlowContent = () => {
  const [amount, setAmount] = useState(5);

  return (
    <Modal showProgress>
      <Modal.Page id="amount" title="Add Funds" subtitle="Choose amount">
        <ChooseAmount amount={amount} setAmount={setAmount} />
        <Modal.Actions>
          <Modal.NextButton
            text="Proceed"
            onBeforeNext={() => validateAmount(amount)}
          />
        </Modal.Actions>
      </Modal.Page>

      {/* Mounted from the start so the wallet button is ready on arrival. */}
      <Modal.Page
        id="pay"
        title="Add Funds"
        subtitle="Confirm payment"
        keepMounted
      >
        <ConfirmPayment amount={amount} />
      </Modal.Page>
    </Modal>
  );
};

export const AddFundsFlow = createModalFlow<Record<string, never>, boolean>(
  () => <AddFundsFlowContent />,
);
