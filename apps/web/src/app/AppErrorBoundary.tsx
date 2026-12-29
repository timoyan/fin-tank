import { Component, type ErrorInfo, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { i18n } from "@/shared/i18n";

export interface AppErrorBoundaryProps {
  children: ReactNode;
  onGoHome?: () => void;
  onReload?: () => void;
}

interface InnerProps extends AppErrorBoundaryProps {
  navigate: (to: string, options?: { replace?: boolean }) => void;
  resetKey: string;
}

interface InnerState {
  error: Error | null;
}

class ErrorBoundaryInner extends Component<InnerProps, InnerState> {
  state: InnerState = { error: null };

  static getDerivedStateFromError(error: Error): InnerState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("AppErrorBoundary caught render error:", error, info);
  }

  componentDidUpdate(prevProps: InnerProps) {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  private handleGoHome = () => {
    if (this.props.onGoHome) {
      this.setState({ error: null });
      this.props.onGoHome();
      return;
    }
    if (this.props.resetKey === "/dashboard") {
      this.setState({ error: null });
      return;
    }
    this.props.navigate("/dashboard", { replace: true });
  };

  private handleReload = () => {
    if (this.props.onReload) {
      this.props.onReload();
      return;
    }
    window.location.reload();
  };

  render() {
    if (!this.state.error) {
      return this.props.children;
    }

    return (
      <div
        style={{
          height: "100%",
          width: "100%",
          overflowY: "auto",
          display: "flex",
          paddingTop: "max(24px, env(safe-area-inset-top))",
          paddingBottom: "max(24px, env(safe-area-inset-bottom))",
          paddingLeft: "max(16px, env(safe-area-inset-left))",
          paddingRight: "max(16px, env(safe-area-inset-right))",
          boxSizing: "border-box",
          background: "var(--ft-page-bg)",
          color: "var(--ft-text)",
        }}
      >
        <div
          role="alert"
          style={{
            flexShrink: 0,
            margin: "auto",
            width: "100%",
            maxWidth: 460,
            padding: "28px 24px",
            borderRadius: "var(--ft-radius-md)",
            border: "1px solid var(--ft-border)",
            background: "var(--ft-surface)",
            boxSizing: "border-box",
            display: "flex",
            flexDirection: "column",
            gap: 16,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: "var(--ft-danger)",
                letterSpacing: "0.02em",
              }}
            >
              {i18n.t("brand", { ns: "common" })}
            </div>
            <h1
              style={{
                margin: 0,
                fontSize: 22,
                fontWeight: 700,
                lineHeight: 1.3,
                color: "var(--ft-text)",
              }}
            >
              {i18n.t("errorBoundary.heading", { ns: "common" })}
            </h1>
            <p
              style={{
                margin: 0,
                fontSize: 15,
                lineHeight: 1.55,
                color: "var(--ft-text-muted)",
              }}
            >
              {i18n.t("errorBoundary.message", { ns: "common" })}
            </p>
          </div>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 10,
              paddingTop: 4,
            }}
          >
            <button
              type="button"
              onClick={this.handleGoHome}
              style={{
                flex: "1 1 140px",
                minHeight: 44,
                padding: "10px 16px",
                borderRadius: "var(--ft-radius-sm)",
                border: "1px solid var(--ft-accent)",
                background: "var(--ft-accent)",
                color: "var(--ft-on-rail)",
                fontFamily: "inherit",
                fontSize: 15,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {i18n.t("errorBoundary.goHome", { ns: "common" })}
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              style={{
                flex: "1 1 140px",
                minHeight: 44,
                padding: "10px 16px",
                borderRadius: "var(--ft-radius-sm)",
                border: "1px solid var(--ft-border)",
                background: "var(--ft-surface)",
                color: "var(--ft-text)",
                fontFamily: "inherit",
                fontSize: 15,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {i18n.t("errorBoundary.reload", { ns: "common" })}
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export function AppErrorBoundary(props: AppErrorBoundaryProps) {
  const navigate = useNavigate();
  const location = useLocation();
  return (
    <ErrorBoundaryInner
      {...props}
      navigate={navigate}
      resetKey={`${location.pathname}${location.search}`}
    />
  );
}
