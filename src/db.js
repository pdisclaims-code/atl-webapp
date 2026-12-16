const fs = require("fs");
const { Pool } = require("pg");

// Passwort: bevorzugt aus der Datei in DB_PASSWORD_FILE (Docker-Volume),
// sonst aus PGPASSWORD (z. B. beim lokalen Start ohne Docker).
// Die Datei wird bei jedem Verbindungsaufbau neu gelesen.
function passwort() {
  const datei = process.env.DB_PASSWORD_FILE;
  if (datei) {
    return fs.readFileSync(datei, "utf8").trim();
  }
  return process.env.PGPASSWORD || "";
}

// Host, Port, Benutzer und DB-Name kommen aus den Standard-Variablen
// PGHOST, PGPORT, PGUSER, PGDATABASE.
const pool = new Pool({
  password: passwort,
  connectionTimeoutMillis: 2000,
  max: 5,
});

// Verhindert einen Absturz, wenn die DB eine bestehende Verbindung kappt
// (z. B. bei "docker compose stop db").
pool.on("error", (err) => {
  console.error("DB-Verbindung verloren:", err.message);
});

let tabelleBereit = false;

// Erhöht den Besucherzähler um 1 und liefert den neuen Stand.
// Wirft einen Fehler, wenn die DB nicht erreichbar ist.
async function besucherZaehlen() {
  if (!tabelleBereit) {
    await pool.query(
      "CREATE TABLE IF NOT EXISTS besucher (id integer PRIMARY KEY, anzahl bigint NOT NULL)"
    );
    tabelleBereit = true;
  }
  const ergebnis = await pool.query(
    `INSERT INTO besucher (id, anzahl) VALUES (1, 1)
     ON CONFLICT (id) DO UPDATE SET anzahl = besucher.anzahl + 1
     RETURNING anzahl`
  );
  return ergebnis.rows[0].anzahl;
}

// Prüft nur, ob die DB erreichbar ist. Schreibt nichts und zählt keinen Besucher.
// Wirft einen Fehler, wenn die DB nicht erreichbar ist.
async function dbPruefen() {
  await pool.query("SELECT 1");
}

// Schliesst alle DB-Verbindungen, beim Beenden der App.
async function dbSchliessen() {
  await pool.end();
}

module.exports = { besucherZaehlen, dbPruefen, dbSchliessen };
