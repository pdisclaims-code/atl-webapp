# atl-webapp
ATL Applications Engineering – Webapp-Deployment mit KI

## Starten

Voraussetzung: Docker mit docker compose. Eine `.env` oder andere Vorbereitung ist nicht nötig.

```
docker compose up -d
```

Compose lädt das fertige Image `ghcr.io/pdisclaims-code/atl-webapp:latest` von
GitHub (für amd64 und arm64). Ein Build oder eine Anmeldung ist nicht nötig.

Danach ist die App unter http://localhost:3000 erreichbar.

Port 3000 muss am Rechner frei sein. Ist er belegt, bricht der Start ab
(Meldung "port is already allocated" oder "address already in use"). Dann
entweder das Programm auf Port 3000 beenden und `docker compose up -d` erneut
ausführen (anzeigen unter macOS und Linux mit `lsof -nP -iTCP:3000 -sTCP:LISTEN`)
oder einen anderen Port nehmen. Dafür im Projektordner die Datei
`compose.override.yaml` anlegen, Compose liest sie automatisch mit:

```yaml
services:
  app:
    ports: !override
      - "127.0.0.1:3001:3000"
```

Die App ist dann unter http://localhost:3001 erreichbar.

Stoppen:

```
docker compose down
```

Neuere Version holen:

```
docker compose pull && docker compose up -d
```

Bestimmte Version starten (Commit-Hash oder Versions-Tag, z. B. `v1.0.0`):

```
APP_IMAGE_TAG=v1.0.0 docker compose up -d
```

## Healthcheck

Die App bietet `GET /health`:

| Zustand | Antwort |
|---|---|
| App und Datenbank erreichbar | `200` mit Text `ok` |
| Datenbank nicht erreichbar | `503` mit Text `nicht ok` |

Die Antwort enthält bewusst keine Fehlerdetails und keine Version. `/health`
zählt keinen Besucher.

Zusätzlich liefert `GET /version` nur den Commit-Hash als Text (z. B. `855ad9f`),
ohne Zugriff auf die Datenbank und ohne Besucher zu zählen. Der Prüf-Job in
GitHub Actions nutzt ihn (siehe «Automatisches Update»). Beide Endpunkte senden
`Cache-Control: no-store`, damit keine alte Antwort zwischengespeichert wird.

Docker prüft beide Container regelmässig:

- `db` mit `pg_isready` (alle 5 s)
- `app` mit einem Aufruf von `/health` (alle 10 s)

Die App startet erst, wenn die Datenbank "healthy" ist. Status anzeigen:

```
docker compose ps
```

Docker startet einen Container mit Status "unhealthy" **nicht** automatisch neu.
Der Status zeigt nur an, dass etwas nicht stimmt. Fällt die Datenbank aus, wird
die App nach etwa 30 s "unhealthy" und läuft weiter. Ist die Datenbank wieder da,
wird die App von selbst wieder "healthy". Neu gestartet wird ein Container nur,
wenn sein Prozess beendet wird (`restart: unless-stopped`).

## Öffentlich erreichbar (optional)

Standardmässig ist die App nur lokal unter http://localhost:3000 erreichbar.
Wer sie bewusst öffentlich machen will, startet zusätzlich einen
Cloudflare Quick Tunnel (Profil `tunnel`). Dafür ist weder ein Cloudflare-Konto
noch ein Token nötig, und am Rechner wird kein Port geöffnet.

Starten:

```
docker compose --profile tunnel up -d
```

Öffentliche URL anzeigen:

```
docker compose logs cloudflared | grep -o 'https://[a-z0-9-]*\.trycloudflare\.com'
```

Stoppen (das Profil auch hier angeben, sonst läuft der Tunnel weiter):

```
docker compose --profile tunnel down
```

Hinweise:

- Die URL bleibt gleich, solange der Container `cloudflared` läuft, auch wenn die
  App neu gestartet oder aktualisiert wird.
- Nach einem Neustart von Docker oder des Rechners oder nach `down` gibt es eine neue URL.
- Quick Tunnels sind ein Gratis-Angebot von Cloudflare für Tests, ohne Garantie für
  die Verfügbarkeit.
- Der Tunnel erreicht nur die App. Die Datenbank liegt in einem internen Netz
  (`backend`), das nur die App erreicht.

### Toter Tunnel erkennen und beheben

Ein Quick Tunnel kann ohne Vorwarnung ausfallen (im Log z. B. "Tunnel not found").
Der Container läuft dann weiter, die öffentliche Adresse funktioniert aber nicht mehr.

Erkennen: `cloudflared` hat einen Healthcheck (`cloudflared tunnel ready`). Ohne
aktive Verbindung zu Cloudflare zeigt

```
docker compose --profile tunnel ps
```

bei `cloudflared` den Status "unhealthy". Grenze: Der Healthcheck prüft nur die
Verbindung zu Cloudflare, nicht, ob die Adresse per DNS erreichbar ist. Mit dem
Prüf-Job in GitHub Actions fällt ein toter Tunnel zusätzlich bei jedem Push auf
`main` auf.

Docker startet einen "unhealthy" Container nicht neu. Das wäre hier auch nicht
hilfreich, denn jeder Neustart bringt eine neue URL.

Beheben (gibt eine neue URL, das DNS kann einige Minuten brauchen):

```
docker compose --profile tunnel restart cloudflared
```

Danach die neue URL als Repo-Variable `PUBLIC_URL` für den Prüf-Job setzen:

```
gh variable set PUBLIC_URL --body "$(docker compose --profile tunnel logs cloudflared | grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' | tail -1)"
```

Zuverlässiger wäre nur ein benannter Tunnel mit eigener Domain. Eine Domain kostet
Geld und ist deshalb hier nicht vorgesehen.

## Automatisches Update (optional)

Mit dem Profil `deploy` läuft zusätzlich [Watchtower](https://github.com/nicholas-fedor/watchtower).
Es prüft jede Minute, ob es auf ghcr.io ein neues `latest` gibt, und erstellt dann
nur den App-Container mit dem neuen Image neu. Datenbank und Tunnel laufen weiter,
die öffentliche URL bleibt gleich. Das alte App-Image wird danach gelöscht.
Warum Watchtower und kein Self-hosted Runner: siehe `docs/entscheid-deploy.md`.

Starten (mit Tunnel):

```
docker compose --profile tunnel --profile deploy up -d
```

Log anzeigen:

```
docker compose logs watchtower
```

Stoppen (beide Profile angeben, sonst laufen Tunnel oder Watchtower weiter):

```
docker compose --profile tunnel --profile deploy down
```

Hinweise:

- Watchtower aktualisiert nur `latest`. Wer mit `APP_IMAGE_TAG` eine bestimmte
  Version startet, bekommt kein automatisches Update.
- Watchtower tauscht nur das Image der App aus. Änderungen an `compose.yaml`
  (z. B. neue Healthchecks oder Einstellungen) kommen nicht automatisch auf den
  Rechner. Dafür braucht es von Hand:

  ```
  git pull
  docker compose --profile tunnel --profile deploy up -d
  ```

  Compose erstellt dabei nur die Container neu, deren Konfiguration sich geändert
  hat. Ändert sich `cloudflared`, gibt es eine neue Tunnel-URL (dann `PUBLIC_URL`
  neu setzen, siehe oben).
- Watchtower braucht Zugriff auf den Docker-Socket und hat damit volle Rechte
  über Docker. Deshalb läuft es nur mit dem Profil `deploy`, und die Version ist
  in `compose.yaml` fest angegeben.
- Zurück auf eine frühere Version: `APP_IMAGE_TAG=<Commit-Hash> docker compose up -d`.
  Jede Version bleibt auf ghcr.io erhalten.
- Die App beendet sich bei SIGTERM sauber (laufende Anfragen fertig, DB-Verbindungen
  schliessen, spätestens nach 5 s). Ein Update unterbricht die App deshalb nur kurz.

### Prüf-Job in GitHub Actions

Nach jedem Push auf den Branch `main` prüft der Job «Live-Prüfung über die
öffentliche Adresse» von aussen, ob die neue Version live ist:

1. Er ruft höchstens 5 Minuten lang alle 10 s `<PUBLIC_URL>/version` auf, bis der
   neue Commit-Hash erscheint.
2. Danach muss `<PUBLIC_URL>/health` den Status `200` liefern.

Sonst wird der Job rot. Er ruft `/` nie auf, damit der Besucherzähler nicht
steigt. Bei Tags (`v*`) und Pull Requests läuft er nicht. Er läuft auf einem
Runner von GitHub, ohne Rechte und ohne Secrets.

`PUBLIC_URL` ist eine Repo-Variable (kein Secret) mit der aktuellen Tunnel-URL.
Setzen oder nach einem Neustart des Tunnels nachführen:

```
gh variable set PUBLIC_URL --body "$(docker compose --profile tunnel logs cloudflared | grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' | tail -1)"
```

## Lokal aus dem Quellcode bauen

```
APP_VERSION=$(git rev-parse --short HEAD) docker compose -f compose.yaml -f compose.build.yaml up -d --build
```

Das lokale Image heisst `atl-webapp:local` und überschreibt das Image von ghcr.io nicht.

## Build-Pipeline

GitHub Actions (`.github/workflows/build.yml`) baut das Image für `linux/amd64`
und `linux/arm64` und pusht es nach `ghcr.io/pdisclaims-code/atl-webapp`:

| Auslöser | Tags auf ghcr.io |
|---|---|
| Push auf `main` | kurzer Commit-Hash, `latest` |
| Git-Tag `v*` (z. B. `v1.0.0`) | `v1.0.0`, kurzer Commit-Hash |
| Pull Request | nur Build, kein Push |

Der kurze Commit-Hash wird als `APP_VERSION` ins Image geschrieben und in der App angezeigt.
Die Anmeldung an ghcr.io erfolgt nur mit dem eingebauten `GITHUB_TOKEN`.

## Daten und DB-Passwort

Die Datenbank speichert ihre Daten (den Besucherzähler) im Docker-Volume `db-data`.
Die Daten bleiben erhalten, wenn die Container neu starten, aktualisiert oder mit
`docker compose down` gestoppt werden.

Das Passwort der Datenbank steht nirgends im Repository. Beim ersten Start erzeugt
der Hilfscontainer `db-secret-init` ein zufälliges Passwort und legt es im
Docker-Volume `db-secret` ab. Datenbank und App lesen es dort als Datei.
Bei jedem weiteren Start wird das bestehende Passwort weiterverwendet.

Die beiden Volumes gehören zusammen: Postgres übernimmt das Passwort nur beim
ersten Einrichten seiner Daten. Wird nur `db-secret` gelöscht, entsteht ein neues
Passwort, das nicht zu den bestehenden Daten passt, und die App kann sich nicht
mehr an der Datenbank anmelden. Volumes deshalb nie einzeln löschen.

Ganz neu beginnen (löscht Zählerstand und Passwort zusammen):

```
docker compose down -v
```

In Docker heissen die Volumes `atl-webapp_db-data` und `atl-webapp_db-secret`
(`docker volume ls`).
