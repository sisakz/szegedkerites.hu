CREATE TABLE site_record (
 id TEXT PRIMARY KEY NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('block','reference')),
 version TEXT NOT NULL,
 working TEXT NOT NULL CHECK(json_valid(working)),
 published TEXT CHECK(published IS NULL OR json_valid(published))
);
CREATE TABLE site_brand(id TEXT PRIMARY KEY NOT NULL,name TEXT NOT NULL);
CREATE TABLE site_type(name TEXT PRIMARY KEY NOT NULL);
