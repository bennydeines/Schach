/* Web-App (PWA): Offline-Cache, Installieren-Knopf, Hinweise */
(function () {
  'use strict';
  const VERSION = 'v2.0';
  const $ = (id) => document.getElementById(id);
  $('version-info').textContent = 'Version ' + VERSION + (location.protocol === 'file:' ? ' · als Datei geöffnet' : ' · Web-App');

  // Service Worker nur online (https/localhost) möglich
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW-Fehler', e));
  }

  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const box = $('install-box'), txt = $('install-text'), btn = $('install-btn');
  if (standalone || location.protocol === 'file:') return;

  if (isIOS) {
    txt.textContent = 'In Safari unten auf „Teilen“ tippen → „Zum Home-Bildschirm“.';
    box.classList.remove('hidden');
  }
  let deferred = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); deferred = e;
    txt.textContent = 'Dann startet das Spiel wie eine normale App – auch offline.';
    btn.classList.remove('hidden'); box.classList.remove('hidden');
  });
  btn.onclick = async () => {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice;
    deferred = null; box.classList.add('hidden');
  };
  window.addEventListener('appinstalled', () => box.classList.add('hidden'));
})();
