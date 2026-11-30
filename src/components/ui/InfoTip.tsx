"use client";

import { useEffect, useId, useRef, useState } from "react";
import { HiOutlineInformationCircle } from "react-icons/hi";

interface InfoTipProps {
  /** Explanation shown in the bubble. */
  text: string;
  /** Accessible name for the icon button. */
  label?: string;
}

/**
 * An (i) icon that shows `text` on mouse hover, or toggles it on tap.
 * The bubble opens below the icon, right-aligned, and is not portalled.
 */
export const InfoTip = ({ text, label = "More information" }: InfoTipProps) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);
  const lastPointerType = useRef<string | undefined>(undefined);
  const tipId = useId();

  // Touch devices give no hover or reliable blur, so close on a tap elsewhere.
  useEffect(() => {
    if (!open) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () =>
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, [open]);

  // A tap also fires pointerenter just before click; reacting to it would
  // open the tip and the click would close it again.
  const onMouse =
    (value: boolean) => (event: React.PointerEvent<HTMLSpanElement>) => {
      if (event.pointerType === "mouse") setOpen(value);
    };

  return (
    <span
      ref={rootRef}
      className="relative inline-flex align-middle"
      onPointerEnter={onMouse(true)}
      onPointerLeave={onMouse(false)}
    >
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? tipId : undefined}
        onPointerDown={(event) => {
          lastPointerType.current = event.pointerType;
        }}
        onClick={() => {
          // Hover already opened it for a mouse; a click should not hide it.
          // Touch and keyboard (no pointerdown) toggle.
          const mouse = lastPointerType.current === "mouse";
          lastPointerType.current = undefined;
          setOpen((value) => mouse || !value);
        }}
        className="ml-1 rounded-full text-neutral-500 hover:text-neutral-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-400"
      >
        <HiOutlineInformationCircle className="h-5 w-5" />
      </button>
      {open && (
        <span
          id={tipId}
          role="tooltip"
          className="absolute right-0 top-full z-10 mt-2 w-56 rounded-xl bg-neutral-800 px-3 py-2 text-left text-sm font-normal text-white shadow-lg"
        >
          {text}
        </span>
      )}
    </span>
  );
};
