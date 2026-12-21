// 题材文案与配色。题材已定为战国（2026-12-09），奇幻题材已删除。

// 选国、国旗、战场与战报共用国色，地图底图另用浅色。
const colors = {
  qi:0x3de698, wei:0xb777ed, han:0xffda24, zhao:0xff9125, yan:0x31c7f8, chu:0xff5550,
  qin:0x578ceb, zhongshan:0xc7844f, song:0xfb8063, lu:0xff77ba, zhou:0xbada36,
};
export const tint = k => colors[k.id] ?? k.color;

export const THEMES = {
  warring: {
    sea: [128, 166, 160],
    seaShallow: [170, 198, 186],
    land: [233, 218, 182],
    border: [72, 50, 30],
    neutral: 0xb3a78c,
    panel: 0x241a12,
    accent: '#f3e3b5',
    skills: { fire: '火攻' },
    skillTips: { fire: '烧掉目标一半兵力，6 秒不产兵' },
    gold: '金',
    win: '一统天下',
    lose: '国破家亡',
    typeNames: { capital: '都城', city: '城池', pass: '关隘', granary: '粮仓' },
    badges: { capital: '都', pass: '关', granary: '仓' },
  },
};
