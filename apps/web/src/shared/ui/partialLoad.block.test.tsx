import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BlockBusy } from "./partialLoad";

describe("BlockBusy", () => {
  it("covers the section and blocks pointer events while loading", () => {
    render(
      <BlockBusy busy label="載入財務水箱…">
        <button type="button">繳費</button>
      </BlockBusy>,
    );
    expect(screen.getByRole("status", { name: "載入財務水箱…" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "繳費" }).parentElement,
    ).toHaveStyle({ pointerEvents: "none" });
  });

  it("leaves the section clickable when idle", () => {
    render(
      <BlockBusy busy={false}>
        <button type="button">繳費</button>
      </BlockBusy>,
    );
    expect(screen.queryByRole("status")).toBeNull();
    expect(
      screen.getByRole("button", { name: "繳費" }).parentElement,
    ).not.toHaveStyle({ pointerEvents: "none" });
  });
});
