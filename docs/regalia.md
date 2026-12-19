# 列国换装图集

内置 ImageGen 生成一张透明底角色原画。保留原版诸侯和士兵，取原画第 2 至 9 格，按行整理到 [regalia.png](../public/regalia.png)。图集为 4 列 2 行，每格 288 × 288。网页标签页使用同一张原画的虎符神将，见 [tiger.png](../public/tiger.png)。

皮肤的存档 ID 和解锁条件在 [cosmetics.js](../src/data/cosmetics.js) 中。换图时保留脸部的青蓝色，[mascots.js](../src/ui/mascots.js) 会将它替换成玩家的国色。装扮在战斗中只影响外观。

| 帧 | 存档 ID | 名称 |
| --- | --- | --- |
| 0 | bronze | 青铜战将 |
| 1 | jade | 碧玉莲华 |
| 2 | lacquer | 赤翎先锋 |
| 3 | pottery | 大秦锐士 |
| 4 | mirror | 月宫玉兔 |
| 5 | goldcake | 招财进宝 |
| 6 | silk | 凤舞九天 |
| 7 | tally | 虎符神将 |

## 原画提示词

```text
Use case: stylized-concept
Asset type: transparent character costume atlas for an original Chinese Warring States chibi mobile strategy game.
Create ONE square sprite sheet with exactly NINE different collectible warrior-ball sprites, arranged in an exact 3 columns by 3 rows regular grid, equal square cells. NO grid lines, captions, letters or symbols. Each icon an individually isolated and perfectly centered cutout inside its own cell, separated by ample transparent space. All nine characters have the EXACT SAME round, glossy SKY BLUE ball face, like a plump squishy dumpling with two big expressive black shiny eyes, a cute tiny smiling mouth and pink cheeks, distinct playful brave expressions. Front view. ONLY a ball with headgear. No hands, no limbs, no necks, no torso. Make every blue ball almost the same size and round proportions. The saturated cyan-blue face is for faction swapping in-game; the headgear must NOT be blue. Show the whole face and silhouette. Each wears a different bold iconic fantasy Chinese headdress designed as a rare game reward. Aim for polished hand-painted 2D cel-shaded game item illustrations, vibrant rich colors, crisp broad highlights, exaggerated chunky ornate shapes, thick continuous dark plum ink outline all around each silhouette, very readable when tiny. No shadows on the floor or outside effects. Transparent background.
Ordered left to right, top to bottom:
1. simple recruit, small white cloth bandana with a knot on right.
2. ornate dark oxidized bronze war helmet with large curled ram horns and golden spiral trim.
3. translucent emerald jade lotus crown with large jade petals and a round white pearl.
4. crimson Chinese opera warrior helmet, fiery red lacquer and black with two swept red feathers and ornate gold accents.
5. cute terracotta warrior cap, burnt clay plates and a tied high black topknot.
6. moon goddess, silvery white rabbit ears headdress with gold crescent moon and pearl decorations.
7. rich god of fortune, red festival official hat with shining oversized gold ingot and red jewels.
8. lavish purple and pink phoenix diadem with sweeping violet wing shapes and hanging golden beads.
9. MOST heroic legendary divine tiger general, huge golden tiger hood with black tiger stripes, furry white cheeks, triangular ears, big fierce tiger eyes on the hood and paired white fangs framing the cute round blue face, bright ruby jewel.
Ensure all 9 icons are fully visible without touching in precise 3x3 layout.
```
