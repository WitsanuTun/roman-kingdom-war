export const cards = {
  sword: { name: "ดาบกลาดิอุส", type: "attack", count: 33, icon: "⚔", text: "โจมตี 1 ครั้ง เป้าหมายใช้โล่ป้องกันได้" },
  shield: { name: "โล่ทหารโรมัน", type: "guard", count: 21, icon: "⛨", text: "ป้องกันการโจมตีที่เข้ามา 1 ครั้ง" },
  supply: { name: "ส่งเสบียง", type: "tactic", count: 5, icon: "✦", text: "จั่วไพ่เพิ่ม 2 ใบ" },
  disrupt: { name: "ตัดเสบียง", type: "tactic", count: 5, icon: "✕", text: "สุ่มทิ้งไพ่ในมือของคู่แข่ง 1 ใบ", target: true },
  reserve: { name: "ทหารสำรอง", type: "tactic", count: 5, icon: "✚", text: "เพิ่มทหารตัวเอง 1 นาย สูงสุด 4 นาย" },
  ambush: { name: "จู่โจมฉับพลัน", type: "tactic", count: 3, icon: "↯", text: "โจมตีโดยใช้สิทธิ์อุบาย เป้าหมายใช้โล่ป้องกันได้", target: true },
};

const skills = [
  ["hit", "ไล่ตี", "เมื่อโจมตีด้วยไพ่จนเป้าหมายเสียทหาร จั่ว 1 ใบ", "⚔"],
  ["block", "แนวโล่", "ครั้งแรกที่ใช้ไพ่ป้องกันสำเร็จในแต่ละรอบ จั่ว 1 ใบ", "⛨"],
  ["convert", "โล่บุก", "ใช้ไพ่ป้องกันแทนไพ่โจมตีในเทิร์นของตัวเองได้", "◇"],
  ["tactic", "กลศึก", "หลังใช้งานไพ่อุบายจากมือและคิดผลเสร็จ จั่ว 1 ใบ", "✦"],
  ["opening", "เดินทัพ", "เมื่อเริ่มเทิร์นแรกของตัวเอง จั่วเพิ่ม 1 ใบ", "✺"],
  ["resolve", "ยืนหยัด", "ครั้งแรกที่โดนโจมตีจนเหลือทหาร 1 นาย จั่ว 1 ใบ", "✹"],
  ["reinforce", "กองหนุน", "หลังใช้ไพ่ทหารสำรอง จั่ว 1 ใบ", "✚"],
  ["forage", "เสบียงแนวหน้า", "หลังสละทหารเพื่อจั่วไพ่ จั่วเพิ่มอีก 1 ใบ", "◆"],
];

const names = [
  "วาเลริอุส", "ลิเวีย", "รูฟุส", "ซาบีนา", "มาร์คุส", "ออเรเลีย",
  "คัสซิอุส", "ฟาเบีย", "ลูคิอุส", "คลอเดีย", "ไททุส", "คอร์เนเลีย",
  "ฟลาวิอุส", "ปอร์เชีย", "เดซิมุส", "จูเลีย", "เซอร์วิอุส", "อันโตเนีย",
  "อัปปิอุส", "โอคตาเวีย", "กายอุส", "เวสตา", "เซปติมุส", "ฟลาเวีย",
  "วารุส", "เซซิเลีย", "พับลิอุส", "คาเอเลีย", "ไกอา", "เนอร์วา",
];

export const commanders = names.map((name, index) => {
  const [effect, skill, text, icon] = skills[index % skills.length];
  return { id: index + 1, name, effect, skill, text, icon };
});

export const commanderById = id => commanders[id - 1];

export function createDeck() {
  return Object.entries(cards).flatMap(([kind, card]) =>
    Array.from({ length: card.count }, (_, index) => ({ id: kind + "-" + index, kind })),
  );
}

