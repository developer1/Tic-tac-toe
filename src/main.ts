import '@fontsource/outfit/400.css';
import '@fontsource/outfit/600.css';
import '@fontsource/outfit/800.css';
import { unlockAudio } from './audio';
import { startApp } from './app';
import './style.css';

function fitVisualViewport(): void {
  const viewport = window.visualViewport;
  const height = viewport?.height ?? window.innerHeight;
  const top = viewport?.offsetTop ?? 0;
  const root = document.documentElement;
  root.style.setProperty('--app-height', `${height}px`);
  root.style.setProperty('--vv-top', `${top}px`);
}

fitVisualViewport();
window.visualViewport?.addEventListener('resize', fitVisualViewport);
window.visualViewport?.addEventListener('scroll', fitVisualViewport);
window.addEventListener('resize', fitVisualViewport);
window.addEventListener('orientationchange', fitVisualViewport);
const resumeOnTap = () => unlockAudio();
document.addEventListener('pointerdown', resumeOnTap, { capture: true, passive: true });
document.addEventListener('pointerup', resumeOnTap, { capture: true, passive: true });
document.addEventListener('touchend', resumeOnTap, { capture: true, passive: true });

const root = document.querySelector<HTMLElement>('#app');
if (!root) throw new Error('Missing #app');
startApp(root);
