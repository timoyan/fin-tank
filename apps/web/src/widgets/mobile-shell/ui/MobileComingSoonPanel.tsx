type MobileComingSoonPanelProps = {
  /** 目前工作區名稱（如「總覽」），顯示於文案 */
  workspace?: string;
};

/** 手機工作區佔位內容（殼層就緒後可逐頁替換） */
export default function MobileComingSoonPanel({
  workspace,
}: MobileComingSoonPanelProps) {
  return (
    <div
      style={{
        flex: 1,
        minHeight: 0,
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
        boxSizing: "border-box",
        overflowY: "auto",
      }}
    >
      <div
        className="glass-panel"
        style={{
          width: "100%",
          maxWidth: "360px",
          padding: "28px 24px",
          textAlign: "center",
        }}
      >
        <div
          style={{
            fontSize: "0.7rem",
            letterSpacing: "0.12em",
            color: "var(--ft-accent-text)",
            marginBottom: "10px",
          }}
        >
          MOBILE
          {workspace ? ` · ${workspace}` : ""}
        </div>
        <h1
          style={{
            margin: "0 0 12px",
            fontSize: "1.35rem",
            fontWeight: 700,
            color: "var(--ft-accent-pale)",
          }}
        >
          手機版開發中
        </h1>
        <p
          style={{
            margin: 0,
            fontSize: "0.9rem",
            lineHeight: 1.55,
            color: "var(--ft-text-muted)",
          }}
        >
          {workspace
            ? `「${workspace}」內容稍後補上（手機頁分步開發中）。完整功能亦可在寬度 ≥ 768px 使用。`
            : "手機工作區內容稍後補上。完整功能亦可在寬度 ≥ 768px 使用。"}
        </p>
      </div>
    </div>
  );
}
