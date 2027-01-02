// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ConfirmDialog } from "./ConfirmDialog";
import { Button } from "./button";
import { Textarea } from "./textarea";
import { Kbd, KbdGroup } from "./kbd";
import { Skeleton } from "./skeleton";
import { Separator } from "./separator";
import {
  Dropdown,
  DropdownGroup,
  DropdownItem,
  DropdownRadioGroup,
  DropdownRadioItem,
  DropdownSeparator,
  DropdownTriggerButton,
} from "./Dropdown";
import * as Menu from "./dropdown-menu";
import * as Ctx from "./context-menu";
import * as Dlg from "./dialog";
import * as AlertDlg from "./alert-dialog";
import * as Tip from "./tooltip";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("confirms only on the confirm button and starts focus on Cancel", async () => {
  const confirm = vi.fn();
  const change = vi.fn();
  render(
    <ConfirmDialog
      open
      onOpenChange={change}
      title="Delete?"
      description="Gone for good."
      confirmLabel="Delete"
      onConfirm={confirm}
    />,
  );
  const cancel = await screen.findByRole("button", { name: "Cancel" });
  await waitFor(() => expect(document.activeElement).toBe(cancel));
  fireEvent.click(cancel);
  expect(change).toHaveBeenLastCalledWith(false);
  expect(confirm).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  expect(confirm).toHaveBeenCalledOnce();
});

it("exposes checkbox and radio states and forwards submenu selections", async () => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  const select = vi.fn();
  render(
    <Menu.DropdownMenu defaultOpen>
      <Menu.DropdownMenuTrigger render={<Button variant="outline" />}>
        Options
      </Menu.DropdownMenuTrigger>
      <Menu.DropdownMenuContent>
        <Menu.DropdownMenuGroup>
          <Menu.DropdownMenuLabel>Display</Menu.DropdownMenuLabel>
          <Menu.DropdownMenuCheckboxItem checked>Visible</Menu.DropdownMenuCheckboxItem>
          <Menu.DropdownMenuRadioGroup value="compact">
            <Menu.DropdownMenuRadioItem value="compact">Compact</Menu.DropdownMenuRadioItem>
          </Menu.DropdownMenuRadioGroup>
        </Menu.DropdownMenuGroup>
        <Menu.DropdownMenuSeparator />
        <Menu.DropdownMenuSub defaultOpen>
          <Menu.DropdownMenuSubTrigger>More</Menu.DropdownMenuSubTrigger>
          <Menu.DropdownMenuSubContent>
            <Menu.DropdownMenuItem onClick={select}>
              Reset<Menu.DropdownMenuShortcut>R</Menu.DropdownMenuShortcut>
            </Menu.DropdownMenuItem>
          </Menu.DropdownMenuSubContent>
        </Menu.DropdownMenuSub>
      </Menu.DropdownMenuContent>
    </Menu.DropdownMenu>,
  );
  expect(screen.getByRole("menuitemcheckbox", { checked: true }).textContent).toBe("Visible");
  expect(screen.getByRole("menuitemradio", { checked: true }).textContent).toBe("Compact");
  fireEvent.click(await screen.findByText("Reset"));
  expect(select).toHaveBeenCalledOnce();
});

it("renders context menu items, groups, radio/checkbox items, and submenus", async () => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  const onAction = vi.fn();
  render(
    <Ctx.ContextMenu defaultOpen>
      <Ctx.ContextMenuTrigger>Target</Ctx.ContextMenuTrigger>
      <Ctx.ContextMenuContent>
        <Ctx.ContextMenuGroup>
          <Ctx.ContextMenuLabel>Row</Ctx.ContextMenuLabel>
          <Ctx.ContextMenuCheckboxItem checked>Pinned</Ctx.ContextMenuCheckboxItem>
          <Ctx.ContextMenuRadioGroup value="a">
            <Ctx.ContextMenuRadioItem value="a">Alpha</Ctx.ContextMenuRadioItem>
          </Ctx.ContextMenuRadioGroup>
        </Ctx.ContextMenuGroup>
        <Ctx.ContextMenuSeparator />
        <Ctx.ContextMenuSub defaultOpen>
          <Ctx.ContextMenuSubTrigger>Send to</Ctx.ContextMenuSubTrigger>
          <Ctx.ContextMenuSubContent>
            <Ctx.ContextMenuItem onClick={onAction}>
              Archive<Ctx.ContextMenuShortcut>E</Ctx.ContextMenuShortcut>
            </Ctx.ContextMenuItem>
          </Ctx.ContextMenuSubContent>
        </Ctx.ContextMenuSub>
      </Ctx.ContextMenuContent>
    </Ctx.ContextMenu>,
  );
  expect(screen.getByRole("menuitemcheckbox", { checked: true }).textContent).toBe("Pinned");
  expect(screen.getByRole("menuitemradio", { checked: true }).textContent).toBe("Alpha");
  fireEvent.click(await screen.findByText("Archive"));
  expect(onAction).toHaveBeenCalledOnce();
});

it("renders dialog, tooltip, kbd, skeleton, separator, and textarea primitives", async () => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  render(
    <Tip.TooltipProvider>
      <Dlg.Dialog defaultOpen>
        <Dlg.DialogTrigger render={<Button />}>Open</Dlg.DialogTrigger>
        <Dlg.DialogContent>
          <Dlg.DialogHeader>
            <Dlg.DialogTitle>Preferences</Dlg.DialogTitle>
            <Dlg.DialogDescription>Tune workspace defaults.</Dlg.DialogDescription>
          </Dlg.DialogHeader>
          <Textarea aria-label="Notes" defaultValue="Hello" />
          <Separator />
          <Skeleton className="h-4 w-20" />
          <KbdGroup>
            <Kbd>⌘</Kbd>
            <Kbd>K</Kbd>
          </KbdGroup>
          <Dlg.DialogFooter showCloseButton />
        </Dlg.DialogContent>
      </Dlg.Dialog>
      <Tip.Tooltip defaultOpen>
        <Tip.TooltipTrigger render={<Button size="icon" aria-label="Help" />}>?</Tip.TooltipTrigger>
        <Tip.TooltipContent>Keyboard help</Tip.TooltipContent>
      </Tip.Tooltip>
    </Tip.TooltipProvider>,
  );
  expect(await screen.findByRole("dialog")).toBeTruthy();
  expect(await screen.findByText("Keyboard help")).toBeTruthy();
  expect(screen.getByRole("textbox", { name: "Notes" })).toBeTruthy();
  expect(screen.getByRole("separator")).toBeTruthy();
});

it("renders alert dialog trigger, media, and small size variant", async () => {
  render(
    <AlertDlg.AlertDialog defaultOpen>
      <AlertDlg.AlertDialogTrigger render={<Button variant="destructive" />}>
        Remove
      </AlertDlg.AlertDialogTrigger>
      <AlertDlg.AlertDialogContent size="sm">
        <AlertDlg.AlertDialogHeader>
          <AlertDlg.AlertDialogMedia>!</AlertDlg.AlertDialogMedia>
          <AlertDlg.AlertDialogTitle>Confirm</AlertDlg.AlertDialogTitle>
          <AlertDlg.AlertDialogDescription>Sure?</AlertDlg.AlertDialogDescription>
        </AlertDlg.AlertDialogHeader>
        <AlertDlg.AlertDialogFooter>
          <AlertDlg.AlertDialogCancel>No</AlertDlg.AlertDialogCancel>
          <AlertDlg.AlertDialogAction>Yes</AlertDlg.AlertDialogAction>
        </AlertDlg.AlertDialogFooter>
      </AlertDlg.AlertDialogContent>
    </AlertDlg.AlertDialog>,
  );
  expect(await screen.findByRole("alertdialog")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Yes" })).toBeTruthy();
});

it("renders reusable Dropdown with groups, radio selection, keepOpen and no orange focus bar", async () => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  const onValueChange = vi.fn();
  const onKeepOpen = vi.fn();
  const onClose = vi.fn();
  render(
    <Dropdown
      defaultOpen
      trigger={<DropdownTriggerButton>Menu</DropdownTriggerButton>}
    >
      <DropdownGroup label="Actions">
        <DropdownItem keepOpen onClick={onKeepOpen}>Stay open</DropdownItem>
        <DropdownItem onClick={onClose}>Close</DropdownItem>
      </DropdownGroup>
      <DropdownSeparator />
      <DropdownRadioGroup label="Mode" value="a" onValueChange={onValueChange}>
        <DropdownRadioItem value="a" keepOpen>Alpha</DropdownRadioItem>
        <DropdownRadioItem value="b">Beta</DropdownRadioItem>
      </DropdownRadioGroup>
    </Dropdown>,
  );

  const trigger = screen.getByRole("button", { name: "Menu" });
  const stayOpen = screen.getByRole("menuitem", { name: "Stay open" });
  expect(stayOpen.className).not.toContain("--color-ring");
  fireEvent.click(stayOpen);
  expect(onKeepOpen).toHaveBeenCalledOnce();
  expect(screen.getByRole("menu")).toBeTruthy();

  const beta = screen.getByRole("menuitemradio", { name: "Beta" });
  expect(beta.className).not.toContain("--color-ring");
  fireEvent.click(beta);
  expect(onValueChange).toHaveBeenCalledWith("b", expect.anything());
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(trigger));

  fireEvent.click(trigger);
  fireEvent.click(await screen.findByRole("menuitem", { name: "Close" }));
  expect(onClose).toHaveBeenCalledOnce();
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
});
