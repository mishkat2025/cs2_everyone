import { Component, type ReactNode } from 'react';

/**
 * Catches an error thrown while a topic is being drawn, so one broken page
 * shows a message instead of blanking the whole site.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" data-page-error className="max-w-[68ch] rounded-2xl border border-danger bg-danger-soft p-6">
        <h1 className="m-0 text-2xl font-extrabold tracking-tight text-ink">This page stopped working</h1>
        <p className="mt-2 mb-0 text-base leading-relaxed text-ink-2">
          Something went wrong while drawing it. Pick another topic from the list, or reload the page to try again.
        </p>
        <pre className="scroll-thin mt-4 mb-0 overflow-x-auto rounded-lg bg-sunken p-3 font-mono text-sm text-ink-2">
          {this.state.error.message}
        </pre>
      </div>
    );
  }
}
