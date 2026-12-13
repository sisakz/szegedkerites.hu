CREATE TABLE catalog_category (
  id TEXT PRIMARY KEY NOT NULL,
  parent TEXT REFERENCES catalog_category(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL,
  icon TEXT NOT NULL,
  image TEXT NOT NULL,
  position INTEGER NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  CHECK (parent IS NULL OR parent != id)
);
CREATE UNIQUE INDEX category_name_group ON catalog_category(coalesce(parent,''),name_key);

CREATE TABLE catalog_product (
  id TEXT PRIMARY KEY NOT NULL,
  category TEXT NOT NULL REFERENCES catalog_category(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  image TEXT NOT NULL,
  unit TEXT NOT NULL,
  documents TEXT NOT NULL CHECK(json_valid(documents)),
  state TEXT NOT NULL CHECK(state IN ('draft','ready','archived')),
  updated TEXT NOT NULL,
  editor TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  write_id TEXT NOT NULL UNIQUE
);
CREATE INDEX product_category ON catalog_product(category);
CREATE TABLE catalog_variant (
  product TEXT NOT NULL REFERENCES catalog_product(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  sku TEXT NOT NULL,
  sku_key TEXT NOT NULL UNIQUE,
  size TEXT NOT NULL,
  color TEXT NOT NULL,
  detail TEXT NOT NULL,
  price INTEGER CHECK(price IS NULL OR price >= 0),
  PRIMARY KEY(product,position)
);
CREATE TABLE catalog_history (
  product TEXT NOT NULL REFERENCES catalog_product(id),
  revision INTEGER NOT NULL,
  updated TEXT NOT NULL,
  editor TEXT NOT NULL,
  snapshot TEXT NOT NULL,
  PRIMARY KEY(product,revision)
);
INSERT INTO catalog_category(id,parent,name,name_key,icon,image,position) VALUES
 ('fence',NULL,'Kerítések','kerítések','fence','',10),
 ('garden',NULL,'Kertépítési anyagok','kertépítési anyagok','tree','',20),
 ('panel','fence','3D kerítések','3d kerítések','grid','',10),
 ('mesh','fence','Hálós kerítések','hálós kerítések','mesh','',20),
 ('wpc','fence','WPC kerítések','wpc kerítések','layers','',30),
 ('slats','fence','Lemezes lamellás kerítések','lemezes lamellás kerítések','slats','',40),
 ('wood','fence','Fakerítések','fakerítések','fence','',50);
