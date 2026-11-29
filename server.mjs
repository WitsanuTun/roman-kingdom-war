import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { createReadStream, existsSync, mkdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { arenaRequest } from "./lib/api.mjs";
import { cards } from "./public/playing-cards.mjs";
import { generals } from "./public/generals.mjs";

const root = fileURLToPath(new URL(".", import.meta.url));
const filename = process.env.ROMAN_DB ?? join(root, ".runtime", "rooms.sqlite");
if (filename !== ":memory:") mkdirSync(dirname(filename), { recursive: true });
const db = new DatabaseSync(filename);
db.exec("PRAGMA busy_timeout=5000");
db.exec("CREATE TABLE IF NOT EXISTS arena_rooms (code TEXT PRIMARY KEY NOT NULL, state TEXT NOT NULL, version INTEGER NOT NULL, updated INTEGER NOT NULL)");

const get = db.prepare("SELECT state, version, updated FROM arena_rooms WHERE code = ?");
const create = db.prepare("INSERT OR IGNORE INTO arena_rooms VALUES (?, ?, 1, ?)");
const update = db.prepare("UPDATE arena_rooms SET state = ?, version = version + 1, updated = ? WHERE code = ? AND version = ?");
const expire = db.prepare("DELETE FROM arena_rooms WHERE updated < ?");
const repository = {
  read(code) {
    const row = get.get(code);
    return row && { room: JSON.parse(row.state), version: row.version, updated: row.updated };
  },
  create(room, now) {
    return create.run(room.code, JSON.stringify(room), now).changes === 1;
  },
  update(room, version, now) {
    return update.run(JSON.stringify(room), now, room.code, version).changes === 1;
  },
  expire(now) { expire.run(now); },
};

const publicFiles = new Map([
  ["/", ["arena.html", "text/html; charset=utf-8"]],
  ["/arena.html", ["arena.html", "text/html; charset=utf-8"]],
  ["/arena.css", ["arena.css", "text/css; charset=utf-8"]],
  ["/arena.js", ["arena.js", "text/javascript; charset=utf-8"]],
  ["/playing-cards.mjs", ["playing-cards.mjs", "text/javascript; charset=utf-8"]],
  ["/generals.mjs", ["generals.mjs", "text/javascript; charset=utf-8"]],
  ...generals.map(general => ["/general-art/" + general.id + ".webp", ["general-art/" + general.id + ".webp", "image/webp"]]),
  ...Object.keys(cards).map(kind => ["/card-art/" + kind + ".webp", ["card-art/" + kind + ".webp", "image/webp"]]),
  ["/roman-arena.webp", ["roman-arena.webp", "image/webp"]],
]);

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/api/arena") {
      if (req.method !== "GET" && req.method !== "POST") {
        res.writeHead(405, { Allow: "GET, POST" }).end();
        return;
      }
      const request = new Request(url, {
        method: req.method, headers: req.headers,
        ...(req.method === "POST" ? { body: Readable.toWeb(req), duplex: "half" } : {}),
      });
      const result = await arenaRequest(request, repository);
      res.writeHead(result.status, Object.fromEntries(result.headers));
      res.end(Buffer.from(await result.arrayBuffer()));
      return;
    }
    const asset = publicFiles.get(url.pathname);
    if (!asset || (req.method !== "GET" && req.method !== "HEAD")) {
      res.writeHead(404).end();
      return;
    }
    const [name, type] = asset;
    const file = join(root, "public", name);
    if (!existsSync(file)) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "Content-Type": type, "Content-Length": statSync(file).size });
    if (req.method === "HEAD") res.end();
    else createReadStream(file).on("error", () => res.destroy()).pipe(res);
  } catch (error) {
    console.error(error);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
});

const port = Number(process.env.PORT ?? 4173);
const host = process.env.ROMAN_HOST ?? "127.0.0.1";
server.listen(port, host, () => {
  const bound = server.address();
  const url = "http://" + (host === "0.0.0.0" ? "127.0.0.1" : host) + ":" + bound.port;
  console.log("Roman Kingdom War: " + url);
  if (process.platform === "win32" && process.env.ROMAN_OPEN === "1") {
    const browser = spawn("explorer.exe", [url], { detached: true, stdio: "ignore" });
    browser.on("error", error => console.error(error.message));
    browser.unref();
  }
});
