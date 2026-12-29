import { api } from "@/shared/api/apiClient";

export type LedgerMcpAccessResponse = {
  id: string;
  allow_mcp_access: 0 | 1;
  updated_at: number;
};

export async function updateLedgerMcpAccess(
  ledgerId: string,
  allowMcpAccess: boolean,
): Promise<LedgerMcpAccessResponse> {
  return api
    .patch(`ledgers/${encodeURIComponent(ledgerId)}/mcp-access`, {
      json: { allow_mcp_access: allowMcpAccess },
    })
    .json<LedgerMcpAccessResponse>();
}
