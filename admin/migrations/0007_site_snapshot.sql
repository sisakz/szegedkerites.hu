CREATE TABLE site_snapshot (
  id INTEGER PRIMARY KEY CHECK(id=1),
  refreshed INTEGER NOT NULL,
  payload TEXT NOT NULL CHECK(json_valid(payload))
);
