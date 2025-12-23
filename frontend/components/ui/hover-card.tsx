import * as React from "react";
import { cn } from "@/utils";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

interface HoverCardProps {
  children: React.ReactNode;
  openDelay?: number;
  closeDelay?: number;
}

interface HoverCardTriggerProps {
  children: React.ReactNode;
  asChild?: boolean;
}

interface HoverCardContentProps extends React.HTMLAttributes<HTMLDivElement> {
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  sideOffset?: number;
}

interface HoverCardContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
  openDelay: number;
  closeDelay: number;
}

const defaultContextValue: HoverCardContextValue = {
  open: false,
  setOpen: () => undefined,
  openDelay: 300,
  closeDelay: 150,
};

const HoverCardContext = React.createContext<HoverCardContextValue>(defaultContextValue);

function HoverCard({ children, openDelay = 300, closeDelay = 150 }: HoverCardProps) {
  const [open, setOpen] = React.useState(false);

  const contextValue = React.useMemo(() => ({ open, setOpen, openDelay, closeDelay }), [open, openDelay, closeDelay]);

  return (
    <HoverCardContext.Provider value={contextValue}>
      <Popover open={open} onOpenChange={setOpen}>
        {children}
      </Popover>
    </HoverCardContext.Provider>
  );
}

function HoverCardTrigger({ children, asChild = false }: HoverCardTriggerProps) {
  const { setOpen, openDelay, closeDelay } = React.useContext(HoverCardContext);
  const openTimeoutRef = React.useRef<NodeJS.Timeout | null>(null);
  const closeTimeoutRef = React.useRef<NodeJS.Timeout | null>(null);

  const handleMouseEnter = () => {
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
    openTimeoutRef.current = setTimeout(() => {
      setOpen(true);
    }, openDelay);
  };

  const handleMouseLeave = () => {
    if (openTimeoutRef.current) {
      clearTimeout(openTimeoutRef.current);
      openTimeoutRef.current = null;
    }
    closeTimeoutRef.current = setTimeout(() => {
      setOpen(false);
    }, closeDelay);
  };

  React.useEffect(
    () => () => {
      if (openTimeoutRef.current) clearTimeout(openTimeoutRef.current);
      if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    },
    [],
  );

  return (
    <PopoverTrigger asChild={asChild} onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave}>
      {children}
    </PopoverTrigger>
  );
}

function HoverCardContent({
  className,
  side = "bottom",
  align = "center",
  sideOffset = 4,
  children,
  ...props
}: HoverCardContentProps) {
  const { setOpen, closeDelay } = React.useContext(HoverCardContext);
  const closeTimeoutRef = React.useRef<NodeJS.Timeout | null>(null);

  const handleMouseEnter = () => {
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
  };

  const handleMouseLeave = () => {
    closeTimeoutRef.current = setTimeout(() => {
      setOpen(false);
    }, closeDelay);
  };

  React.useEffect(
    () => () => {
      if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    },
    [],
  );

  return (
    <PopoverContent
      className={cn("w-[360px]", className)}
      side={side}
      align={align}
      sideOffset={sideOffset}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      {...props}
    >
      {children}
    </PopoverContent>
  );
}

export { HoverCard, HoverCardContent, HoverCardTrigger };
