import { generalGroups, generals } from "./generals.mjs?v=generals1";
import { cards as playingCards, counterKind, targetReason } from "./playing-cards.mjs?v=cards05";

const screen = document.querySelector("#screen");
const statusElement = document.querySelector("#status");
const navRoom = document.querySelector("#nav-room");
const storedKey = "roman-arena-seat-v1";
const url = new URL(location.href);
const codeParam = (url.searchParams.get("room") || "").toUpperCase().slice(0, 6);
let mode = codeParam ? "join" : "create";
let nameInput = "";
let codeInput = codeParam;
let room = null;
let session = readSeat(sessionStorage);
let selection = null;
let discards = null;
let busy = false;
let clockOffset = 0;
let toastTimer;
let networkFailed = false;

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
  statusElement.hidden = false;
  statusElement.textContent = message;
  statusElement.classList.toggle("error", error);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { statusElement.hidden = true; }, 3400);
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
    selection = null;
    discards = null;
  }
  room = next;
  render();
  if (room.pending?.target === room.me && room.pending.id !== previous?.pending?.id) {
    document.querySelector("#playing-deck[open], #general-deck[open]")?.close();
    screen.querySelector(".turn-bar")?.scrollIntoView({ block: "nearest" });
    screen.querySelector("[data-act='guard-first'], [data-act='pass']")?.focus({ preventScroll: true });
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
      accept(data.room);
      render();
    }
  } catch (error) {
    if (credentials === session) notice(error.message, true);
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
  setAddress(null);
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
      <div class="guide-item"><span class="glyph" aria-hidden="true">✦</span><div><h3>เลือกแม่ทัพ</h3><p>สุ่มมาให้เลือก 2 คน สกิลต่างกัน</p></div></div>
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

function clockMarkup() {
  return room.deadline ? '<span class="clock" data-clock aria-label="เวลาที่เหลือ"></span>' : "";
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
    <div class="section-head"><div><div class="eyebrow">เตรียมการรบ</div><h1>เลือกขุนพล</h1><p class="subtle">เลือก 1 คนจาก 2 ตัวเลือกของคุณ</p></div>${clockMarkup()}</div>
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

function army(player) {
  const available = isEligible(player);
  const tag = available ? "button" : "article";
  const classes = ["army", player.id === room.active ? "active" : "", player.id === room.pending?.target ? "target" : "", player.troops ? "" : "fallen", available ? "available" : ""].join(" ");
  const troopIcons = Array.from({ length: room.maxTroops }, (_, index) =>
    `<i${index >= player.troops ? ' class="spent"' : ""}>◆</i>`).join("");
  return `<${tag} class="${classes}" ${available ? `data-act="target" data-value="${player.id}"` : ""}>
    <div class="army-ident">${generalPortrait(player.commander, true)}
      <div class="breakable"><strong>${esc(player.name)}${player.id === room.me ? " · คุณ" : ""}</strong><small title="${esc(player.commander.text)}">${esc(player.commander.name)} · ${esc(player.commander.skill)}</small></div>
    </div>
    ${player.equipment ? `<div class="army-equipment" title="${esc(playingCards[player.equipment].text)}"><span aria-hidden="true">◆</span> ${esc(playingCards[player.equipment].name)}</div>` : ""}
    ${(player.delayed ?? []).length ? `<div class="army-effects" aria-label="อุบายที่รอทำงาน">${player.delayed.map(kind => `<span>${esc(playingCards[kind].name)}</span>`).join("")}</div>` : ""}
    <div class="army-state"><span class="troops" aria-label="ทหาร ${player.troops} นาย">${troopIcons}<span>${player.troops}/${room.maxTroops}</span></span><span>${player.troops ? "ไพ่ " + player.handCount + " ใบ" : "ออกจากเกม"}</span></div>
  </${tag}>`;
}

function turnBar() {
  if (room.phase === "finished") return "";
  const me = localPlayer();
  const active = room.players.find(player => player.id === room.active);
  if (room.pending) {
    const target = room.players.find(player => player.id === room.pending.target);
    const needAnswer = target.id === room.me;
    const counter = counterKind(room.pending.source);
    const responseCard = room.hand.find(card => card.kind === counter);
    const action = playingCards[room.pending.source]?.name;
    const title = needAnswer ? (counter === "sword" ? "คุณถูกท้าดวล" : "คุณกำลังถูกโจมตี") : "รอ " + target.name + " ตอบ";
    const detail = active.name + (action ? " ใช้" + action : " โจมตี") + (needAnswer ? " · ถ้าผ่านจะเสียทหาร 1 นาย" : "");
    return `<section class="turn-bar defense"><div><h2>${esc(title)}</h2><p>${esc(detail)}</p></div>
      <div class="turn-actions">${clockMarkup()}${needAnswer ? `<button class="primary" data-act="guard-first" ${responseCard ? "" : "disabled"}>${counter === "sword" ? "ใช้ดาบ" : "ใช้โล่"}</button><button class="danger" data-act="pass">ผ่าน</button>` : ""}</div></section>`;
  }
  const title = myTurn() ? (selection ? "เลือกเป้าหมาย" : "เทิร์นของคุณ") : "เทิร์นของ " + active.name;
  const detail = !me.troops ? "กองทัพออกจากเกมแล้ว คุณยังดูต่อได้"
    : selection ? "เลือกกองทัพที่มีขอบสีทอง" : myTurn()
      ? "เลือกไพ่จากมือ หรือจบเทิร์น" : "รอตาเล่นของคุณ";
  return `<section class="turn-bar"><div><h2>${esc(title)}</h2><p>${esc(detail)}</p></div><div class="turn-actions">${clockMarkup()}
    ${selection ? '<button class="ghost" data-act="cancel">ยกเลิก</button>' : ""}</div></section>`;
}

const cardTypes = { attack: "โจมตี", guard: "ป้องกัน", tactic: "อุบาย", equipment: "อาวุธ" };

function cardFace(kind, detail = playingCards[kind].text) {
  const def = playingCards[kind];
  return `
    <span class="card-category"><span class="card-emblem" aria-hidden="true">${def.icon}</span><strong>${esc(def.name)}</strong></span>
    <img class="card-art" src="/card-art/${kind}.webp" width="480" height="480" alt="" draggable="false">
    <span class="card-caption"><span class="card-type">${def.delayed ? "อุบายหน่วงเวลา" : def.support ? "อุปกรณ์สนับสนุน" : cardTypes[def.type]}</span><span>${esc(detail)}</span></span>`;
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
  const answering = room.pending?.target === room.me && card.kind === counterKind(room.pending.source);
  const action = discards ? "discard-card" : answering ? "guard" : canPlay(card) ? "card" : "";
  const tag = action ? "button" : "div";
  const selected = selection?.card === card.id || discards?.has(card.id);
  const detail = card.kind === "shield" && (room.canConvertShield ?? (localPlayer().commander.effect === "convert")) && myTurn()
    ? "ใช้แทนไพ่โจมตีได้ด้วยสกิล" : def.text;
  return `<${tag} class="card ${def.type}${def.delayed ? " delayed" : ""}${selected ? " selected" : ""}" ${action ? `data-act="${action}" data-value="${card.id}" aria-pressed="${Boolean(selected)}"` : ""}>
    ${cardFace(card.kind, detail)}</${tag}>`;
}

function handControls() {
  if (!myTurn()) return "";
  const needed = Math.max(0, room.hand.length - 6);
  if (discards) return `
    <div class="hand-foot"><span class="subtle">เลือกไพ่ทิ้ง ${discards.size} / ${needed} ใบ</span>
      <div class="room-actions"><button class="ghost" data-act="cancel">ยกเลิก</button>
      <button class="primary" data-act="commit-discard" ${discards.size !== needed ? "disabled" : ""}>ทิ้งไพ่และจบเทิร์น</button></div></div>`;
  const canSacrifice = localPlayer().troops >= 2 && !room.flags.sacrifice;
  return `<div class="hand-foot">
    <div class="mechanics"><span class="${room.flags.attack && !room.canAttackWithCard ? "used" : ""}">โจมตี</span><span class="${room.flags.tactic ? "used" : ""}">อุบาย / ติดตั้ง</span><span class="${room.flags.sacrifice ? "used" : ""}">สละทหาร</span></div>
    <div class="room-actions">
      <button class="secondary" data-act="sacrifice-attack" ${canSacrifice && !room.flags.attack ? "" : "disabled"}>สละ 1 นายเพื่อโจมตี</button>
      <button class="secondary" data-act="sacrifice-draw" ${canSacrifice && !room.flags.tactic ? "" : "disabled"}>สละ 1 นายเพื่อจั่ว</button>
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
  return `
    <div class="section-head arena-head"><div><div class="eyebrow">รอบ ${room.round} / ${room.maxRounds}</div><h1>สนามรบ</h1></div>
      <div class="mechanics"><span>กองจั่ว ${room.deckCount}</span><span>กองทิ้ง ${room.discardCount}</span></div></div>
    <div class="arena-layout">
      <div class="battlefield">
        ${resultPanel() + turnBar()}
        <section class="board" aria-label="กองทัพบนกระดาน">${room.players.map(army).join("")}</section>
        <section class="panel hand-panel">
          <div class="hand-title"><h2>ไพ่ในมือ · ${room.hand.length} ใบ</h2><span class="counter" title="${esc(me.commander.text)}">${esc(me.commander.name)} · ${esc(me.commander.skill)}</span></div>
          <p class="skill-detail subtle">${esc(me.commander.text)}</p>
          ${me.equipment ? `<p class="equipped-detail"><strong>${esc(playingCards[me.equipment].name)}</strong> · ${esc(playingCards[me.equipment].text)}</p>` : ""}
          <div class="hand-area">${room.hand.length ? room.hand.map(handCard).join("") : '<p class="subtle">ไม่มีไพ่ในมือ</p>'}</div>
          ${handControls()}
        </section>
      </div>
      <aside class="panel log-panel"><div class="row-title"><h2>บันทึกการรบ</h2></div>
        <ol class="feed">${room.feed.map(item => `<li class="${item.tone}">${esc(item.text)}</li>`).join("")}</ol></aside>
    </div>`;
}

function render() {
  const handPosition = screen.querySelector(".hand-area")?.scrollLeft ?? 0;
  navRoom.hidden = !room;
  navRoom.textContent = room?.code ?? "";
  screen.innerHTML = !room ? entry() : room.phase === "lobby" ? lobby() : room.phase === "draft" ? draftScreen() : arena();
  const hand = screen.querySelector(".hand-area");
  if (hand) hand.scrollLeft = handPosition;
  updateClock();
}

function updateClock() {
  const clock = screen.querySelector("[data-clock]");
  if (!clock || !room?.deadline) return;
  const seconds = Math.max(0, Math.ceil((room.deadline - Date.now() - clockOffset) / 1000));
  clock.textContent = seconds + " วิ";
  clock.classList.toggle("urgent", seconds <= 3);
}

function startTargeting(next) {
  selection = next;
  discards = null;
  render();
  screen.querySelector(".army.available")?.scrollIntoView({ block: "nearest" });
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

document.addEventListener("submit", event => {
  if (event.target.id === "entry-form") {
    event.preventDefault();
    enter();
  }
});

document.addEventListener("click", event => {
  const button = event.target.closest("[data-act]");
  if (!button || button.disabled || busy) return;
  const { act, value } = button.dataset;
  if (act === "rules") document.querySelector("#rules").showModal();
  else if (act === "deck") showDeck();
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
  else if (["start", "addBot", "removeBot", "lobby"].includes(act)) send({ type: act, target: value });
  else if (act === "card") {
    const card = room.hand.find(item => item.id === value);
    if (!card || !canPlay(card)) return;
    const def = room.catalog[card.kind];
    if (def.target || (card.kind === "sword" || card.kind === "shield")) startTargeting({ card: value, kind: card.kind });
    else send({ type: "play", card: value });
  } else if (act === "target" && selection) {
    send(selection.card ? { type: "play", card: selection.card, target: value } : { type: "sacrifice", use: "attack", target: value });
  } else if (act === "pass" || act === "guard" || act === "guard-first") {
    const card = act === "guard-first" ? room.hand.find(item => item.kind === counterKind(room.pending?.source))?.id : value;
    send({ type: "defend", card });
  } else if (act === "sacrifice-attack") startTargeting({ kind: "sacrifice" });
  else if (act === "sacrifice-draw") send({ type: "sacrifice", use: "draw" });
  else if (act === "end") {
    if (room.hand.length > 6) { selection = null; discards = new Set(); render(); }
    else send({ type: "end", discard: [] });
  } else if (act === "discard-card" && discards) {
    if (discards.has(value)) discards.delete(value);
    else if (discards.size < room.hand.length - 6) discards.add(value);
    render();
  } else if (act === "commit-discard") send({ type: "end", discard: [...discards] });
  else if (act === "cancel") { selection = null; discards = null; render(); }
});

render();
poll();
setInterval(updateClock, 120);
