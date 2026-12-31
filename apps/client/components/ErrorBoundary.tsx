import React from 'react';
import Button from './Button';
import i18n from '../i18n';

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
        <h1 className="text-2xl font-bold text-fg">{i18n.t('boundary.title')}</h1>
        <p className="text-fg-muted">{i18n.t('boundary.text')}</p>
        <Button onClick={() => window.location.reload()}>{i18n.t('boundary.reload')}</Button>
      </div>
    );
  }
}

export default ErrorBoundary;
