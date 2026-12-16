const express = require("express");
const { besucherZaehlen, dbPruefen } = require("./db");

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
app.get("/health", async (req, res) => {
  try {
    await dbPruefen();
    res.status(200).type("text").send("ok");
  } catch (err) {
    console.error("Healthcheck: DB nicht erreichbar:", err.message);
    res.status(503).type("text").send("nicht ok");
  }
});

app.listen(PORT, () => {
  console.log(`Server läuft auf http://localhost:${PORT}`);
});
