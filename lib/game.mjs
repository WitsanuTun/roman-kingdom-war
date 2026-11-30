import { cards, commanderById, commanders, createDeck } from "./cards.mjs";
import { counterKind, targetReason } from "../public/playing-cards.mjs";
import { availableSkill, generalSkillStatus } from "./general-skills.mjs";

export const TURN_SECONDS = [15, 30, 45, 60, 90, 120];
export const DEFAULT_TURN_SECONDS = 30;
const LEGACY_TURN_SECONDS = 15;
const DRAW_HISTORY_LIMIT = 36;
export const DEFENSE_MS = 20000;
const DUEL_MS = 5000;
const BOT_MS = 580;
const DRAFT_MS = 45000;
const DRAFT_CHOICES = 5;
const MAX_GENERALS = 5;
const RECRUIT_COST = 3;
const COMMANDER_CHOICE_MS = 20000;
const COMBAT_HISTORY_LIMIT = 12;
const MAX_TROOPS = 4;
const MAX_ROUNDS = 8;
const MAX_HAND = 6;

export class GameError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function requireRule(condition, message, status) {
  if (!condition) throw new GameError(message, status);
}

function pick(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function shuffle(items) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

export function makePlayer(name, bot = false) {
  return { id: crypto.randomUUID(), token: bot ? null : crypto.randomUUID(), name, bot };
}

export function makeRoom(code, player, practice = false) {
  const room = { code, host: player.id, players: [player], phase: "lobby", round: 0,
    turnSeconds: DEFAULT_TURN_SECONDS, turnSerial: 0, deadline: null, pending: null, feed: [], logId: 0,
    draws: [], drawId: 0, winners: [] };
  if (practice) addBots(room, 2);
  return room;
}

export function addPlayer(room, player) {
  requireRule(room.phase === "lobby", "ห้องนี้เริ่มเกมแล้ว", 409);
  requireRule(room.players.length < 10, "ห้องเต็มแล้ว", 409);
  room.players.push(player);
}

function addBots(room, count) {
  for (let number = 0; number < count; number++) {
    const used = new Set(room.players.map(player => player.name));
    const names = ["บอตอาควิลา", "บอตฟัลโก", "บอตอูร์ซุส", "บอตลูปุส", "บอตลีโอ",
      "บอตคอร์วุส", "บอตลินซ์", "บอตอาแปร์", "บอตเซอร์วุส"];
    addPlayer(room, makePlayer(names.find(name => !used.has(name)) || "บอต " + (room.players.length + 1), true));
  }
}

function note(room, text, tone = "") {
  room.feed.unshift({ id: ++room.logId, text, tone });
  room.feed = room.feed.slice(0, 28);
}

function draft(room, now) {
  requireRule(room.players.length >= 3 && room.players.length <= 10, "ต้องมีผู้เล่น 3–10 คน");
  const pool = shuffle(commanders);
  for (const player of room.players) {
    const offeredSkills = new Set();
    player.offers = Array.from({ length: DRAFT_CHOICES }, () => {
      const index = pool.findIndex(general => !offeredSkills.has(general.skillId));
      const [general] = pool.splice(index, 1);
      offeredSkills.add(general.skillId);
      return general.id;
    });
    player.commander = player.bot ? pick(player.offers) : null;
    player.hand = [];
    player.troops = MAX_TROOPS;
    player.turns = 0;
    player.blockRound = 0;
    player.resolveUsed = false;
    player.delayed = [];
    player.equipped = null;
    player.generalMark = null;
    player.generalMarks = {};
    player.lineup = [];
  }
  room.phase = "draft";
  room.deadline = now + DRAFT_MS;
  room.pending = null;
  room.winners = [];
  room.feed = [];
  room.draws = [];
  room.combat = [];
  room.round = 0;
}

function draw(room, player, count) {
  let drawn = 0;
  for (let number = 0; number < count; number++) {
    if (!room.deck.length) {
      room.deck = shuffle(room.discard);
      room.discard = [];
    }
    const card = room.deck.pop();
    if (!card) break;
    player.hand.push(card);
    drawn++;
  }
  if (!drawn) return 0;
  room.drawId = (room.drawId ?? 0) + 1;
  const history = room.draws ??= [];
  history.push({ id: room.drawId, playerId: player.id, count: drawn });
  if (history.length > DRAW_HISTORY_LIMIT) history.splice(0, history.length - DRAW_HISTORY_LIMIT);
  return drawn;
}

function effect(player) {
  return commanderById(player.commander)?.effect;
}

function triggerGeneral(room, player, event, handCount = player.hand.length) {
  const general = commanderById(player.commander);
  const skill = availableSkill(room, player, general, event, handCount);
  if (!skill) return;
  let result = "ใช้โล่แทนไพ่โจมตี";
  if ((skill.reward === "heal" || skill.reward === "healOrDraw") && player.troops < MAX_TROOPS) {
    const regained = Math.min(skill.count, MAX_TROOPS - player.troops);
    player.troops += regained;
    result = "ได้ทหารคืน " + regained + " นาย";
  } else if (skill.reward !== "convert") {
    if (skill.reward === "heal") return;
    const drawn = draw(room, player, skill.count);
    if (!drawn) return;
    result = "จั่วเพิ่ม " + drawn + " ใบ";
  }
  player.generalMark = skill.marker;
  note(room, player.name + " ใช้สกิล " + general.skill + " · " + result, "tactic");
}

function canConvertShield(room, player) {
  return effect(player) === "convert"
    || Boolean(availableSkill(room, player, commanderById(player.commander), "convert", player.hand.length));
}

function startGame(room, now) {
  room.turnSeconds ??= DEFAULT_TURN_SECONDS;
  room.players = shuffle(room.players);
  room.deck = shuffle(createDeck());
  room.discard = [];
  room.phase = "playing";
  room.round = 1;
  room.pending = null;
  room.players.forEach(player => {
    player.lineup = [player.commander];
    draw(room, player, 3);
  });
  note(room, "เริ่มการรบ ผู้เล่นทุกกองมีทหาร 4 นาย");
  beginTurn(room, 0, now);
}

function active(room) {
  return room.players[room.turnIndex];
}

function beginTurn(room, index, now) {
  room.turnIndex = index;
  room.turnSerial++;
  room.flags = { attack: false, tactic: false, sacrifice: false };
  room.attackProgress = { count: 0, firstBlocked: false, playedTactic: false };
  room.deadline = now + (room.turnSeconds ?? LEGACY_TURN_SECONDS) * 1000;
  room.botAt = now + BOT_MS;
  const player = active(room);
  player.turns++;
  const opening = player.turns === 1 && effect(player) === "opening";
  note(room, "เทิร์นของ " + player.name);
  const skipsDraw = resolveDelayed(room, player);
  if (!player.troops) {
    if (!finishIfLast(room)) advanceTurn(room, now);
    return;
  }
  if (!skipsDraw) {
    const handAtStart = player.hand.length;
    const cart = player.equipped?.kind === "cart" && handAtStart <= 2;
    draw(room, player, opening ? 2 : 1);
    if (opening) note(room, player.name + " ใช้สกิลเดินทัพ", "tactic");
    if (cart) equipmentDraw(room, player);
    triggerGeneral(room, player, "start", handAtStart);
  }
}

function finishGame(room, winners) {
  room.phase = "finished";
  room.deadline = null;
  room.pending = null;
  room.winners = winners.map(player => player.id);
  note(room, "ผู้ชนะ · " + winners.map(player => player.name).join(" และ "), "win");
}

function endTurn(room, now, selected, timedOut = false) {
  const player = active(room);
  const discardCount = Math.max(0, player.hand.length - MAX_HAND);
  const selectedCards = Array.isArray(selected) ? selected : [];
  const ids = timedOut
    ? shuffle(player.hand).slice(0, discardCount).map(card => card.id)
    : selectedCards;
  requireRule(ids.length === discardCount && new Set(ids).size === ids.length
    && ids.every(id => player.hand.some(card => card.id === id)), "เลือกไพ่ทิ้งให้ครบ " + discardCount + " ใบ");
  for (const id of ids) moveToDiscard(room, player, id);
  if (timedOut && !player.bot) note(room, "หมดเวลาเทิร์นของ " + player.name);
  triggerGeneral(room, player, "end");
  advanceTurn(room, now);
}

function advanceTurn(room, now) {
  let next = room.turnIndex + 1;
  while (next < room.players.length && !room.players[next].troops) next++;
  if (next === room.players.length) {
    const survivors = room.players.filter(member => member.troops > 0);
    if (room.round === MAX_ROUNDS) {
      const best = Math.max(...survivors.map(member => member.troops));
      finishGame(room, survivors.filter(member => member.troops === best));
      return;
    }
    room.round++;
    next = room.players.findIndex(member => member.troops > 0);
  }
  beginTurn(room, next, now);
}

function takeCard(player, cardId) {
  const index = player.hand.findIndex(card => card.id === cardId);
  requireRule(index >= 0, "ไพ่ใบนี้ไม่อยู่ในมือ", 409);
  return player.hand.splice(index, 1)[0];
}

function moveToDiscard(room, player, cardId) {
  room.discard.push(takeCard(player, cardId));
}

function loseTroop(room, player) {
  player.troops--;
  note(room, player.name + " เสียทหาร 1 นาย", "attack");
  if (player.troops === 0) {
    room.discard.push(...player.hand.splice(0), ...(player.delayed ?? []));
    player.delayed = [];
    discardEquipment(room, player);
    note(room, player.name + " ออกจากการรบ");
  } else if (player.troops === 1 && effect(player) === "resolve" && !player.resolveUsed) {
    player.resolveUsed = true;
    draw(room, player, 1);
  }
  triggerGeneral(room, player, "lost");
}

function discardEquipment(room, player) {
  if (player.equipped) room.discard.push(player.equipped);
  player.equipped = null;
}

function equipmentDraw(room, player) {
  draw(room, player, 1);
  note(room, player.name + " ใช้ผล" + cards[player.equipped.kind].name + " จั่วไพ่ 1 ใบ", "tactic");
}

function attackProgress(room) {
  return room.attackProgress ??= { count: 0, firstBlocked: false, playedTactic: false };
}

function canAttackWithCard(room, player) {
  if (!room.flags.attack) return true;
  const progress = room.attackProgress;
  const equipment = player.equipped?.kind;
  return progress?.count === 1 &&
    (equipment === "crossbow" || (equipment === "glaive" && progress.firstBlocked));
}

function finishIfLast(room) {
  const survivors = room.players.filter(member => member.troops > 0);
  if (survivors.length !== 1) return false;
  finishGame(room, survivors);
  return true;
}

function blockWithShield(room, player, cardId) {
  moveToDiscard(room, player, cardId);
  note(room, player.name + " ใช้โล่ป้องกันสำเร็จ", "guard");
  if (effect(player) === "block" && player.blockRound !== room.round) {
    player.blockRound = room.round;
    draw(room, player, 1);
  }
  triggerGeneral(room, player, "guard");
}

function resolveDelayed(room, player) {
  const delayed = player.delayed ?? [];
  player.delayed = [];
  room.discard.push(...delayed);
  let skipsDraw = false;
  for (const { kind } of delayed) {
    note(room, cards[kind].name + " เริ่มทำงานกับ " + player.name, "tactic");
    if (kind === "storm") {
      const shield = player.hand.find(card => card.kind === "shield");
      if (shield) blockWithShield(room, player, shield.id);
      else loseTroop(room, player);
      if (!player.troops) break;
    }
    if (kind === "feast") room.flags.tactic = true;
    if (kind === "blockade") skipsDraw = true;
    if (kind === "chains") room.flags.sacrifice = true;
  }
  return skipsDraw;
}

function tacticTargetReason(kind, player) {
  return targetReason(kind, { handCount: player.hand.length, delayed: (player.delayed ?? []).map(card => card.kind) });
}

function opponent(room, player, id) {
  const target = room.players.find(member => member.id === id);
  requireRule(target && target.id !== player.id && target.troops > 0, "เลือกกองทัพคู่แข่งที่ยังอยู่ในเกม");
  return target;
}

function responseTime(source) {
  if (source === "recruit") return COMMANDER_CHOICE_MS;
  return source === "duel" ? DUEL_MS : DEFENSE_MS;
}

function pauseForResponse(room, player, target, source, now) {
  room.pending = {
    id: crypto.randomUUID(), attacker: player.id, target: target.id, source,
    deadline: now + responseTime(source), remaining: Math.max(0, room.deadline - now),
    botAt: now + BOT_MS,
  };
  room.deadline = null;
}

function resumeTurn(room, now) {
  room.deadline = now + room.pending.remaining;
  room.pending = null;
  room.botAt = now + BOT_MS;
}

function lineup(player) {
  return player.lineup?.length ? player.lineup : [player.commander];
}

function recruit(room, player, selected, now) {
  const deployed = lineup(player);
  requireRule(deployed.length < MAX_GENERALS, "มีขุนพลในสนามครบ 5 คนแล้ว", 409);
  requireRule(Array.isArray(selected) && selected.length === RECRUIT_COST
    && new Set(selected).size === RECRUIT_COST && selected.every(id => player.hand.some(card => card.id === id)),
  "เลือกไพ่ในมือ 3 ใบเพื่อทิ้งลงกอง");
  const occupied = new Set(room.players.flatMap(lineup));
  const drawn = pick(commanders.filter(general => !occupied.has(general.id)));
  requireRule(drawn, "ไม่มีขุนพลเหลือให้สุ่ม", 409);
  for (const id of selected) moveToDiscard(room, player, id);
  player.lineup = [...deployed, drawn.id];
  pauseForResponse(room, player, player, "recruit", now);
  room.pending.general = drawn.id;
  note(room, player.name + " ทิ้งไพ่ 3 ใบและได้ขุนพล " + drawn.name, "tactic");
}

function chooseCommander(room, player, id, now) {
  requireRule(lineup(player).includes(id), "เลือกขุนพลจากคนที่อยู่ในสนามของคุณ");
  if (player.commander !== id) {
    const marks = player.generalMarks ??= {};
    marks[player.commander] = player.generalMark ?? null;
    player.commander = id;
    player.generalMark = marks[id] ?? null;
  }
  note(room, player.name + " เลือก " + commanderById(id).name + " เป็นขุนพลหลัก", "tactic");
  resumeTurn(room, now);
}

function recordCombat(room, battle) {
  const history = room.combat ??= [];
  const index = history.findIndex(item => item.id === battle.id);
  if (index >= 0) history[index] = battle;
  else {
    history.push(battle);
    if (history.length > COMBAT_HISTORY_LIMIT) history.shift();
  }
}

function attack(room, player, target, source, now, queued = []) {
  pauseForResponse(room, player, target, source, now);
  room.pending.queued = queued;
  const action = cards[source] ? "ใช้" + cards[source].name + " ใส่ "
    : source === "sacrifice" ? "สละทหารเพื่อโจมตี " : "โจมตี ";
  note(room, player.name + " " + action + target.name, "attack");
  const { id, attacker, target: targetId } = room.pending;
  recordCombat(room, { id, attacker, target: targetId, source, at: now });
  if (!target.hand.some(card => card.kind === counterKind(source))) {
    defend(room, target, null, now, true);
  }
}

function randomDiscard(room, player) {
  if (player.hand.length) moveToDiscard(room, player, pick(player.hand).id);
}

function extraOpponent(room, player, target) {
  return pick(room.players.filter(member => member.id !== player.id && member.id !== target.id && member.troops > 0));
}

function normalAttack(room, player, target, card, now) {
  room.flags.attack = true;
  const progress = attackProgress(room);
  progress.count++;
  moveToDiscard(room, player, card.id);
  const equipment = player.equipped?.kind;
  const extra = equipment === "eagle" && !player.hand.length ? extraOpponent(room, player, target) : null;
  if ((equipment === "cohort" && progress.playedTactic) || (equipment === "rainSpear" && !player.hand.length)) {
    equipmentDraw(room, player);
  }
  triggerGeneral(room, player, "attackCard");
  attack(room, player, target, "card", now, extra ? [extra.id] : []);
}

function onNormalBlock(room, attacker, target) {
  const progress = attackProgress(room);
  if (progress.count === 1) progress.firstBlocked = true;
  if (attacker.equipped?.kind === "axe" && target.hand.length) {
    randomDiscard(room, target);
    note(room, target.name + " ทิ้งไพ่เพิ่มจากผลขวานทลายแนว", "tactic");
  }
}

function applyHit(room, attacker, target, source) {
  if (source === "card") {
    const equipment = attacker.equipped?.kind;
    if (equipment === "frost" && target.hand.length) {
      randomDiscard(room, target);
      note(room, target.name + " ทิ้งไพ่แทนเสียทหารจากผลดาบเหมันต์", "tactic");
      return false;
    }
    if (equipment === "bow" && target.equipped) {
      note(room, target.name + " เสีย" + cards[target.equipped.kind].name, "tactic");
      discardEquipment(room, target);
    }
    if (equipment === "blueSteel" && target.equipped && target.hand.length) {
      randomDiscard(room, target);
      note(room, target.name + " ทิ้งไพ่จากผลดาบเหล็กคราม", "tactic");
    }
    if ((equipment === "trident" && target.troops === MAX_TROOPS)
      || (equipment === "twin" && target.hand.length > attacker.hand.length)) equipmentDraw(room, attacker);
  }
  loseTroop(room, target);
  if (source !== "sacrifice" && effect(attacker) === "hit") draw(room, attacker, 1);
  if (source === "card") triggerGeneral(room, attacker, "attackHit");
  return true;
}

function defend(room, player, cardId, now, unarmed = false) {
  const pending = room.pending;
  const attacker = room.players.find(member => member.id === pending.attacker);
  const counter = counterKind(pending.source);
  const troopsBefore = player.troops;
  let outcome = "blocked";
  if (cardId) {
    requireRule(player.hand.some(card => card.id === cardId && card.kind === counter), "ต้องใช้ไพ่" + cards[counter].name);
    if (counter === "shield") {
      blockWithShield(room, player, cardId);
      if (pending.source === "card") {
        onNormalBlock(room, attacker, player);
        triggerGeneral(room, attacker, "attackBlocked");
      }
    } else {
      moveToDiscard(room, player, cardId);
      note(room, player.name + " ใช้ดาบรับคำท้าดวล", "guard");
      triggerGeneral(room, player, "guard");
    }
  } else {
    const hit = applyHit(room, attacker, player, pending.source);
    outcome = !hit ? "discard" : player.troops < troopsBefore ? "hit" : "recovered";
  }
  const announced = room.combat?.find(item => item.id === pending.id);
  recordCombat(room, {
    id: pending.id, attacker: attacker.id, target: player.id, source: pending.source,
    at: announced?.at ?? now, resolvedAt: now, outcome, unarmed, troops: player.troops,
  });
  const [nextId, ...rest] = pending.queued ?? [];
  const nextTarget = room.players.find(member => member.id === nextId && member.troops > 0);
  resumeTurn(room, now);
  if (nextTarget) {
    attack(room, attacker, nextTarget, pending.source, now, rest);
    return;
  }
  if (cards[pending.source]?.type === "tactic") {
    if (attacker.equipped?.kind === "fan") equipmentDraw(room, attacker);
    completeTactic(room, attacker);
  }
  finishIfLast(room);
}

function completeTactic(room, player) {
  if (effect(player) === "tactic") draw(room, player, 1);
  triggerGeneral(room, player, "tactic");
}

function takeStolenCard(room, player, slot, now) {
  const { target: targetId, slots } = room.pending;
  const target = room.players.find(member => member.id === targetId);
  requireRule(slot === undefined || (Number.isInteger(slot) && slot >= 0 && slot < slots.length),
    "เลือกไพ่คว่ำหนึ่งใบ หรือกดสุ่มเลือก");
  const cardId = slot === undefined ? pick(slots) : slots[slot];
  player.hand.push(takeCard(target, cardId));
  note(room, player.name + " ชิงไพ่ 1 ใบจาก " + target.name, "tactic");
  resumeTurn(room, now);
  completeTactic(room, player);
}

function play(room, player, command, now) {
  const card = player.hand.find(item => item.id === command.card);
  requireRule(card, "ไพ่ใบนี้ไม่อยู่ในมือ", 409);
  const kind = card.kind;
  if (kind === "sword" || (kind === "shield" && canConvertShield(room, player))) {
    requireRule(canAttackWithCard(room, player), "ใช้สิทธิ์โจมตีในเทิร์นนี้แล้ว", 409);
    const target = opponent(room, player, command.target);
    if (kind === "shield") triggerGeneral(room, player, "convert");
    normalAttack(room, player, target, card, now);
    return;
  }
  const type = cards[kind].type;
  requireRule(type === "tactic" || type === "equipment", "ใช้ไพ่โล่ตอนเป็นผู้ถูกโจมตีเท่านั้น");
  requireRule(!room.flags.tactic, "ใช้สิทธิ์อุบายในเทิร์นนี้แล้ว", 409);
  if (type === "equipment") {
    room.flags.tactic = true;
    discardEquipment(room, player);
    player.equipped = takeCard(player, card.id);
    note(room, player.name + " ติดตั้ง" + cards[kind].name, "tactic");
    triggerGeneral(room, player, "equip");
    return;
  }

  const target = cards[kind].target ? opponent(room, player, command.target) : null;
  const reason = target && tacticTargetReason(kind, target);
  requireRule(!reason, reason);
  if (kind === "reserve") requireRule(player.troops < MAX_TROOPS, "ทหารครบ 4 นายแล้ว");
  if (kind === "fire") requireRule(player.hand.length > 1, "ต้องมีไพ่ในมืออีก 1 ใบสำหรับแผนเพลิง");
  room.flags.tactic = true;
  attackProgress(room).playedTactic = true;
  const played = takeCard(player, card.id);
  if (cards[kind].delayed) {
    (target.delayed ??= []).push(played);
  } else {
    room.discard.push(played);
  }
  if (kind === "ambush" || kind === "volley" || kind === "duel") {
    const extra = kind === "volley"
      ? extraOpponent(room, player, target)
      : null;
    attack(room, player, target, kind, now, extra ? [extra.id] : []);
    return;
  }
  note(room, player.name + " ใช้" + cards[kind].name + (target ? " ใส่ " + target.name : ""), "tactic");
  if (kind === "supply") draw(room, player, 2);
  if (kind === "disrupt") randomDiscard(room, target);
  if (kind === "steal") {
    pauseForResponse(room, player, target, kind, now);
    room.pending.slots = shuffle(target.hand.map(item => item.id));
    return;
  }
  if (kind === "borrow") {
    const sword = target.hand.find(item => item.kind === "sword");
    if (sword) player.hand.push(takeCard(target, sword.id));
    else draw(room, player, 1);
  }
  if (kind === "fire") {
    moveToDiscard(room, player, pick(player.hand).id);
    const troopsBefore = target.troops;
    loseTroop(room, target);
    recordCombat(room, { id: crypto.randomUUID(), attacker: player.id, target: target.id,
      source: kind, at: now, resolvedAt: now,
      outcome: target.troops < troopsBefore ? "hit" : "recovered", troops: target.troops });
  }
  if (kind === "reserve") {
    player.troops++;
    if (effect(player) === "reinforce") draw(room, player, 1);
  }
  completeTactic(room, player);
  finishIfLast(room);
}

function sacrifice(room, player, command, now) {
  requireRule(player.troops >= 2, "ต้องมีทหารอย่างน้อย 2 นาย");
  requireRule(!room.flags.sacrifice, "สละทหารไปแล้วในเทิร์นนี้", 409);
  const use = command.use;
  requireRule(use === "attack" || use === "draw", "เลือกว่าจะโจมตีหรือจั่วไพ่");
  const slot = use === "attack" ? "attack" : "tactic";
  requireRule(!room.flags[slot], "ใช้สิทธิ์นี้ไปแล้วในเทิร์นนี้", 409);
  const target = use === "attack" ? opponent(room, player, command.target) : null;
  room.flags[slot] = true;
  room.flags.sacrifice = true;
  player.troops--;
  if (use === "attack") {
    triggerGeneral(room, player, "sacrificeAttack");
    attack(room, player, target, "sacrifice", now);
  } else {
    draw(room, player, effect(player) === "forage" ? 3 : 2);
    note(room, player.name + " สละทหารเพื่อจั่วไพ่", "tactic");
    triggerGeneral(room, player, "sacrificeDraw");
  }
}

export function applyCommand(room, player, command, now) {
  const type = command?.type;
  if (["start", "addBot", "removeBot", "lobby", "setTurnTime"].includes(type)) {
    requireRule(player.id === room.host, "เฉพาะเจ้าของห้อง", 403);
    if (type === "lobby") {
      requireRule(room.phase === "finished", "รอจนจบเกมก่อน");
      room.phase = "lobby";
      return;
    }
    if (type === "start") {
      requireRule(room.phase === "lobby" || room.phase === "finished", "เริ่มเกมไปแล้ว", 409);
      draft(room, now);
      return;
    }
    requireRule(room.phase === "lobby", "กลับไปห้องรอก่อน");
    if (type === "setTurnTime") {
      requireRule(TURN_SECONDS.includes(command.seconds), "เลือกเวลาต่อเทิร์นจากตัวเลือก");
      room.turnSeconds = command.seconds;
      return;
    }
    if (type === "addBot") addBots(room, 1);
    else {
      const index = room.players.findIndex(member => member.id === command.target && member.bot);
      requireRule(index !== -1, "ไม่พบบอตที่เลือก");
      room.players.splice(index, 1);
    }
    return;
  }
  if (type === "pick") {
    requireRule(room.phase === "draft" && !player.commander, "เลือกแม่ทัพเรียบร้อยแล้ว", 409);
    requireRule(player.offers.includes(command.commander), "เลือกแม่ทัพจากตัวเลือกของคุณ");
    player.commander = command.commander;
    if (room.players.every(member => member.commander)) startGame(room, now);
    return;
  }
  requireRule(room.phase === "playing", "ยังไม่อยู่ในช่วงเล่น", 409);
  requireRule(command.turn === room.turnSerial, "เทิร์นเปลี่ยนแล้ว", 409);
  requireRule(player.troops > 0, "กองทัพของคุณออกจากเกมแล้ว", 403);
  if (type === "chooseCommander") {
    requireRule(room.pending?.source === "recruit" && room.pending.attacker === player.id
      && room.pending.id === command.pending && now < room.pending.deadline,
    "ไม่มีขุนพลให้เลือกในตอนนี้", 409);
    chooseCommander(room, player, command.commander, now);
    return;
  }
  if (type === "takeStolenCard") {
    requireRule(room.pending?.source === "steal" && room.pending.attacker === player.id
      && room.pending.id === command.pending && now < room.pending.deadline,
    "ไม่มีไพ่ให้ชิงแล้ว", 409);
    takeStolenCard(room, player, command.slot, now);
    return;
  }
  if (type === "defend") {
    requireRule(room.pending?.target === player.id && !["steal", "recruit"].includes(room.pending.source) && room.pending.id === command.pending,
      "ไม่มีการโจมตีนี้ให้ตอบแล้ว", 409);
    defend(room, player, command.card, now);
    return;
  }
  requireRule(!room.pending, room.pending?.source === "steal" ? "รอเลือกไพ่ที่ชิงก่อน"
    : room.pending?.source === "recruit" ? "เลือกขุนพลหลักก่อนเล่นต่อ" : "รอให้เป้าหมายตอบการโจมตีก่อน", 409);
  requireRule(active(room)?.id === player.id, "ยังไม่ถึงเทิร์นของคุณ", 403);
  if (type === "play") play(room, player, command, now);
  else if (type === "recruit") recruit(room, player, command.discard, now);
  else if (type === "sacrifice") sacrifice(room, player, command, now);
  else if (type === "end") endTurn(room, now, command.discard);
  else throw new GameError("คำสั่งไม่ถูกต้อง");
}

function botAction(room, player, now) {
  const targets = room.players.filter(member => member.id !== player.id && member.troops > 0);
  const target = pick(targets);
  if (!room.flags.tactic) {
    const tactics = player.hand.filter(card => cards[card.kind].type === "tactic");
    const ordered = [...tactics.filter(card => card.kind === "reserve" || card.kind === "supply"),
      ...player.hand.filter(card => cards[card.kind].type === "equipment" && !player.equipped),
      ...tactics.filter(card => card.kind !== "reserve" && card.kind !== "supply")];
    for (const tactic of ordered) {
      const kind = tactic.kind;
      if (kind === "reserve" && player.troops >= MAX_TROOPS) continue;
      if (kind === "fire" && player.hand.length < 2) continue;
      const options = cards[kind].target ? targets.filter(member => !tacticTargetReason(kind, member)) : [];
      if (cards[kind].target && !options.length) continue;
      play(room, player, { card: tactic.id, target: pick(options)?.id }, now);
      room.botAt = now + BOT_MS;
      return;
    }
  }
  if (canAttackWithCard(room, player)) {
    const weapon = player.hand.find(card => card.kind === "sword")
      || (canConvertShield(room, player) && player.hand.find(card => card.kind === "shield"));
    if (weapon) {
      play(room, player, { card: weapon.id, target: target.id }, now);
      return;
    }
    if (!room.flags.attack && !room.flags.sacrifice && player.troops >= 3 && target.troops === 1) {
      sacrifice(room, player, { use: "attack", target: target.id }, now);
      return;
    }
  }
  if (player.hand.length > MAX_HAND && lineup(player).length < MAX_GENERALS) {
    const payment = shuffle(player.hand.filter(card => card.kind !== "shield")).slice(0, RECRUIT_COST);
    if (payment.length === RECRUIT_COST) {
      recruit(room, player, payment.map(card => card.id), now);
      return;
    }
  }
  endTurn(room, now, [], true);
}

export function tick(room, now) {
  let changed = false;
  if (room.phase === "draft" && room.deadline <= now) {
    room.players.filter(player => !player.commander).forEach(player => { player.commander = player.offers[0]; });
    startGame(room, room.deadline);
    changed = true;
  }
  for (let step = 0; step < 200 && room.phase === "playing"; step++) {
    if (room.pending) {
      const response = room.pending;
      const target = room.players.find(player => player.id === response.target);
      if (response.source === "recruit") {
        const chooseAt = target.bot ? response.botAt : response.deadline;
        if (chooseAt > now) break;
        const id = target.bot && generalSkillStatus(room, target, commanderById(target.commander))?.used
          ? response.general : target.commander;
        chooseCommander(room, target, id, chooseAt);
      } else if (response.source === "steal") {
        const thief = room.players.find(player => player.id === response.attacker);
        const pickAt = thief.bot ? response.botAt : response.deadline;
        if (pickAt > now) break;
        takeStolenCard(room, thief, undefined, pickAt);
      } else if (target.bot && response.botAt <= now) {
        defend(room, target, target.hand.find(card => card.kind === counterKind(response.source))?.id, response.botAt);
      } else if (!target.hand.some(card => card.kind === counterKind(response.source))) {
        defend(room, target, null, Math.min(now, response.deadline), true);
      } else if (response.deadline <= now) defend(room, target, null, response.deadline);
      else break;
    } else if (active(room).bot && room.botAt <= now && room.botAt <= room.deadline) {
      botAction(room, active(room), room.botAt);
    } else if (room.deadline <= now) {
      endTurn(room, room.deadline, [], true);
    } else break;
    changed = true;
  }
  return changed;
}

export function view(room, player, version, now) {
  const phase = room.phase;
  const inGame = phase === "playing" || phase === "finished";
  return {
    code: room.code, phase, version, now, me: player.id, host: room.host,
    round: room.round, maxRounds: MAX_ROUNDS, maxTroops: MAX_TROOPS,
    turnSeconds: room.turnSeconds ?? (inGame ? LEGACY_TURN_SECONDS : DEFAULT_TURN_SECONDS),
    turnChoices: TURN_SECONDS, responseSeconds: responseTime(room.pending?.source) / 1000, draftSeconds: DRAFT_MS / 1000,
    maxGenerals: MAX_GENERALS, recruitCost: RECRUIT_COST,
    drawId: room.drawId ?? 0, draws: inGame ? room.draws ?? [] : [],
    combat: inGame ? room.combat ?? [] : [],
    turn: room.turnSerial, active: phase === "playing" ? active(room).id : null,
    deadline: room.pending?.deadline ?? room.deadline, pending: room.pending && {
      id: room.pending.id, attacker: room.pending.attacker, target: room.pending.target, source: room.pending.source,
      ...(room.pending.source === "steal" && room.pending.attacker === player.id
        ? { slotCount: room.pending.slots.length } : {}),
      ...(room.pending.source === "recruit" ? { general: room.pending.general } : {}),
    },
    flags: phase === "playing" ? room.flags : null,
    canAttackWithCard: phase === "playing" && active(room).id === player.id && canAttackWithCard(room, player),
    canConvertShield: phase === "playing" && active(room).id === player.id && canConvertShield(room, player),
    skillStatus: phase === "playing" ? generalSkillStatus(room, player, commanderById(player.commander)) : null,
    players: room.players.map(member => ({
      id: member.id, name: member.name, bot: member.bot,
      ready: phase === "draft" && !!member.commander,
      commander: inGame ? commanderById(member.commander) : null,
      lineup: inGame ? lineup(member).map(commanderById) : [],
      troops: inGame ? member.troops : null, handCount: inGame ? member.hand.length : null,
      delayed: inGame ? (member.delayed ?? []).map(card => card.kind) : [],
      equipment: inGame ? member.equipped?.kind ?? null : null,
    })),
    hand: inGame ? player.hand : [],
    offers: phase === "draft" && !player.commander ? player.offers.map(commanderById) : [],
    feed: inGame ? room.feed : [],
    winners: room.winners,
    deckCount: inGame ? room.deck.length : 0,
    discardCount: inGame ? room.discard.length : 0,
    catalog: cards,
  };
}
