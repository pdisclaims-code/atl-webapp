# atl-webapp
ATL Applications Engineering – Webapp-Deployment mit KI

## Starten

Voraussetzung: Docker mit docker compose. Eine `.env` oder andere Vorbereitung ist nicht nötig.

```
docker compose up -d --build
```

Danach ist die App unter http://localhost:3000 erreichbar.

Stoppen:

```
docker compose down
```

## DB-Passwort

Das Passwort der Datenbank steht nirgends im Repository. Beim ersten Start erzeugt
der Hilfscontainer `db-secret-init` ein zufälliges Passwort und legt es im
Docker-Volume `db-secret` ab. Datenbank und App lesen es dort als Datei.
Bei jedem weiteren Start wird das bestehende Passwort weiterverwendet.

Wichtig: Postgres übernimmt das Passwort nur beim ersten Einrichten seiner Daten.
Das Passwort-Volume deshalb nie allein löschen, sondern immer zusammen mit den
DB-Daten:

```
docker compose down -v
```
