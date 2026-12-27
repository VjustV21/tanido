import '@fontsource/marcellus/latin-400.css';
import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-700.css';
import './ui/style.css';
import { Game } from './game';

declare global {
  interface Window {
    /** Solo existe con `?prueba` en la URL. */
    tanido?: Game;
  }
}

const host = document.getElementById('juego')!;
Game.create(host)
  .then((game) => {
    if (new URLSearchParams(location.search).has('prueba')) window.tanido = game;
    game.start();
  })
  .catch((err: unknown) => {
    console.error(err);
    const p = document.createElement('p');
    p.style.cssText = 'padding:10vh 8vw;font-size:20px;max-width:50ch';
    p.textContent = 'No se pudo arrancar. Hace falta un navegador con WebGL 2 y WebAssembly activados.';
    host.replaceChildren(p);
  });
