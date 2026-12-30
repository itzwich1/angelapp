/** Wird beim ersten Aufruf ausgeführt; alle Anweisungen dürfen mehrfach laufen. */
export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    google_sub TEXT NOT NULL UNIQUE,
    username TEXT UNIQUE,
    name TEXT,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id)`,
  `CREATE TABLE IF NOT EXISTS login_codes (
    code_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    challenge TEXT NOT NULL,
    expires_at INTEGER NOT NULL
  )`,
  // pair: beide Ids sortiert, damit es je zwei Personen nur einen Eintrag gibt
  `CREATE TABLE IF NOT EXISTS friendships (
    pair TEXT PRIMARY KEY,
    requester TEXT NOT NULL,
    addressee TEXT NOT NULL,
    accepted INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS friendships_requester ON friendships (requester)`,
  `CREATE INDEX IF NOT EXISTS friendships_addressee ON friendships (addressee)`,
  // at: Datum und Uhrzeit des Fangs, danach wird sortiert. Gelöschte Fänge bleiben als leerer Eintrag,
  // damit auch andere Geräte desselben Kontos vom Löschen erfahren.
  `CREATE TABLE IF NOT EXISTS catches (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    species TEXT NOT NULL,
    length REAL NOT NULL,
    weight REAL,
    date TEXT NOT NULL,
    time TEXT,
    at TEXT NOT NULL,
    water TEXT,
    lat REAL,
    lng REAL,
    has_photo INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id)
  )`,
  `CREATE INDEX IF NOT EXISTS catches_at ON catches (user_id, at)`,
  `CREATE TABLE IF NOT EXISTS petri (
    owner_id TEXT NOT NULL,
    catch_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    PRIMARY KEY (owner_id, catch_id, user_id)
  )`,
]
