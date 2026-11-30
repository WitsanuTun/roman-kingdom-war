import { addPlayer, applyCommand, GameError, makePlayer, makeRoom, tick, view } from "./game.mjs";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_EXPIRY = 48 * 60 * 60 * 1000;

function roomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, byte => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join("");
}

function cleanCode(input) {
  const code = typeof input === "string" ? input.trim().toUpperCase() : "";
  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) throw new GameError("กรอกรหัสห้อง 6 ตัว");
  return code;
}

function nickname(value) {
  const name = typeof value === "string" ? value.normalize("NFC").trim() : "";
  if (!name || name.length > 24 || /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(name)) {
    throw new GameError("กรอกชื่อเล่น 1–24 ตัวอักษร");
  }
  return name;
}

function json(value, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
}

async function readBody(request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    throw new GameError("คำขอต้องเป็น JSON", 415);
  }
  const reader = request.body?.getReader();
  if (!reader) throw new GameError("คำขอไม่ถูกต้อง");
  const decoder = new TextDecoder();
  let length = 0;
  let content = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > 8192) {
      await reader.cancel();
      throw new GameError("คำขอมีขนาดใหญ่เกินไป", 413);
    }
    content += decoder.decode(value, { stream: true });
  }
  try {
    const body = JSON.parse(content + decoder.decode());
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch {
    // One response covers malformed JSON and other unsupported payloads.
  }
  throw new GameError("คำขอไม่ถูกต้อง");
}

export async function arenaRequest(request, repository, clock = Date.now) {
  try {
    const now = clock();
    const read = request.method === "GET";
    const body = read ? null : await readBody(request);
    const operation = read ? "view" : body.op;
    if (operation === "create") {
      const player = makePlayer(nickname(body.name));
      await repository.expire(now - ROOM_EXPIRY);
      for (let attempt = 0; attempt < 8; attempt++) {
        const room = makeRoom(roomCode(), player, body.practice === true);
        if (await repository.create(room, now)) {
          return json({ token: player.token, room: view(room, player, 1, now) }, 201);
        }
      }
      throw new GameError("สร้างรหัสห้องไม่สำเร็จ ลองอีกครั้ง", 503);
    }
    if (!["view", "join", "command"].includes(operation)) throw new GameError("คำสั่งไม่ถูกต้อง");
    const code = cleanCode(read ? new URL(request.url).searchParams.get("room") : body.code);
    const joinName = operation === "join" ? nickname(body.name) : null;
    const joinKey = operation === "join" && /^[a-f0-9]{32}$/.test(body.joinKey ?? "") ? body.joinKey : null;
    const token = request.headers.get("authorization")?.match(/^Bearer ([a-f0-9-]{36})$/)?.[1];
    const at = new Set(["start", "addBot", "removeBot", "lobby", "setTurnTime", "pick", "play", "sacrifice", "defend", "takeStolenCard", "recruit", "chooseCommander", "end"]);
    if (operation === "command" && !at.has(body.command?.type)) throw new GameError("คำสั่งไม่ถูกต้อง");

    for (let attempt = 0; attempt < 16; attempt++) {
      const record = await repository.read(code);
      if (!record || record.updated < now - ROOM_EXPIRY) throw new GameError("ไม่พบห้องหรือห้องหมดอายุแล้ว", 404);
      const room = record.room;
      let player = operation === "join"
        ? joinKey && room.players.find(member => member.joinKey === joinKey)
        : token && room.players.find(member => member.token === token);
      if (operation !== "join" && !player) throw new GameError("หมดสิทธิ์เข้าที่นั่งนี้", 401);
      let changed = tick(room, now);
      if (operation === "join" && !player) {
        player = makePlayer(joinName);
        player.joinKey = joinKey;
        addPlayer(room, player);
        changed = true;
      }
      if (operation === "command") {
        applyCommand(room, player, body.command, now);
        changed = true;
      }
      if (changed && !await repository.update(room, record.version, now)) continue;

      const state = view(room, player, record.version + Number(changed), now);
      return json(operation === "join" ? { token: player.token, room: state } : { room: state });
    }
    throw new GameError("มีหลายคำสั่งเข้าพร้อมกัน ลองอีกครั้ง", 409);
  } catch (error) {
    if (error instanceof GameError) return json({ error: error.message }, error.status);
    console.error("Arena request failed", error);
    return json({ error: "เซิร์ฟเวอร์ขัดข้อง ลองอีกครั้ง" }, 500);
  }
}
