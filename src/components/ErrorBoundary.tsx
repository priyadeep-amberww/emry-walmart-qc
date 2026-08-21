import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught React UI error:', error, errorInfo);
    this.setState({ error, errorInfo });
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '30px', background: '#070a10', color: '#f8fafc', fontFamily: 'monospace', height: '100vh', overflow: 'auto' }}>
          <h1 style={{ color: '#ef4444', fontSize: '20px', fontWeight: 'bold' }}>⚠️ Application Interface Render Error</h1>
          <p style={{ color: '#94a3b8', marginTop: '10px' }}>{this.state.error?.toString()}</p>
          <pre style={{ background: '#0f172a', padding: '15px', borderRadius: '8px', marginTop: '15px', color: '#f87171', fontSize: '12px' }}>
            {this.state.error?.stack}
          </pre>
          <pre style={{ background: '#0f172a', padding: '15px', borderRadius: '8px', marginTop: '15px', color: '#94a3b8', fontSize: '12px' }}>
            {this.state.errorInfo?.componentStack}
          </pre>
          <button
            onClick={() => window.location.reload()}
            style={{ marginTop: '20px', padding: '10px 20px', background: '#0284c7', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}
          >
            Reload Application
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
