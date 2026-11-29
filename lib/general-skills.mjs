const tactics = ["ambush", "volley", "duel"];
const intel = ["steal", "disrupt", "borrow"];
const normal = c => c.source === "card";
const offensiveTactic = c => tactics.includes(c.source);
const equipped = c => Boolean(c.player.equipped);
const lowHand = c => c.player.hand.length <= 2;
const moreTroops = c => c.targetTroops > c.player.troops;

export const skillConditions = {
  always: () => true,
  normal,
  normalFull: c => normal(c) && c.targetTroops === c.maxTroops,
  normalOwnLow: c => normal(c) && c.player.troops <= 2,
  normalOwnFull: c => normal(c) && c.player.troops === c.maxTroops,
  normalTargetEquipped: c => normal(c) && c.targetEquipped,
  normalTargetUnarmed: c => normal(c) && !c.targetEquipped,
  normalTargetMoreCards: c => normal(c) && c.targetCards > c.actorCards,
  normalTargetFewerCards: c => normal(c) && c.targetCards < c.actorCards,
  normalWithTactic: c => normal(c) && c.room.attackProgress?.playedTactic,
  normalNoTactic: c => normal(c) && !c.room.attackProgress?.playedTactic,
  normalHandLow: c => normal(c) && c.player.hand.length <= 1,
  normalOwnEquipped: c => normal(c) && equipped(c),
  normalOwnUnarmed: c => normal(c) && !equipped(c),
  normalEmptyUnarmed: c => normal(c) && !equipped(c) && !c.player.hand.length,
  normalUnderdog: c => normal(c) && moreTroops(c),
  normalUnderdogWithHand: c => normal(c) && moreTroops(c) && c.target.troops > 0 && c.target.hand.length > 0,
  sacrifice: c => c.source === "sacrifice",
  troopsLow: c => c.player.troops <= 2,
  oneTroop: c => c.player.troops === 1,
  twoTroops: c => c.player.troops === 2,
  threeTroops: c => c.player.troops === 3,
  ownEquipped: equipped,
  ownUnarmed: c => !equipped(c),
  ownCart: c => c.player.equipped?.kind === "cart",
  ownWeapon: c => equipped(c) && c.player.equipped.kind !== "cart",
  againstTactic: c => ["ambush", "volley", "storm"].includes(c.source),
  offensiveTactic,
  directTactic: c => c.source === "fire" || c.source === "storm",
  blockEmptyEquipped: c => equipped(c) && !c.player.hand.length,
  handEmpty: c => !c.player.hand.length,
  handMany: c => c.player.hand.length >= 3,
  delayed: c => c.delayed === true,
  intel: c => intel.includes(c.source),
  supply: c => c.source === "supply",
  supplyAtOne: c => c.source === "supply" && c.player.troops === 1,
  supplyAtTwo: c => c.source === "supply" && c.player.troops === 2,
  reserve: c => c.source === "reserve",
  reserveLowHand: c => c.source === "reserve" && lowHand(c),
  fire: c => c.source === "fire",
  tacticTargetEquipped: c => offensiveTactic(c) && c.targetEquipped,
  tacticTargetMoreTroops: c => offensiveTactic(c) && moreTroops(c),
  replaced: c => c.replaced,
  equipFirst: c => !c.replaced,
  equipFirstLowHand: c => !c.replaced && c.player.hand.length <= 1,
  equipCart: c => c.source === "cart",
  startEmpty: c => !c.handAtStart,
  startFull: c => c.player.troops === c.maxTroops,
  startFullLowHand: c => c.player.troops === c.maxTroops && c.handAtStart <= 1,
  startLow: c => c.player.troops <= 2 && c.handAtStart <= 2,
  firstTurn: c => c.player.turns === 1,
  afterFirstTurn: c => c.player.turns > 1,
  startUnarmed: c => !equipped(c) && c.handAtStart <= 2,
  endBoth: c => c.room.attackProgress?.count > 0 && c.room.attackProgress?.playedTactic && lowHand(c),
  endNoAttack: c => !c.room.flags.attack && c.player.hand.length <= 1,
};

export function availableSkill(room, player, general, event, context) {
  const rule = general?.rule;
  if (!rule || rule.event !== event || !player.troops) return null;
  const marker = rule.limit === "game" ? 1 : rule.limit === "turn" ? room.turnSerial : room.round;
  if (player.generalMark === marker || (rule.limit === "even" && room.round % 2 !== 0)) return null;
  if (!skillConditions[rule.condition]({ ...context, room, player })) return null;
  return { ...rule, marker };
}
