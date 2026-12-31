-- ---------- Testdaten zur Demonstration ----------
-- Genau eine Zeile, solange Testdaten im System sind. Was in dieser Zeit erfasst wird, gehoert dazu und wird mit ihnen geloescht.
CREATE TABLE core.testdaten (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  seit timestamptz NOT NULL DEFAULT now(),
  erster date NOT NULL,               -- Tage der erfundenen Veranstaltung, fuer die Gesamtstatistik
  letzter date NOT NULL,
  journal_bis int NOT NULL,           -- letzter Journaleintrag von vorher, er bleibt
  einheiten int[] NOT NULL,           -- nur fuer die Testdaten angelegt, ebenso Raeume, Personen und Lagerapotheke
  raeume int[] NOT NULL,
  personen text[] NOT NULL,
  lager int[] NOT NULL,
  status jsonb NOT NULL               -- Status der Einheiten und Raeume von vorher
);
GRANT SELECT ON core.testdaten TO els_admin, els_ez, els_leitung;
GRANT USAGE ON SCHEMA core TO els_admin;

-- Loescht die Testdaten samt allem, was waehrenddessen erfasst wurde. false = es gab keine.
CREATE FUNCTION core.testdaten_loeschen() RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET lock_timeout = '5s' AS $$
DECLARE t core.testdaten; vorher einsatz.journal[];
BEGIN
  SELECT * INTO t FROM core.testdaten FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  -- Das Journal von vorher und die Aenderungen der Administration sind keine Testdaten
  LOCK TABLE einsatz.journal IN ACCESS EXCLUSIVE MODE;
  SELECT coalesce(array_agg(j ORDER BY j.id), '{}') INTO vorher FROM einsatz.journal j WHERE j.id <= t.journal_bis OR j.administration;
  PERFORM einsatz.daten_loeschen(false);
  INSERT INTO einsatz.journal (zeit, autor, automatisch, text) SELECT j.zeit, j.autor, j.automatisch, j.text FROM unnest(vorher) WITH ORDINALITY j ORDER BY j.ordinality;
  DELETE FROM einsatz.einheit WHERE id = ANY (t.einheiten);
  DELETE FROM medizin.raum WHERE id = ANY (t.raeume);
  DELETE FROM medizin.person WHERE uid = ANY (t.personen);
  DELETE FROM medizin.lagerapotheke WHERE id = ANY (t.lager);
  UPDATE einsatz.einheit u SET status_id = s.id FROM einsatz.status s WHERE s.id = (t.status -> 'einheiten' ->> u.id::text)::int;
  UPDATE medizin.raum r SET status_id = s.id FROM medizin.raumstatus s WHERE s.id = (t.status -> 'raeume' ->> r.id::text)::int;
  DELETE FROM core.testdaten;
  RETURN true;
END $$;

-- Legt die Testdaten aus lib/testdaten.js an. Bestehende Testdaten werden ersetzt, echte nie angeruehrt.
CREATE FUNCTION core.testdaten_anlegen(d jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET lock_timeout = '5s' AS $$
DECLARE start date; bis int; alt jsonb; neu_einheiten int[]; neu_raeume int[]; neu_personen text[]; neu_lager int[];
BEGIN
  -- haelt den Beginn fest, bis die Testdaten stehen
  SELECT beginn INTO start FROM einsatz.einstellung FOR UPDATE;
  IF start IS NULL THEN RAISE EXCEPTION 'Zuerst unter «Veranstaltung» den Beginn festlegen. An diesem Tag werden die Testdaten gelöscht'; END IF;
  IF start <= (now() AT TIME ZONE 'Europe/Zurich')::date THEN RAISE EXCEPTION 'Die Veranstaltung hat begonnen. Testdaten sind nicht mehr möglich'; END IF;
  PERFORM core.testdaten_loeschen();
  LOCK TABLE einsatz.einsatz, einsatz.notruf, core.anmeldung, medizin.patient IN SHARE ROW EXCLUSIVE MODE;
  IF EXISTS (SELECT 1 FROM einsatz.einsatz) OR EXISTS (SELECT 1 FROM einsatz.notruf) OR EXISTS (SELECT 1 FROM core.anmeldung) OR EXISTS (SELECT 1 FROM medizin.patient)
    THEN RAISE EXCEPTION 'Es gibt schon Einsätze, Notrufe oder Patienten. Testdaten sind nur in einem leeren System möglich'; END IF;

  SELECT coalesce(max(id), 0) INTO bis FROM einsatz.journal;
  alt := jsonb_build_object('einheiten', (SELECT coalesce(jsonb_object_agg(id, status_id), '{}') FROM einsatz.einheit WHERE geloescht IS NULL),
    'raeume', (SELECT coalesce(jsonb_object_agg(id, status_id), '{}') FROM medizin.raum));

  -- Einheiten und Raeume nennen die Testdaten beim Namen, ihre Nummern vergibt die Datenbank
  WITH n AS (INSERT INTO einsatz.einheit (name, typ_id, status_id) SELECT x.name, x.typ_id, x.status_id FROM jsonb_to_recordset(d -> 'einheiten_neu') x(name text, typ_id int, status_id int) RETURNING id)
    SELECT coalesce(array_agg(id), '{}') INTO neu_einheiten FROM n;
  WITH n AS (INSERT INTO medizin.raum (name, typ_id, status_id, plaetze, position) SELECT x.name, x.typ_id, x.status_id, x.plaetze, x.position
      FROM jsonb_to_recordset(d -> 'raeume_neu') x(name text, typ_id int, status_id int, plaetze int, position int) RETURNING id)
    SELECT coalesce(array_agg(id), '{}') INTO neu_raeume FROM n;
  WITH n AS (INSERT INTO medizin.person (uid, name, ceviname, geburtsdatum, hof) SELECT x.uid, x.name, x.ceviname, x.geburtsdatum, x.hof
      FROM jsonb_to_recordset(d -> 'personen') x(uid text, name text, ceviname text, geburtsdatum date, hof text) ON CONFLICT DO NOTHING RETURNING uid)
    SELECT coalesce(array_agg(uid), '{}') INTO neu_personen FROM n;
  WITH n AS (INSERT INTO medizin.lagerapotheke (name, wirkstoff, staerke, bemerkung, vorraetig, geaendert_von) SELECT x.name, x.wirkstoff, x.staerke, x.bemerkung, x.vorraetig, x.von
      FROM jsonb_to_recordset(d -> 'lager') x(name text, wirkstoff text, staerke text, bemerkung text, vorraetig boolean, von text)
      WHERE NOT EXISTS (SELECT 1 FROM medizin.lagerapotheke) RETURNING id)
    SELECT coalesce(array_agg(id), '{}') INTO neu_lager FROM n;
  INSERT INTO core.testdaten (erster, letzter, journal_bis, einheiten, raeume, personen, lager, status)
    VALUES ((d ->> 'erster')::date, (d ->> 'letzter')::date, bis, neu_einheiten, neu_raeume, neu_personen, neu_lager, alt);

  INSERT INTO einsatz.einsatz (id, stichwort, prio, ort, lat, lng, eroeffnet, geschlossen, angaben, art_id, abschlussart_id)
    SELECT * FROM jsonb_to_recordset(d -> 'einsaetze') x(id int, stichwort text, prio int, ort text, lat float8, lng float8, eroeffnet timestamptz, geschlossen timestamptz, angaben jsonb, art_id int, abschlussart_id int);
  INSERT INTO einsatz.notruf (external_id, fallnummer, name, telefon, lat, lng, genauigkeit_m, text, eingang, einsatz_id)
    SELECT * FROM jsonb_to_recordset(d -> 'notrufe') x(external_id text, fallnummer text, name text, telefon text, lat float8, lng float8, genauigkeit_m float8, text text, eingang timestamptz, einsatz_id int) ORDER BY eingang;
  INSERT INTO einsatz.disposition (einsatz_id, einheit_id, von, bis, typ_id, typ_name)
    SELECT x.einsatz_id, u.id, x.von, x.bis, t.id, t.name FROM jsonb_to_recordset(d -> 'dispositionen') x(einsatz_id int, einheit text, von timestamptz, bis timestamptz)
      JOIN einsatz.einheit u ON u.name = x.einheit AND u.geloescht IS NULL JOIN einsatz.einheitstyp t ON t.id = u.typ_id ORDER BY x.von;
  INSERT INTO einsatz.journal (einsatz_id, zeit, autor, automatisch, text)
    SELECT x.einsatz_id, x.zeit, x.autor, x.automatisch, x.text FROM ROWS FROM (jsonb_to_recordset(d -> 'journal') AS (einsatz_id int, zeit timestamptz, autor text, automatisch boolean, text text)) WITH ORDINALITY x
      ORDER BY x.zeit, x.ordinality;
  INSERT INTO core.anmeldung (id, einsatz_nr, stichwort, zeit, einschaetzung, storniert, storniert_von)
    SELECT * FROM jsonb_to_recordset(d -> 'anmeldungen') x(id int, einsatz_nr int, stichwort text, zeit timestamptz, einschaetzung text, storniert timestamptz, storniert_von text);

  INSERT INTO medizin.patient (id, uid, name, geburtsdatum, hof, sichtung, eroeffnet, geschlossen, anliegen, raum_id, seit, entlassungsgrund_id, allergien)
    SELECT x.id, x.uid, x.name, x.geburtsdatum, x.hof, x.sichtung, x.eroeffnet, x.geschlossen, x.anliegen, r.id, x.seit, x.entlassungsgrund_id, x.allergien
      FROM jsonb_to_recordset(d -> 'patienten') x(id int, uid text, name text, geburtsdatum date, hof text, sichtung int, eroeffnet timestamptz, geschlossen timestamptz, anliegen text, raum text, seit timestamptz, entlassungsgrund_id int, allergien text)
      LEFT JOIN medizin.raum r ON r.name = x.raum;
  INSERT INTO medizin.aufnahme (patient_id, anmeldung_id, zeit, anliegen, gesichtet, sichtung, belegt, beendet, entlassungsgrund_id)
    SELECT x.patient_id, x.anmeldung_id, x.zeit, x.anliegen, x.gesichtet, x.sichtung, CASE WHEN x.behandelt IS NULL THEN '{}' ELSE tstzmultirange(tstzrange(x.behandelt, x.beendet)) END, x.beendet, x.entlassungsgrund_id
      FROM jsonb_to_recordset(d -> 'besuche') x(patient_id int, anmeldung_id int, zeit timestamptz, anliegen text, gesichtet timestamptz, sichtung int, behandelt timestamptz, beendet timestamptz, entlassungsgrund_id int) ORDER BY x.zeit;
  INSERT INTO medizin.sauerstoff (patient_id, art, liter, beginn, ende) SELECT * FROM jsonb_to_recordset(d -> 'sauerstoff') x(patient_id int, art text, liter float8, beginn timestamptz, ende timestamptz) ORDER BY beginn;
  INSERT INTO medizin.infusion (patient_id, zugang, ort, seite, loesung, beginn, ende)
    SELECT * FROM jsonb_to_recordset(d -> 'infusion') x(patient_id int, zugang text, ort text, seite text, loesung text, beginn timestamptz, ende timestamptz) ORDER BY beginn;
  INSERT INTO medizin.protokoll (patient_id, zeit, autor, art, text, werte, medikament)
    SELECT x.patient_id, x.zeit, x.autor, x.art, x.text, nullif(x.werte, 'null'), nullif(x.medikament, 'null')
      FROM ROWS FROM (jsonb_to_recordset(d -> 'protokoll') AS (patient_id int, zeit timestamptz, autor text, art text, text text, werte jsonb, medikament jsonb)) WITH ORDINALITY x ORDER BY x.zeit, x.ordinality;

  UPDATE einsatz.einheit u SET status_id = x.status_id FROM jsonb_to_recordset(d -> 'einheitenstatus') x(name text, status_id int) WHERE u.name = x.name AND u.geloescht IS NULL;
  UPDATE medizin.raum r SET status_id = x.status_id FROM jsonb_to_recordset(d -> 'raumstatus') x(name text, status_id int) WHERE r.name = x.name;
  PERFORM setval('einsatz.einsatz_id_seq', (SELECT max(id) FROM einsatz.einsatz)), setval('core.anmeldung_id_seq', (SELECT max(id) FROM core.anmeldung)),
    setval('medizin.patient_id_seq', (SELECT max(id) FROM medizin.patient));
END $$;
REVOKE ALL ON FUNCTION core.testdaten_loeschen(), core.testdaten_anlegen(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.testdaten_loeschen(), core.testdaten_anlegen(jsonb) TO els_admin;
