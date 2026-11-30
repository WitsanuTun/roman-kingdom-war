import { generalGroups, generals } from "./generals.mjs?v=generals2";
import { cards as playingCards, counterKind, targetReason } from "./playing-cards.mjs?v=cards06";

const screen = document.querySelector("#screen");
const statusElement = document.querySelector("#status");
const navRoom = document.querySelector("#nav-room");
const playChoice = document.querySelector("#play-choice");
const stealChoice = document.querySelector("#steal-choice");
const stealStatus = stealChoice.querySelector(".steal-status");
const combatDialog = document.querySelector("#combat");
const combatBody = combatDialog.querySelector(".combat-body");
const combatStatus = combatDialog.querySelector(".combat-status");
const recruitChoice = document.querySelector("#recruit-choice");
const recruitStatus = recruitChoice.querySelector(".recruit-status");
const storedKey = "roman-arena-seat-v1";
const url = new URL(location.href);
const codeParam = (url.searchParams.get("room") || "").toUpperCase().slice(0, 6);
let mode = codeParam ? "join" : "create";
let nameInput = "";
let codeInput = codeParam;
let room = null;
let session = readSeat(sessionStorage);
let selection = null;
let pendingPlay = null;
let discards = null;
let recruiting = false;
let busy = false;
let clockOffset = 0;
let toastTimer;
let networkFailed = false;
let combatQueue = [];
let shownCombat = null;
let combatTimer;

function readSeat(storage) {
  try {
    const saved = JSON.parse(storage.getItem(storedKey));
    if (/^[A-HJ-NP-Z2-9]{6}$/.test(saved?.code) && /^[a-f0-9-]{36}$/.test(saved?.token)) return saved;
  } catch {
    return null;
  }
  return null;
}

if (codeParam && session?.code !== codeParam) session = null;

function writeSeat(storage, value) {
  try {
    if (value) storage.setItem(storedKey, JSON.stringify(value));
    else storage.removeItem(storedKey);
  } catch {
    // The current browser tab can still play with in-memory credentials.
  }
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, character =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
}

function inviteLink(code) {
  const link = new URL("/", location.origin);
  link.searchParams.set("room", code);
  return link.href;
}

function setAddress(code) {
  const next = new URL(location.href);
  if (code) next.searchParams.set("room", code);
  else next.searchParams.delete("room");
  history.replaceState(null, "", next);
}

function notice(message, error = false) {
  statusElement.hidden = true;
  stealStatus.hidden = true;
  combatStatus.hidden = true;
  recruitStatus.hidden = true;
  const status = recruitChoice.open ? recruitStatus
    : combatDialog.matches(":modal") ? combatStatus : stealChoice.open ? stealStatus : statusElement;
  status.hidden = false;
  status.textContent = message;
  status.classList.toggle("error", error);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { status.hidden = true; }, 3400);
}

async function callApi(body, credentials = session) {
  const endpoint = new URL("/api/arena", location.origin);
  if (!body) endpoint.searchParams.set("room", credentials.code);
  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  if (credentials) headers.Authorization = "Bearer " + credentials.token;
  const response = await fetch(endpoint, {
    method: body ? "POST" : "GET", headers, body: body ? JSON.stringify(body) : undefined,
    cache: "no-store", signal: AbortSignal.timeout(6500),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || "ติดต่อเซิร์ฟเวอร์ไม่ได้"), { status: response.status });
  return data;
}

function accept(next) {
  if (room && next.version < room.version) return;
  clockOffset = next.now - Date.now();
  if (room && next.version === room.version) {
    updateClock();
    return;
  }
  const previous = room;
  if (next.turn !== room?.turn || next.pending?.id !== room?.pending?.id || next.phase !== room?.phase) {
    closePlayChoice();
    selection = null;
    discards = null;
    recruiting = false;
  }
  room = next;
  render();
  animateDraws(previous, next);
  syncStealChoice();
  syncCombat(previous);
  syncRecruitChoice();
  if (previous?.pending?.source === "steal" && previous.pending.attacker === room.me
    && !room.pending && previous.turn === room.turn) {
    const stolen = room.hand.find(card => !previous.hand.some(item => item.id === card.id));
    if (stolen) notice("ชิงไพ่สำเร็จ · ได้" + playingCards[stolen.kind].name + " เข้ามือ");
  }
}

async function poll() {
  const credentials = session;
  if (credentials) {
    try {
      const data = await callApi(null, credentials);
      if (credentials === session) {
        networkFailed = false;
        accept(data.room);
      }
    } catch (error) {
      if (credentials === session) {
        if (error.status === 401 || error.status === 404) {
          if (readSeat(localStorage)?.token === credentials.token) writeSeat(localStorage, null);
          goHome();
          notice(error.message, true);
        } else if (!networkFailed) {
          networkFailed = true;
          notice("การเชื่อมต่อสะดุด กำลังลองเชื่อมใหม่", true);
        }
      }
    }
  }
  setTimeout(poll, networkFailed ? 1500 : 650);
}

function setBusy(value) {
  busy = value;
  screen.setAttribute("aria-busy", String(value));
}

function persist(data) {
  session = { code: data.room.code, token: data.token };
  writeSeat(sessionStorage, session);
  writeSeat(localStorage, session);
  setAddress(session.code);
  room = null;
  accept(data.room);
}

const bytes = crypto.getRandomValues(new Uint8Array(16));
const joinKey = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");

async function enter(practice = false) {
  if (busy) return;
  const name = nameInput.trim() || (practice ? "ผู้บัญชาการ" : "");
  if (!name) {
    notice("กรอกชื่อเล่นก่อน", true);
    document.querySelector("#player-name")?.focus();
    return;
  }
  const joining = !practice && mode === "join";
  setBusy(true);
  try {
    const body = joining
      ? { op: "join", name, code: codeInput.trim(), joinKey }
      : { op: "create", name, practice };
    persist(await callApi(body, null));
  } catch (error) {
    notice(error.message, true);
  } finally {
    setBusy(false);
  }
}

async function send(command) {
  if (busy || !session || !room) return;
  const credentials = session;
  setBusy(true);
  try {
    const data = await callApi({
      op: "command", code: room.code,
      command: { ...command, turn: room.turn, pending: room.pending?.id },
    }, credentials);
    if (credentials === session) {
      selection = null;
      discards = null;
      recruiting = false;
      const version = room?.version;
      accept(data.room);
      if (room?.version === version) render();
    }
  } catch (error) {
    if (credentials === session) {
      if (command.type === "setTurnTime") render();
      notice(error.message, true);
    }
  } finally {
    setBusy(false);
  }
}

function goHome() {
  session = null;
  writeSeat(sessionStorage, null);
  room = null;
  selection = null;
  discards = null;
  recruiting = false;
  setAddress(null);
  closePlayChoice();
  syncStealChoice();
  syncRecruitChoice();
  clearCombat();
  document.querySelector("#seat-info[open]")?.close();
  document.querySelectorAll(".flying-card").forEach(card => card.remove());
  render();
}

function entry() {
  if (session) return '<section class="section-head"><h1>กำลังเปิดห้อง</h1><button class="ghost" data-act="home">กลับหน้าหลัก</button></section>';
  const saved = readSeat(localStorage);
  return `
    <div class="hero-layout">
      <section class="hero" aria-label="สนามประลองโรมัน">
        <div class="hero-content">
          <div class="game-meta">เกมการ์ดออนไลน์ · 3–10 คน</div>
          <h1><span>Roman</span><span>Kingdom War</span></h1>
          <p>เลือกแม่ทัพ วางอุบาย แล้วพากองทัพของคุณรอดเป็นกองสุดท้าย</p>
        </div>
      </section>
      <section class="entry">
        <h2>สนามประลอง</h2>
        <p>เปิดห้องแล้วส่งรหัสให้เพื่อน หรือเริ่มห้องซ้อมกับบอต</p>
        <div class="segment" aria-label="รูปแบบเข้าห้อง">
          <button data-act="mode" data-value="create" class="${mode === "create" ? "selected" : ""}" aria-pressed="${mode === "create"}">สร้างห้อง</button>
          <button data-act="mode" data-value="join" class="${mode === "join" ? "selected" : ""}" aria-pressed="${mode === "join"}">เข้าห้อง</button>
        </div>
        <form id="entry-form">
          <label for="player-name">ชื่อเล่น<input id="player-name" maxlength="24" placeholder="ชื่อผู้บัญชาการ" autocomplete="nickname" value="${esc(nameInput)}" required></label>
          ${mode === "join" ? `<label for="room-code">รหัสห้อง<input id="room-code" maxlength="6" placeholder="รหัส 6 ตัว" autocomplete="off" value="${esc(codeInput)}" required></label>` : ""}
          <button class="primary" type="submit">${mode === "create" ? "สร้างห้อง" : "เข้าห้อง"}</button>
        </form>
        <div class="practice">
          <button class="secondary" data-act="practice"><span aria-hidden="true">⚔</span> ลองเล่นกับบอต</button>
          ${saved ? `<button class="ghost" data-act="resume">กลับไปห้อง ${esc(saved.code)}</button>` : ""}
        </div>
      </section>
    </div>
    <section class="guide-row" aria-label="วิธีเล่นแบบย่อ">
      <div class="guide-item"><span class="glyph" aria-hidden="true">✦</span><div><h3>เลือกแม่ทัพ</h3><p>สุ่มให้ 5 คน เลือกลงสนาม 1 คน</p></div></div>
      <div class="guide-item"><span class="glyph" aria-hidden="true">⚔</span><div><h3>โจมตีและวางอุบาย</h3><p>ใช้ได้อย่างละ 1 ครั้งในเทิร์น</p></div></div>
      <div class="guide-item"><span class="glyph" aria-hidden="true">⛨</span><div><h3>รักษากองทัพ</h3><p>เริ่มด้วยทหาร 4 นาย เหลือกองเดียวชนะ</p></div></div>
    </section>
  `;
}

function lobby() {
  const host = room.host === room.me;
  const players = room.players.map(player => `
    <div class="lobby-slot">
      <span class="slot-icon" aria-hidden="true">${player.bot ? "♜" : "⛨"}</span>
      <div class="breakable"><strong>${esc(player.name)}</strong><small>${player.id === room.host ? "เจ้าของห้อง" : player.bot ? "บอต" : player.id === room.me ? "คุณ" : "ผู้เล่น"}</small></div>
      ${host && player.bot ? `<button class="ghost slot-remove" data-act="removeBot" data-value="${player.id}" aria-label="นำ ${esc(player.name)} ออก">×</button>` : ""}
    </div>`).join("");
  const empty = Array.from({ length: Math.max(0, 3 - room.players.length) },
    () => '<div class="lobby-slot empty">รอผู้เล่น</div>').join("");
  return `
    <div class="section-head"><div><div class="eyebrow">Roman Kingdom War</div><h1>ห้องเตรียมทัพ</h1><p class="subtle">เริ่มได้เมื่อมีผู้เล่นอย่างน้อย 3 คน</p></div></div>
    <div class="grid-lobby">
      <section class="panel room-card">
        <h2>รหัสห้อง</h2><strong class="room-code">${room.code}</strong>
        <div class="room-actions"><button class="secondary" data-act="copy-room">คัดลอกรหัส</button><button class="ghost" data-act="copy-link">คัดลอกลิงก์</button></div>
        <input class="invite-field" value="${esc(inviteLink(room.code))}" aria-label="ลิงก์ชวนเพื่อน" readonly>
        ${turnSetting(host)}
      </section>
      <section class="panel">
        <div class="players-title"><h2>ผู้เล่น</h2><span class="counter">${room.players.length} / 10</span></div>
        <div class="lobby-list">${players + empty}</div>
        <div class="room-actions" style="margin-top:14px">
          ${host ? `<button class="primary" data-act="start" ${room.players.length < 3 ? "disabled" : ""}>เริ่มเกม</button><button class="secondary" data-act="addBot" ${room.players.length >= 10 ? "disabled" : ""}>เพิ่มบอต</button>`
            : '<p class="subtle">รอเจ้าของห้องเริ่มเกม</p>'}
        </div>
      </section>
    </div>`;
}

function turnSetting(host) {
  if (!host) return `<div class="lobby-timer"><strong>เวลาต่อเทิร์น</strong><span>${room.turnSeconds} วินาที</span></div>`;
  return `<label class="lobby-timer" for="turn-time"><strong>เวลาต่อเทิร์น</strong>
    <span class="timer-select"><select id="turn-time" name="turn-time">
      ${room.turnChoices.map(seconds => `<option value="${seconds}"${seconds === room.turnSeconds ? " selected" : ""}>${seconds} วินาที</option>`).join("")}
    </select></span>
  </label>`;
}

function clockMarkup() {
  return room.deadline ? '<span class="clock" data-clock aria-label="เวลาที่เหลือ"><span data-clock-text></span></span>' : "";
}

function generalPortrait(general, miniature = false) {
  if (!general.group) return `<span class="${miniature ? "slot-icon" : "portrait"}" aria-hidden="true">${esc(general.icon)}</span>`;
  return `<img class="${miniature ? "unit-portrait" : "general-portrait"}" src="/general-art/${general.id}.webp" width="360" height="360" alt=""${miniature ? "" : ' loading="lazy"'}>`;
}

function generalFace(general) {
  return `<span class="general-top"><span>${esc(general.groupName ?? "ขุนพล")}</span><span>ทหาร ${general.troops ?? 4}</span></span>
    ${generalPortrait(general)}
    <span class="general-name">${esc(general.name)}</span>
    <span class="general-rules"><strong>${esc(general.skill)}</strong><span>${esc(general.text)}</span></span>`;
}

function showGenerals(group = generalGroups[0].key) {
  const dialog = document.querySelector("#general-deck");
  dialog.querySelector(".deck-grid").innerHTML = generals.filter(general => general.group === group)
    .map(general => `<article class="general-card ${general.group}">${generalFace(general)}</article>`).join("");
  dialog.querySelector(".deck-filters").innerHTML = generalGroups.map(item =>
    `<button class="ghost" type="button" data-act="general-filter" data-value="${item.key}" aria-pressed="${item.key === group}">${esc(item.label)} ${item.count}</button>`).join("");
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

function draftScreen() {
  const options = room.offers.map(general => `
    <button class="commander general-card ${esc(general.group ?? "")}" data-act="pick" data-value="${general.id}">
      ${generalFace(general)}
    </button>`).join("");
  return `
    <div class="section-head"><div><div class="eyebrow">เตรียมการรบ</div><h1>เลือกขุนพล</h1><p class="subtle">${options ? "เลือก 1 คนจาก " + room.offers.length + " ตัวเลือกของคุณ" : "เลือกขุนพลแล้ว"}</p></div>${clockMarkup()}</div>
    <div class="draft-grid">
      <section class="panel"><h2>${options ? "ขุนพลของคุณ" : "เลือกเรียบร้อยแล้ว"}</h2>${options ? `<div class="choices">${options}</div>` : '<p class="subtle">รอผู้เล่นคนอื่นเลือกแม่ทัพ</p>'}</section>
      <section class="panel"><h2>ผู้เล่น</h2><ul class="ready-list">${room.players.map(player =>
        `<li><span class="breakable">${esc(player.name)}</span><span class="${player.ready ? "ready" : "subtle"}">${player.ready ? "พร้อม" : "กำลังเลือก"}</span></li>`).join("")}</ul></section>
    </div>`;
}

function localPlayer() {
  return room.players.find(player => player.id === room.me);
}

function myTurn() {
  return room.phase === "playing" && room.active === room.me && !room.pending;
}

function attackPending(pending) {
  return pending && !["recruit", "steal"].includes(pending.source);
}

function canPlay(card) {
  if (!myTurn()) return false;
  if (card.kind === "sword" || (card.kind === "shield" && (room.canConvertShield ?? (localPlayer().commander.effect === "convert")))) return room.canAttackWithCard ?? !room.flags.attack;
  const def = playingCards[card.kind];
  if ((def.type !== "tactic" && def.type !== "equipment") || room.flags.tactic) return false;
  if (card.kind === "reserve") return localPlayer().troops < room.maxTroops;
  if (card.kind === "fire" && room.hand.length < 2) return false;
  if (def.target) return room.players.some(player => player.id !== room.me && player.troops && !targetReason(card.kind, player));
  return true;
}

function isEligible(player) {
  return selection && player.id !== room.me && player.troops > 0
    && (selection.kind === "sacrifice" || !targetReason(selection.kind, player));
}

function compactSeat(index, count, x, y) {
  if (count < 7) return [x, y];
  if (!index) return [50, 88];
  const opposite = Math.floor(count / 2);
  if (index === opposite) return [50, 13];
  const left = index < opposite;
  const sideCount = left ? opposite - 1 : count - opposite - 1;
  const sideIndex = left ? opposite - 1 - index : index - opposite - 1;
  return [left ? 15.5 : 84.5, 18 + 64 * sideIndex / Math.max(1, sideCount - 1)];
}

function army(player, index, count) {
  const available = isEligible(player);
  const nameOnTable = count >= 7 && player.id === room.me ? "คุณ"
    : player.name + (player.id === room.me ? " · คุณ" : "");
  const angle = Math.PI / 2 + index * (2 * Math.PI / count);
  const x = 50 + 35 * Math.cos(angle);
  const y = 50 + 36 * Math.sin(angle);
  const [compactX, compactY] = compactSeat(index, count, x, y);
  const classes = ["army", player.id === room.active ? "active" : "", attackPending(room.pending) && player.id === room.pending.target ? "target" : "",
    player.troops ? "" : "fallen", available ? "available" : "", player.id === room.me ? "own-seat" : ""].join(" ");
  const troopIcons = Array.from({ length: room.maxTroops }, (_, number) =>
    `<i${number >= player.troops ? ' class="spent"' : ""}>◆</i>`).join("");
  const equipment = player.equipment && playingCards[player.equipment].name;
  const delayed = (player.delayed ?? []).map(kind => playingCards[kind].name);
  const title = (available ? "เลือกเป้าหมาย " : "ดูข้อมูล ") + player.name + " · ทหาร " + player.troops + " นาย";
  return `<button type="button" class="${classes}" data-seat="${player.id}" data-act="${available ? "target" : "inspect-seat"}" data-value="${player.id}"
    ${!available && selection ? "disabled" : ""} style="--seat-x:${x.toFixed(2)}%;--seat-y:${y.toFixed(2)}%;--compact-x:${compactX.toFixed(2)}%;--compact-y:${compactY.toFixed(2)}%" aria-label="${esc(title)}">
    <span class="army-ident">${generalPortrait(player.commander, true)}
      <span class="seat-identity"><strong>${esc(nameOnTable)}</strong><small>${esc(player.commander.name)}</small></span>
    </span>
    <span class="army-state">
      <span class="troops" aria-label="ทหาร ${player.troops} นาย">${troopIcons}</span>
      <span class="seat-hand" aria-label="${player.troops ? "ไพ่ " + player.handCount + " ใบ" : "ออกจากเกม"}">${player.troops ? `<span class="mini-card" aria-hidden="true"></span>${player.handCount}` : "ออก"}</span>
    </span>
    ${equipment || delayed.length ? `<span class="seat-effects">
      ${equipment ? `<span class="seat-equipment" title="${esc(equipment)}">${esc(equipment)}</span>` : ""}
      ${delayed.length ? `<span class="seat-delayed" title="${esc(delayed.join(", "))}">อุบาย ${delayed.length}</span>` : ""}
    </span>` : ""}
  </button>`;
}

function generalLineup(player) {
  const generals = player.lineup ?? [player.commander];
  const ordered = [player.commander, ...generals.filter(general => general.id !== player.commander.id)];
  return `<ul class="lineup-list" aria-label="ขุนพลในสนาม">${ordered.map(general => `<li>
    ${generalPortrait(general, true)}
    <span><small>${general.id === player.commander.id ? "ขุนพลหลัก" : "ขุนพลรอง"}</small><strong>${esc(general.name)}</strong></span>
  </li>`).join("")}</ul>`;
}

function inspectSeat(id) {
  const player = room?.players.find(member => member.id === id);
  if (!player?.commander) return;
  const dialog = document.querySelector("#seat-info");
  const equipment = player.equipment && playingCards[player.equipment];
  const delayed = (player.delayed ?? []).map(kind => playingCards[kind]);
  dialog.querySelector("h2").textContent = player.name;
  dialog.querySelector(".seat-info-body").innerHTML = `
    <p><strong>${esc(player.commander.name)}</strong> · ทหาร ${player.troops}/${room.maxTroops} · ไพ่ ${player.handCount} ใบ</p>
    <p><strong>${esc(player.commander.skill)}</strong><br>${esc(player.commander.text)}</p>
    ${generalLineup(player)}
    ${equipment ? `<p><strong>อุปกรณ์ · ${esc(equipment.name)}</strong><br>${esc(equipment.text)}</p>` : ""}
    ${delayed.length ? `<p><strong>อุบายที่รอทำงาน</strong></p><ul>${delayed.map(card => `<li>${esc(card.name)}</li>`).join("")}</ul>` : ""}`;
  dialog.dataset.seat = id;
  if (!dialog.open) dialog.showModal();
}

function cardTable() {
  const mySeat = room.players.findIndex(player => player.id === room.me);
  const seats = [...room.players.slice(mySeat), ...room.players.slice(0, mySeat)];
  return `<section class="board card-table${seats.length >= 7 ? " crowded" : ""}" aria-label="โต๊ะไพ่และกองทัพ">
    <div class="table-rim" aria-hidden="true"></div>
    <div class="table-center">
      <span class="table-round">รอบ ${room.round} / ${room.maxRounds}</span>
      <div class="table-stacks">
        <div class="table-stack">
          <span class="table-card-back${room.deckCount ? " stacked" : " empty-stack"}" data-draw-stack aria-hidden="true"></span>
          <span>กองจั่ว <strong>${room.deckCount}</strong></span>
        </div>
        <div class="table-stack">
          <span class="table-discard${room.discardCount ? " has-discard" : ""}" aria-hidden="true"></span>
          <span>กองทิ้ง <strong>${room.discardCount}</strong></span>
        </div>
      </div>
    </div>
    ${seats.map((player, index) => army(player, index, seats.length)).join("")}
  </section>`;
}

function turnBar() {
  if (room.phase === "finished") return "";
  const me = localPlayer();
  const active = room.players.find(player => player.id === room.active);
  if (room.pending) {
    const target = room.players.find(player => player.id === room.pending.target);
    if (room.pending.source === "recruit") {
      const title = room.me === active.id ? "เลือกขุนพลหลัก" : "รอ " + active.name + " เลือกขุนพลหลัก";
      return `<section class="turn-bar"><div><h2>${esc(title)}</h2></div><div class="turn-actions">${clockMarkup()}</div></section>`;
    }
    if (room.pending.source === "steal") {
      const title = room.me === active.id ? "เลือกไพ่ที่จะชิง" : "รอ " + active.name + " เลือกไพ่";
      return `<section class="turn-bar"><div><h2>${esc(title)}</h2><p>ชิงสัมภาระ · ${esc(target.name)}</p></div><div class="turn-actions">${clockMarkup()}</div></section>`;
    }
    const needAnswer = target.id === room.me;
    const counter = counterKind(room.pending.source);
    const action = playingCards[room.pending.source]?.name;
    const title = needAnswer ? (counter === "sword" ? "คุณถูกท้าดวล" : "คุณกำลังถูกโจมตี") : "รอ " + target.name + " ตอบ";
    const detail = active.name + (action ? " ใช้" + action : " โจมตี") + (needAnswer ? " · ถ้าผ่านจะเสียทหาร 1 นาย" : "");
    return `<section class="turn-bar defense"><div><h2>${esc(title)}</h2><p>${esc(detail)}</p></div>
      <div class="turn-actions">${clockMarkup()}</div></section>`;
  }
  const title = myTurn() ? (selection ? "เลือกเป้าหมาย" : "เทิร์นของคุณ") : "เทิร์นของ " + active.name;
  const detail = !me.troops ? "กองทัพออกจากเกมแล้ว คุณยังดูต่อได้"
    : selection ? "เลือกกองทัพที่มีขอบสีทอง" : myTurn()
      ? "เลือกไพ่จากมือ หรือจบเทิร์น" : "รอตาเล่นของคุณ";
  return `<section class="turn-bar"><div><h2>${esc(title)}</h2><p>${esc(detail)}</p></div><div class="turn-actions">${clockMarkup()}
    ${selection ? '<button class="ghost" data-act="cancel">ยกเลิก</button>'
      : me.troops && room.hand.length ? '<button class="ghost mobile-only" data-act="jump-hand">ดูไพ่</button>' : ""}</div></section>`;
}

const cardTypes = { attack: "โจมตี", guard: "ป้องกัน", tactic: "อุบาย", equipment: "อาวุธ" };

function cardFace(kind, detail = playingCards[kind].text) {
  const def = playingCards[kind];
  return `
    <span class="card-category"><span class="card-emblem" aria-hidden="true">${def.icon}</span><strong>${esc(def.name)}</strong></span>
    <img class="card-art" src="/card-art/${kind}.webp" width="480" height="480" alt="" draggable="false">
    <span class="card-caption"><span class="card-type">${def.delayed ? "อุบายหน่วงเวลา" : def.support ? "อุปกรณ์สนับสนุน" : cardTypes[def.type]}</span><span>${esc(detail)}</span></span>`;
}

function cardDetail(card) {
  const usesShieldSkill = card.kind === "shield" && myTurn()
    && (room.canConvertShield ?? localPlayer().commander.effect === "convert");
  return usesShieldSkill ? "ใช้แทนไพ่โจมตีได้ด้วยสกิล" : playingCards[card.kind].text;
}

function playChoiceCurrent(choice) {
  return choice && room?.turn === choice.turn && room.deadline > Date.now() + clockOffset
    && selection?.card === choice.card && myTurn();
}

function showPlayChoice(targetId) {
  const card = room.hand.find(item => item.id === selection?.card);
  const target = room.players.find(player => player.id === targetId);
  const choice = { turn: room.turn, card: card?.id, target: targetId };
  if (!card || !target || !playChoiceCurrent(choice) || !canPlay(card) || !isEligible(target)) return;
  pendingPlay = choice;
  const def = playingCards[card.kind];
  playChoice.querySelector(".play-choice-card").innerHTML =
    `<article class="card ${def.type}${def.delayed ? " delayed" : ""}">${cardFace(card.kind, cardDetail(card))}</article>`;
  playChoice.querySelector("#play-choice-target").textContent = target.name;
  playChoice.showModal();
  updateClock();
}

function closePlayChoice(restoreFocus = false) {
  const choice = pendingPlay;
  pendingPlay = null;
  if (playChoice.open) playChoice.close();
  if (restoreFocus && playChoiceCurrent(choice)) {
    screen.querySelector(`button[data-act="target"][data-seat="${choice.target}"]`)?.focus({ preventScroll: true });
  }
}

function confirmPlayChoice() {
  const choice = pendingPlay;
  const valid = playChoiceCurrent(choice);
  closePlayChoice();
  if (!valid) return;
  const card = room.hand.find(item => item.id === choice.card);
  const target = room.players.find(player => player.id === choice.target);
  if (card && target && canPlay(card) && isEligible(target)) {
    send({ type: "play", card: choice.card, target: choice.target });
  }
}

function syncStealChoice() {
  const pending = room?.pending;
  if (pending?.source !== "steal" || pending.attacker !== room.me) {
    if (stealChoice.open) stealChoice.close();
    delete stealChoice.dataset.pending;
    return;
  }
  if (stealChoice.dataset.pending === pending.id) return;
  const target = room.players.find(player => player.id === pending.target);
  stealChoice.dataset.pending = pending.id;
  stealStatus.hidden = true;
  stealChoice.querySelector("#steal-choice-target").textContent = target.name;
  stealChoice.querySelector(".steal-slots").innerHTML = Array.from({ length: pending.slotCount }, (_, slot) =>
    `<button class="table-card-back" type="button" data-act="take-stolen-card" data-value="${slot}" aria-label="เลือกไพ่คว่ำใบที่ ${slot + 1}"></button>`
  ).join("");
  document.querySelector("#playing-deck[open], #general-deck[open], #seat-info[open], #rules[open]")?.close();
  stealChoice.showModal();
  updateClock();
}

function closeCombat() {
  clearTimeout(combatTimer);
  if (combatDialog.open) combatDialog.close();
  shownCombat = null;
}

function clearCombat() {
  combatQueue = [];
  closeCombat();
}

function showCombat(battle, responseCard) {
  closeCombat();
  const attacker = room.players.find(player => player.id === battle.attacker);
  const target = room.players.find(player => player.id === battle.target);
  const action = battle.source === "duel" ? "ท้าดวล"
    : battle.source === "fire" ? "ใช้แผนเพลิงใส่" : "โจมตี";
  const counter = counterKind(battle.source);
  const protection = counter === "sword" ? "ดาบ" : "โล่";
  const label = battle.source === "sacrifice" ? "สละทหารเพื่อโจมตี"
    : playingCards[battle.source]?.name ?? playingCards.sword.name;
  const outcome = {
    blocked: protection + "ป้องกันสำเร็จ",
    hit: battle.troops ? "เสียทหาร 1 นาย" : "เสียทหาร 1 นาย · ออกจากการรบ",
    discard: "เสียไพ่ 1 ใบจากผลดาบเหมันต์",
    recovered: "เสียทหาร 1 นาย · ฟื้นจากสกิลขุนพล",
  };
  combatDialog.dataset.result = battle.outcome ?? "attack";
  combatStatus.hidden = true;
  combatBody.innerHTML = `
    <span class="combat-flash" aria-hidden="true"></span>
    <span class="combat-symbol" aria-hidden="true">${battle.outcome === "blocked" ? playingCards[counter].icon : "⚔"}</span>
    <p class="combat-kind">${esc(label)}</p>
    <h2 id="combat-title"><span>${esc(attacker.name)}</span> <em>${action}</em> <span>${esc(target.name)}</span></h2>
    ${responseCard ? `
      <div class="combat-guard">
        <img src="/card-art/${counter}.webp" width="480" height="480" alt="">
        <div><p>${esc(playingCards[counter].name)}</p>${clockMarkup()}</div>
      </div>
      <div class="play-choice-actions">
        <button class="danger" type="button" data-act="pass">ผ่าน</button>
        <button class="primary" type="button" data-act="guard" data-value="${esc(responseCard.id)}" autofocus>ใช้${protection}</button>
      </div>` : `
      <p class="combat-outcome" role="status">${battle.unarmed ? "ไม่มีไพ่" + protection + " · " : ""}${outcome[battle.outcome] ?? "กำลังรอการป้องกัน"}</p>
      ${battle.outcome ? `<div class="combat-troops" aria-label="เหลือทหาร ${battle.troops} นาย">${Array.from({length:room.maxTroops}, (_, index) =>
        `<span aria-hidden="true" class="${index >= battle.troops ? "spent" : ""} ${battle.outcome === "hit" && index === battle.troops ? "lost" : ""}">◆</span>`).join("")}</div>` : ""}`}
    `;
  shownCombat = battle;
  if (responseCard) {
    document.querySelector("#playing-deck[open], #general-deck[open], #seat-info[open], #rules[open]")?.close();
    combatDialog.showModal();
    updateClock();
  } else {
    const focus = document.activeElement;
    combatDialog.show();
    focus?.focus({ preventScroll: true });
    combatTimer = setTimeout(() => {
      closeCombat();
      playCombatResult();
    }, battle.outcome ? 1800 : 1300);
  }
}

function playCombatResult() {
  if (!combatDialog.matches(":modal") && combatQueue.length) showCombat(combatQueue.shift());
}

function syncCombat(previous) {
  if (room.phase !== "playing" && room.phase !== "finished") {
    clearCombat();
    return;
  }
  const pending = room.pending;
  const attack = attackPending(pending) ? pending : null;
  const history = room.combat ?? [];
  const prior = new Map((previous?.combat ?? []).map(battle => [battle.id, battle.outcome]));
  if (previous && previous.phase !== "lobby") {
    combatQueue.push(...history.filter(battle => battle.outcome && !prior.get(battle.id)));
    combatQueue = combatQueue.slice(-5);
  }
  if (attack && attack.target === room.me) {
    const card = room.hand.find(item => item.kind === counterKind(attack.source));
    if (card) {
      if (shownCombat?.id !== attack.id) showCombat(attack, card);
      return;
    }
  }
  if (combatDialog.matches(":modal")) closeCombat();
  if (combatQueue.length && (!shownCombat || !shownCombat.outcome)) {
    playCombatResult();
  } else if (!shownCombat && attack && attack.id !== previous?.pending?.id) {
    showCombat(attack);
  }
}

function syncRecruitChoice() {
  const pending = room?.pending;
  if (pending?.source !== "recruit" || pending.attacker !== room.me) {
    if (recruitChoice.open) recruitChoice.close();
    delete recruitChoice.dataset.pending;
    return;
  }
  if (recruitChoice.dataset.pending === pending.id) return;
  const me = localPlayer();
  recruitChoice.dataset.pending = pending.id;
  recruitStatus.hidden = true;
  recruitChoice.querySelector(".recruit-options").innerHTML = me.lineup.map(general => {
    const label = general.id === pending.general ? "ขุนพลที่เพิ่งได้"
      : general.id === me.commander.id ? "ขุนพลหลักคนเดิม" : "ขุนพลรอง";
    return `<button class="general-card ${esc(general.group ?? "")}" type="button" data-act="choose-commander" data-value="${general.id}">
      <span class="recruit-role${general.id === pending.general ? " new" : ""}">${label}</span>${generalFace(general)}
    </button>`;
  }).join("");
  recruitChoice.showModal();
  updateClock();
}

function showDeck(filter = "all") {
  const gallery = document.querySelector("#playing-deck");
  const entries = Object.entries(playingCards).filter(([, def]) => filter === "all"
    || (filter === "equipment" ? def.type === "equipment" : def.type !== "equipment"));
  gallery.querySelector(".deck-grid").innerHTML = entries.map(([kind, def]) =>
    `<article class="card ${def.type}${def.delayed ? " delayed" : ""}">${cardFace(kind)}</article>`).join("");
  gallery.querySelectorAll("[data-act='deck-filter']").forEach(button =>
    button.setAttribute("aria-pressed", String(button.dataset.value === filter)));
  if (!gallery.open) gallery.showModal();
  gallery.scrollTop = 0;
}

function handCard(card) {
  const def = playingCards[card.kind];
  const answering = attackPending(room.pending) && room.pending.target === room.me
    && card.kind === counterKind(room.pending.source);
  const action = discards ? "discard-card" : answering ? "guard" : canPlay(card) ? "card" : "";
  const tag = action ? "button" : "div";
  const selected = selection?.card === card.id || discards?.has(card.id);
  const detail = cardDetail(card);
  return `<${tag} class="card ${def.type}${def.delayed ? " delayed" : ""}${selected ? " selected" : ""}" ${action ? `data-act="${action}" data-value="${card.id}" aria-pressed="${Boolean(selected)}"` : ""}>
    ${cardFace(card.kind, detail)}</${tag}>`;
}

function discardNeeded() {
  return recruiting ? room.recruitCost : Math.max(0, room.hand.length - 6);
}

function handControls() {
  if (!myTurn()) return "";
  const needed = discardNeeded();
  if (discards) return `
    <div class="hand-foot"><span class="subtle">${recruiting ? "เลือกไพ่ทิ้งเพื่อสุ่มขุนพล" : "เลือกไพ่ทิ้ง"} ${discards.size} / ${needed} ใบ</span>
      <div class="room-actions"><button class="ghost" data-act="cancel">ยกเลิก</button>
      <button class="primary" data-act="commit-discard" ${discards.size !== needed ? "disabled" : ""}>${recruiting ? "ทิ้ง 3 ใบและสุ่มขุนพล" : "ทิ้งไพ่และจบเทิร์น"}</button></div></div>`;
  const me = localPlayer();
  const canSacrifice = me.troops >= 2 && !room.flags.sacrifice;
  const full = (me.lineup?.length ?? 1) >= room.maxGenerals;
  return `<div class="hand-foot">
    <div class="mechanics"><span class="${room.flags.attack && !room.canAttackWithCard ? "used" : ""}">โจมตี</span><span class="${room.flags.tactic ? "used" : ""}">อุบาย / ติดตั้ง</span><span class="${room.flags.sacrifice ? "used" : ""}">สละทหาร</span></div>
    <div class="room-actions">
      <button class="secondary" data-act="sacrifice-attack" ${canSacrifice && !room.flags.attack ? "" : "disabled"}>สละ 1 นายเพื่อโจมตี</button>
      <button class="secondary" data-act="sacrifice-draw" ${canSacrifice && !room.flags.tactic ? "" : "disabled"}>สละ 1 นายเพื่อจั่ว</button>
      ${room.recruitCost ? `<button class="secondary" data-act="recruit" ${full || room.hand.length < room.recruitCost ? "disabled" : ""}>${full ? "ขุนพลครบ 5 คน" : "สุ่มขุนพล · ทิ้ง 3 ใบ"}</button>` : ""}
      <button class="primary" data-act="end">จบเทิร์น</button>
    </div></div>`;
}

function resultPanel() {
  if (room.phase !== "finished") return "";
  const winners = room.players.filter(player => room.winners.includes(player.id));
  const names = winners.map(player => player.name).join(" และ ");
  return `<section class="panel result"><div><h2>${winners.length > 1 ? "ผู้ชนะร่วมกัน" : "ผู้ชนะ"}</h2><p class="breakable">${esc(names)}</p></div>
    ${room.host === room.me ? '<div class="room-actions"><button class="primary" data-act="start">เล่นอีกครั้ง</button><button class="ghost" data-act="lobby">กลับห้องรอ</button></div>' : ""}</section>`;
}

function arena() {
  const me = localPlayer();
  const skill = room.skillStatus;
  const usedIn = { turn: "ในเทิร์นนี้", round: "ในรอบนี้", game: "ในเกมนี้" };
  return `
    <div class="section-head arena-head"><h1>สนามรบ</h1><span class="arena-limit">${room.turnSeconds} วิ / เทิร์น</span></div>
    <div class="arena-layout">
      <div class="battlefield">
        ${resultPanel() + turnBar()}
        ${cardTable()}
        <section class="panel hand-panel" id="arena-hand" aria-labelledby="hand-title">
          <div class="hand-title"><h2 id="hand-title">ไพ่ในมือ · ${room.hand.length} ใบ</h2><span class="counter" title="${esc(me.commander.text)}">${esc(me.commander.name)} · ${esc(me.commander.skill)}</span></div>
          <p class="skill-detail">${skill ? `<span class="skill-state${skill.used ? " used" : ""}">${skill.used ? "ใช้สกิลแล้ว" + usedIn[skill.limit] : "สกิลยังใช้ได้"}</span>` : ""}
            <span class="subtle">${esc(me.commander.text)}</span></p>
          ${me.equipment ? `<p class="equipped-detail"><strong>${esc(playingCards[me.equipment].name)}</strong> · ${esc(playingCards[me.equipment].text)}</p>` : ""}
          ${room.hand.length >= 3 ? '<p class="mobile-only hand-hint">ปัดซ้ายหรือขวาเพื่อดูไพ่</p>' : ""}
          <div class="hand-area" role="group" aria-label="ไพ่ในมือ" tabindex="0">${room.hand.length ? room.hand.map(handCard).join("") : '<p class="subtle">ไม่มีไพ่ในมือ</p>'}</div>
          ${handControls()}
        </section>
        <section class="panel lineup-panel"><h2>ขุนพลของคุณ · ${me.lineup?.length ?? 1} / ${room.maxGenerals ?? 5} คน</h2>
          ${generalLineup(me)}</section>
      </div>
      <aside class="panel log-panel"><div class="row-title"><h2>บันทึกการรบ</h2></div>
        <ol class="feed">${room.feed.map(item => `<li class="${item.tone}">${esc(item.text)}</li>`).join("")}</ol></aside>
    </div>`;
}

function animateDraws(previous, next) {
  if (!previous || next.phase !== "playing" || document.hidden
    || matchMedia("(prefers-reduced-motion: reduce)").matches || document.querySelector("dialog[open]")) return;
  const starting = previous.phase === "draft";
  if (!starting && next.turn - previous.turn > 2) return;
  const seen = previous.drawId ?? 0;
  const fresh = (next.draws ?? []).filter(event => event.id > seen);
  if (!fresh.length) return;
  const deck = screen.querySelector("[data-draw-stack]");
  const source = deck?.getBoundingClientRect();
  if (!source?.width) return;
  const deckVisible = source.bottom >= 0 && source.top < window.innerHeight;
  const originTop = Math.max(5, Math.min(source.top, window.innerHeight - source.height));

  const counts = new Map();
  for (const event of fresh) counts.set(event.playerId, (counts.get(event.playerId) ?? 0) + event.count);
  const ownHand = screen.querySelector(".hand-area")?.getBoundingClientRect();
  const handVisible = ownHand && ownHand.bottom > 0 && ownHand.top < window.innerHeight - 45;
  const seats = new Map([...screen.querySelectorAll("[data-seat]")].map(seat => [seat.dataset.seat, seat]));
  let stagger = 0;
  for (const [id, count] of counts) {
    const intoHand = id === next.me && handVisible;
    if (!deckVisible && !intoHand) continue;
    const target = intoHand ? ownHand : seats.get(id)?.getBoundingClientRect();
    if (!target?.width || target.top > window.innerHeight || target.bottom < 0) continue;
    const horizontal = target.left + target.width / 2 - source.left - source.width / 2;
    const vertical = Math.max(0, target.top) + Math.min(target.height, 50) / 2 - originTop - source.height / 2;
    const delay = Math.min(160, 24 * stagger++);
    for (let card = 0; card < Math.min(count, 5); card++) {
      const flight = document.createElement("span");
      flight.className = "table-card-back flying-card";
      flight.setAttribute("aria-hidden", "true");
      flight.style.left = source.left + "px";
      flight.style.top = originTop + "px";
      flight.style.width = source.width + "px";
      flight.style.height = source.height + "px";
      document.body.append(flight);
      const drift = (card - (Math.min(count, 5) - 1) / 2) * 7;
      const motion = flight.animate([
        { transform: "translate(0, 0) rotate(-5deg) scale(.94)", opacity: .95 },
        { transform: `translate(${horizontal * .55}px, ${vertical * .55 - 17}px) rotate(${horizontal < 0 ? -12 : 12}deg)`, opacity: 1, offset: .62 },
        { transform: `translate(${horizontal + drift}px, ${vertical}px) rotate(0deg) scale(.59)`, opacity: 0 },
      ], { duration: 500, delay: delay + card * 66, easing: "cubic-bezier(.16,.69,.32,1)", fill: "both" });
      motion.finished.then(() => flight.remove(), () => flight.remove());
    }
  }
}

function render() {
  const handPosition = screen.querySelector(".hand-area")?.scrollLeft ?? 0;
  navRoom.hidden = !room;
  navRoom.textContent = room?.code ?? "";
  screen.innerHTML = !room ? entry() : room.phase === "lobby" ? lobby() : room.phase === "draft" ? draftScreen() : arena();
  const hand = screen.querySelector(".hand-area");
  if (hand) hand.scrollLeft = handPosition;
  const inspector = document.querySelector("#seat-info[open]");
  if (inspector) inspectSeat(inspector.dataset.seat);
  updateClock();
}

function updateClock() {
  if (!room?.deadline) return;
  const remaining = Math.max(0, (room.deadline - Date.now() - clockOffset) / 1000);
  const ceiling = room.pending ? room.responseSeconds : room.phase === "draft" ? room.draftSeconds : room.turnSeconds;
  const seconds = Math.ceil(remaining);
  const progress = Math.min(100, 100 * remaining / ceiling).toFixed(1) + "%";
  for (const clock of document.querySelectorAll("#screen [data-clock], dialog[open] [data-clock]")) {
    clock.querySelector("[data-clock-text]").textContent = seconds + " วิ";
    clock.style.setProperty("--clock-left", progress);
    clock.classList.toggle("urgent", seconds <= 3);
  }
  if (pendingPlay && !remaining) closePlayChoice();
}

function startTargeting(next) {
  selection = next;
  discards = null;
  recruiting = false;
  render();
  const firstTarget = screen.querySelector(".army.available");
  screen.querySelector(".card-table")?.scrollIntoView({ block: "nearest" });
  firstTarget?.focus({ preventScroll: true });
}

async function copyText(value, message) {
  try {
    await navigator.clipboard.writeText(value);
    notice(message);
  } catch {
    const field = document.querySelector(".invite-field");
    if (field && value === field.value) {
      field.focus();
      field.select();
      notice("เลือกข้อความแล้ว กดคัดลอกจากเบราว์เซอร์");
    } else notice(value);
  }
}

document.addEventListener("input", event => {
  if (event.target.id === "player-name") nameInput = event.target.value;
  if (event.target.id === "room-code") codeInput = event.target.value;
});

document.addEventListener("change", event => {
  if (event.target.id !== "turn-time" || !room) return;
  if (busy) { event.target.value = String(room.turnSeconds); return; }
  send({ type: "setTurnTime", seconds: Number(event.target.value) });
});

document.addEventListener("submit", event => {
  if (event.target.id === "entry-form") {
    event.preventDefault();
    enter();
  }
});

playChoice.addEventListener("cancel", event => {
  event.preventDefault();
  closePlayChoice(true);
});

stealChoice.addEventListener("cancel", event => event.preventDefault());
combatDialog.addEventListener("cancel", event => event.preventDefault());
recruitChoice.addEventListener("cancel", event => event.preventDefault());

document.addEventListener("click", event => {
  const button = event.target.closest("[data-act]");
  if (!button || button.disabled || busy) return;
  const { act, value } = button.dataset;
  if (act === "rules") document.querySelector("#rules").showModal();
  else if (act === "deck") showDeck();
  else if (act === "inspect-seat") inspectSeat(value);
  else if (act === "jump-hand") {
    screen.querySelector("#arena-hand")?.scrollIntoView({ block: "start" });
    screen.querySelector(".hand-area")?.focus({ preventScroll: true });
  }
  else if (act === "cancel-play") closePlayChoice(true);
  else if (act === "confirm-play") confirmPlayChoice();
  else if (act === "take-stolen-card" && room?.pending?.source === "steal" && room.pending.id === stealChoice.dataset.pending) {
    send({ type: "takeStolenCard", slot: value === undefined ? undefined : Number(value) });
  }
  else if (act === "generals") showGenerals();
  else if (act === "general-filter") { showGenerals(value); document.querySelector(`#general-deck [data-value="${value}"]`)?.focus({ preventScroll: true }); }
  else if (act === "deck-filter") showDeck(value);
  else if (act === "home") goHome();
  else if (act === "mode") { mode = value; render(); }
  else if (act === "practice") enter(true);
  else if (act === "resume") {
    session = readSeat(localStorage);
    if (session) { writeSeat(sessionStorage, session); setAddress(session.code); render(); }
  } else if (act === "copy-room" && room) copyText(room.code, "คัดลอกรหัสห้องแล้ว");
  else if (act === "copy-link" && room) copyText(inviteLink(room.code), "คัดลอกลิงก์ชวนเพื่อนแล้ว");
  else if (act === "pick") send({ type: "pick", commander: Number(value) });
  else if (act === "choose-commander") send({ type: "chooseCommander", commander: Number(value) });
  else if (["start", "addBot", "removeBot", "lobby"].includes(act)) send({ type: act, target: value });
  else if (act === "card") {
    const card = room.hand.find(item => item.id === value);
    if (!card || !canPlay(card)) return;
    const def = room.catalog[card.kind];
    if (def.target || (card.kind === "sword" || card.kind === "shield")) startTargeting({ card: value, kind: card.kind });
    else send({ type: "play", card: value });
  } else if (act === "target" && selection) {
    if (selection.card) showPlayChoice(value);
    else send({ type: "sacrifice", use: "attack", target: value });
  } else if (act === "pass" || act === "guard") {
    send({ type: "defend", card: value });
  } else if (act === "sacrifice-attack") startTargeting({ kind: "sacrifice" });
  else if (act === "sacrifice-draw") send({ type: "sacrifice", use: "draw" });
  else if (act === "recruit") {
    selection = null;
    recruiting = true;
    discards = new Set();
    render();
    screen.querySelector(".hand-area button")?.focus();
  }
  else if (act === "end") {
    if (room.hand.length > 6) { selection = null; recruiting = false; discards = new Set(); render(); }
    else send({ type: "end", discard: [] });
  } else if (act === "discard-card" && discards) {
    if (discards.has(value)) discards.delete(value);
    else if (discards.size < discardNeeded()) discards.add(value);
    render();
    screen.querySelector(`[data-act="discard-card"][data-value="${value}"]`)?.focus({ preventScroll: true });
  } else if (act === "commit-discard") send({ type: recruiting ? "recruit" : "end", discard: [...discards] });
  else if (act === "cancel") { selection = null; discards = null; recruiting = false; render(); }
});

render();
poll();
setInterval(updateClock, 120);
