import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RecentTxList } from "./RecentTxList";

describe("RecentTxList", () => {
  it("always shows category; description on same row when present", () => {
    render(
      <RecentTxList
        categoryName={new Map([["c1", "從 map"]])}
        emptyText="空"
        items={[
          {
            id: "a",
            date: "2026-10-01",
            amount: -80,
            currency: "TWD",
            category_id: "c-exp",
            category_name: "餐飲",
            description: "午餐",
          },
          {
            id: "b",
            date: "2026-10-01",
            amount: -20,
            currency: "TWD",
            category_id: "c1",
            category_name: null,
            description: null,
          },
        ]}
      />,
    );
    expect(screen.getByText("餐飲")).toBeInTheDocument();
    expect(screen.getByText("午餐")).toBeInTheDocument();
    expect(screen.getByText("從 map")).toBeInTheDocument();
    expect(screen.queryByText("（無說明）")).toBeNull();
  });
});
