import type { LoanKind } from "@/shared/model/finance/types";
import {
  panelBtnGhost,
  panelBtnPrimary,
  panelInputStyle,
  panelSectionTitle,
} from "@/shared/ui/panelControlStyles";

export { newId } from "@/shared/lib/newId";

export const inputStyle = panelInputStyle;
export const btnGhost = panelBtnGhost;
export const btnPrimary = panelBtnPrimary;
export const sectionTitle = panelSectionTitle;

export const KIND_OPTS: { value: LoanKind; label: string }[] = [
  { value: "mortgage", label: "房貸" },
  { value: "personal_credit", label: "信貸" },
  { value: "other", label: "其他" },
];
