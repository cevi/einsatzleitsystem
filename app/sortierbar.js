'use client';
import { useRef, useState } from 'react';

/** Liste, deren Zeilen am Griff gezogen oder mit den Pfeiltasten verschoben werden. */
export function Sortierbar({ eintraege, name, onOrdnen, children }) {
  const liste = useRef(null);
  const [zug, setZug] = useState(null); // { von, nach }: Zeile `von` kommt vor Zeile `nach`

  const verschiebe = (von, nach) => {
    const ids = eintraege.map((e) => e.id);
    const [id] = ids.splice(von, 1);
    ids.splice(nach > von ? nach - 1 : nach, 0, id);
    return ids.some((x, i) => x !== eintraege[i].id) ? onOrdnen(ids) : null;
  };
  const ziehen = (ev, von) => {
    if (ev.button !== 0) return;
    ev.preventDefault();
    let nach = von;
    const bewegt = (e) => {
      const mitten = [...liste.current.children].map((z) => { const r = z.getBoundingClientRect(); return r.top + r.height / 2; });
      nach = mitten.filter((m) => m < e.clientY).length;
      setZug({ von, nach });
    };
    const ende = (e) => {
      removeEventListener('pointermove', bewegt); removeEventListener('pointerup', ende); removeEventListener('pointercancel', ende);
      setZug(null);
      if (e.type === 'pointerup') verschiebe(von, nach);
    };
    addEventListener('pointermove', bewegt); addEventListener('pointerup', ende); addEventListener('pointercancel', ende);
    setZug({ von, nach });
  };
  const taste = async (ev, i) => {
    const nach = ev.key === 'ArrowUp' ? i - 1 : ev.key === 'ArrowDown' ? i + 2 : -1;
    if (nach < 0 || nach > eintraege.length) return;
    ev.preventDefault();
    const griff = ev.currentTarget;
    await verschiebe(i, nach);
    griff.focus();
  };
  return <div ref={liste}>{eintraege.map((e, i) =>
    <div key={e.id} className={`sortierzeile ${zug?.von === i ? 'gezogen' : ''} ${zug?.nach === i ? 'davor' : ''} ${zug?.nach === eintraege.length && i === eintraege.length - 1 ? 'danach' : ''}`}>
      <button type="button" className="griff" title="Ziehen oder Pfeiltasten" aria-label={`${name(e)} verschieben`}
        onPointerDown={(ev) => ziehen(ev, i)} onKeyDown={(ev) => taste(ev, i)}>⠿</button>
      {children(e)}
    </div>)}</div>;
}
