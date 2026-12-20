import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { initAdminTheme } from './hooks/useTheme';
import './index.css';

initAdminTheme();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
