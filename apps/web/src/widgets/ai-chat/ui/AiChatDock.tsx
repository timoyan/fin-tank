import {
  Component,
  lazy,
  type ReactNode,
  Suspense,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useTranslation } from "react-i18next";

function createLazyAiStreamPractice() {
  return lazy(() =>
    import("./AiStreamPractice").then((m) => ({
      default: m.AiStreamPractice,
    })),
  );
}

class ChatDockErrorBoundary extends Component<
  {
    wrapperStyle: React.CSSProperties;
    retryLabel: string;
    onRetry: () => void;
    children: ReactNode;
  },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  private handleRetry = () => {
    this.setState({ hasError: false });
    this.props.onRetry();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div style={this.props.wrapperStyle}>
          <button
            type="button"
            className="ft-btn"
            onClick={this.handleRetry}
            style={{
              minHeight: 44,
              minWidth: 44,
              color: "var(--ft-text)",
              fontSize: "var(--ft-font-sm)",
            }}
          >
            {this.props.retryLabel}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export function AiChatDock({
  dock = "desk",
  openRequestNonce,
}: {
  dock?: "desk" | "phone";
  openRequestNonce?: number;
}) {
  const { t } = useTranslation("common");
  const [activated, setActivated] = useState(
    () => openRequestNonce !== undefined && openRequestNonce > 0,
  );
  const [retryKey, setRetryKey] = useState(0);

  const LazyAiStreamPractice = useMemo(
    () => (retryKey >= 0 ? createLazyAiStreamPractice() : null),
    [retryKey],
  );

  useEffect(() => {
    if (openRequestNonce !== undefined && openRequestNonce > 0) {
      setActivated(true);
    }
  }, [openRequestNonce]);

  const bottom =
    dock === "phone"
      ? "calc(72px + env(safe-area-inset-bottom, 0px))"
      : "max(16px, env(safe-area-inset-bottom, 0px))";

  const wrapperStyle = {
    position: "fixed" as const,
    right: 16,
    bottom,
    zIndex: 40,
    maxWidth: "calc(100vw - 32px)",
  };

  if (activated && LazyAiStreamPractice) {
    return (
      <ChatDockErrorBoundary
        key={retryKey}
        wrapperStyle={wrapperStyle}
        retryLabel={t("chatDock.retry")}
        onRetry={() => setRetryKey((k) => k + 1)}
      >
        <Suspense
          fallback={
            <div style={wrapperStyle}>
              <button
                type="button"
                className="ft-btn"
                disabled
                style={{ minHeight: 44, minWidth: 44 }}
              >
                {t("chatDock.loading")}
              </button>
            </div>
          }
        >
          <LazyAiStreamPractice
            dock={dock}
            openRequestNonce={openRequestNonce}
            initialOpen
          />
        </Suspense>
      </ChatDockErrorBoundary>
    );
  }

  return (
    <div style={wrapperStyle}>
      <button
        type="button"
        className="ft-btn"
        onClick={() => setActivated(true)}
        style={{ minHeight: 44, minWidth: 44 }}
      >
        {t("chatDock.open")}
      </button>
    </div>
  );
}
