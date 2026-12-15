ALTER TABLE catalog_product ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;
WITH ranked AS MATERIALIZED (
  SELECT id, row_number() OVER (ORDER BY updated DESC,id) AS position FROM catalog_product
)
UPDATE catalog_product SET sort_order = (SELECT position FROM ranked WHERE ranked.id = catalog_product.id);
CREATE INDEX catalog_sort ON catalog_product(sort_order);
CREATE INDEX category_sort ON catalog_product(category,sort_order);
