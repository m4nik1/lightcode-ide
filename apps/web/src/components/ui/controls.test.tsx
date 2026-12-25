// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ConfirmDialog } from "./ConfirmDialog";
import * as Menu from "./dropdown-menu";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("confirms only on the confirm button and starts focus on Cancel", async () => {
  const confirm = vi.fn();
  const change = vi.fn();
  render(
    <ConfirmDialog open onOpenChange={change} title="Delete?" description="Gone for good."
      confirmLabel="Delete" onConfirm={confirm} />,
  );
  const cancel = await screen.findByRole("button", { name: "Cancel" });
  expect(document.activeElement).toBe(cancel);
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
      <Menu.DropdownMenuTrigger>Options</Menu.DropdownMenuTrigger>
      <Menu.DropdownMenuContent>
        <Menu.DropdownMenuGroup>
          <Menu.DropdownMenuLabel>Display</Menu.DropdownMenuLabel>
          <Menu.DropdownMenuCheckboxItem checked>Visible</Menu.DropdownMenuCheckboxItem>
          <Menu.DropdownMenuRadioGroup value="compact">
            <Menu.DropdownMenuRadioItem value="compact">Compact</Menu.DropdownMenuRadioItem>
          </Menu.DropdownMenuRadioGroup>
        </Menu.DropdownMenuGroup>
        <Menu.DropdownMenuSeparator />
        <Menu.DropdownMenuSub>
          <Menu.DropdownMenuSubTrigger>More</Menu.DropdownMenuSubTrigger>
          <Menu.DropdownMenuPortal>
            <Menu.DropdownMenuSubContent>
              <Menu.DropdownMenuItem onSelect={select}>Reset<Menu.DropdownMenuShortcut>R</Menu.DropdownMenuShortcut></Menu.DropdownMenuItem>
            </Menu.DropdownMenuSubContent>
          </Menu.DropdownMenuPortal>
        </Menu.DropdownMenuSub>
      </Menu.DropdownMenuContent>
    </Menu.DropdownMenu>,
  );
  expect(screen.getByRole("menuitemcheckbox", { checked: true }).textContent).toBe("Visible");
  expect(screen.getByRole("menuitemradio", { checked: true }).textContent).toBe("Compact");
  fireEvent.keyDown(screen.getByText("More"), { key: "ArrowRight" });
  fireEvent.click(await screen.findByText("Reset"));
  expect(select).toHaveBeenCalledOnce();
});
