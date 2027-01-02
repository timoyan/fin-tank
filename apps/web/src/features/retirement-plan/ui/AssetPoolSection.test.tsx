/** @vitest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AssetPoolSection } from "./AssetPoolSection";

describe("AssetPoolSection", () => {
  it("toggles linked system assets and creates an external retirement asset", () => {
    const onToggleLinked = vi.fn();
    const onSaveExternalAsset = vi.fn();
    const onDeleteExternalAsset = vi.fn();

    render(
      <AssetPoolSection
        assetPool={{
          tanks: [
            {
              id: "f1",
              name: "日常活存",
              bankName: null,
              currency: "TWD",
              balanceNative: 250000,
              balanceTwd: 250000,
              selected: true,
              missingRate: false,
            },
          ],
          instruments: [],
          sharedBooks: [],
          externalAssets: [],
          selectedTanksTwd: 250000,
          selectedInstrumentsTwd: 0,
          selectedBooksTwd: 0,
          externalAssetsTwd: 0,
          liquidPoolTwd: 250000,
          missingRateCurrencies: [],
        }}
        loanSchedule={{
          includedLoans: [],
          skippedLoans: [],
          yearlyPaymentsByYear: {},
          payoffYears: [],
        }}
        onToggleLinked={onToggleLinked}
        onSaveExternalAsset={onSaveExternalAsset}
        onDeleteExternalAsset={onDeleteExternalAsset}
      />,
    );

    fireEvent.click(screen.getByLabelText(/日常活存/));
    expect(onToggleLinked).toHaveBeenCalledWith("linked_funding_ids", "f1");

    fireEvent.click(screen.getByRole("button", { name: "＋ 新增外部資產" }));
    fireEvent.change(screen.getByPlaceholderText("例如：美元利變型儲蓄險"), {
      target: { value: "台幣儲蓄險" },
    });
    fireEvent.change(screen.getByPlaceholderText("600000"), {
      target: { value: "500000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "儲存外部資產" }));

    expect(onSaveExternalAsset).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "台幣儲蓄險",
        current_value_twd: 500000,
        is_deleted: 0,
      }),
    );
  });

  it("renders bankName prefix for linked tanks including foreign currency suffix", () => {
    const onToggleLinked = vi.fn();

    render(
      <AssetPoolSection
        assetPool={{
          tanks: [
            {
              id: "f_esun_twd",
              name: "台幣活存",
              bankName: "玉山銀行",
              currency: "TWD",
              balanceNative: 100000,
              balanceTwd: 100000,
              selected: true,
              missingRate: false,
            },
            {
              id: "f_cathay_usd",
              name: "美金活存",
              bankName: "國泰世華",
              currency: "USD",
              balanceNative: 1000,
              balanceTwd: 32000,
              selected: false,
              missingRate: false,
            },
          ],
          instruments: [],
          sharedBooks: [],
          externalAssets: [],
          selectedTanksTwd: 100000,
          selectedInstrumentsTwd: 0,
          selectedBooksTwd: 0,
          externalAssetsTwd: 0,
          liquidPoolTwd: 100000,
          missingRateCurrencies: [],
        }}
        loanSchedule={{
          includedLoans: [],
          skippedLoans: [],
          yearlyPaymentsByYear: {},
          payoffYears: [],
        }}
        onToggleLinked={onToggleLinked}
        onSaveExternalAsset={vi.fn()}
        onDeleteExternalAsset={vi.fn()}
      />,
    );

    const esunCheckbox = screen.getByLabelText(/玉山銀行 · 台幣活存/);
    const cathayCheckbox = screen.getByLabelText(/國泰世華 · 美金活存 \(USD\)/);

    expect(esunCheckbox).toBeInTheDocument();
    expect(cathayCheckbox).toBeInTheDocument();

    fireEvent.click(esunCheckbox);
    expect(onToggleLinked).toHaveBeenCalledWith(
      "linked_funding_ids",
      "f_esun_twd",
    );

    fireEvent.click(cathayCheckbox);
    expect(onToggleLinked).toHaveBeenCalledWith(
      "linked_funding_ids",
      "f_cathay_usd",
    );
  });
});
