import { cards, commanderById, commanders, createDeck } from "./cards.mjs";

export const TURN_MS = 15000;
export const DEFENSE_MS = 5000;
const BOT_MS = 580;
const DRAFT_MS = 45000;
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
    turnSerial: 0, deadline: null, pending: null, feed: [], logId: 0, winners: [] };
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
  const pool = shuffle(commanders.map(commander => commander.id));
  for (const player of room.players) {
    const first = pool.pop();
    const secondIndex = pool.findIndex(id => commanderById(id).effect !== commanderById(first).effect);
    player.offers = [first, pool.splice(secondIndex, 1)[0]];
    player.commander = player.bot ? pick(player.offers) : null;
    player.hand = [];
    player.troops = MAX_TROOPS;
    player.turns = 0;
    player.blockRound = 0;
    player.resolveUsed = false;
  }
  room.phase = "draft";
  room.deadline = now + DRAFT_MS;
  room.pending = null;
  room.winners = [];
  room.feed = [];
  room.round = 0;
}

function draw(room, player, count) {
  for (let number = 0; number < count; number++) {
    if (!room.deck.length) {
      room.deck = shuffle(room.discard);
      room.discard = [];
    }
    const card = room.deck.pop();
    if (!card) break;
    player.hand.push(card);
  }
}

function effect(player) {
  return commanderById(player.commander)?.effect;
}

function startGame(room, now) {
  room.players = shuffle(room.players);
  room.deck = shuffle(createDeck());
  room.discard = [];
  room.phase = "playing";
  room.round = 1;
  room.pending = null;
  room.players.forEach(player => draw(room, player, 3));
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
  room.deadline = now + TURN_MS;
  room.botAt = now + BOT_MS;
  const player = active(room);
  player.turns++;
  const opening = player.turns === 1 && effect(player) === "opening";
  draw(room, player, opening ? 2 : 1);
  note(room, "เทิร์นของ " + player.name + (opening ? " · ใช้สกิลเดินทัพ" : ""));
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

function moveToDiscard(room, player, cardId) {
  const index = player.hand.findIndex(card => card.id === cardId);
  requireRule(index >= 0, "ไพ่ใบนี้ไม่อยู่ในมือ", 409);
  room.discard.push(player.hand.splice(index, 1)[0]);
}

function opponent(room, player, id) {
  const target = room.players.find(member => member.id === id);
  requireRule(target && target.id !== player.id && target.troops > 0, "เลือกกองทัพคู่แข่งที่ยังอยู่ในเกม");
  return target;
}

function attack(room, player, target, source, now) {
  room.pending = {
    id: crypto.randomUUID(), attacker: player.id, target: target.id, source,
    deadline: now + DEFENSE_MS, remaining: Math.max(0, room.deadline - now),
    botAt: now + BOT_MS,
  };
  room.deadline = null;
  const action = source === "ambush" ? "ใช้จู่โจมฉับพลันใส่ "
    : source === "sacrifice" ? "สละทหารเพื่อโจมตี " : "โจมตี ";
  note(room, player.name + " " + action + target.name, "attack");
}

function defend(room, player, cardId, now) {
  const pending = room.pending;
  const attacker = room.players.find(member => member.id === pending.attacker);
  if (cardId) {
    const shield = player.hand.find(card => card.id === cardId && card.kind === "shield");
    requireRule(shield, "ต้องใช้ไพ่โล่ทหารโรมัน");
    moveToDiscard(room, player, cardId);
    note(room, player.name + " ใช้โล่ป้องกันสำเร็จ", "guard");
    if (effect(player) === "block" && player.blockRound !== room.round) {
      player.blockRound = room.round;
      draw(room, player, 1);
    }
  } else {
    player.troops--;
    note(room, player.name + " เสียทหาร 1 นาย", "attack");
    if (player.troops === 0) {
      room.discard.push(...player.hand.splice(0));
      note(room, player.name + " ออกจากการรบ");
    }
    if (player.troops === 1 && effect(player) === "resolve" && !player.resolveUsed) {
      player.resolveUsed = true;
      draw(room, player, 1);
    }
    if (pending.source !== "sacrifice" && effect(attacker) === "hit") draw(room, attacker, 1);
  }
  if (pending.source === "ambush" && effect(attacker) === "tactic") draw(room, attacker, 1);
  const survivors = room.players.filter(member => member.troops > 0);
  room.pending = null;
  if (survivors.length === 1) finishGame(room, survivors);
  else {
    room.deadline = now + pending.remaining;
    room.botAt = now + BOT_MS;
  }
}

function play(room, player, command, now) {
  const card = player.hand.find(item => item.id === command.card);
  requireRule(card, "ไพ่ใบนี้ไม่อยู่ในมือ", 409);
  const kind = card.kind;
  if (kind === "sword" || (kind === "shield" && effect(player) === "convert")) {
    requireRule(!room.flags.attack, "ใช้สิทธิ์โจมตีในเทิร์นนี้แล้ว", 409);
    const target = opponent(room, player, command.target);
    room.flags.attack = true;
    moveToDiscard(room, player, card.id);
    attack(room, player, target, "card", now);
    return;
  }
  requireRule(cards[kind].type === "tactic", "ใช้ไพ่โล่ตอนเป็นผู้ถูกโจมตีเท่านั้น");
  requireRule(!room.flags.tactic, "ใช้สิทธิ์อุบายในเทิร์นนี้แล้ว", 409);

  const target = cards[kind].target ? opponent(room, player, command.target) : null;
  if (kind === "disrupt") requireRule(target.hand.length, "เป้าหมายไม่มีไพ่ในมือ");
  if (kind === "reserve") requireRule(player.troops < MAX_TROOPS, "ทหารครบ 4 นายแล้ว");
  room.flags.tactic = true;
  moveToDiscard(room, player, card.id);
  if (kind === "ambush") {
    attack(room, player, target, "ambush", now);
    return;
  }
  note(room, player.name + " ใช้" + cards[kind].name + (target ? " ใส่ " + target.name : ""), "tactic");
  if (kind === "supply") draw(room, player, 2);
  if (kind === "disrupt") moveToDiscard(room, target, pick(target.hand).id);
  if (kind === "reserve") {
    player.troops++;
    if (effect(player) === "reinforce") draw(room, player, 1);
  }
  if (effect(player) === "tactic") draw(room, player, 1);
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
  if (use === "attack") attack(room, player, target, "sacrifice", now);
  else {
    draw(room, player, effect(player) === "forage" ? 3 : 2);
    note(room, player.name + " สละทหารเพื่อจั่วไพ่", "tactic");
  }
}

export function applyCommand(room, player, command, now) {
  const type = command?.type;
  if (["start", "addBot", "removeBot", "lobby"].includes(type)) {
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
    requireRule(player.offers.includes(command.commander), "เลือกแม่ทัพจากไพ่ 2 ใบของคุณ");
    player.commander = command.commander;
    if (room.players.every(member => member.commander)) startGame(room, now);
    return;
  }
  requireRule(room.phase === "playing", "ยังไม่อยู่ในช่วงเล่น", 409);
  requireRule(command.turn === room.turnSerial, "เทิร์นเปลี่ยนแล้ว", 409);
  requireRule(player.troops > 0, "กองทัพของคุณออกจากเกมแล้ว", 403);
  if (type === "defend") {
    requireRule(room.pending?.target === player.id && room.pending.id === command.pending,
      "ไม่มีการโจมตีนี้ให้ตอบแล้ว", 409);
    defend(room, player, command.card, now);
    return;
  }
  requireRule(!room.pending, "รอให้เป้าหมายตอบการโจมตีก่อน", 409);
  requireRule(active(room)?.id === player.id, "ยังไม่ถึงเทิร์นของคุณ", 403);
  if (type === "play") play(room, player, command, now);
  else if (type === "sacrifice") sacrifice(room, player, command, now);
  else if (type === "end") endTurn(room, now, command.discard);
  else throw new GameError("คำสั่งไม่ถูกต้อง");
}

function botAction(room, player, now) {
  const targets = room.players.filter(member => member.id !== player.id && member.troops > 0);
  const target = pick(targets);
  if (!room.flags.tactic) {
    const tactic = player.hand.find(card => card.kind === "reserve" && player.troops < MAX_TROOPS)
      || player.hand.find(card => card.kind === "supply")
      || player.hand.find(card => card.kind === "ambush")
      || player.hand.find(card => card.kind === "disrupt" && targets.some(member => member.hand.length));
    if (tactic) {
      const victim = tactic.kind === "disrupt" ? pick(targets.filter(member => member.hand.length)) : target;
      play(room, player, { card: tactic.id, target: victim.id }, now);
      room.botAt = now + BOT_MS;
      return;
    }
  }
  if (!room.flags.attack) {
    const weapon = player.hand.find(card => card.kind === "sword")
      || (effect(player) === "convert" && player.hand.find(card => card.kind === "shield"));
    if (weapon) {
      play(room, player, { card: weapon.id, target: target.id }, now);
      return;
    }
    if (!room.flags.sacrifice && player.troops >= 3 && target.troops === 1) {
      sacrifice(room, player, { use: "attack", target: target.id }, now);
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
      if (target.bot && response.botAt <= now) {
        defend(room, target, target.hand.find(card => card.kind === "shield")?.id, response.botAt);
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
    turn: room.turnSerial, active: phase === "playing" ? active(room).id : null,
    deadline: room.pending?.deadline ?? room.deadline, pending: room.pending && {
      id: room.pending.id, attacker: room.pending.attacker, target: room.pending.target, source: room.pending.source,
    },
    flags: phase === "playing" ? room.flags : null,
    players: room.players.map(member => ({
      id: member.id, name: member.name, bot: member.bot,
      ready: phase === "draft" && !!member.commander,
      commander: inGame ? commanderById(member.commander) : null,
      troops: inGame ? member.troops : null, handCount: inGame ? member.hand.length : null,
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


