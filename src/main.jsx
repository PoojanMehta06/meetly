import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import ErrorBoundary from './ErrorBoundary.jsx';
import './styles.css';

createRoot(document.getElementById('root')).render(<ErrorBoundary><App /></ErrorBoundary>);

// A blank page on return: Android sometimes restores the tab with an empty tree. If the root is
// still empty a moment after the app comes back to the foreground, reload once. The room lives in
// sessionStorage, so the reload rejoins the same meeting instead of dropping the person at home.
let healed = 0;
const heal = () => {
  if (document.visibilityState !== 'visible') return;
  setTimeout(() => {
    const root = document.getElementById('root');
    if (root && root.childElementCount === 0 && healed < 3) { healed += 1; try { location.reload(); } catch {} }
  }, 1200);
};
document.addEventListener('visibilitychange', heal);
window.addEventListener('pageshow', heal);

if ('serviceWorker' in navigator && import.meta.env.PROD) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
