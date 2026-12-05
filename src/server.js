const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;

// Wird später beim Docker-Build auf den Commit-Hash gesetzt.
const VERSION = process.env.APP_VERSION || "dev";

app.get("/", (req, res) => {
  // Platzhalter: Besucherzähler und DB-Status kommen in T1.2 aus der Datenbank.
  const besucher = 0;
  const dbStatus = "nicht verbunden";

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
