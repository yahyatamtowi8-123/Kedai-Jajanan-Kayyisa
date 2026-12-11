import { createRoot } from 'react-dom/client';
import { installExtensionFetchGuard } from './utils/extensionGuard';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

installExtensionFetchGuard();

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
