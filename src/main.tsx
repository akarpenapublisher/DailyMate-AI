import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

declare global {
  interface Window {
    gm_authFailure?: () => void;
  }
}

// Case A (Google Maps Demo Key Specialization): Two-Tier Quota Handling before React mount
if (typeof window !== 'undefined') {
  const dispatchQuotaExceeded = (message: string) => {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded', { detail: { message } }));
  };

  window.gm_authFailure = () => {
    dispatchQuotaExceeded('Google Maps Platform API key authentication or quota failure.');
  };

  const origConsoleError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    origConsoleError(...args);
    const joined = args.map((a) => (typeof a === 'string' ? a : a instanceof Error ? a.message : '')).join(' ');
    if (
      joined.includes('OverQuotaMapError') ||
      joined.includes('QuotaExceededError') ||
      joined.includes('OVER_QUERY_LIMIT') ||
      joined.includes('RESOURCE_EXHAUSTED')
    ) {
      dispatchQuotaExceeded(joined);
    }
  };
}

createRoot(document.getElementById('root')!).render(<App />);
