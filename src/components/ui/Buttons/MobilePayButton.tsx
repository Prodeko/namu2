import Image from "next/image";
import { ComponentPropsWithRef } from "react";

import { getBlobUrlByName } from "@/common/blobServiceUtils";
import {
  PAYMENT_BUTTON_HEIGHT_PX,
  PAYMENT_BUTTON_WIDTH_CLASS,
} from "@/components/ui/payment/paymentButton";
import { cn } from "@/lib/utils";

interface ButtonProps extends ComponentPropsWithRef<"a"> {
  text: string;
  href: string;
}

export const MobilePayButton = ({ text, href, ...props }: ButtonProps) => {
  return (
    <a
      href={href}
      target="_blank"
      className={cn(
        "flex items-center justify-center gap-2 rounded-full bg-[#5A78FF] px-10 text-lg font-medium text-white",
        PAYMENT_BUTTON_WIDTH_CLASS,
      )}
      style={{ height: PAYMENT_BUTTON_HEIGHT_PX }}
      {...props}
    >
      <div className="relative h-5 w-5">
        <Image
          src={getBlobUrlByName("mobilepay_white.png")}
          alt="mobilepay"
          layout="fill"
          objectFit="cover"
        />
      </div>
      {text}
    </a>
  );
};
