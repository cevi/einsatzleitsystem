-- Nicht jedes Lager hat Personal, das Medikamente geben und Zugaenge legen darf. Bestehende Lager behalten beides.
ALTER TABLE medizin.raumeinstellung
  ADD COLUMN medikamente boolean NOT NULL DEFAULT true,
  ADD COLUMN zugaenge boolean NOT NULL DEFAULT true;
