import type { ComponentPropsWithRef } from "react";

import { cn } from "@/lib/utils";

type AddFundsInputProps = Omit<
  ComponentPropsWithRef<"input">,
  "type" | "value"
> & {
  /** The amount exactly as typed, e.g. "0," or "7.5". */
  value: string;
};

/**
 * Large centered euro amount. The input is exactly as wide as its text: an
 * invisible copy of the text shares the input's grid cell and sizes it, so
 * partial input such as "0." is never clipped.
 */
export const AddFundsInput = ({
  value,
  placeholder = "0",
  className,
  ...props
}: AddFundsInputProps) => (
  <div
    className={cn(
      "flex items-baseline justify-center text-5xl font-bold text-neutral-700 md:text-7xl",
      className,
    )}
  >
    <span className="inline-grid">
      <span
        aria-hidden
        className="invisible col-start-1 row-start-1 whitespace-pre"
      >
        {value || placeholder}
      </span>
      <input
        {...props}
        value={value}
        placeholder={placeholder}
        type="text"
        // Numeric keypad with the locale's decimal separator on phones.
        inputMode="decimal"
        autoComplete="off"
        // Zero intrinsic width, stretched to the cell the copy sizes. Height
        // is one line (line-height is 1em): browsers otherwise make text
        // inputs ~1.2em tall and centre the text, lowering it below the €.
        size={1}
        className="col-start-1 row-start-1 h-[1em] w-0 min-w-full border-none bg-transparent p-0 text-center placeholder:text-neutral-300 focus:outline-none"
      />
    </span>
    €
  </div>
);
