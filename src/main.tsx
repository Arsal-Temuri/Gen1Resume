import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/globals.css';
import './styles/print.css';
import App from './App';
import { ErrorBoundary } from './components/shared/ErrorBoundary';
import { AuthProvider } from './contexts/AuthContext';

const googleFontsLink = document.getElementById('google-fonts-css') as HTMLLinkElement | null;
if (googleFontsLink && googleFontsLink.media !== 'all') {
  googleFontsLink.media = 'all';
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <App />
      </AuthProvider>
    </ErrorBoundary>
  </StrictMode>
);
