import { api } from "@/shared/api/apiClient";

export type PortfolioMcpAccessResponse = {
  id: string;
  allow_mcp_access: 0 | 1;
  updated_at: number;
};

export async function updatePortfolioMcpAccess(
  bookId: string,
  allowMcpAccess: boolean,
): Promise<PortfolioMcpAccessResponse> {
  return api
    .patch(`portfolio-books/${encodeURIComponent(bookId)}/mcp-access`, {
      json: { allow_mcp_access: allowMcpAccess },
    })
    .json<PortfolioMcpAccessResponse>();
}
