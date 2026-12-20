import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/syne';
import '@fontsource/caveat/700.css';
import App from './App';
import AppErrorBoundary from './components/AppErrorBoundary';
import './styles.css';
import { LANG } from './i18n';
import { registerServiceWorker } from './pwa/registerServiceWorker';
import { countPageView } from './pwa/pageCount';

document.documentElement.lang = LANG;

ReactDOM.createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <React.StrictMode>
      <App />
    </React.StrictMode>
  </AppErrorBoundary>
);

registerServiceWorker();
countPageView();
