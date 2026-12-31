import React from 'react';
import Button from './Button';

interface State {
  failed: boolean;
}

/** Shows a way out instead of a blank page when rendering fails. */
class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;

    return (
      <div role="alert" className="flex flex-col items-center justify-center min-h-screen space-y-4 px-4 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Something went wrong</h1>
        <p className="text-slate-600">Reload the page to continue.</p>
        <Button onClick={() => window.location.reload()}>Reload</Button>
      </div>
    );
  }
}

export default ErrorBoundary;
