import type { Env } from "./auth.ts";
import { allowed, verified, type Identity } from "./access.ts";
import { Invalid } from "../catalog.ts";
import { Conflict } from "./catalog.ts";

type Store = Pick<Env,"DB"|"ADMIN_EMAILS">;
type Role = "admin" | "editor";
const normalize = (email:string) => email.trim().toLowerCase();
const owners = (env:Store) => new Set(env.ADMIN_EMAILS.split(",").map(normalize).filter(Boolean));

export async function roleFor(env:Store,user:Identity) {
  if (!verified(user)) return null;
  if (allowed(env.ADMIN_EMAILS,user)) return "admin";
  return env.DB.prepare("SELECT role FROM admin_member WHERE email=?")
    .bind(normalize(user.email)).first<Role>("role");
}

export async function members(env:Store) {
  const fixed=owners(env);
  const rows=await env.DB.prepare(`WITH people AS (
    SELECT value AS email,'admin' AS role,NULL AS version FROM json_each(?)
    UNION ALL SELECT email,role,version FROM admin_member WHERE email NOT IN (SELECT value FROM json_each(?))
  ) SELECT p.email,p.role,p.version,l.last_login AS lastLogin
    FROM people p LEFT JOIN admin_login l ON p.email=l.email
    ORDER BY p.version IS NOT NULL,p.email`)
    .bind(JSON.stringify([...fixed]),JSON.stringify([...fixed])).all();
  return rows.results;
}

export async function manage(env:Store,actor:string,input:unknown) {
  if (!input || typeof input!=="object") throw new Invalid("Hiányzó adatok.");
  const {email:raw,role,version,action}=input as Record<string,unknown>;
  const email=typeof raw==="string"?normalize(raw):"";
  if(email.length>254 || !/^[a-z0-9_+%-]+(?:\.[a-z0-9_+%-]+)*@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(email))
    throw new Invalid("Adj meg egy teljes Google-fiókos e-mail-címet.");
  if(owners(env).has(email) || email===normalize(actor))
    throw new Invalid("Védett vagy saját hozzáférés nem módosítható.");
  if(action!=="revoke" && role!=="admin" && role!=="editor") throw new Invalid("Ismeretlen szerepkör.");
  const db=env.DB;
  let result;
  if(action==="add"){
    result=await db.prepare("INSERT OR IGNORE INTO admin_member(email,role,version,changed_by) VALUES(?,?,?,?)")
      .bind(email,role,crypto.randomUUID(),actor).run();
  } else if(typeof version==="string" && action==="change"){
    result=await db.prepare("UPDATE admin_member SET role=?,version=?,changed_by=?,changed_at=CURRENT_TIMESTAMP WHERE email=? AND version=?")
      .bind(role,crypto.randomUUID(),actor,email,version).run();
  } else if(typeof version==="string" && action==="revoke"){
    [result]=await db.batch([
      db.prepare("DELETE FROM admin_member WHERE email=? AND version=?").bind(email,version),
      db.prepare("DELETE FROM session WHERE user_id IN (SELECT id FROM user WHERE lower(email)=?) AND NOT EXISTS (SELECT 1 FROM admin_member WHERE email=?)").bind(email,email)
    ]);
  } else throw new Invalid("Érvénytelen művelet.");
  if(!result.meta.changes) throw new Conflict(action==="add"?"Ez a cím már szerepel a listában.":"A lista megváltozott. Frissítsd az adatokat.");
  return members(env);
}
