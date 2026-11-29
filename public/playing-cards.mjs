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
  steal: { name: "ชิงสัมภาระ", type: "tactic", count: 2, icon: "✥", text: "เลือกไพ่คว่ำจากมือคู่แข่ง 1 ใบ หรือกดสุ่ม เพื่อนำไพ่เข้ามือคุณ", target: true, requiresHand: true },
  fire: { name: "แผนเพลิง", type: "tactic", count: 1, icon: "☀", text: "สุ่มทิ้งไพ่ในมือคุณอีก 1 ใบ คู่แข่งเสียทหาร 1 นายทันที", target: true },
  chains: { name: "โซ่สกัดทัพ", type: "tactic", count: 1, icon: "⛓", text: "คู่แข่งสละทหารไม่ได้ในเทิร์นถัดไป", target: true, delayed: true },
  borrow: { name: "ยืมดาบ", type: "tactic", count: 1, icon: "†", text: "หยิบดาบ 1 ใบจากมือคู่แข่ง ถ้าเขาไม่มีดาบ ให้คุณจั่ว 1 ใบ", target: true },
  volley: { name: "ฝนศร", type: "tactic", count: 2, icon: "➶", text: "โจมตีคู่แข่งที่เลือกและสุ่มคู่แข่งอีก 1 คนถ้ามี แต่ละคนใช้โล่กันได้", target: true },
  duel: { name: "ท้าดวล", type: "tactic", count: 2, icon: "✧", text: "คู่แข่งต้องทิ้งไพ่ดาบ 1 ใบ หรือเสียทหาร 1 นาย", target: true },
  frost: { name: "ดาบเหมันต์", type: "equipment", count: 1, icon: "❄", text: "เมื่อโจมตีปกติสำเร็จ ให้คู่แข่งสุ่มทิ้งไพ่ 1 ใบแทนเสียทหาร ถ้ามือว่างจะเสียทหารตามปกติ" },
  cohort: { name: "ดาบกองร้อย", type: "equipment", count: 1, icon: "⚑", text: "จั่ว 1 ใบเมื่อใช้ไพ่โจมตีปกติหลังเล่นไพ่อุบายในเทิร์นเดียวกัน" },
  trident: { name: "ตรีศูลสนาม", type: "equipment", count: 1, icon: "♆", text: "ถ้าโจมตีปกติสำเร็จใส่คู่แข่งที่มีทหารครบ 4 นาย ให้จั่ว 1 ใบ" },
  bow: { name: "ธนูทหารพราน", type: "equipment", count: 1, icon: "➶", text: "ถ้าโจมตีปกติสำเร็จ ให้ถอดอุปกรณ์ของคู่แข่งลงกองทิ้ง" },
  crossbow: { name: "หน้าไม้ค่าย", type: "equipment", count: 1, icon: "✦", text: "ใช้ไพ่โจมตีปกติได้สูงสุด 2 ครั้งในเทิร์นเดียวกัน" },
  glaive: { name: "ง้าวแหวกโล่", type: "equipment", count: 1, icon: "◈", text: "ถ้าการโจมตีปกติครั้งแรกถูกกันด้วยโล่ ใช้ไพ่โจมตีปกติได้อีก 1 ครั้ง" },
  rainSpear: { name: "หอกพิรุณ", type: "equipment", count: 1, icon: "◆", text: "เมื่อเล่นไพ่โจมตีปกติจนมือว่าง จั่ว 1 ใบทันที" },
  axe: { name: "ขวานทลายแนว", type: "equipment", count: 1, icon: "✕", text: "เมื่อคู่แข่งใช้โล่กันการโจมตีปกติของคุณ เขาสุ่มทิ้งไพ่ในมือเพิ่ม 1 ใบถ้ามี" },
  eagle: { name: "หอกอินทรี", type: "equipment", count: 1, icon: "✧", text: "ถ้าใช้ไพ่โจมตีปกติเป็นใบสุดท้ายในมือ ระบบสุ่มโจมตีคู่แข่งอีก 1 คนถ้ามี เขาใช้โล่กันได้" },
  twin: { name: "ดาบคู่โรมัน", type: "equipment", count: 1, icon: "⚔", text: "ถ้าโจมตีปกติสำเร็จใส่คู่แข่งที่มีไพ่ในมือมากกว่าคุณ ให้จั่ว 1 ใบ" },
  blueSteel: { name: "ดาบเหล็กคราม", type: "equipment", count: 1, icon: "✦", text: "ถ้าโจมตีปกติสำเร็จใส่คู่แข่งที่ติดอุปกรณ์ เขาสุ่มทิ้งไพ่ในมือเพิ่ม 1 ใบถ้ามี" },
  fan: { name: "พัดบัญชาการ", type: "equipment", count: 1, icon: "✺", text: "หลังใช้จู่โจมฉับพลัน ฝนศร หรือท้าดวลและคิดผลครบ ให้จั่ว 1 ใบ" },
  cart: { name: "รถเสบียงไม้", type: "equipment", support: true, count: 1, icon: "◧", text: "เมื่อเริ่มเทิร์น ถ้าในมือมีไพ่ไม่เกิน 2 ใบ ให้จั่วเพิ่ม 1 ใบ" },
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
