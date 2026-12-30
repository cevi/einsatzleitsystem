/**
 * Spielt die Schritte einer Anleitung in einem Fenster vor: Mauszeiger, Eingaben, Hervorhebungen.
 * Ein Ziel ist «knopf:Text», «feld:Beschriftung», «abschnitt:Titel» oder «css:Selektor». Findet es sich nicht, ist die Anleitung veraltet.
 */
import { feldzeit } from '../../lib/zeit.js';

const glatt = (t) => (t ?? '').replace(/\s+/g, ' ').trim();
const sichtbar = (e) => e.checkVisibility() && e.getBoundingClientRect().width > 0;
const beginnt = (e, text) => glatt(e.textContent).startsWith(text) || e.getAttribute('aria-label') === text;

function suche(ziel) {
  const [art, ...rest] = ziel.split(':'), text = rest.join(':');
  const wurzel = document.querySelector('dialog[open]') ?? document.body;
  const alle = (css) => [...wurzel.querySelectorAll(css)].filter(sichtbar);
  if (art === 'css') return alle(text)[0];
  if (art === 'abschnitt') return alle('section').find((s) => glatt(s.querySelector('h2')?.textContent).startsWith(text));
  if (art === 'knopf') return alle('button, a, summary, label, .klick').find((e) => beginnt(e, text));
  if (art === 'feld') return alle('input, select, textarea').find((e) => e.getAttribute('aria-label') === text || glatt(e.closest('label')?.querySelector('span')?.textContent).startsWith(text))
    ?? alle('label').find((l) => beginnt(l, text))?.control;
  throw new Error(`Unbekanntes Ziel ${ziel}`);
}

export function regie({ tempo = 1, ereignis, pause = () => false }) {
  const ebene = Object.assign(document.createElement('div'), { className: 'regie', popover: 'manual' });
  ebene.innerHTML = '<i class="ring"></i><ul class="liste-offen"></ul><kbd class="taste"></kbd><div class="leser"><b></b><span>Leser</span></div><svg class="zeiger" viewBox="0 0 24 24"><path d="M4 2l15 12-7 1 4 7-3 1.500-4-7-5 5z"/></svg><span class="beispiel">Beispiel, keine echten Daten</span>';
  document.body.append(ebene);
  const [ring, liste, taste, leser, zeiger] = ebene.children;
  const vorne = () => { if (ebene.matches(':popover-open')) ebene.hidePopover(); ebene.showPopover(); }; // ueber einen eben geoeffneten Dialog
  vorne();
  let schnell = false;
  const ruhe = (ms) => new Promise((r) => setTimeout(r, ms));
  const warte = async (ms) => {
    if (schnell || !tempo) return ruhe(0);
    for (let rest = ms / tempo; rest > 0 || pause(); rest -= 50) { await ruhe(50); if (pause()) rest += 50; }
  };
  const finde = async (ziel) => {
    for (let i = 0; i < 100; i++) { const e = suche(ziel); if (e) return e; await ruhe(50); }
    throw new Error(`Nicht gefunden: ${ziel}`);
  };
  // nicht scrollIntoView: das wuerde auch die Seite rund um den Film verschieben
  const insBild = (e) => {
    for (let k = e.parentElement; k; k = k.parentElement) {
      const r = e.getBoundingClientRect(), wurzel = k === document.documentElement, b = wurzel ? { top: 0, bottom: innerHeight } : k.getBoundingClientRect();
      if (k.scrollHeight > k.clientHeight && (wurzel || /auto|scroll/.test(getComputedStyle(k).overflowY)) && (r.top < b.top + 10 || r.bottom > b.bottom - 10))
        k.scrollTop += Math.min(r.top - b.top - 20, r.top + r.height / 2 - (b.top + b.bottom) / 2);
    }
  };
  const mitte = (e, x = 0.5, y = 0.5) => { const r = e.getBoundingClientRect(); return [r.left + r.width * x, r.top + r.height * y]; };
  const bewege = async ([x, y]) => { zeiger.style.translate = `${x}px ${y}px`; await warte(650); };
  const hebeHervor = (e) => { const r = e.getBoundingClientRect(); ring.style.cssText = `opacity:1; left:${r.left - 5}px; top:${r.top - 5}px; width:${r.width + 10}px; height:${r.height + 10}px`; };
  const zu = async (ziel) => { const e = await finde(ziel); vorne(); insBild(e); await bewege(mitte(e, Math.min(0.5, 60 / e.getBoundingClientRect().width))); return e; };
  const druck = async () => { zeiger.classList.add('druckt'); await warte(180); zeiger.classList.remove('druckt'); };
  const setze = (e, wert, typ) => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value').set.call(e, wert);
    e.dispatchEvent(new Event(typ, { bubbles: true }));
  };
  const tippe = async (e, text, ms) => { for (let i = 1; i <= text.length; i++) { setze(e, text.slice(0, i), 'input'); await warte(ms); } };

  const tun = {
    warte: (ms) => warte(ms),
    ereignis: (pfad, body) => ereignis(pfad, body),
    zeige: async (ziel) => { const e = await finde(ziel); vorne(); insBild(e); hebeHervor(e); await warte(1800); ring.style.opacity = 0; },
    klick: async (ziel) => { const e = await zu(ziel); await druck(); e.click(); await warte(350); },
    tippe: async (ziel, text) => { const e = await zu(ziel); await druck(); await tippe(e, text, 45); await warte(200); },
    waehle: async (ziel, text) => {
      const e = await zu(ziel), optionen = [...e.options].filter((o) => !o.disabled), o = optionen.find((x) => glatt(x.textContent).startsWith(text));
      if (!o) throw new Error(`Nicht gefunden: «${text}» in ${ziel}`);
      await druck();
      // Die offene Liste zeichnet das Betriebssystem, im Film steht dafuer diese
      const r = e.getBoundingClientRect();
      liste.replaceChildren(...optionen.slice(0, 9).map((x) => Object.assign(document.createElement('li'), { textContent: glatt(x.textContent), className: x === o ? 'an' : '' })));
      liste.style.cssText = `display:block; left:${r.left}px; min-width:${r.width}px; ${r.bottom + 34 * liste.children.length > innerHeight ? `bottom:${innerHeight - r.top}px` : `top:${r.bottom}px`}`;
      const an = liste.querySelector('.an');
      if (an) await bewege(mitte(an, 0.3));
      await warte(500); await druck();
      liste.style.display = 'none';
      setze(e, o.value, 'change');
      await warte(350);
    },
    /** Datum und Uhrzeit, `vor` Minuten zurueck. */
    zeit: async (ziel, vor) => { const e = await zu(ziel); await druck(); setze(e, feldzeit(Date.now() - vor * 60_000), 'input'); hebeHervor(e); await warte(1200); ring.style.opacity = 0; },
    dokument: async (ziel, name) => {
      const e = await finde(ziel), knopf = e.closest('label');
      vorne(); insBild(knopf); await bewege(mitte(knopf)); await druck();
      const datei = new DataTransfer();
      datei.items.add(new File(['%PDF-1.4'], name, { type: 'application/pdf' }));
      e.files = datei.files; e.dispatchEvent(new Event('change', { bubbles: true }));
      await warte(800);
    },
    taste: async (name, code, wirkt) => {
      hebeHervor(await finde(wirkt));
      taste.textContent = name; taste.style.opacity = 1;
      await warte(900);
      document.body.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      await warte(300); taste.style.opacity = ring.style.opacity = 0;
    },
    /** Armband an den USB-Leser halten, der die Nummer wie eine Tastatur eintippt. */
    armband: async (ziel, uid) => {
      const e = await finde(ziel);
      vorne(); insBild(e); hebeHervor(e);
      leser.classList.add('da'); await warte(700);
      leser.classList.add('dran'); await warte(900);
      await tippe(e, uid, 15);
      ring.style.opacity = 0;
      await ruhe(200); // so lange wartet das Feld auf weitere Zeichen
      await warte(600); leser.className = 'leser';
    },
    ziehe: async (ziel, vor) => {
      const e = await zu(ziel), zeig = (typ, wo, [x, y]) => wo.dispatchEvent(new PointerEvent(typ, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y }));
      const start = mitte(e), ende = mitte(await finde(vor), 0.5, 0.1);
      zeiger.classList.add('druckt'); zeig('pointerdown', e, start); await ruhe(0);
      for (let i = 1; i <= 20; i++) { const p = [start[0], start[1] + ((ende[1] - start[1]) * i) / 20]; zeiger.style.translate = `${p[0]}px ${p[1]}px`; zeig('pointermove', window, p); await warte(50); }
      await warte(400); zeig('pointerup', window, ende); zeiger.classList.remove('druckt'); await warte(500);
    },
    karte: async (x, y) => {
      const e = await finde('css:.maplibregl-canvas'), p = mitte(e, x, y);
      vorne(); await bewege(p); await druck();
      for (const typ of ['mousedown', 'mouseup', 'click']) e.dispatchEvent(new MouseEvent(typ, { bubbles: true, cancelable: true, button: 0, clientX: p[0], clientY: p[1] }));
      await warte(900);
    },
    /** Kamera des Telefons: ein gezeichnetes Bild statt einer echten Wunde. */
    kamera: async (ziel) => {
      const e = await finde(ziel), knopf = e.closest('label');
      vorne(); insBild(knopf); await bewege(mitte(knopf)); await druck();
      const c = Object.assign(document.createElement('canvas'), { width: 800, height: 600 }), g = c.getContext('2d');
      g.fillStyle = '#e8b796'; g.fillRect(0, 0, 800, 600); g.strokeStyle = '#a52a2a'; g.lineWidth = 14; g.lineCap = 'round';
      g.beginPath(); g.moveTo(250, 330); g.quadraticCurveTo(400, 260, 560, 320); g.stroke();
      const datei = new DataTransfer();
      datei.items.add(new File([await new Promise((r) => c.toBlob(r, 'image/png'))], 'beispiel.png', { type: 'image/png' }));
      e.files = datei.files; e.dispatchEvent(new Event('change', { bubbles: true }));
      await warte(800);
    },
  };

  /** `ab` = erster Schritt, der gezeigt wird. Die davor laufen ohne Zeiger durch. */
  return async (schritte, { ab = 0, melde = () => {} } = {}) => {
    for (const [i, { text, tu = [] }] of schritte.entries()) {
      schnell = i < ab;
      ebene.classList.toggle('schnell', schnell);
      if (!schnell) melde({ schritt: i });
      const beginn = Date.now();
      await warte(700);
      for (const [was, ...angaben] of tu) {
        try { await tun[was](...angaben); }
        catch (e) { throw new Error(`Schritt ${i + 1}: ${e.message}`); }
      }
      const alarm = [...document.querySelectorAll('.fehler[role=alert]')].find(sichtbar);
      if (alarm) throw new Error(`Schritt ${i + 1}: Meldung «${glatt(alarm.textContent)}»`);
      // genug Zeit zum Lesen, auch wenn der Schritt schnell geht
      await warte(Math.max(900, 1200 + text.length * 45 - (Date.now() - beginn) * (tempo || 1)));
    }
    zeiger.style.opacity = 0;
    melde({ ende: true });
  };
}
