import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { AlertDialog } from "radix-ui";
import { cn } from "../../lib/utils";
import { ui } from "../../theme";

type ConfirmDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  tone?: "default" | "danger";
  /**
   * Where focus goes when the dialog closes, for openers that unmount (a menu
   * item). Defaults to whatever had focus when the dialog opened.
   */
  returnFocusRef?: RefObject<HTMLElement | null>;
};

/** A small modal for actions that deserve a second look. Focus starts on Cancel. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm,
  tone = "default",
  returnFocusRef,
}: ConfirmDialogProps) {
  // Controlled with no Trigger, so Radix has nothing to return focus to.
  // A layout effect runs before Radix moves focus into the dialog.
  const openerRef = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const active = document.activeElement;
    openerRef.current = active instanceof HTMLElement ? active : null;
  }, [open]);

  function restoreFocus(event: Event) {
    const target = [returnFocusRef?.current, openerRef.current].find(
      (element) => element?.isConnected,
    );
    openerRef.current = null;
    if (!target) return;
    event.preventDefault();
    target.focus();
  }

  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-scrim" />
        <AlertDialog.Content
          onCloseAutoFocus={restoreFocus}
          className={cn(
            "fixed top-1/2 left-1/2 z-50 w-[calc(100%-32px)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-line-strong bg-raised p-5 text-fg shadow-popover",
          )}
        >
          <AlertDialog.Title className="m-0 text-[15px] font-semibold">
            {title}
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-2 mb-0 text-[13px] leading-relaxed text-fg-muted">
            {description}
          </AlertDialog.Description>
          <div className="mt-5 flex justify-end gap-2">
            <AlertDialog.Cancel className={ui.secondaryButton}>
              Cancel
            </AlertDialog.Cancel>
            <AlertDialog.Action
              onClick={onConfirm}
              className={tone === "danger" ? ui.dangerButton : ui.primaryButton}
            >
              {confirmLabel}
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
