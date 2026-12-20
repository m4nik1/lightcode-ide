// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Button } from "./button";
import { Shimmer } from "../ai-elements/shimmer";
import * as Menu from "./dropdown-menu";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("keeps disabled buttons inert and preserves child link semantics", () => {
  const click = vi.fn();
  render(<>
    <Button disabled onClick={click}><Shimmer>Waiting</Shimmer></Button>
    <Button asChild size="sm" variant="outline"><a href="#info"><Shimmer as="span">Info</Shimmer></a></Button>
  </>);
  fireEvent.click(screen.getByRole("button", { name: "Waiting" }));
  expect(click).not.toHaveBeenCalled();
  expect(screen.getByRole("link", { name: "Info" }).getAttribute("href")).toBe("#info");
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
