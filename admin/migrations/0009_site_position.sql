ALTER TABLE site_record ADD COLUMN position INTEGER NOT NULL DEFAULT -1;
-- Preserve the order of the last public DEV response during cutover.
UPDATE site_record SET position=COALESCE((
  SELECT min(j.key) FROM site_snapshot s,
    json_each(s.payload,CASE site_record.kind WHEN 'reference' THEN '$.references' ELSE '$.blocks' END) j
  WHERE json_extract(j.value,'$.name')=json_extract(site_record.published,
    CASE site_record.kind WHEN 'reference' THEN '$.title' ELSE '$.name' END)
),-1);
