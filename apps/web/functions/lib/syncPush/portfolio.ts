import {
  ensurePortfolioOwnerMember,
  findPortfolioBookById,
  getPortfolioMembership,
  normalizePortfolioBookStatus,
} from "#fn/portfolioBooks";
import {
  asPortfolioRole,
  decidePortfolioBookUpdate,
  decidePortfolioChildWrite,
  resolveSharingPausedFields,
} from "#fn/syncHelpers";
import type { ChangeRow, OwnerSnap, SyncPushContext } from "#fn/syncPush/types";

export async function applyPortfolioSyncPush(
  ctx: SyncPushContext,
  changes: Record<string, unknown>,
): Promise<void> {
  // --- Portfolio books (membership-aware; stored under owner user_id) ---
  const bookOwnerCache = new Map<string, OwnerSnap>();

  async function resolveBookOwner(bookId: string) {
    const cached = bookOwnerCache.get(bookId);
    if (cached) return cached;
    const row = await findPortfolioBookById(ctx.db, bookId);
    if (!row) return null;
    const snap = {
      user_id: row.user_id,
      is_deleted: row.is_deleted,
      sharing_paused: row.sharing_paused === 1 ? 1 : 0,
      status: row.status || "open",
    };
    bookOwnerCache.set(bookId, snap);
    return snap;
  }

  if (Array.isArray(changes.portfolioBooks)) {
    for (const b of changes.portfolioBooks as ChangeRow[]) {
      const bookId = String(b.id || "");
      if (!bookId) continue;
      const existing = await findPortfolioBookById(ctx.db, bookId);
      const updatedAt = Number(b.updated_at) || Date.now();
      const isDeleted = b.is_deleted ? 1 : 0;
      const statusToStore = normalizePortfolioBookStatus(b.status);
      const closing = statusToStore === "closed";

      if (!existing) {
        const sharingPaused = b.sharing_paused === 1 ? 1 : 0;
        const sharingPausedAt =
          typeof b.sharing_paused_at === "number" ? b.sharing_paused_at : null;
        const allowMcpAccess =
          b.allow_mcp_access === 0 || b.allow_mcp_access === false ? 0 : 1;
        bookOwnerCache.set(bookId, {
          user_id: ctx.userId,
          is_deleted: isDeleted,
          sharing_paused: sharingPaused,
          status: statusToStore,
        });
        ctx.statements.push(
          ctx.db
            .prepare(
              `INSERT INTO portfolio_books
             (user_id, id, name, currency, status, sharing_paused, sharing_paused_at, allow_mcp_access, updated_at, is_deleted)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(user_id, id) DO UPDATE SET
               name = excluded.name, currency = excluded.currency, status = excluded.status,
               sharing_paused = excluded.sharing_paused,
               sharing_paused_at = excluded.sharing_paused_at,
               allow_mcp_access = excluded.allow_mcp_access,
               updated_at = excluded.updated_at, is_deleted = excluded.is_deleted
             WHERE excluded.updated_at > portfolio_books.updated_at`,
            )
            .bind(
              ctx.userId,
              bookId,
              b.name || "未命名投資簿",
              b.currency === "USD" ? "USD" : "TWD",
              statusToStore,
              sharingPaused,
              sharingPausedAt,
              allowMcpAccess,
              updatedAt,
              isDeleted,
            ),
        );
        ctx.statements.push(
          await ensurePortfolioOwnerMember(
            ctx.db,
            bookId,
            ctx.userId,
            updatedAt,
          ),
        );
        ctx.processedCount++;
        ctx.dirtyBookIds.add(bookId);
        continue;
      }

      bookOwnerCache.set(bookId, {
        user_id: existing.user_id,
        is_deleted: existing.is_deleted,
        sharing_paused: existing.sharing_paused === 1 ? 1 : 0,
        status: existing.status || "open",
      });

      let member = await getPortfolioMembership(ctx.db, bookId, ctx.userId);
      if (!member && existing.user_id === ctx.userId) {
        ctx.statements.push(
          await ensurePortfolioOwnerMember(
            ctx.db,
            bookId,
            ctx.userId,
            updatedAt,
          ),
        );
        member = {
          book_id: bookId,
          user_id: ctx.userId,
          role: "owner",
          updated_at: updatedAt,
        };
      }
      if (!member) {
        ctx.rejected.push({
          entity: "portfolioBooks",
          id: bookId,
          reason: "not a member",
        });
        continue;
      }
      const role = asPortfolioRole(member.role);
      const decision = decidePortfolioBookUpdate({
        role,
        existing,
        isDeleted: isDeleted === 1,
        closing,
      });
      if (decision.action === "reject") {
        ctx.rejected.push({
          entity: "portfolioBooks",
          id: bookId,
          reason: decision.reason,
        });
        continue;
      }
      if (decision.action === "skip") continue;

      const { sharingPaused, sharingPausedAt } = resolveSharingPausedFields(
        role,
        b,
        existing,
      );
      const allowMcpAccess =
        role === "owner" &&
        "allow_mcp_access" in b &&
        b.allow_mcp_access !== undefined
          ? b.allow_mcp_access === 0 || b.allow_mcp_access === false
            ? 0
            : 1
          : existing.allow_mcp_access === 0
            ? 0
            : 1;
      ctx.statements.push(
        ctx.db
          .prepare(
            `INSERT INTO portfolio_books
           (user_id, id, name, currency, status, sharing_paused, sharing_paused_at, allow_mcp_access, updated_at, is_deleted)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, id) DO UPDATE SET
             name = excluded.name, currency = excluded.currency, status = excluded.status,
             sharing_paused = excluded.sharing_paused,
             sharing_paused_at = excluded.sharing_paused_at,
             allow_mcp_access = excluded.allow_mcp_access,
             updated_at = excluded.updated_at, is_deleted = excluded.is_deleted
           WHERE excluded.updated_at > portfolio_books.updated_at`,
          )
          .bind(
            existing.user_id,
            bookId,
            b.name || "未命名投資簿",
            b.currency === "USD" ? "USD" : "TWD",
            statusToStore,
            sharingPaused,
            sharingPausedAt,
            allowMcpAccess,
            updatedAt,
            isDeleted,
          ),
      );
      if (role === "owner") {
        ctx.statements.push(
          await ensurePortfolioOwnerMember(
            ctx.db,
            bookId,
            existing.user_id,
            updatedAt,
          ),
        );
      }
      ctx.processedCount++;
      ctx.dirtyBookIds.add(bookId);
    }
  }

  async function pushPortfolioChild(
    entity: string,
    rows: ChangeRow[] | undefined,
    table: string,
    columns: string[],
    bindRow: (row: ChangeRow, ownerId: string) => unknown[],
  ) {
    if (!Array.isArray(rows)) return;
    for (const row of rows) {
      const id = String(row.id || "");
      const bookId = String(row.book_id || "");
      if (!id || !bookId) continue;
      const book = await resolveBookOwner(bookId);
      if (!book || book.is_deleted === 1) {
        ctx.rejected.push({ entity, id, reason: "book not found" });
        continue;
      }
      let member = await getPortfolioMembership(ctx.db, bookId, ctx.userId);
      if (!member && book.user_id === ctx.userId) {
        ctx.statements.push(
          await ensurePortfolioOwnerMember(
            ctx.db,
            bookId,
            ctx.userId,
            Number(row.updated_at) || Date.now(),
          ),
        );
        member = {
          book_id: bookId,
          user_id: ctx.userId,
          role: "owner",
          updated_at: Number(row.updated_at) || Date.now(),
        };
      }
      const decision = decidePortfolioChildWrite({
        role: member ? asPortfolioRole(member.role) : null,
        book,
      });
      if (decision.action === "reject") {
        ctx.rejected.push({ entity, id, reason: decision.reason });
        continue;
      }
      if (decision.action === "skip") continue;

      const placeholders = columns.map(() => "?").join(", ");
      const updates = columns
        .filter((c) => c !== "user_id" && c !== "id")
        .map((c) => `${c} = excluded.${c}`)
        .join(", ");
      ctx.statements.push(
        ctx.db
          .prepare(
            `INSERT INTO ${table} (${columns.join(", ")})
           VALUES (${placeholders})
           ON CONFLICT(user_id, id) DO UPDATE SET
             ${updates}
           WHERE excluded.updated_at > ${table}.updated_at`,
          )
          .bind(...bindRow(row, book.user_id)),
      );
      ctx.processedCount++;
      ctx.dirtyBookIds.add(bookId);
    }
  }

  await pushPortfolioChild(
    "portfolioCapitalEvents",
    changes.portfolioCapitalEvents as ChangeRow[] | undefined,
    "portfolio_capital_events",
    [
      "user_id",
      "id",
      "book_id",
      "kind",
      "member_user_id",
      "participant_id",
      "amount",
      "currency",
      "note",
      "created_by",
      "date",
      "updated_at",
      "is_deleted",
    ],
    (row, ownerId) => [
      ownerId,
      String(row.id),
      String(row.book_id),
      String(row.kind || "contribute"),
      row.member_user_id ? String(row.member_user_id) : null,
      row.participant_id ? String(row.participant_id) : null,
      Number(row.amount) || 0,
      row.currency || "TWD",
      row.note ?? null,
      row.created_by ?? null,
      String(row.date || ""),
      Number(row.updated_at) || Date.now(),
      row.is_deleted ? 1 : 0,
    ],
  );
}
