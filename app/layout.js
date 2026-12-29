import './globals.css';
export const metadata = { title: 'conveniat27 Einsatzleitsystem' };

// Vor dem ersten Zeichnen, damit die Seite nicht hell aufblitzt. Ohne eigene Wahl gilt die Einstellung des Geraets.
const ANSICHT = `document.documentElement.dataset.ansicht = localStorage.getItem('ansicht') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dunkel' : 'hell')`;

export default function Layout({ children }) {
  return <html lang="de-CH" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: ANSICHT }} /></head><body>{children}</body></html>;
}
