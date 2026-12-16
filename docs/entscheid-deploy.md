# Entscheid: Automatisches Deployment (T5.1)

Stand: 16.12.2026

## Ausgangslage

Ein Push auf `main` soll die neue Version ohne Handarbeit live bringen (US5).
Die App läuft auf einem MacBook und ist über einen Cloudflare Quick Tunnel
öffentlich erreichbar. Das Repository ist öffentlich. Zur Wahl standen ein
Self-hosted Runner von GitHub Actions und Watchtower.

## Kriterien

1. Sicherheit: Fremde Pull Requests dürfen nie Code auf dem Mac ausführen.
2. Nachweisbarkeit: Der Deploy ist in GitHub Actions und im Video sichtbar.
3. Aufwand für Einrichtung und Betrieb.
4. Wartungsstand der Werkzeuge.
5. Die Tunnel-URL bleibt gleich, nur der App-Container wird neu gestartet.
6. Nach dem Deploy wird `/health` geprüft.

## Vergleich

| Kriterium | Self-hosted Runner | Watchtower |
|---|---|---|
| Sicherheit | Schwach. Bei Pull Requests gilt der Workflow aus dem Pull Request. Ein Fremder kann einen Job für den Self-hosted Runner mitschicken. Schutz nur über eine Freigabe von Hand. GitHub rät von Self-hosted Runnern in öffentlichen Repositories ab. | Stark. Der Mac holt nur das fertige Image von ghcr.io. Images werden nur bei einem Push auf `main` gebaut und gepusht, Pull Requests aus Forks haben keine Schreibrechte. |
| Nachweisbarkeit | Jeder Deploy als Lauf in Actions. | Log von Watchtower lokal, dazu ein Prüf-Job in Actions (siehe unten). |
| Aufwand | Runner installieren, registrieren, als Dienst betreiben, Sicherheitseinstellungen verschärfen. | Ein Service in `compose.yaml` und ein Label an der App. |
| Wartungsstand (16.12.2026) | `actions/runner` v2.339.0 vom 10.12.2026, offiziell, aktualisiert sich selbst. | Original `containrrr/watchtower` archiviert (letzte Version 2023). Fortführung `nicholas-fedor/watchtower` v1.25.1 vom 16.12.2026, aktiv gepflegt, Apache-2.0. |
| Nur die App, Tunnel-URL bleibt | Ja (`up -d --no-deps app`). | Ja, nur Container mit Label werden aktualisiert. |
| `/health` nach dem Deploy | Im Deploy-Job. | Im Prüf-Job in Actions, über die öffentliche Adresse. |

## Entscheid

**Watchtower** (`nickfedor/watchtower`, Version und Digest fest angegeben)
**plus Prüf-Job in GitHub Actions.**

## Begründung

Das wichtigste Kriterium ist die Sicherheit. Bei einem öffentlichen Repository
kann ein Self-hosted Runner nur über eine Freigabe von Hand geschützt werden.
Ein einziger falscher Klick würde fremden Code auf dem Mac ausführen. Mit
Watchtower führt der Mac keinen Code von GitHub aus, sondern holt nur das Image,
das GitHub Actions aus `main` gebaut hat. Fremde Pull Requests können dieses
Image nicht verändern.

Die schwächere Nachweisbarkeit gleicht der Prüf-Job aus. Er prüft von aussen
über die öffentliche Adresse und damit den ganzen Weg bis zum Besucher.

## Umsetzung

- Watchtower läuft als eigener Service im Compose-Profil `deploy`. Ohne dieses
  Profil startet er nicht, eine Drittperson bekommt ihn also nicht ungefragt.
- Watchtower aktualisiert nur den Container `app` (Label). Datenbank und Tunnel
  laufen weiter, die öffentliche URL bleibt gleich.
- Der Prüf-Job läuft nach dem Build, nur bei einem Push auf den Branch `main`
  (nicht bei Tags wie `v1.0.0`, weil sich `latest` dort nicht ändert), auf einem
  Runner von GitHub, ohne Rechte und ohne Secrets. Er liest den neuen Hash über
  `/version` und prüft danach `/health`. Die Startseite `/` ruft er nie auf,
  damit der Besucherzähler nicht steigt.

## Folgen und Risiken

- Watchtower braucht Zugriff auf den Docker-Socket und hat damit volle Rechte
  über Docker. Deshalb ist das Image mit Version und Digest fest angegeben.
  Ein Update von Watchtower ist eine bewusste Änderung.
- Die Fortführung von Watchtower wird hauptsächlich von einer Person gepflegt.
  Fällt sie weg, ist der Wechsel auf einen Self-hosted Runner möglich.
- Die öffentliche URL liegt als Repo-Variable `PUBLIC_URL` in GitHub. Nach einem
  Neustart von Docker oder des Macs gibt es eine neue URL. Die Variable muss dann
  von Hand angepasst werden, sonst schlägt der Prüf-Job fehl. Das Deployment
  selbst funktioniert trotzdem.
- Zwischen Push und neuer Version vergehen einige Minuten (Build plus Abfrage-
  Intervall von Watchtower).
