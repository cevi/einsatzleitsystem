-- Nur fuer Entwicklung und Uebungen, alle Personen sind erfunden.
INSERT INTO einsatz.einheit (name, typ_id, status_id)
  SELECT v.name, t.id, s.id
  FROM (VALUES (1,'Sani 1','Sanität'),(2,'Sani 2','Sanität'),(3,'Security 1','Security'),(4,'Security 2','Security'),(5,'Feuerwehr 1','Feuerwehr')) v(nr, name, typ)
  JOIN einsatz.einheitstyp t ON t.name = v.typ JOIN einsatz.status s ON s.nummer = 1
  ORDER BY v.nr;
INSERT INTO medizin.person VALUES
 ('04A1B2C3D4E5F6','Anna Muster','Flink','2012-04-03','Testhof Nord'),
 ('04112233445566','Beat Beispiel','Kauz','2004-11-20','Testhof Süd');
