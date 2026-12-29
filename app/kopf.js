'use client';
import { useEffect, useState } from 'react';

/** Kopfzeile jeder Seite: Logo aus dem Admin-Bereich, daneben der Titel. */
export function Kopf({ titel, children }) {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const neu = () => setVersion((v) => v + 1);
    addEventListener('logo', neu);
    return () => removeEventListener('logo', neu);
  }, []);
  return <header><img src={`/api/logo?v=${version}`} alt="Logo" /><h1>{titel}</h1><div className="kopf-rechts">{children}</div></header>;
}
