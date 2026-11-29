# Roman Kingdom War

เกมการ์ดภาษาไทยสำหรับ 3–10 คน ตามกติกา 0.3 ที่อยู่ในโฟลเดอร์แม่

## เปิดลองบน Windows

ดับเบิลคลิก `Play.cmd` เพื่อเปิดเกมในเบราว์เซอร์ ต้องมี Node.js 22.13 ขึ้นไป กด **ลองเล่นกับบอต** ในหน้าแรก กด **เริ่มเกม** ที่ห้องรอ แล้วเลือกแม่ทัพ เปิดหน้าต่างคำสั่งค้างไว้ระหว่างเล่น ปิดหน้าต่างนั้นเมื่อต้องการปิดเกม

ใช้ `node server.mjs` เพื่อเปิดผ่านเทอร์มินัล แล้วเข้า `http://127.0.0.1:4173` เซิร์ฟเวอร์ในเครื่องใช้ SQLite และเก็บห้องไว้ใน `.runtime` ห้องที่ไม่มีการเปลี่ยนแปลงเกิน 48 ชั่วโมงจะหมดอายุ

## เล่นกับเพื่อนใน Wi-Fi เดียวกัน

เปิด `Play.cmd --lan` จาก Command Prompt ให้เพื่อนเข้า `http://<IP-ของเครื่องเจ้าของห้อง>:4173` และกรอกรหัสห้องเดียวกัน ใช้ผลจาก `ipconfig` เพื่อหา IPv4 ของ Wi-Fi เจ้าของห้อง ถ้า Windows ถามสิทธิ์เครือข่าย ให้เลือกว่าอนุญาตเฉพาะเครือข่ายส่วนตัวที่ใช้อยู่หรือไม่

หากเล่นบน Sites แบบเจ้าของเท่านั้น ผู้เล่นอื่นต้องใช้เครือข่ายในเครื่องตามขั้นตอนข้างต้น หรือใช้เว็บที่มีสิทธิ์เข้าถึงสำหรับกลุ่มผู้เล่นนั้น

## รายละเอียดในต้นแบบ

- สุ่มแม่ทัพคนละ 2 ตัวจาก 30 ตัว ตัวเลือกข้ามผู้เล่นไม่ซ้ำกัน แม่ทัพ 4 ตัวในเอกสารใช้สกิลที่กำหนด ส่วนอีก 26 ตัวใช้สกิลทดลอง รวมสกิล 8 แบบ
- กองจั่วมี 85 ใบจาก 28 แบบ ไพ่จู่โจมฉับพลัน ฝนศร และท้าดวลใช้สิทธิ์อุบายแยกจากสิทธิ์โจมตีปกติ ฝนศรให้เป้าหมายตอบทีละคนและท้าดวลใช้ดาบตอบ
- อุบายหน่วงเวลาวางไว้ที่กองของคู่แข่งและเริ่มทำงานในเทิร์นถัดไปของกองนั้น วางอุบายชนิดเดียวกันซ้ำที่กองเดียวกันในขณะที่ไพ่เดิมยังรอทำงานไม่ได้
- ไพ่ 13 แบบที่เพิ่มเป็นอาวุธ 12 แบบและรถเสบียงไม้ 1 แบบ กองทัพติดอุปกรณ์ได้ 1 ชิ้น ใช้สิทธิ์อุบายเมื่อติดตั้ง และนำชิ้นเดิมลงกองทิ้งเมื่อติดตั้งชิ้นใหม่
- เลือกแม่ทัพภายใน 45 วินาที ระบบเลือกใบแรกให้เมื่อหมดเวลา ห้องซ้อมเริ่มด้วยบอต 2 ตัวและเพิ่มได้ถึง 9 ตัว
- เวลาต่อเทิร์น 15 วินาที หยุดนับชั่วคราวเมื่อรอเป้าหมายตอบ 5 วินาที ผู้เล่นกลับเข้าที่นั่งเดิมได้จากเบราว์เซอร์เดิม

## การตรวจสอบ

รัน `node --test lib/game.test.mjs` เพื่อตรวจการจั่ว การเลือกแม่ทัพ สิทธิ์โจมตีและอุบาย การป้องกัน การสละทหาร และการจบเกม


## ภาพหน้าไพ่

ภาพประกอบหกใบสร้างด้วย ImageGen ในตัว แล้วแยกเป็นไฟล์ใน `public/card-art`

> Create an original artwork contact sheet of six separate square illustrations in a perfectly aligned 3-column by 2-row edge-to-edge grid, overall aspect ratio 3:2 landscape. The cells are equally sized, with no gutters, borders, captions, words, ranks, emblems, card frames or UI. Distinct art fills each square edge to edge, no overlapping or merging between tiles. These are illustrations of objects and scenes for a Thai Roman tabletop card game. Use a unified mature neoclassical oil-and-engraving style, richly detailed materials, chiaroscuro and balanced warm aged tones. Hero subject within center 70 percent of every tile so it survives cropping. Exact left-to-right top row: (1) a single polished Roman gladius short sword angled diagonally over folded oxblood linen and rough stone, warm red light; (2) a Roman rectangular red scutum shield with bronze boss, face shown three-quarter view against dusky blue-green arched masonry; (3) rations arriving, wheat heads, tied linen grain bags, wicker basket and terracotta amphorae, warm amber light. Exact left-to-right bottom row: (4) disrupted supplies, a tipped wooden crate spilling grain next to a broken clay amphora on stone, dark amber; (5) reserve troops symbolized by three Roman bronze helmets lined up on a wooden camp bench under warm evening light; (6) surprise advance, a Roman standard and indistinct legionary silhouettes emerging behind a stone arch into torchlit fog, smoky vermilion and ochre, no combat. No modern elements, no gore, no injuries. Original visual design.

### พรอมป์ของไพ่ที่เพิ่ม

> Original nine square illustrations for a Thai Roman tabletop card game, EXACT edge-to-edge 3-column by 3-row evenly divided square contact sheet. No white gutters, borders, words, letters, card UI, rank symbols or logos. Keep illustrations visibly independent and center each subject, with useful details in central 75%. Match rich neoclassical oil painting with lightly engraved materials, aged bronze, muted earth tones, strong chiaroscuro, the warm lighting of an antique Roman card deck. Row 1 left to right: (1) violet-white lightning above a distant Roman military camp and storm clouds, tents unoccupied in foreground; (2) extravagant ancient Roman banquet table with grapes, terracotta cups and oil lamps, no people, no alcohol emphasis; (3) blocked Roman mountain supply road with stationary empty wagon and stacked timber viewed from distance. Row 2 left to right: (4) anonymous gloved hand quietly lifting a small leather satchel from a Roman wooden bench, no people or threat; (5) bright amber firelight reflected off stone and silhouettes of empty camp tents in the distance, no harmed people, no procedural details; (6) several heavy iron chains across an old Roman gate, blue-green stone. Row 3 left to right: (7) a Roman short sword in sheath being handed between two armored hands, no faces; (8) a distant cluster of arrows arcing through the sky above vacant ramparts at dawn, no impact or injured people; (9) two bronze gladii crossed as a symbolic still life on a circular mosaic arena floor. No gore, no injury, no violence involving real people.

### พรอมป์ภาพอุปกรณ์

ภาพอุปกรณ์ 13 แบบสร้างด้วย ImageGen ในตัวและเก็บที่ `public/card-art`

> Original illustration contact sheet for a fantasy Roman tabletop card game. Exact evenly aligned square cells edge-to-edge; no gutter, blank divider, captions, symbols, watermark, lettering, suits, game UI or card frame. Each distinct still life fits in the central 75 percent of its own cell, shown as a stylized museum artifact or game prop. Neoclassical oil painting, rich antique bronze, cool steel, aged warm tone, chiaroscuro, consistent with a premium game deck. No people, combat, blood or injury. Reference only broad Roman era art direction. Overall 3:2 landscape, exactly 3 columns by 2 rows. Row 1: (1) decorative short sword with bluish metallic light on blue slate and a thin frost motif; (2) parade sword with eagle pommel on burgundy legion cloth, muted gold; (3) ceremonial three-pronged spearhead above a terracotta mosaic and coiled red cord. Row 2: (4) antique recurved bow with carved bronze accents propped near neutral stone; (5) stylized ancient crossbow object with simple dark wood and bronze ornament, display-only, no parts diagram; (6) elegant bronze-capped glaive with sweeping curved blade on moss-green fabric.

> Original illustration contact sheet for a fantasy Roman tabletop card game. Exact evenly aligned square cells edge-to-edge; no gutter, blank divider, captions, symbols, watermark, lettering, suits, game UI or card frame. Each distinct still life fits in the central 75 percent of its own cell, shown as a stylized museum artifact or game prop. Neoclassical oil painting, rich antique bronze, cool steel, aged warm tone, chiaroscuro, consistent with a premium game deck. No people, combat, blood or injury. Reference only broad Roman era art direction. Overall 4:2 landscape, exactly 4 columns by 2 rows. Row 1: (1) ceremonial spear with twisting raincloud motif, blue-gray stone and cool silver; (2) sculptural bearded axe above fractured gray stone, oxblood cloth; (3) long ceremonial spear with a carved eagle ornament, against purple-blue velvet; (4) pair of distinct short Roman swords with matching dark bronze handles on a crimson display cloth. Row 2: (5) dark blue steel parade blade with restrained gold guard on lightly patterned blue cloth; (6) ornate Roman-style ivory and umber feather command fan on warm marble, peaceful still life; (7) empty Roman wooden supply wagon with wrapped cargo under sunlit stone arch; (8) muted Roman masonry study, spare cell.
