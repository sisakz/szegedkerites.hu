CREATE TABLE content_draft (
  id TEXT PRIMARY KEY,
  content TEXT NOT NULL,
  revision INTEGER NOT NULL,
  editor TEXT NOT NULL
);
