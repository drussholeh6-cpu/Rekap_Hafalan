import Beranda from './Beranda.jsx';
import './apiBase.js';
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

const institutionSlug = window.location.pathname.split('/').filter(Boolean)[0];
if (institutionSlug) {
  const manifestLink = document.querySelector('link[rel="manifest"]');
  if (manifestLink) {
    manifestLink.href = `/api/public/institutions/${encodeURIComponent(institutionSlug)}/manifest.webmanifest`;
  }
}

createRoot(document.getElementById('root')).render(<><App /><Beranda /></>);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .catch((error) => console.error('Gagal mendaftarkan service worker:', error));
  });
}
