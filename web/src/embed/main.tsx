import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/syne';
import EmbedCard from './EmbedCard';
import './embed.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <EmbedCard />
  </React.StrictMode>,
);

// Tell the host page how tall the card is so the iframe can fit it.
const post = () => window.parent?.postMessage({ type: 'votr:height', height: document.body.scrollHeight }, '*');
new ResizeObserver(post).observe(document.body);
