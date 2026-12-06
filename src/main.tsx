import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/public-sans';
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/layout.css';
import './styles/dashboard.css';
import './styles/map.css';
import './styles/alerts.css';
import './styles/help.css';
import './styles/matrix.css';
import './styles/resources.css';
import './styles/shelters.css';
import './styles/volunteers.css';
import './styles/messages.css';
import './styles/analytics.css';
import './styles/emergency.css';
import './styles/teammember.css';
import './styles/auth.css';
import './styles/polish.css';
import App from './App';
import { ErrorBoundary } from './components/ui';
import { AuthProvider } from './layout/AuthContext';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary fullPage>
      <AuthProvider><BrowserRouter><App /></BrowserRouter></AuthProvider>
    </ErrorBoundary>
  </StrictMode>,
);
