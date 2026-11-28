import assert from "node:assert/strict";
import test from "node:test";
import { createDeck, commanders } from "./cards.mjs";
import { addPlayer, applyCommand, makePlayer, makeRoom, tick, view } from "./game.mjs";

function setup(count = 3) {
  const host = makePlayer("Host");
  const room = makeRoom("TEST89", host);
  for (let number = 1; number < count; number++) addPlayer(room, makePlayer("Player " + number));
  applyCommand(room, host, { type: "start" }, 1000);
  return room;
}

function started() {
  const room = setup();
  for (const player of [...room.players]) {
    applyCommand(room, player, { type: "pick", commander: player.offers[0] }, 1100);
  }
  return room;
}

function act(room, player, command, now = 1300) {
  return applyCommand(room, player, { turn: room.turnSerial, ...command }, now);
}

test("72 cards, 30 generals and 20 privately dealt unique draft options", () => {
  assert.equal(createDeck().length, 72);
  assert.equal(new Set(commanders.map(commander => commander.id)).size, 30);
  const room = setup(10);
  assert.equal(new Set(room.players.flatMap(player => player.offers)).size, 20);
  assert.ok(room.players.every(({ offers }) => commanders[offers[0] - 1].effect !== commanders[offers[1] - 1].effect));
  const first = room.players[0];
  const state = view(room, first, 1, 1200);
  assert.deepEqual(state.offers.map(commander => commander.id), first.offers);
  assert.ok(state.players.every(member => !("offers" in member) && !("token" in member)));
  assert.throws(() => act(room, first, { type: "pick", commander: room.players[1].offers[0] }), /เลือกแม่ทัพ/);
  for (const player of [...room.players]) act(room, player, { type: "pick", commander: player.offers[0] });
  const serialized = view(room, first, 2, 1300);
  assert.ok(serialized.players.every(member => !("hand" in member)));
  assert.equal(first.troops, 4);
  assert.equal(room.deck.length + room.players.reduce((sum, player) => sum + player.hand.length, 0), 72);
});

test("the basic attack and attack tactic use independent actions; only target can defend", () => {
  const room = started();
  const [attacker, target, bystander] = room.players;
  attacker.commander = 1;
  target.commander = 3;
  attacker.hand = [{ id: "sword-0", kind: "sword" }, { id: "sword-1", kind: "sword" }, { id: "ambush-0", kind: "ambush" }];
  target.hand = [{ id: "shield-0", kind: "shield" }];

  act(room, attacker, { type: "play", card: "sword-0", target: target.id });
  const pending = room.pending.id;
  assert.equal(room.deadline, null);
  assert.throws(() => act(room, bystander, { type: "defend", pending }));
  act(room, target, { type: "defend", card: "shield-0", pending }, 1400);
  assert.equal(target.troops, 4);
  assert.equal(room.deadline, 16200);
  assert.throws(() => act(room, attacker, { type: "play", card: "sword-1", target: target.id }, 1450));
  act(room, attacker, { type: "play", card: "ambush-0", target: target.id }, 1500);
  act(room, target, { type: "defend", pending: room.pending.id }, 1600);
  assert.equal(target.troops, 3);
  assert.equal(attacker.hand.length, 2);
  assert.deepEqual(room.flags, { attack: true, tactic: true, sacrifice: false });
});

test("sacrifice pays before a block and can be used only once each turn", () => {
  const room = started();
  const [attacker, target] = room.players;
  target.commander = 3;
  target.hand = [{ id: "shield-0", kind: "shield" }];
  act(room, attacker, { type: "sacrifice", use: "attack", target: target.id });
  assert.equal(attacker.troops, 3);
  act(room, target, { type: "defend", card: "shield-0", pending: room.pending.id }, 1400);
  assert.equal(target.troops, 4);
  assert.throws(() => act(room, attacker, { type: "sacrifice", use: "draw" }, 1500), /สละทหารไปแล้ว/);

  const next = started();
  const actor = next.players[0];
  actor.troops = 1;
  assert.throws(() => act(next, actor, { type: "sacrifice", use: "draw" }), /อย่างน้อย 2 นาย/);
});

test("expired defense and expired turns advance to the next player on the server", () => {
  const room = started();
  const [attacker, target] = room.players;
  attacker.hand = [{ id: "sword-0", kind: "sword" }];
  act(room, attacker, { type: "play", card: "sword-0", target: target.id });
  assert.equal(tick(room, 6299), false);
  assert.equal(tick(room, 6300), true);
  assert.equal(target.troops, 3);
  assert.equal(room.pending, null);
  const deadline = room.deadline;
  assert.equal(tick(room, deadline), true);
  assert.equal(room.players[room.turnIndex].id, target.id);
});

test("eight rounds finish with the highest living troop count and the same room can rematch", () => {
  const room = started();
  const [winner, target] = room.players;
  target.troops = 3;
  room.players[2].troops = 2;
  assert.equal(tick(room, 1100 + 24 * 15000), true);
  assert.equal(room.phase, "finished");
  assert.deepEqual(room.winners, [winner.id]);
  const host = room.players.find(player => player.id === room.host);
  applyCommand(room, host, { type: "start" }, 400000);
  assert.equal(room.phase, "draft");
  assert.equal(new Set(room.players.flatMap(player => player.offers)).size, 6);
});


