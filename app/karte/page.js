'use client';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { einsatzId as nr } from '../../lib/konstanten.js';
import { Kopf } from '../kopf.js';
import { Zugang } from '../zugang.js';
import { lagerplan } from './lagerplan.js';

const LAGERPLATZ = [8.301211, 46.502822]; // wie in conveniat-webpage

export default function Seite() {
  return <Zugang titel="Lagekarte" hilfe="ez/karte" rollen={['ez', 'leitung']}><Karte /></Zugang>;
}

function Karte() {
  const box = useRef(null);
  const karte = useRef(null);
  const marker = useRef([]);
  const kanal = useRef(null);
  const [lib, setLib] = useState(null);
  const [lage, setLage] = useState(null);
  const [wahl, setWahl] = useState(null);
  const [setzen, setSetzen] = useState(false);
  const [meldung, setMeldung] = useState('');
  const [ohnePlan, setOhnePlan] = useState(false);

  const laden = useCallback(async () => {
    try {
      const res = await fetch('/api/ez/lage');
      if (!res.ok) { setLage(null); return setMeldung('Abgemeldet oder mit einer anderen Rolle angemeldet. Bitte diese Seite neu laden.'); }
      setLage(await res.json()); setMeldung('');
    } catch { setMeldung('Keine Verbindung zum Server. Karte ist veraltet.'); }
  }, []);
  useEffect(() => { laden(); const t = setInterval(laden, 3000); return () => clearInterval(t); }, [laden]);

  // Auswahl zwischen Haupt- und Kartenfenster abgleichen
  useEffect(() => {
    const c = new BroadcastChannel('els');
    c.onmessage = (e) => setWahl(e.data.wahl);
    c.postMessage({ frage: true });
    kanal.current = c;
    return () => c.close();
  }, []);

  useEffect(() => {
    let map, weg = false, beende;
    import('maplibre-gl').then((ml) => {
      if (weg) return;
      ml.setWorkerUrl('/maplibre-gl-worker.js');
      map = new ml.Map({ container: box.current, style: '/vector-map/camp_style.json', center: LAGERPLATZ, zoom: 15,
        attributionControl: { customAttribution: '© swisstopo' } });
      map.addControl(new ml.NavigationControl());
      map.on('load', () => {
        // Eigene Kopie der Lagerobjekte, nur solange der Lagerplan von conveniat27.ch fehlt
        map.addSource('lager', { type: 'geojson', data: '/lagerobjekte.geojson' });
        map.addLayer({ id: 'lager-flaechen', type: 'fill', source: 'lager', filter: ['==', ['geometry-type'], 'Polygon'],
          paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.25 } });
        map.addLayer({ id: 'lager-punkte', type: 'circle', source: 'lager', filter: ['==', ['geometry-type'], 'Point'],
          paint: { 'circle-color': ['get', 'color'], 'circle-radius': 5 } });
        map.addLayer({ id: 'lager-namen', type: 'symbol', source: 'lager',
          layout: { 'text-field': ['get', 'title'], 'text-size': 12, 'text-offset': [0, 1], 'text-font': ['Frutiger Neue Regular'] } });
        beende = lagerplan(ml, map, 'lager-flaechen', (da) => {
          for (const id of ['lager-flaechen', 'lager-punkte', 'lager-namen']) map.setLayoutProperty(id, 'visibility', da ? 'none' : 'visible');
          setOhnePlan(!da);
        });
      });
      karte.current = map; setLib(ml);
    });
    return () => { weg = true; beende?.(); map?.remove(); };
  }, []);

  const waehle = (id) => { setWahl(id); setSetzen(false); kanal.current.postMessage({ wahl: id }); };

  useEffect(() => {
    if (!lib || !lage) return;
    marker.current.forEach((m) => m.remove());
    const punkt = (p, klasse, text, onClick, einheiten = [], art) => {
      const el = document.createElement('button');
      el.className = `pin ${klasse}`;
      const icon = (name, farbe = '') => {
        const i = document.createElement('span');
        i.className = 'icon';
        i.style.setProperty('--icon', `url(/lucide/${name}.svg)`);
        i.style.color = farbe;
        return i;
      };
      if (art) el.append(icon(art.icon, art.farbe), ' ');
      el.append(text);
      for (const u of einheiten) el.append(' · ', icon(u.icon), ` ${u.name}`);
      el.onclick = (ev) => { ev.stopPropagation(); onClick?.(); };
      return new lib.Marker({ element: el, anchor: 'bottom' }).setLngLat([p.lng, p.lat]).addTo(karte.current);
    };
    marker.current = [
      ...lage.einsaetze.filter((e) => !e.geschlossen && e.lat != null).map((e) => {
        const einheiten = lage.einheiten.filter((u) => u.einsatz_id === e.id);
        return punkt(e, `p${e.prio} ${e.id === wahl ? 'wahl' : ''}`, `${nr(e.id)} ${e.stichwort}`, () => waehle(e.id), einheiten, lage.arten.find((a) => a.id === e.art_id));
      }),
      ...lage.notrufe.filter((n) => n.lat != null).map((n) =>
        punkt(n, 'notruf', `Notruf ${n.name} ${n.genauigkeit_m ? `±${Math.round(n.genauigkeit_m)} m` : ''}`)),
    ];
  }, [lib, lage, wahl]);

  const einsatz = lage?.einsaetze.find((e) => e.id === wahl && !e.geschlossen);

  useEffect(() => {
    if (lib && einsatz?.lat != null) karte.current.easeTo({ center: [einsatz.lng, einsatz.lat], zoom: Math.max(karte.current.getZoom(), 16) });
  }, [lib, wahl, einsatz?.lat, einsatz?.lng]);

  useEffect(() => {
    if (!lib || !setzen || !einsatz) return;
    const map = karte.current;
    const klick = async ({ lngLat }) => {
      setSetzen(false);
      const res = await fetch('/api/ez/standort', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ einsatzId: einsatz.id, lat: lngLat.lat, lng: lngLat.lng }) });
      if (!res.ok) setMeldung((await res.json()).fehler); else laden();
    };
    map.on('click', klick);
    map.getCanvas().style.cursor = 'crosshair';
    return () => { map.off('click', klick); map.getCanvas().style.cursor = ''; };
  }, [lib, setzen, einsatz?.id, laden]);

  return (
    <div className="kartenfenster">
      <Kopf titel="Lagekarte" hilfe="ez/karte">
        {einsatz && <><span>{nr(einsatz.id)} {einsatz.stichwort}</span>
          {lage.rolle === 'ez' && <button onClick={() => setSetzen(!setzen)}>{setzen ? 'In die Karte klicken … (abbrechen)' : 'Standort setzen'}</button>}</>}
        <button onClick={() => karte.current?.easeTo({ center: LAGERPLATZ, zoom: 15 })}>Lagerplatz</button>
        {ohnePlan && <span className="hinweis">Lagerplan von conveniat27.ch nicht erreichbar</span>}
        {meldung && <span className="fehler">{meldung}</span>}
      </Kopf>
      <div ref={box} className="flaeche" />
    </div>
  );
}
