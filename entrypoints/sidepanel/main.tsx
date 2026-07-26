import React from 'react';
import ReactDOM from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import App from './App.tsx';
import '@/assets/tailwind.css';
import { initializeI18n } from '@/lib/i18n';

// Register all interactive tool UI components (side-effect)
import '@/components/chat/ui-registrations';

async function bootstrap() {
  await initializeI18n();
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <MemoryRouter initialEntries={['/chat/new']}>
        <App />
      </MemoryRouter>
    </React.StrictMode>,
  );
}

void bootstrap();
