import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// jsdom has no <dialog> modal support, no matchMedia and no scrollIntoView; the app uses all three.
HTMLDialogElement.prototype.showModal ||= function showModal(this: HTMLDialogElement) { this.setAttribute('open', ''); };
HTMLDialogElement.prototype.close ||= function close(this: HTMLDialogElement) { this.removeAttribute('open'); this.dispatchEvent(new Event('close')); };
Element.prototype.scrollIntoView ||= () => {};
window.scrollTo = () => {};
window.matchMedia ||= ((query: string) => ({ matches: false, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia;

afterEach(() => { cleanup(); window.sessionStorage.clear(); window.localStorage.clear(); });
import '@testing-library/jest-dom/vitest';
globalThis.ResizeObserver ||= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
