const express = require("express");
const { besucherZaehlen } = require("./db");

const app = express();
const PORT = process.env.PORT || 3000;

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

app.listen(PORT, () => {
  console.log(`Server läuft auf http://localhost:${PORT}`);
});
