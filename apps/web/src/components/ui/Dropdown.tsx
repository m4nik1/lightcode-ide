import {
  useId,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from "react";
import { ChevronDownIcon } from "lucide-react";
import { cn } from "../../lib/utils";
import { ui } from "../../theme";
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
  /** Control that opens the menu (rendered with Radix `asChild`). */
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
      <DropdownMenuTrigger asChild disabled={disabled}>
        {trigger}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={align}
        side={side}
        sideOffset={sideOffset}
        className={cn(ui.menuContent, "w-auto", contentClassName)}
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export type DropdownTriggerButtonProps = ComponentProps<"button"> & {
  chevronClassName?: string;
};

/** Ghost picker button with a chevron that rotates while the menu is open. */
export function DropdownTriggerButton({
  className,
  chevronClassName,
  children,
  ...props
}: DropdownTriggerButtonProps) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        ui.ghostButton,
        "group/trigger gap-1.5 px-2 disabled:pointer-events-none disabled:opacity-40",
        className,
      )}
    >
      {children}
      <ChevronDownIcon
        aria-hidden
        className={cn(
          "size-3.5 shrink-0 opacity-70 transition-transform group-data-[state=open]/trigger:rotate-180",
          chevronClassName,
        )}
      />
    </button>
  );
}

export type DropdownItemProps = ComponentProps<typeof DropdownMenuItem> & {
  /** Keep the menu open after selecting this item. */
  keepOpen?: boolean;
};

export function DropdownItem({
  className,
  keepOpen,
  onSelect,
  ...props
}: DropdownItemProps) {
  return (
    <DropdownMenuItem
      {...props}
      onSelect={
        keepOpen
          ? (event) => {
              event.preventDefault();
              onSelect?.(event);
            }
          : onSelect
      }
      className={cn(ui.menuItem, className)}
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
  return (
    <>
      {label && <DropdownLabel>{label}</DropdownLabel>}
      <DropdownMenuRadioGroup aria-label={ariaLabel ?? label} {...props} />
    </>
  );
}

export type DropdownRadioItemProps = ComponentProps<
  typeof DropdownMenuRadioItem
> & {
  /** Keep the menu open after selecting this item. */
  keepOpen?: boolean;
};

export function DropdownRadioItem({
  className,
  keepOpen,
  onSelect,
  ...props
}: DropdownRadioItemProps) {
  return (
    <DropdownMenuRadioItem
      {...props}
      onSelect={
        keepOpen
          ? (event) => {
              event.preventDefault();
              onSelect?.(event);
            }
          : onSelect
      }
      className={cn(ui.menuItem, "pr-8", className)}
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

export function DropdownLabel({
  className,
  ...props
}: ComponentProps<typeof DropdownMenuLabel>) {
  return (
    <DropdownMenuLabel className={cn(ui.menuLabel, className)} {...props} />
  );
}

export function DropdownSeparator({
  className,
  ...props
}: ComponentProps<typeof DropdownMenuSeparator>) {
  return (
    <DropdownMenuSeparator
      className={cn(ui.menuSeparator, className)}
      {...props}
    />
  );
}
