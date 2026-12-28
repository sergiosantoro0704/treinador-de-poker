import '@fontsource-variable/archivo/wdth.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import './app.css';
import { ChipLight } from './parts/Chips.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ChipLight />
    <App />
  </StrictMode>,
);
