import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/phetsarath/400.css';
import '@fontsource/phetsarath/700.css';
import 'bootstrap/dist/css/bootstrap.min.css';
import './styles/app.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
