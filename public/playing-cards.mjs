export const cards = {
  sword: { name: "ดาบกลาดิอุส", type: "attack", count: 28, icon: "⚔", text: "โจมตีคู่แข่ง 1 คน หากไม่ป้องกัน จะเสียทหาร 1 นาย" },
  shield: { name: "โล่ทหารโรมัน", type: "guard", count: 19, icon: "⛨", text: "กันการโจมตีที่เข้ามา 1 ครั้ง" },
  supply: { name: "ส่งเสบียง", type: "tactic", count: 4, icon: "✦", text: "จั่วไพ่เพิ่ม 2 ใบ" },
  disrupt: { name: "ตัดเสบียง", type: "tactic", count: 4, icon: "✕", text: "เลือกคู่แข่ง 1 คน แล้วสุ่มทิ้งไพ่ในมือของเขา 1 ใบ", target: true, requiresHand: true },
  reserve: { name: "ทหารสำรอง", type: "tactic", count: 4, icon: "✚", text: "เพิ่มทหารของตัวเอง 1 นาย สูงสุด 4 นาย" },
  ambush: { name: "จู่โจมฉับพลัน", type: "tactic", count: 1, icon: "↯", text: "ใช้สิทธิ์อุบายเพื่อโจมตีคู่แข่ง 1 คน เป้าหมายใช้โล่กันได้", target: true },
  storm: { name: "พายุอสนี", type: "tactic", count: 1, icon: "ϟ", text: "ต้นเทิร์นถัดไปของคู่แข่ง ระบบใช้โล่จากมือให้ 1 ใบ ถ้าไม่มีโล่จะเสียทหาร 1 นาย", target: true, delayed: true },
  feast: { name: "งานเลี้ยงลวง", type: "tactic", count: 1, icon: "◈", text: "คู่แข่งเสียสิทธิ์อุบายในเทิร์นถัดไป", target: true, delayed: true },
  blockade: { name: "ปิดทางเสบียง", type: "tactic", count: 1, icon: "▣", text: "คู่แข่งข้ามการจั่วไพ่ตอนเริ่มเทิร์นถัดไป", target: true, delayed: true },
  steal: { name: "ชิงสัมภาระ", type: "tactic", count: 2, icon: "✥", text: "สุ่มหยิบไพ่จากมือคู่แข่ง 1 ใบมาไว้ในมือคุณ", target: true, requiresHand: true },
  fire: { name: "แผนเพลิง", type: "tactic", count: 1, icon: "☀", text: "สุ่มทิ้งไพ่ในมือคุณอีก 1 ใบ คู่แข่งเสียทหาร 1 นายทันที", target: true },
  chains: { name: "โซ่สกัดทัพ", type: "tactic", count: 1, icon: "⛓", text: "คู่แข่งสละทหารไม่ได้ในเทิร์นถัดไป", target: true, delayed: true },
  borrow: { name: "ยืมดาบ", type: "tactic", count: 1, icon: "†", text: "หยิบดาบ 1 ใบจากมือคู่แข่ง ถ้าเขาไม่มีดาบ ให้คุณจั่ว 1 ใบ", target: true },
  volley: { name: "ฝนศร", type: "tactic", count: 2, icon: "➶", text: "โจมตีคู่แข่งที่เลือกและสุ่มคู่แข่งอีก 1 คนถ้ามี แต่ละคนใช้โล่กันได้", target: true },
  duel: { name: "ท้าดวล", type: "tactic", count: 2, icon: "✧", text: "คู่แข่งต้องทิ้งไพ่ดาบ 1 ใบ หรือเสียทหาร 1 นาย", target: true },
};

export function counterKind(source) {
  return source === "duel" ? "sword" : "shield";
}

export function targetReason(kind, target) {
  const def = cards[kind];
  if (def.requiresHand && !target.handCount) return "เป้าหมายไม่มีไพ่ในมือ";
  if (def.delayed && target.delayed?.includes(kind)) return "เป้าหมายมีไพ่ใบนี้รอทำงานอยู่แล้ว";
  return "";
}
