import { Component, type ErrorInfo, type ReactNode } from 'react';
import { TriangleAlert } from 'lucide-react';

interface Props { children: ReactNode; /** When this changes (e.g. the route), a shown error is cleared so the next page can render. */ resetKey?: string; fullPage?: boolean }
interface State { error: Error | null }

/** Last line of defence: a page that throws shows this message instead of a blank screen. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State { return { error }; }

  componentDidCatch(error: Error, info: ErrorInfo) { console.error('The page failed to render:', error, info.componentStack); }

  componentDidUpdate(prev: Props) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className={this.props.fullPage ? 'error-state error-state--full' : 'error-state'} role="alert">
        <span className="empty-state__icon" aria-hidden="true"><TriangleAlert size={28} /></span>
        <h1 className="error-state__title">Something went wrong on this page</h1>
        <p>This page could not finish loading. If you were saving a change, check the record before trying again.</p>
        <div className="error-state__actions">
          <button type="button" className="btn btn--primary btn--md" onClick={() => this.setState({ error: null })}>Try again</button>
          <button type="button" className="btn btn--secondary btn--md" onClick={() => window.location.reload()}>Reload the app</button>
          <a className="btn btn--secondary btn--md" href="/">Go to the Dashboard</a>
        </div>
        <details className="error-state__details"><summary>Technical details</summary><pre>{String(this.state.error.message || this.state.error)}</pre></details>
      </div>
    );
  }
}
