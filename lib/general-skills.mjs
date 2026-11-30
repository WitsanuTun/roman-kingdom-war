import { generalSkills } from "../public/generals.mjs";

function skillMarker(room, general, limit) {
  const period = limit === "game" ? 1 : limit === "round" ? room.round : room.turnSerial;
  return general.skillId + ":" + period;
}

export function generalSkillStatus(room, player, general) {
  const rule = generalSkills[general?.skillId];
  if (!rule || !player.troops) return null;
  return { limit: rule.limit, used: player.generalMark === skillMarker(room, general, rule.limit) };
}

export function availableSkill(room, player, general, event, handCount) {
  const rule = generalSkills[general?.skillId];
  if (!rule || !player.troops) return null;
  if (rule.event !== event && !(rule.event === "plan" && (event === "tactic" || event === "equip"))) return null;
  const marker = skillMarker(room, general, rule.limit);
  if (player.generalMark === marker || (rule.handMax !== undefined && handCount > rule.handMax)) return null;
  return { ...rule, marker };
}
