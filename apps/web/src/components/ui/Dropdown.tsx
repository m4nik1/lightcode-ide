import {
  useId,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from "react";
import { ChevronDownIcon } from "lucide-react";
import { cn } from "../../lib/utils";
import { Button } from "./button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./dropdown-menu";

export type DropdownProps = {
  /** Control that opens the menu (rendered with Base UI `render`). */
  trigger: ReactElement;
  children: ReactNode;
  disabled?: boolean;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  align?: ComponentProps<typeof DropdownMenuContent>["align"];
  side?: ComponentProps<typeof DropdownMenuContent>["side"];
  sideOffset?: number;
  contentClassName?: string;
};

/** Styled dropdown menu: wires trigger, portal, surface and motion in one place. */
export function Dropdown({
  trigger,
  children,
  disabled,
  open,
  defaultOpen,
  onOpenChange,
  align = "start",
  side,
  sideOffset = 6,
  contentClassName,
}: DropdownProps) {
  return (
    <DropdownMenu
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange}
    >
      <DropdownMenuTrigger disabled={disabled} render={trigger} />
      <DropdownMenuContent
        align={align}
        side={side}
        sideOffset={sideOffset}
        className={cn("w-auto", contentClassName)}
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export type DropdownTriggerButtonProps = ComponentProps<typeof Button> & {
  chevronClassName?: string;
};

/** Ghost picker button with a chevron that rotates while the menu is open. */
export function DropdownTriggerButton({
  className,
  chevronClassName,
  children,
  variant = "ghost",
  size = "lg",
  ...props
}: DropdownTriggerButtonProps) {
  return (
    <Button
      variant={variant}
      size={size}
      {...props}
      className={cn(
        "group/trigger gap-1.5 px-2 text-fg-secondary hover:text-fg",
        className,
      )}
    >
      {children}
      <ChevronDownIcon
        aria-hidden
        className={cn(
          "size-3.5 shrink-0 opacity-70 transition-transform group-data-popup-open/trigger:rotate-180",
          chevronClassName,
        )}
      />
    </Button>
  );
}

export type DropdownItemProps = ComponentProps<typeof DropdownMenuItem> & {
  /** Keep the menu open after selecting this item. */
  keepOpen?: boolean;
};

export function DropdownItem({
  keepOpen,
  closeOnClick,
  ...props
}: DropdownItemProps) {
  return (
    <DropdownMenuItem
      closeOnClick={closeOnClick ?? !keepOpen}
      {...props}
    />
  );
}

export type DropdownRadioGroupProps = ComponentProps<
  typeof DropdownMenuRadioGroup
> & {
  /** Optional heading rendered above the group and used as its accessible name. */
  label?: string;
};

export function DropdownRadioGroup({
  label,
  "aria-label": ariaLabel,
  ...props
}: DropdownRadioGroupProps) {
  const labelId = useId();
  if (!label) {
    return <DropdownMenuRadioGroup aria-label={ariaLabel} {...props} />;
  }
  return (
    <DropdownMenuGroup aria-labelledby={labelId}>
      <DropdownLabel id={labelId}>{label}</DropdownLabel>
      <DropdownMenuRadioGroup aria-label={ariaLabel ?? label} {...props} />
    </DropdownMenuGroup>
  );
}

export type DropdownRadioItemProps = ComponentProps<
  typeof DropdownMenuRadioItem
> & {
  /** Keep the menu open after selecting this item. */
  keepOpen?: boolean;
};

export function DropdownRadioItem({
  keepOpen,
  closeOnClick,
  ...props
}: DropdownRadioItemProps) {
  return (
    <DropdownMenuRadioItem
      closeOnClick={closeOnClick ?? !keepOpen}
      {...props}
    />
  );
}

export type DropdownGroupProps = ComponentProps<typeof DropdownMenuGroup> & {
  /** Optional heading linked to the group via `aria-labelledby`. */
  label?: string;
};

export function DropdownGroup({
  label,
  children,
  ...props
}: DropdownGroupProps) {
  const labelId = useId();
  return (
    <DropdownMenuGroup
      aria-labelledby={label ? labelId : undefined}
      {...props}
    >
      {label && <DropdownLabel id={labelId}>{label}</DropdownLabel>}
      {children}
    </DropdownMenuGroup>
  );
}

export function DropdownLabel(
  props: ComponentProps<typeof DropdownMenuLabel>,
) {
  return <DropdownMenuLabel {...props} />;
}

export function DropdownSeparator(
  props: ComponentProps<typeof DropdownMenuSeparator>,
) {
  return <DropdownMenuSeparator {...props} />;
}
