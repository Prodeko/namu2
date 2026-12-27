"use client";

import { ComponentProps, useEffect, useState } from "react";

import { getBlobUrlByName } from "@/common/blobServiceUtils";
import { formatCurrency } from "@/common/utils";
import Card from "@/components/ui/Card";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { showModal } from "@/components/ui/modal";
import { AddFundsFlow } from "@/components/ui/modal/flows/AddFundsFlow";
import { getCurrentUserBalance } from "@/server/actions/account/getBalance";
import { getOwnProfile } from "@/server/actions/account/getProfile";
import { searchOpen } from "@/state/shopSearch";
import { useAutoAnimate } from "@formkit/auto-animate/react";
import { useSignals } from "@preact/signals-react/runtime";

import { SearchField } from "./SearchField";
import { SearchTrigger } from "./SearchTrigger";

export const FeaturedSection = ({ ...props }: ComponentProps<"section">) => {
  useSignals();
  const [userBalance, setUserBalance] = useState("loading...");
  const [userFirstName, setUserFirstName] = useState("...");
  const [parent, enableAnimations] = useAutoAnimate<HTMLElement>({
    duration: 200,
  });
  // Animate the cards folding away, but bring them back instantly. A nav tab
  // tapped during search measures the target section's offsetTop on the next
  // frame, and cards still growing above it would make the scroll land short.
  enableAnimations(searchOpen.value);
  const refreshBalance = async () => {
    setUserBalance(formatCurrency(await getCurrentUserBalance()));
  };
  // The balance lives in client state, so a deposit has to pull the new value
  // in explicitly — the server action's revalidatePath never re-runs this.
  const openAddFunds = async () => {
    const ok = await showModal(AddFundsFlow);
    if (ok) void refreshBalance();
  };
  useEffect(() => {
    getCurrentUserBalance().then((balance) => {
      setUserBalance(formatCurrency(balance));
    });
    getOwnProfile().then((user) => {
      if (user.ok) setUserFirstName(user.firstName);
    });
  }, []);
  return (
    <section {...props} ref={parent} className="flex flex-col gap-8 lg:gap-4 ">
      <div className="flex items-center justify-between gap-4 px-5 md:px-12">
        <SectionTitle title={`Welcome, ${userFirstName}!`} />
        <SearchTrigger />
      </div>
      <SearchField />
      {/* Folds away while searching, so everything above the keyboard is results */}
      {!searchOpen.value && (
        <div className="no-scrollbar flex min-w-full gap-3 overflow-x-scroll px-5 md:gap-7 md:px-12">
          <Card
            as="button"
            imgFile={getBlobUrlByName("wallet.jpg")}
            imgAltText="wallet"
            topText="Balance"
            middleText={userBalance}
            bottomText="Click to Add Funds "
            onClick={() => void openAddFunds()}
          />
          <Card
            as="a"
            href="/wish"
            imgFile={getBlobUrlByName("wish.jpg")}
            imgAltText="wish"
            topText="Something missing?"
            middleText="Make a Wish!"
          />
        </div>
      )}
    </section>
  );
};
