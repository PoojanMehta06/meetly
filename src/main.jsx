import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import ErrorBoundary from './ErrorBoundary.jsx';
import './styles.css';

createRoot(document.getElementById('root')).render(<ErrorBoundary><App /></ErrorBoundary>);
// The service worker caches the app shell, so Meetly opens fast and installs as an app. It is registered on
// load and never allowed to break the page: a failure here is silent on purpose.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
}
try { window.__meetlyBoot && window.__meetlyBoot(); } catch {}
