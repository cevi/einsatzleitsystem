-- ---------- Bereiche der Administration ----------
-- Eine Zuordnung zur Rolle «admin» nennt die Bereiche, die sie umfasst. «system» schliesst alle ein und steht dann allein:
-- wer Rollen vergibt, koennte sich die anderen ohnehin selbst geben. Bestehende Zuordnungen behalten den vollen Zugriff.
ALTER TABLE einsatz.rollenzuordnung ADD COLUMN bereiche text[] NOT NULL DEFAULT '{}';
UPDATE einsatz.rollenzuordnung SET bereiche = '{system}' WHERE rolle = 'admin';
ALTER TABLE einsatz.rollenzuordnung ADD CONSTRAINT bereiche_nur_admin CHECK ((rolle = 'admin') = (cardinality(bereiche) > 0)),
  ADD CONSTRAINT bereiche_bekannt CHECK (bereiche = '{system}' OR bereiche <@ ARRAY['einsatzmittel','einsatzfuehrung','notfallzentrum']);
