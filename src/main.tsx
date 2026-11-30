import { Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  error: Error | null;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Finora failed to render:', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <main style={{ minHeight: '100vh', padding: '32px', fontFamily: 'system-ui', color: '#591D0E', background: '#F7F6F4' }}>
          <h1 style={{ fontSize: '24px', fontWeight: 700 }}>Finora couldn't start</h1>
          <p style={{ marginTop: '12px' }}>A startup error occurred. Please reload the app. If it continues, share this error with support:</p>
          <pre style={{ marginTop: '16px', padding: '16px', overflowWrap: 'anywhere', whiteSpace: 'pre-wrap', background: '#fff', border: '1px solid #E5E0DB', borderRadius: '8px' }}>
            {this.state.error.message}
          </pre>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{ marginTop: '20px', padding: '12px 18px', color: '#fff', background: '#8F1212', border: 0, borderRadius: '8px' }}
          >
            Reload Finora
          </button>
        </main>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);

// Register the app's service worker so the installed app has a cached app shell.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
      .catch((error) => console.error('Finora service worker registration failed:', error));
  });
}
