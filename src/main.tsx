import '@fontsource/atkinson-hyperlegible-next/400.css';
import '@fontsource/atkinson-hyperlegible-next/700.css';
// Literata pour les titres et le texte des nouvelles : alphabets latins seulement (le français y tient).
import '@fontsource/literata/latin-400.css';
import '@fontsource/literata/latin-ext-400.css';
import '@fontsource/literata/latin-400-italic.css';
import '@fontsource/literata/latin-ext-400-italic.css';
import '@fontsource/literata/latin-600-italic.css';
import '@fontsource/literata/latin-ext-600-italic.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';

const racine = document.getElementById('racine');

// Les actions de modération ne doivent jamais pouvoir être déclenchées depuis une page qui
// encadrerait le site (GitHub Pages ne permet pas l'en-tête frame-ancestors).
if (window.top !== window.self) {
  if (racine) racine.textContent = 'Ce site ne s’ouvre pas dans un cadre.';
} else if (racine) {
  void (async () => {
    try {
      const { App } = await import('./App');
      const { FournisseurSession } = await import('./auth/session');
      createRoot(racine).render(
        <StrictMode>
          <BrowserRouter>
            <FournisseurSession>
              <App />
            </FournisseurSession>
          </BrowserRouter>
        </StrictMode>,
      );
    } catch (e) {
      racine.textContent = 'Le site est mal configuré : il ne peut pas démarrer.';
      console.error(e instanceof Error ? e.message : e);
    }
  })();
}
