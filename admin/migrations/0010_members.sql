CREATE TABLE admin_member (
  email TEXT PRIMARY KEY NOT NULL COLLATE NOCASE,
  role TEXT NOT NULL CHECK(role IN ('admin','editor')),
  version TEXT NOT NULL,
  changed_by TEXT NOT NULL,
  changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE admin_login (
  email TEXT PRIMARY KEY NOT NULL COLLATE NOCASE,
  last_login INTEGER NOT NULL
);
INSERT INTO admin_login
SELECT lower(u.email),max(s.created_at) FROM session s JOIN user u ON u.id=s.user_id GROUP BY lower(u.email);
CREATE TRIGGER admin_login_record AFTER INSERT ON session BEGIN
  INSERT OR REPLACE INTO admin_login(email,last_login)
  SELECT lower(email),NEW.created_at FROM user WHERE id=NEW.user_id;
END;
