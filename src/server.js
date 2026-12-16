const express = require("express");
const { besucherZaehlen, dbPruefen, dbSchliessen } = require("./db");

const app = express();
const PORT = process.env.PORT || 3000;

// Verrät nicht, dass die App mit Express läuft.
app.disable("x-powered-by");

// Wird beim Docker-Build auf den Commit-Hash gesetzt.
const VERSION = process.env.APP_VERSION || "dev";

app.get("/", async (req, res) => {
  let besucher = "unbekannt";
  let dbStatus = "nicht verbunden";

  try {
    besucher = await besucherZaehlen();
    dbStatus = "verbunden";
  } catch (err) {
    console.error("DB nicht erreichbar:", err.message);
  }

  const zeile = `Hallo von Patrick – Besucher Nr. ${besucher} – DB: ${dbStatus} – Version: ${VERSION}`;

  res.type("html").send(`<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <title>ATL-Webapp</title>
</head>
<body>
  <p>${zeile}</p>
</body>
</html>`);
});

// Healthcheck für Docker: 200 "ok", wenn App und DB laufen, sonst 503.
// Bewusst ohne Fehlerdetails und Version. Zählt keinen Besucher.
// no-store: Eine zwischengespeicherte 200 würde einen Fehler verdecken.
app.get("/health", async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    await dbPruefen();
    res.status(200).type("text").send("ok");
  } catch (err) {
    console.error("Healthcheck: DB nicht erreichbar:", err.message);
    res.status(503).type("text").send("nicht ok");
  }
});

// Nur der Commit-Hash, für den Prüf-Job in GitHub Actions.
// Kein DB-Zugriff, zählt keinen Besucher. Der Hash steht ohnehin auf der Startseite.
app.get("/version", (req, res) => {
  res.set("Cache-Control", "no-store").type("text").send(VERSION);
});

const server = app.listen(PORT, () => {
  console.log(`Server läuft auf http://localhost:${PORT}`);
});

// Sauber beenden bei SIGTERM (docker stop, Watchtower) und SIGINT (Ctrl+C).
// Nötig, weil Node im Container als PID 1 läuft: Ohne eigenen Handler ignoriert
// Linux SIGTERM, und Docker beendet die App erst nach dem Timeout hart.
let beendetSich = false;
function beenden(signal) {
  if (beendetSich) return;
  beendetSich = true;
  console.log(`${signal} erhalten, App wird beendet.`);

  // Keine neuen Verbindungen, laufende Anfragen fertig, dann DB schliessen.
  server.close(async () => {
    try {
      await dbSchliessen();
    } catch (err) {
      console.error("DB-Verbindungen nicht sauber geschlossen:", err.message);
    }
    process.exit(0);
  });

  // Notbremse: Hängt eine Verbindung, nach 5 s alle kappen und beenden.
  setTimeout(() => {
    server.closeAllConnections();
    process.exit(0);
  }, 5000).unref();
}
process.on("SIGTERM", beenden);
process.on("SIGINT", beenden);
