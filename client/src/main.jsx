import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import './fonts.css';
import './index.css';
import App from './App.jsx';
import { canHydrate } from './lib/prerendered.js';

// Pages are prerendered to static HTML at build time (scripts/prerender.js) so
// search engines and link previews see the full content. In the browser React
// takes over that HTML as it is, instead of drawing the page a second time.
const root = document.getElementById('root');
const app = (
  <StrictMode>
    <HelmetProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </HelmetProvider>
  </StrictMode>
);

if (canHydrate(root.dataset.page, window.location)) hydrateRoot(root, app);
else createRoot(root).render(app);
