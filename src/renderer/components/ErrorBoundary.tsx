import React from "react";

// A screen can throw during render on a data edge case in the current save (a
// null field, unexpected shape). Without a boundary, one throw unmounts the whole
// React tree — a white screen with no recovery. This catches it, shows a fallback,
// and lets the user reload or (when provided) reopen another save.

interface Props {
  children: React.ReactNode;
  onReset?: () => void; // when given, offers an "Open another save" action
}
interface State {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    // eslint-disable-next-line no-console
    console.error("[DynastyAI] a screen crashed:", error, info.componentStack);
  }

  private reset = (): void => {
    this.setState({ error: null });
    this.props.onReset?.();
  };

  render(): React.ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="wrap cover">
        <div className="cover-inner">
          <div className="eyebrow">
            <span>The Dynasty Almanac</span>
            <span className="r">Something broke</span>
          </div>
          <h1 className="cover-title">This screen hit an error</h1>
          <p className="dek">
            The analysis couldn't be displayed — usually a data edge case in the current save. Your
            save was not changed. You can reload, or open another save.
          </p>
          <div className="notice error" role="alert">
            <p className="notice-body">{error.message}</p>
          </div>
          <div className="cover-actions">
            {this.props.onReset ? (
              <button type="button" className="btn" onClick={this.reset}>
                Open another save…
              </button>
            ) : null}
            <button type="button" className="reopen" onClick={() => location.reload()}>
              Reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}
