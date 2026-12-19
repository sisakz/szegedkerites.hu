CREATE TABLE catalog_media (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  mime TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  storage TEXT NOT NULL CHECK(storage IN ('d1','r2')),
  created TEXT NOT NULL,
  editor TEXT NOT NULL
);
CREATE TABLE catalog_bytes (
  id TEXT PRIMARY KEY NOT NULL REFERENCES catalog_media(id),
  data BLOB NOT NULL
);
CREATE TABLE catalog_public (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  revision INTEGER NOT NULL REFERENCES catalog_release(revision),
  editor TEXT NOT NULL,
  created TEXT NOT NULL
);
