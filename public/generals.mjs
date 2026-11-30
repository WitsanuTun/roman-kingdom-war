export const generalGroups = [
  { key: "assault", label: "บุก", base: 100, count: 35, family: "ฟลาวา" },
  { key: "guard", label: "ตั้งรับ", base: 200, count: 36, family: "มารีนา" },
  { key: "tactic", label: "อุบาย", base: 300, count: 34, family: "ปาลาตินา" },
  { key: "supply", label: "เสบียง", base: 400, count: 34, family: "ฟรูเมนตา" },
];

export const generalSkills = {
  firstAttack: { name: "เปิดแนว", event: "attackCard", limit: "game", reward: "draw", count: 2 },
  attackHit: { name: "แรงส่ง", event: "attackHit", limit: "turn", reward: "draw", count: 1 },
  attackBlocked: { name: "ตั้งหลักบุก", event: "attackBlocked", limit: "turn", reward: "draw", count: 1 },
  shieldAttack: { name: "พลิกโล่", event: "convert", limit: "turn", reward: "convert" },
  sacrificeAttack: { name: "พลีเปิดทาง", event: "sacrificeAttack", limit: "turn", reward: "draw", count: 1 },
  guardDraw: { name: "รักษาแนว", event: "guard", limit: "round", reward: "draw", count: 1 },
  lossDraw: { name: "เสบียงหลังแนว", event: "lost", limit: "round", reward: "draw", count: 1 },
  recover: { name: "กองสุดท้าย", event: "lost", limit: "game", reward: "heal", count: 1 },
  guardRecover: { name: "โล่คุ้มค่าย", event: "guard", limit: "game", reward: "healOrDraw", count: 1 },
  guardReserve: { name: "คลังแนวรับ", event: "guard", limit: "game", reward: "draw", count: 2 },
  tacticDraw: { name: "อ่านเกม", event: "tactic", limit: "turn", reward: "draw", count: 1 },
  equipDraw: { name: "ยกเครื่อง", event: "equip", limit: "turn", reward: "draw", count: 1 },
  firstPlan: { name: "เปิดแผน", event: "plan", limit: "game", reward: "draw", count: 2 },
  planRecover: { name: "กองหนุนพร้อม", event: "plan", limit: "game", reward: "healOrDraw", count: 1 },
  leanTactic: { name: "แผนสำรอง", event: "tactic", handMax: 2, limit: "turn", reward: "draw", count: 2 },
  firstDraw: { name: "เปิดคลัง", event: "start", limit: "game", reward: "draw", count: 2 },
  startDraw: { name: "เบิกเสบียง", event: "start", handMax: 3, limit: "turn", reward: "draw", count: 1 },
  endDraw: { name: "เสบียงท้ายวัน", event: "end", handMax: 2, limit: "turn", reward: "draw", count: 1 },
  sacrificeDraw: { name: "แลกเสบียง", event: "sacrificeDraw", limit: "game", reward: "draw", count: 2 },
  stash: { name: "ถุงสำรอง", event: "end", handMax: 4, limit: "game", reward: "draw", count: 2 },
};

const triggers = {
  attackCard: "เมื่อเล่นไพ่โจมตี",
  attackHit: "เมื่อการโจมตีปกติทำให้คู่แข่งเสียทหาร",
  attackBlocked: "เมื่อคู่แข่งใช้โล่กันการโจมตีปกติของคุณ",
  convert: "ในเทิร์นของคุณ ใช้ไพ่โล่แทนไพ่โจมตีได้",
  sacrificeAttack: "เมื่อสละทหารเพื่อโจมตี",
  guard: "เมื่อใช้โล่กันการโจมตีหรือใช้ดาบตอบท้าดวลสำเร็จ",
  lost: "เมื่อถูกโจมตีหรือโดนอุบายจนเสียทหารและยังอยู่ในเกม",
  tactic: "หลังใช้อุบายเสร็จ",
  equip: "หลังติดตั้งอุปกรณ์ชิ้นใดก็ได้",
  plan: "หลังใช้อุบายเสร็จหรือติดตั้งอุปกรณ์",
  start: "ตอนจั่วไพ่ต้นเทิร์นของคุณ",
  end: "เมื่อจบเทิร์นของคุณ",
  sacrificeDraw: "เมื่อสละทหารเพื่อจั่วไพ่",
};

const timing = { turn: "1 ครั้งต่อเทิร์น", round: "1 ครั้งต่อรอบ", game: "1 ครั้งต่อเกม" };
const rewards = {
  draw: count => "จั่วเพิ่ม " + count + " ใบ",
  heal: count => "ได้ทหารคืน " + count + " นาย",
  healOrDraw: count => "ได้ทหารคืน " + count + " นาย ถ้าทหารเต็มให้จั่วแทน " + count + " ใบ",
  convert: () => "",
};

const originals = {
  assault: [
    ["เอลิอุส", "firstAttack"], ["วาเลเรีย", "attackBlocked"], ["รูฟุส", "shieldAttack"],
    ["อ็อกตาเวีย", "attackHit"], ["มาร์คุส", "firstAttack"], ["ออเรเลีย", "attackHit"],
    ["คัสซิอุส", "sacrificeAttack"], ["ฟาเบีย", "shieldAttack"],
  ],
  guard: [
    ["ลิเวีย", "guardDraw"], ["ไททุส", "guardRecover"], ["คอร์เนเลีย", "guardReserve"],
    ["เดซิมุส", "recover"], ["ปอร์เชีย", "lossDraw"], ["เซอร์วิอุส", "lossDraw"],
    ["อันโตเนีย", "guardRecover"], ["อัปปิอุส", "guardDraw"],
  ],
  tactic: [
    ["ซาบีนา", "tacticDraw"], ["ฟลาวิอุส", "firstPlan"], ["จูเลีย", "tacticDraw"],
    ["ซุลพิเซีย", "equipDraw"], ["กายอุส", "leanTactic"], ["เวสตา", "planRecover"],
    ["ลูคิอุส", "firstPlan"], ["คลอเดีย", "equipDraw"],
  ],
  supply: [
    ["เอมิเลีย", "startDraw"], ["เนอร์วา", "endDraw"], ["คาเอเลีย", "firstDraw"],
    ["วารุส", "sacrificeDraw"], ["อ็อกตาวิอุส", "stash"], ["จูเนีย", "endDraw"],
  ],
};

const groupSkills = {
  assault: ["firstAttack", "attackHit", "shieldAttack", "attackBlocked", "sacrificeAttack"],
  guard: ["guardDraw", "lossDraw", "guardReserve", "guardRecover", "recover"],
  tactic: ["firstPlan", "tacticDraw", "equipDraw", "leanTactic", "planRecover"],
  supply: ["startDraw", "firstDraw", "endDraw", "stash", "sacrificeDraw"],
};

const names = [
  "อัลบินา", "อะกริปปา", "ไกอา", "ฮาดริอานุส", "อาเดรีย", "อาเวียนุส", "ไอเลีย", "บรูตุส",
  "อีเลนา", "คาลวุส", "เฟลิเซีย", "อิกนาติอุส", "มารีอา", "ลิเวียนุส", "พรีมา", "เรมัส",
  "เซเวรา", "เซปติมุส", "แตร์เตีย", "ทูลลิอุส", "ซิลเวีย", "ซุลปิกิอุส", "มาร์เซีย", "วิกเตอร์",
  "พริสกา", "วิเทลลิอุส", "ซิลานา", "จูเลียนุส",
];

function makeGeneral(group, index, name, skillId) {
  const id = group.base + index + 1;
  const { name: skill, event, limit, reward, count, handMax } = generalSkills[skillId];
  const handCheck = handMax === undefined ? "" : " ถ้ามีไพ่ในมือไม่เกิน " + handMax + " ใบ"
    + (event === "start" ? " ก่อนจั่ว" : "");
  const outcome = rewards[reward](count);
  return {
    id, name, group: group.key, groupName: group.label, troops: 4,
    skill, effect: "general-" + id, skillId,
    text: triggers[event] + handCheck + (outcome ? " " + outcome : "") + " · " + timing[limit],
  };
}

export const generals = generalGroups.flatMap(group => {
  const first = originals[group.key];
  const skills = groupSkills[group.key];
  return Array.from({ length: group.count }, (_, index) => {
    const offset = index - first.length;
    const [name, skillId] = first[index] ?? [names[offset] + " " + group.family, skills[offset % skills.length]];
    return makeGeneral(group, index, name, skillId);
  });
});

export const generalById = new Map(generals.map(general => [general.id, general]));
