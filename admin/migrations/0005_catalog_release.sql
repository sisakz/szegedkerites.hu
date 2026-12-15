CREATE TABLE catalog_release (
  revision INTEGER PRIMARY KEY CHECK(revision > 0),
  created TEXT NOT NULL,
  editor TEXT NOT NULL,
  source INTEGER REFERENCES catalog_release(revision),
  digest TEXT,
  total INTEGER NOT NULL,
  payload TEXT,
  CHECK (
    (payload IS NULL AND digest IS NULL AND total = 0 AND source IS NULL)
    OR (payload IS NOT NULL AND json_valid(payload) AND digest IS NOT NULL
        AND total > 0 AND json_array_length(payload,'$.products') = total)
  )
);
