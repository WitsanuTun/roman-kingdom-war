import assert from "node:assert/strict";
import test from "node:test";
import { createDeck, commanders } from "./cards.mjs";
import { addPlayer, applyCommand, makePlayer, makeRoom, tick, view } from "./game.mjs";
import { generalGroups, generalSkills, generalById } from "../public/generals.mjs";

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
    // Start rule fixtures with a commander whose only effect is a manual shield conversion.
    player.offers = [3];
    applyCommand(room, player, { type: "pick", commander: 3 }, 1100);
  }
  return room;
}

function act(room, player, command, now = 1300) {
  return applyCommand(room, player, { turn: room.turnSerial, ...command }, now);
}

test("85 cards, 139 generals and five private draft options per player, with one final pick", () => {
  assert.equal(createDeck().length, 85);
  assert.equal(new Set(commanders.map(commander => commander.id)).size, 139);
  const room = setup(10);
  assert.equal(new Set(room.players.flatMap(player => player.offers)).size, 50);
  assert.ok(room.players.every(({ offers }) => offers.length === 5));
  assert.ok(room.players.every(({ offers }) => new Set(offers.map(id => generalById.get(id).skillId)).size === 5));
  const first = room.players[0];
  const state = view(room, first, 1, 1200);
  assert.deepEqual(state.offers.map(commander => commander.id), first.offers);
  assert.ok(state.players.every(member => !("offers" in member) && !("token" in member)));
  assert.throws(() => act(room, first, { type: "pick", commander: room.players[1].offers[0] }), /เลือกแม่ทัพ/);
  act(room, first, { type: "pick", commander: first.offers[4] });
  assert.equal(first.commander, first.offers[4]);
  assert.deepEqual(view(room, first, 2, 1300).offers, []);
  assert.throws(() => act(room, first, { type: "pick", commander: first.offers[0] }), /เรียบร้อยแล้ว/);
  for (const player of room.players.slice(1)) act(room, player, { type: "pick", commander: player.offers[0] });
  const serialized = view(room, first, 2, 1300);
  assert.ok(serialized.players.every(member => !("hand" in member)));
  assert.equal(first.troops, 4);
  assert.equal(room.deck.length + room.players.reduce((sum, player) => sum + player.hand.length, 0), 85);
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
  assert.equal(room.combat[0].outcome, "blocked");
  assert.equal(room.deadline, 31200);
  assert.throws(() => act(room, attacker, { type: "play", card: "sword-1", target: target.id }, 1450));
  act(room, attacker, { type: "play", card: "ambush-0", target: target.id }, 1500);
  assert.equal(target.troops, 3);
  assert.equal(room.pending, null);
  assert.equal(room.deadline, 31200);
  const hit = view(room, bystander, 2, 1500).combat.at(-1);
  assert.deepEqual(hit, { id: hit.id, attacker: attacker.id, target: target.id, source: "ambush",
    at: 1500, resolvedAt: 1500, outcome: "hit", unarmed: true, troops: 3 });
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
  target.hand = [put("shield")];
  act(room, attacker, { type: "play", card: "sword-0", target: target.id });
  assert.equal(view(room, target, 1, 1300).responseSeconds, 20);
  assert.equal(tick(room, 21299), false);
  assert.equal(tick(room, 21300), true);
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
  assert.equal(tick(room, 1100 + 24 * 30000), true);
  assert.equal(room.phase, "finished");
  assert.deepEqual(room.winners, [winner.id]);
  const host = room.players.find(player => player.id === room.host);
  applyCommand(room, host, { type: "start" }, 400000);
  assert.equal(room.phase, "draft");
  assert.equal(new Set(room.players.flatMap(player => player.offers)).size, 15);
});



function put(kind, index = 0) {
  return { id: kind + "-" + index, kind };
}

test("the expanded deck has 28 types and delayed cards wait in public until the target's next turn", () => {
  assert.equal(new Set(createDeck().map(card => card.kind)).size, 28);
  const room = started();
  const [attacker, target] = room.players;
  attacker.commander = 3;
  target.commander = 5;
  attacker.hand = [put("blockade")];
  target.hand = [put("sword")];
  target.delayed = [put("feast"), put("chains")];
  act(room, attacker, { type: "play", card: "blockade-0", target: target.id });
  const state = view(room, attacker, 1, 1300);
  assert.deepEqual(state.players.find(player => player.id === target.id).delayed, ["feast", "chains", "blockade"]);
  assert.equal(room.discard.some(card => card.kind === "blockade"), false);
  act(room, attacker, { type: "end", discard: [] }, 1500);
  assert.deepEqual(target.delayed, []);
  assert.equal(target.hand.length, 1);
  assert.deepEqual(room.flags, { attack: false, tactic: true, sacrifice: true });
  assert.deepEqual(room.discard.map(card => card.kind), ["feast", "chains", "blockade"]);
});

test("storm consumes a held shield or eliminates an unprotected target before their turn", () => {
  const room = started();
  const [attacker, target] = room.players;
  attacker.commander = target.commander = 3;
  target.troops = 1;
  target.hand = [put("shield")];
  target.delayed = [put("storm")];
  attacker.hand = [put("storm")];
  assert.throws(() => act(room, attacker, {type:"play", card:"storm-0", target:target.id}), /รอทำงาน/);
  assert.equal(attacker.hand.length, 1);
  act(room, attacker, { type: "end", discard: [] }, 1400);
  assert.equal(target.troops, 1);
  assert.equal(room.discard.some(card => card.kind === "shield"), true);

  const next = started();
  const [nextAttacker, nextTarget, nextFollowing] = next.players;
  nextTarget.troops = 1;
  nextTarget.hand = [put("sword")];
  nextTarget.delayed = [put("storm")];
  act(next, nextAttacker, { type: "end", discard: [] }, 1400);
  assert.equal(nextTarget.troops, 0);
  assert.equal(nextTarget.hand.length, 0);
  assert.equal(next.players[next.turnIndex].id, nextFollowing.id);
});

test("duel requires a sword, while volley resolves each target according to their own hand", () => {
  const room = started();
  const [attacker, first, second] = room.players;
  attacker.commander = 3;
  first.commander = 3;
  attacker.hand = [put("duel"), put("volley"), put("sword", 2)];
  first.hand = [put("shield"), put("sword", 1)];
  second.hand = [];
  act(room, attacker, { type: "play", card: "duel-0", target: first.id });
  const answer = { type: "defend", pending: room.pending.id };
  assert.throws(() => act(room, first, { ...answer, card: "shield-0" }), /ดาบ/);
  act(room, first, { ...answer, card: "sword-1" }, 1400);
  assert.equal(first.troops, 4);
  assert.equal(room.flags.attack, false);
  assert.equal(room.flags.tactic, true);

  const volleyRoom = started();
  const [volleyAttacker, target, extra] = volleyRoom.players;
  volleyAttacker.commander = 4;
  extra.commander = 3;
  volleyAttacker.hand = [put("volley")];
  target.hand = [put("shield")];
  extra.hand = [];
  act(volleyRoom, volleyAttacker, { type: "play", card: "volley-0", target: target.id });
  const firstId = volleyRoom.pending.id;
  act(volleyRoom, target, { type: "defend", pending: firstId, card: "shield-0" }, 1400);
  assert.equal(volleyRoom.combat.at(-1).target, extra.id);
  assert.notEqual(volleyRoom.combat.at(-1).id, firstId);
  assert.equal(volleyRoom.combat.at(-1).unarmed, true);
  assert.equal(extra.troops, 3);
  assert.equal(volleyRoom.pending, null);
  assert.equal(volleyAttacker.hand.length, 1);
  assert.equal(volleyRoom.deadline, 31200);
});

test("stealing keeps opponent cards hidden and transfers exactly one by slot, random choice, or timeout", () => {
  for (const choice of ["slot", "random", "timeout"]) {
    const room = started();
    const [attacker, target, bystander] = room.players;
    attacker.commander = 3;
    attacker.hand = [put("steal")];
    target.hand = [put("sword"), put("shield")];
    const before = [...target.hand];
    act(room, attacker, { type: "play", card: "steal-0", target: target.id });
    const { id, attacker: attackerId, target: targetId, source, slots, deadline } = room.pending;
    const command = { type: "takeStolenCard", pending: id };
    assert.equal(room.deadline, null);
    assert.equal(room.flags.tactic, true);
    assert.deepEqual(attacker.hand, []);
    assert.deepEqual(target.hand, before);
    assert.deepEqual(view(room, attacker, 1, 1300).pending, { id, attacker: attackerId, target: targetId, source, slotCount: 2 });
    for (const opponent of [target, bystander]) {
      assert.deepEqual(view(room, opponent, 1, 1300).pending, { id, attacker: attackerId, target: targetId, source });
      assert.throws(() => act(room, opponent, command, 1400), /ไม่มีไพ่ให้ชิง/);
    }
    assert.throws(() => act(room, target, { type: "defend", pending: id }, 1400), /ไม่มีการโจมตี/);
    assert.throws(() => act(room, attacker, { type: "end", discard: [] }, 1400), /รอเลือกไพ่/);
    assert.throws(() => act(room, attacker, { ...command, slot: 2 }, 1400), /เลือกไพ่คว่ำ/);
    if (choice === "timeout") {
      assert.equal(tick(room, deadline - 1), false);
      assert.equal(tick(room, deadline), true);
    } else {
      act(room, attacker, choice === "slot" ? { ...command, slot: 1 } : command, 1400);
    }
    assert.equal(room.pending, null);
    assert.equal(room.deadline, (choice === "timeout" ? deadline : 1400) + 29800);
    assert.equal(attacker.hand.length, 1);
    assert.equal(target.hand.length, 1);
    assert.ok(before.includes(attacker.hand[0]));
    assert.ok(!target.hand.includes(attacker.hand[0]));
    if (choice === "slot") assert.equal(attacker.hand[0].id, slots[1]);
    assert.equal(room.discard.filter(card => card.kind === "steal").length, 1);
    assert.throws(() => act(room, attacker, command, 1400), /ไม่มีไพ่ให้ชิง/);
  }
});

test("borrow transfers the sword, while fire requires and then spends an extra card", () => {
  const room = started();
  const [attacker, target] = room.players;
  attacker.commander = 3;
  attacker.hand = [put("borrow")];
  target.hand = [put("sword")];
  act(room, attacker, { type: "play", card: "borrow-0", target: target.id });
  assert.deepEqual(attacker.hand, [put("sword")]);
  assert.equal(target.hand.length, 0);

  room.flags.tactic = false;
  attacker.hand = [put("fire")];
  assert.throws(() => act(room, attacker, { type: "play", card: "fire-0", target: target.id }), /อีก 1 ใบ/);
  assert.equal(room.flags.tactic, false);
  attacker.hand.push(put("shield"));
  act(room, attacker, { type: "play", card: "fire-0", target: target.id });
  assert.equal(target.troops, 3);
  assert.deepEqual(attacker.hand, []);
  assert.equal(room.pending, null);
});

test("equipment uses the tactic slot, persists across turns, and discards the replaced item", () => {
  const room = started();
  const [player, first, second] = room.players;
  player.commander = first.commander = second.commander = 3;
  delete player.equipped;
  player.hand = [put("bow"), put("cart"), put("supply")];
  act(room, player, { type: "play", card: "bow-0" });
  assert.equal(player.equipped.kind, "bow");
  assert.equal(room.flags.tactic, true);
  assert.throws(() => act(room, player, { type: "play", card: "supply-0" }), /สิทธิ์อุบาย/);
  assert.throws(() => act(room, player, { type: "play", card: "cart-0" }), /สิทธิ์อุบาย/);
  assert.equal(view(room, first, 2, 1300).players.find(member => member.id === player.id).equipment, "bow");

  for (const actor of [player, first, second]) act(room, actor, { type: "end", discard: [] }, 1600);
  assert.equal(player.equipped.kind, "bow");
  act(room, player, { type: "play", card: "cart-0" }, 1700);
  assert.equal(player.equipped.kind, "cart");
  assert.ok(room.discard.some(card => card.kind === "bow"));
});

test("crossbow and glaive allow exactly one extra card attack when their individual conditions are met", () => {
  for (const kind of ["crossbow", "glaive"]) {
    const room = started();
    const [player, target] = room.players;
    player.commander = target.commander = 3;
    player.equipped = put(kind);
    player.hand = [put("sword"), put("sword", 1), put("sword", 2)];
    target.hand = [put("shield")];
    const strike = index => act(room, player, {type:"play", card:"sword-" + index, target:target.id});
    strike(0);
    act(room, target, {type:"defend", pending:room.pending.id, card:"shield-0"}, 1400);
    assert.equal(view(room, player, 1, 1400).canAttackWithCard, true);
    strike(1);
    assert.equal(view(room, player, 1, 1600).canAttackWithCard, false);
    assert.throws(() => strike(2), /สิทธิ์โจมตี/);
  }

  const room = started();
  const [player, target] = room.players;
  player.commander = target.commander = 3;
  player.equipped = put("glaive");
  player.hand = [put("sword"), put("sword",1)];
  target.hand = [put("shield")];
  act(room, player, { type:"play", card:"sword-0", target:target.id });
  act(room, target, { type:"defend", pending:room.pending.id }, 1400);
  assert.equal(view(room, player, 1, 1400).canAttackWithCard, false);
  player.equipped = put("crossbow");
  room.flags.attack = false;
  room.attackProgress.count = 0;
  act(room, player, { type:"sacrifice", use:"attack", target:target.id }, 1500);
  act(room, target, { type:"defend", pending:room.pending.id }, 1600);
  assert.equal(view(room, player, 1, 1600).canAttackWithCard, false);
});

test("frost replaces troop loss, bow removes equipment, and the axe spends one extra card after a block", () => {
  const cases = [
    { kind:"frost", troops:4, equipment:"cart", hand:1 },
    { kind:"bow", troops:0, equipment:null, hand:0 },
    { kind:"axe", troops:4, equipment:"cart", hand:0 },
    { kind:"blueSteel", troops:3, equipment:"cart", hand:1 },
  ];
  for (const entry of cases) {
    const room = started();
    const [actor, target] = room.players;
    actor.commander = 1;
    target.commander = 3;
    actor.equipped = put(entry.kind);
    actor.hand = [put("sword")];
    target.equipped = put("cart");
    target.hand = [put("shield"), put("supply")];
    if (entry.kind === "bow") target.troops = 1;
    act(room, actor, { type:"play", card:"sword-0", target:target.id });
    act(room, target, { type:"defend", pending:room.pending.id, card:entry.kind === "axe" ? "shield-0" : null }, 1400);
    assert.equal(target.troops, entry.troops, entry.kind);
    assert.equal(target.equipped?.kind ?? null, entry.equipment, entry.kind);
    assert.equal(target.hand.length, entry.hand, entry.kind);
    if (entry.kind === "frost") assert.equal(actor.hand.length, 0);
    if (entry.kind === "bow") assert.equal(room.discard.filter(card => card.kind === "cart").length, 1);
  }
});

test("eagle queues a second target and the cart draws only when the turn's initial draw is available", () => {
  const room = started();
  const [actor, target, extra] = room.players;
  actor.commander = target.commander = extra.commander = 3;
  actor.equipped = put("eagle");
  actor.hand = [put("sword")];
  target.hand = extra.hand = [put("shield")];
  act(room, actor, { type:"play", card:"sword-0", target:target.id });
  act(room, target, { type:"defend", pending:room.pending.id }, 1400);
  assert.equal(room.pending.target, extra.id);
  act(room, extra, { type:"defend", pending:room.pending.id }, 1500);
  assert.equal(extra.troops, 3);
  for (const blocked of [false, true]) {
    const match = started();
    const [first, next] = match.players;
    next.commander = 3;
    next.equipped = put("cart");
    next.hand = [];
    if (blocked) next.delayed = [put("blockade")];
    act(match, first, {type:"end", discard:[]});
    assert.equal(next.hand.length, blocked ? 0 : 2);
  }
});

test("draw weapons activate only on their indicated play or hit", () => {
  for (const kind of ["cohort", "trident", "rainSpear", "twin", "fan"]) {
    const room = started();
    const [actor, target] = room.players;
    actor.commander = target.commander = 3;
    actor.equipped = put(kind);
    target.hand = [put("shield",1), put("shield",2), put("shield",3), put("reserve"), put("supply", 2)];
    if (kind === "fan") target.hand.push(put("sword", 3));
    actor.hand = kind === "fan" ? [put("duel")] : [put("sword")];
    if (kind === "cohort") {
      actor.hand.push(put("supply"));
      act(room, actor, {type:"play", card:"supply-0"});
    }
    const before = actor.hand.length;
    act(room, actor, {type:"play", card:kind === "fan" ? "duel-0" : "sword-0",target:target.id}, 1400);
    act(room, target, {type:"defend", pending:room.pending.id}, 1500);
    assert.equal(actor.hand.length, before, kind);
    assert.ok(room.feed.some(item => item.text.includes("ใช้ผล") && item.text.includes("จั่วไพ่ 1 ใบ")), kind);
  }
});

test("the reference-size roster covers all 20 skill designs and retains names and groups", () => {
  assert.deepEqual(generalGroups.map(group => commanders.filter(general => general.group === group.key).length), [35,36,34,34]);
  assert.equal(new Set(commanders.map(general => general.name)).size, 139);
  assert.equal(Object.keys(generalSkills).length, 20);
  assert.deepEqual(new Set(commanders.map(general => general.skillId)), new Set(Object.keys(generalSkills)));
  for (const general of commanders) {
    assert.equal(general.troops, 4);
    assert.equal(general.skill, generalSkills[general.skillId].name);
    assert.ok(general.text.includes("ครั้งต่อ"));
  }
});

test("Rufus converts only one shield per turn even if the crossbow allows a second attack", () => {
  const room = started();
  const [actor, target] = room.players;
  actor.commander = 103;
  target.commander = 3;
  actor.equipped = put("crossbow");
  actor.hand = [put("shield"), put("shield",1), put("sword")];
  target.hand = [put("shield")];
  assert.equal(view(room, actor, 1, 1300).canConvertShield, true);
  act(room, actor, {type:"play", card:"shield-0", target:target.id});
  act(room, target, {type:"defend", pending:room.pending.id}, 1400);
  assert.equal(view(room, actor, 2, 1400).canConvertShield, false);
  assert.throws(() => act(room, actor, {type:"play", card:"shield-1", target:target.id}, 1450), /ไพ่โล่/);
  act(room, actor, {type:"play", card:"sword-0", target:target.id}, 1500);
  assert.ok(room.pending);
  act(room, target, {type:"defend", pending:room.pending.id}, 1600);
  for (const player of room.players) act(room, player, {type:"end", discard:[]}, 1700);
  assert.equal(room.round, 2);
  assert.equal(view(room, actor, 3, 1700).canConvertShield, true);
});

test("guard skills work in the opening round, fire just once per round, and reload in round two", () => {
  const room = started();
  const [actor, target] = room.players;
  actor.commander = 3;
  target.commander = 209;
  target.troops = 2;
  target.hand = [put("shield"), put("shield",1), put("shield",2)];
  actor.equipped = put("crossbow");
  actor.hand = [put("sword"), put("sword",1), put("sword",2)];
  act(room, actor, {type:"play", card:"sword-0", target:target.id});
  act(room, target, {type:"defend", pending:room.pending.id, card:"shield-0"}, 1400);
  assert.equal(target.hand.length, 3);
  assert.deepEqual(view(room, target, 1, 1400).skillStatus, {limit:"round", used:true});
  act(room, actor, {type:"play", card:"sword-1", target:target.id}, 1450);
  act(room, target, {type:"defend", pending:room.pending.id, card:"shield-1"}, 1460);
  assert.equal(target.hand.length, 2);
  for (const player of room.players) act(room, player, {type:"end", discard:[]}, 1500);
  assert.deepEqual(view(room, target, 2, 1500).skillStatus, {limit:"round", used:false});
  const before = target.hand.length;
  act(room, actor, {type:"play", card:"sword-2", target:target.id}, 1800);
  act(room, target, {type:"defend", pending:room.pending.id, card:"shield-2"}, 1900);
  assert.equal(target.hand.length, before);
  assert.deepEqual(view(room, target, 3, 1900).skillStatus, {limit:"round", used:true});
});

test("once-per-game recovery marks are retained across turns and old commander ids still play", () => {
  const room = started();
  const [actor, target] = room.players;
  actor.commander = 3;
  target.commander = 204;
  actor.equipped = put("crossbow");
  actor.hand = [put("shield"), put("shield",1)];
  target.hand = [];
  target.troops = 2;
  act(room, actor, {type:"play", card:"shield-0", target:target.id});
  assert.equal(target.troops, 2);
  assert.equal(room.combat.at(-1).outcome, "recovered");
  assert.deepEqual(view(room, target, 1, 1300).skillStatus, {limit:"game", used:true});
  act(room, actor, {type:"play", card:"shield-1", target:target.id}, 1500);
  assert.equal(target.troops, 1);
});

test("all 20 reworked skills activate through normal commands and report the applied effect", () => {
  const cases = {
    firstAttack: ["attack", 2],
    attackHit: ["attack", 1],
    attackBlocked: ["blocked", 1],
    shieldAttack: ["convert", 0],
    sacrificeAttack: ["sacrificeAttack", 1],
    guardDraw: ["guard", 1],
    lossDraw: ["loss", 1],
    recover: ["loss", 0, 4],
    guardRecover: ["guard", 0, 4, 3],
    guardReserve: ["duel", 2],
    tacticDraw: ["tactic", 1],
    equipDraw: ["equip", 1],
    firstPlan: ["equip", 2],
    planRecover: ["tactic", 1],
    leanTactic: ["tactic", 2],
    firstDraw: ["start", 2],
    startDraw: ["start", 1],
    endDraw: ["end", 1],
    sacrificeDraw: ["sacrificeDraw", 2],
    stash: ["end", 2],
  };
  const defending = new Set(["guard", "duel", "loss", "start"]);
  assert.deepEqual(new Set(Object.keys(cases)), new Set(Object.keys(generalSkills)));
  for (const [skillId, [action, bonus, troops, initialTroops]] of Object.entries(cases)) {
    const room = started();
    const [actor, target, third] = room.players;
    actor.commander = target.commander = third.commander = 3;
    room.deck = Array.from({ length: 12 }, (_, number) => put("sword", number + 10));
    room.draws = [];
    room.feed = [];
    const owner = defending.has(action) ? target : actor;
    owner.commander = commanders.find(general => general.skillId === skillId).id;
    owner.generalMark = null;
    owner.troops = initialTroops ?? 4;
    actor.hand = [put("sword")];
    target.hand = [];
    let baseDraw = 0;
    if (action === "attack" || action === "loss") {
      act(room, actor, {type:"play", card:"sword-0", target:target.id});
    } else if (action === "blocked" || action === "guard" || action === "duel") {
      const isDuel = action === "duel";
      const counter = isDuel ? "sword" : "shield";
      if (isDuel) actor.hand = [put("duel")];
      target.hand = [put(counter, 1)];
      act(room, actor, {type:"play", card:actor.hand[0].id, target:target.id});
      act(room, target, {type:"defend", pending:room.pending.id, card:counter + "-1"}, 1400);
    } else if (action === "convert") {
      actor.hand = [put("shield")];
      act(room, actor, {type:"play", card:"shield-0", target:target.id});
      assert.equal(target.troops, 3);
    } else if (action === "sacrificeAttack" || action === "sacrificeDraw") {
      const use = action === "sacrificeAttack" ? "attack" : "draw";
      act(room, actor, {type:"sacrifice", use, target:target.id});
      assert.equal(actor.troops, 3);
      baseDraw = use === "draw" ? 2 : 0;
    } else if (action === "tactic" || action === "equip") {
      actor.hand = [put(action === "tactic" ? "supply" : "cart")];
      act(room, actor, {type:"play", card:actor.hand[0].id});
      baseDraw = action === "tactic" ? 2 : 0;
    } else {
      act(room, actor, {type:"end", discard:[]});
      baseDraw = action === "start" ? 1 : 0;
    }
    const drawn = room.draws.filter(event => event.playerId === owner.id).reduce((total, event) => total + event.count, 0);
    assert.equal(drawn, baseDraw + bonus, skillId);
    if (troops !== undefined) assert.equal(owner.troops, troops, skillId);
    assert.ok(owner.generalMark?.startsWith(skillId + ":"), skillId);
    assert.equal(room.feed.filter(item => item.text.includes("ใช้สกิล " + generalSkills[skillId].name + " · ")).length, 1, skillId);
  }
});

test("tactic skills resolve once after a stolen card or the last target, and hand limits use the right timing", () => {
  const room = started();
  const [actor, target, extra] = room.players;
  actor.commander = 301;
  target.commander = extra.commander = 3;
  actor.hand = [put("steal"), put("volley")];
  target.hand = [put("shield")];
  extra.hand = [put("shield", 1)];
  act(room, actor, {type:"play", card:"steal-0", target:target.id});
  assert.equal(view(room, actor, 1, 1300).skillStatus.used, false);
  act(room, actor, {type:"takeStolenCard", pending:room.pending.id}, 1400);
  assert.equal(actor.hand.length, 3);
  assert.equal(view(room, actor, 2, 1400).skillStatus.used, true);

  room.turnSerial++;
  room.flags.tactic = false;
  target.hand = [put("shield", 2)];
  act(room, actor, {type:"play", card:"volley-0", target:target.id}, 1500);
  act(room, target, {type:"defend", pending:room.pending.id, card:"shield-2"}, 1600);
  assert.equal(view(room, actor, 3, 1600).skillStatus.used, false);
  act(room, extra, {type:"defend", pending:room.pending.id, card:"shield-1"}, 1700);
  assert.equal(view(room, actor, 4, 1700).skillStatus.used, true);
  assert.equal(actor.hand.length, 3);

  const next = started();
  const [first, second] = next.players;
  first.commander = 305;
  first.hand = [put("sword"), put("shield"), put("supply")];
  act(next, first, {type:"play", card:"supply-0"});
  assert.equal(first.hand.length, 4);
  assert.equal(view(next, first, 1, 1300).skillStatus.used, false);
  second.commander = 401;
  second.hand = [put("sword", 1), put("sword", 2), put("sword", 3), put("sword", 4)];
  act(next, first, {type:"end", discard:[]}, 1400);
  assert.equal(second.hand.length, 5);
  assert.equal(view(next, second, 2, 1400).skillStatus.used, false);
});

test("recruitment costs three distinct hand cards and allows five deployed generals with only one active skill", () => {
  const room = started();
  const [actor, opponent] = room.players;
  actor.commander = 103;
  actor.lineup = [103];
  opponent.commander = 104;
  opponent.lineup = [104];
  actor.hand = Array.from({ length: 13 }, (_, index) => put("sword", index));
  const payment = [ "sword-0", "sword-1", "sword-2" ];
  assert.throws(() => act(room, opponent, { type: "recruit", discard: payment }), /ยังไม่ถึงเทิร์น/);
  for (const discard of [payment.slice(1), ["sword-0", "sword-0", "sword-2"], ["sword-0", "sword-1", "none"]]) {
    assert.throws(() => act(room, actor, { type: "recruit", discard }), /เลือกไพ่ในมือ 3 ใบ/);
  }
  assert.equal(actor.hand.length, 13);
  assert.deepEqual(actor.lineup, [103]);
  assert.equal(room.discard.length, 0);
  actor.generalMark = "shieldAttack:" + room.turnSerial;
  act(room, actor, { type: "recruit", discard: payment });
  assert.equal(actor.hand.length, 10);
  assert.equal(room.discard.length, 3);
  assert.equal(actor.lineup.length, 2);
  assert.equal(actor.commander, 103);
  const { id: pending, general } = room.pending;
  assert.ok(![103, 104, room.players[2].commander].includes(general));
  assert.deepEqual(view(room, opponent, 1, 1300).players[0].lineup.map(card => card.id), [103, general]);
  assert.throws(() => act(room, opponent, { type: "chooseCommander", commander: general, pending }), /ไม่มีขุนพลให้เลือก/);
  assert.throws(() => act(room, actor, { type: "chooseCommander", commander: 104, pending }), /อยู่ในสนามของคุณ/);
  assert.throws(() => act(room, actor, { type: "end" }), /เลือกขุนพลหลัก/);
  assert.throws(() => act(room, actor, { type: "defend", pending }), /ไม่มีการโจมตี/);
  act(room, actor, { type: "chooseCommander", commander: general, pending }, 1400);
  assert.equal(actor.commander, general);
  assert.equal(room.deadline, 31200);
  assert.equal(room.pending, null);
  assert.equal(actor.generalMark, null);

  for (let count = 3; count <= 5; count++) {
    const discard = actor.hand.slice(0, 3).map(card => card.id);
    act(room, actor, { type: "recruit", discard }, 1500);
    assert.equal(actor.lineup.length, count);
    act(room, actor, { type: "chooseCommander", commander: 103, pending: room.pending.id }, 1600);
  }
  assert.equal(actor.hand.length, 1);
  assert.equal(new Set(actor.lineup).size, 5);
  assert.equal(actor.commander, 103);
  assert.equal(view(room, actor, 2, 1600).skillStatus.used, true);
  assert.equal(view(room, actor, 2, 1600).canConvertShield, false);
  assert.throws(() => act(room, actor, { type: "recruit", discard: [] }, 1700), /ครบ 5 คน/);
  assert.equal(room.discard.length, 12);
});

test("recruitment timeout keeps the current main general and works in an older room", () => {
  const room = started();
  const [actor] = room.players;
  delete actor.lineup;
  delete actor.generalMarks;
  actor.hand = [put("shield"), put("sword"), put("supply")];
  act(room, actor, { type: "recruit", discard: actor.hand.map(card => card.id) });
  const deadline = room.pending.deadline;
  assert.equal(tick(room, deadline - 1), false);
  assert.equal(tick(room, deadline), true);
  assert.equal(actor.commander, 3);
  assert.equal(actor.lineup.length, 2);
  assert.equal(room.pending, null);
  assert.equal(room.deadline, deadline + 29800);
});

test("only the host changes lobby timing, and the chosen setting survives the match and a paused response", () => {
  const host = makePlayer("Host");
  const room = makeRoom("TEST89", host);
  const [target, other] = ["Target", "Other"].map(name => makePlayer(name));
  addPlayer(room, target);
  addPlayer(room, other);
  assert.equal(view(room, target, 1, 900).turnSeconds, 30);
  assert.throws(() => applyCommand(room, target, { type: "setTurnTime", seconds: 60 }, 1000), /เจ้าของห้อง/);
  assert.throws(() => applyCommand(room, host, { type: "setTurnTime", seconds: 7 }, 1000), /ตัวเลือก/);
  applyCommand(room, host, { type: "setTurnTime", seconds: 60 }, 1000);
  assert.equal(view(room, target, 2, 1000).turnSeconds, 60);
  applyCommand(room, host, { type: "start" }, 1100);
  assert.throws(() => applyCommand(room, host, { type: "setTurnTime", seconds: 120 }, 1200), /ห้องรอ/);
  for (const player of [...room.players]) applyCommand(room, player, { type: "pick", commander: player.offers[0] }, 1300);
  assert.equal(room.deadline, 61300);
  const [attacking, defending] = room.players;
  attacking.hand = [put("sword")];
  defending.hand = [put("shield")];
  act(room, attacking, {type:"play", card:"sword-0", target:defending.id}, 2000);
  assert.equal(room.pending.deadline, 22000);
  act(room, defending, {type:"defend", pending:room.pending.id}, 3500);
  assert.equal(room.deadline, 62800);
});

test("draw history publishes actual card counts without card faces and resets on rematch without reusing event IDs", () => {
  const room = started();
  const [actor, guest] = room.players;
  actor.commander = 3;
  const initial = view(room, guest, 1, 1100);
  assert.deepEqual(initial.draws.slice(0, 3).map(event => event.count), [3,3,3]);
  assert.ok(initial.draws.every(event => Object.keys(event).sort().join(",") === "count,id,playerId"));
  assert.deepEqual(initial.draws.map(event => event.id), initial.draws.map((_, index) => index+1));

  actor.hand = [put("supply")];
  room.deck = [put("sword")];
  room.discard = [];
  act(room, actor, {type:"play", card:"supply-0"}, 1300);
  const updated = view(room, guest, 2, 1300);
  assert.deepEqual(updated.draws.at(-1), {id:initial.drawId + 1, playerId:actor.id, count:2});
  assert.equal(updated.hand.length, guest.hand.length);

  room.phase = "finished";
  applyCommand(room, room.players.find(player => player.id === room.host), {type:"start"}, 1400);
  assert.deepEqual(room.draws, []);
  assert.equal(room.drawId, updated.drawId);
});
