"use client";

import {
  Children,
  type ReactElement,
  type ReactNode,
  isValidElement,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { FatButton } from "@/components/ui/Buttons/FatButton";
import { useModal } from "@ebay/nice-modal-react";
import { animated, useSpring, useSprings } from "@react-spring/web";

import { type ModalNav, ModalNavContext, useModalNav } from "./ModalNavContext";
import { ModalShell } from "./ModalShell";

type ButtonIntent = "primary" | "secondary" | "tertiary" | "header";

const AnimatedDiv = animated("div");

/* -------------------------------------------------------------------------- */
/* Pages                                                                       */
/* -------------------------------------------------------------------------- */

export interface ModalPageProps {
  children: ReactNode;
  title?: string;
  subtitle?: string;
  /** Stable name for targeted navigation via `nav.goTo(id)`. */
  id?: string;
  /** Defaults to `true`. When `false`, the X button, outside-click and ESC are disabled. */
  dismissible?: boolean;
  /**
   * Mount this page when the modal opens and keep it mounted, parked offscreen
   * and inert while inactive. Use it for content that is slow to initialise,
   * such as third-party iframes, so it is ready when the user reaches the page.
   */
  keepMounted?: boolean;
}

/** Marker component — `Modal` reads its props; it never renders itself. */
const ModalPage = (_props: ModalPageProps): ReactNode => null;

/* -------------------------------------------------------------------------- */
/* Paged content (horizontal slide + animated height)                          */
/* -------------------------------------------------------------------------- */

interface MeasuredPageProps {
  active: boolean;
  onHeight: (height: number) => void;
  children: ReactNode;
}

const MeasuredPage = ({ active, onHeight, children }: MeasuredPageProps) => {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!active || !ref.current) return;
    const element = ref.current;
    const report = () => onHeight(element.getBoundingClientRect().height);
    report();
    const observer = new ResizeObserver(report);
    observer.observe(element);
    return () => observer.disconnect();
  }, [active, onHeight]);

  return <div ref={ref}>{children}</div>;
};

interface PagedContentProps {
  index: number;
  pages: ReactElement<ModalPageProps>[];
}

const pageSpringConfig = { tension: 320, friction: 32 };

/** Active page sits in view; earlier pages park left, later pages right. */
const pagePosition = (page: number, active: number) => ({
  opacity: page === active ? 1 : 0,
  x: page === active ? 0 : page < active ? -100 : 100,
});

const PagedContent = ({ index, pages }: PagedContentProps) => {
  const [height, setHeight] = useState<number>();

  // The page sliding out stays mounted until its animation settles.
  const [shownIndex, setShownIndex] = useState(index);
  const [leavingIndex, setLeavingIndex] = useState<number>();
  if (shownIndex !== index) {
    setShownIndex(index);
    setLeavingIndex(shownIndex);
  }

  const [pageSprings, pageApi] = useSprings(pages.length, (i) => ({
    // The first page slides in from the right when the modal opens.
    from: { opacity: 0, x: i < index ? -100 : 100 },
    to: pagePosition(i, index),
    config: pageSpringConfig,
  }));

  useEffect(() => {
    pageApi.start((i) => ({
      to: pagePosition(i, index),
      onRest: (result) => {
        if (result.finished && i !== index) {
          setLeavingIndex((leaving) => (leaving === i ? undefined : leaving));
        }
      },
    }));
  }, [pageApi, index]);

  const heightSpring = useSpring({
    height,
    config: { tension: 320, friction: 32 },
  });

  return (
    <AnimatedDiv
      style={height === undefined ? undefined : heightSpring}
      className="relative w-full shrink-0 overflow-hidden"
    >
      {pageSprings.map((style, i) => {
        const page = pages[i];
        const active = i === index;
        if (
          !page ||
          !(active || i === leavingIndex || page.props.keepMounted)
        ) {
          return null;
        }
        return (
          <AnimatedDiv
            // biome-ignore lint/suspicious/noArrayIndexKey: pages are a fixed positional sequence
            key={i}
            style={{
              opacity: style.opacity,
              transform: style.x.to((x) => `translateX(${x}%)`),
            }}
            className="absolute inset-x-0 top-0 w-full"
            inert={!active}
          >
            <MeasuredPage active={active} onHeight={setHeight}>
              {page.props.children}
            </MeasuredPage>
          </AnimatedDiv>
        );
      })}
    </AnimatedDiv>
  );
};

/* -------------------------------------------------------------------------- */
/* Modal root                                                                  */
/* -------------------------------------------------------------------------- */

interface ModalProps {
  children: ReactNode;
  /** Show the modal-level step indicator (off by default). */
  showProgress?: boolean;
  /**
   * Force the bottom-sheet presentation on every viewport (off by default).
   * Full-width on mobile/tablet, centered and capped at `max-w-screen-lg` on
   * desktop (`lg+`).
   */
  forceBottomSheet?: boolean;
}

const ModalRoot = ({
  children,
  showProgress,
  forceBottomSheet,
}: ModalProps) => {
  const modal = useModal();
  const [index, setIndex] = useState(0);

  const pages = useMemo(
    () =>
      Children.toArray(children).filter(
        (child): child is ReactElement<ModalPageProps> =>
          isValidElement(child) && child.type === ModalPage,
      ),
    [children],
  );

  const pageCount = pages.length;
  const safeIndex = Math.min(index, Math.max(pageCount - 1, 0));
  const activePage = pages[safeIndex];
  const dismissible = activePage?.props.dismissible ?? true;

  const goToIndex = useCallback(
    (target: number) => {
      if (target < 0 || target >= pageCount || target === safeIndex) return;
      setIndex(target);
    },
    [pageCount, safeIndex],
  );

  const resolveAndHide = useCallback(
    (value: unknown) => {
      modal.resolve(value);
      modal.hide();
    },
    [modal],
  );

  const nav = useMemo<ModalNav>(
    () => ({
      next: () => goToIndex(safeIndex + 1),
      back: () => goToIndex(safeIndex - 1),
      goTo: (id: string) => {
        const target = pages.findIndex((page) => page.props.id === id);
        if (target >= 0) {
          goToIndex(target);
        }
      },
      close: () => resolveAndHide(undefined),
      resolve: (value: unknown) => resolveAndHide(value),
      currentIndex: safeIndex,
      pageCount,
    }),
    [goToIndex, pages, safeIndex, pageCount, resolveAndHide],
  );

  return (
    <ModalNavContext.Provider value={nav}>
      <ModalShell
        open={modal.visible}
        onExited={() => modal.remove()}
        dismissible={dismissible}
        onDismiss={nav.close}
        title={activePage?.props.title}
        subtitle={activePage?.props.subtitle}
        showProgress={showProgress}
        forceBottomSheet={forceBottomSheet}
        currentIndex={safeIndex}
        pageCount={pageCount}
      >
        <PagedContent index={safeIndex} pages={pages} />
      </ModalShell>
    </ModalNavContext.Provider>
  );
};

/* -------------------------------------------------------------------------- */
/* Action buttons                                                              */
/* -------------------------------------------------------------------------- */

const ModalActions = ({ children }: { children: ReactNode }) => (
  <div className="mt-2 flex w-full gap-3 md:gap-6">{children}</div>
);

interface NextButtonProps {
  text?: string;
  intent?: ButtonIntent;
  /** Run before advancing; return `false` (or throw) to block navigation. */
  onBeforeNext?: () => boolean | Promise<boolean>;
}

const NextButton = ({
  text = "Next",
  intent = "primary",
  onBeforeNext,
}: NextButtonProps) => {
  const nav = useModalNav();
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    if (onBeforeNext) {
      setLoading(true);
      try {
        const ok = await onBeforeNext();
        if (!ok) return;
      } catch {
        return;
      } finally {
        setLoading(false);
      }
    }
    nav.next();
  };

  return (
    <FatButton
      buttonType="button"
      text={text}
      loading={loading}
      intent={intent}
      onClick={handleClick}
    />
  );
};

interface SimpleButtonProps {
  text?: string;
  intent?: ButtonIntent;
}

const BackButton = ({
  text = "Back",
  intent = "tertiary",
}: SimpleButtonProps) => {
  const nav = useModalNav();
  return (
    <FatButton
      buttonType="button"
      text={text}
      intent={intent}
      onClick={nav.back}
    />
  );
};

const CloseButton = ({
  text = "Close",
  intent = "primary",
}: SimpleButtonProps) => {
  const nav = useModalNav();
  return (
    <FatButton
      buttonType="button"
      text={text}
      intent={intent}
      onClick={nav.close}
    />
  );
};

interface ActionButtonProps {
  text: string;
  intent?: ButtonIntent;
  /** Custom handler; receives the nav surface so it can advance/resolve/close. */
  onClick: (nav: ModalNav) => void | Promise<void>;
}

const ActionButton = ({
  text,
  intent = "primary",
  onClick,
}: ActionButtonProps) => {
  const nav = useModalNav();
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    setLoading(true);
    try {
      await onClick(nav);
    } finally {
      setLoading(false);
    }
  };

  return (
    <FatButton
      buttonType="button"
      text={text}
      loading={loading}
      intent={intent}
      onClick={handleClick}
    />
  );
};

/* -------------------------------------------------------------------------- */
/* Compound export                                                             */
/* -------------------------------------------------------------------------- */

export const Modal = Object.assign(ModalRoot, {
  Page: ModalPage,
  Actions: ModalActions,
  NextButton,
  BackButton,
  CloseButton,
  ActionButton,
});
