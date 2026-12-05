// OpenScoreFlow Studio v29.1.0 Open-Source 4-Track DAW Console & Offline Audio Mixing Engine
// Pure JS Web Audio + Offline DSP (MIT / Apache-2.0 compatible, zero GPL / CC-BY-NC dependencies)
// Features: 4-Track Vertical DAW Console (Video / BGM / Synth / Metro + Master), Multi-Tag Maximum Compatibility Instrument Profiles,
// 6-Node Pro-Q Style Visual EQ (24dB/oct HPF/LPF + 4 Parametric Bands), 16-Band Dynamic/Static Trackspacer Sidechain,
// Noise Gate & Spectral Denoise, Safe Compressor, 5-Space Procedural Stereo IR Reverb, BPM-Synced Ping-Pong Delay,
// Reorderable Per-Track FX Chain, Composable Lazy Preset Builder, Instant A/B Bypass, -14 LUFS & -1 dBTP Limiter.
(function initMixMasterEngine(globalScope) {
  const TRACKSPACER_BANDS = [
    60, 90, 130, 180, 250, 350, 500, 700,
    1000, 1400, 2000, 2800, 4000, 5600, 8000, 12000
  ];

  const TRACK_IDS = ['video', 'bgm', 'synth', 'metro'];
  const CHANNEL_IDS = ['video', 'bgm', 'synth', 'metro', 'master'];
  const MASTER_MODULE_ORDER = ['hpf_eq', 'tone_eq', 'comp', 'exciter', 'chorus', 'reverb', 'delay', 'denoise'];

  const TRACK_META = {
    video: { id: 'video', name: '原片演奏', short: '原片', color: '#0071E3', defaultTags: ['fingerstyle_guitar'] },
    bgm: { id: 'bgm', name: 'BGM 伴奏', short: '伴奏', color: '#10B981', defaultTags: ['backing_mix'] },
    synth: { id: 'synth', name: '乐谱合成', short: '合成', color: '#6366F1', defaultTags: ['fingerstyle_guitar'] },
    metro: { id: 'metro', name: '节拍器', short: '节拍', color: '#F59E0B', defaultTags: ['metronome'] }
  };
  const CHANNEL_META = {
    ...TRACK_META,
    master: { id: 'master', name: '母带总线', short: '总线', color: '#0F172A', isBus: true, defaultTags: ['backing_mix'] }
  };

  const DEFAULT_MODULE_ORDER = ['denoise', 'hpf_eq', 'tone_eq', 'transient', 'trackspacer', 'comp', 'exciter', 'chorus', 'reverb', 'delay'];

  const PLUGIN_CATEGORIES = [
    { id: 'eq', label: '均衡 EQ', desc: '精准滤波、黑洞陷波与模拟润色', mods: ['hpf_eq', 'tone_eq'] },
    { id: 'dynamics', label: '动态控制', desc: '降噪门、拨片瞬态、稳态压缩与频谱避让', mods: ['denoise', 'transient', 'comp', 'trackspacer'] },
    { id: 'color', label: '谐波与宽度', desc: '电子管激励、磁带质感与立体声合唱', mods: ['exciter', 'chorus'] },
    { id: 'space', label: '空间效果', desc: '自然声场混响与 BPM 节拍回声', mods: ['reverb', 'delay'] }
  ];

  const PROQ_SLOPES = [6, 12, 18, 24, 36, 48];
  const PROQ_BAND_TYPES = [
    { id: 'peaking', label: '钟形 Bell', short: '钟形' },
    { id: 'notch', label: '陷波(黑洞深切)', short: '陷波' },
    { id: 'lowshelf', label: '低架 Shelf', short: '低架' },
    { id: 'highshelf', label: '高架 Shelf', short: '高架' },
    { id: 'tilt', label: '倾斜 Tilt', short: '倾斜' },
    { id: 'bandpass', label: '带通 Band', short: '带通' }
  ];

  const BUTTERWORTH_STAGES = {
    6:  [{ order: 1, q: 0.5 }],
    12: [{ order: 2, q: 0.7071068 }],
    18: [{ order: 1, q: 0.5 }, { order: 2, q: 1.0 }],
    24: [{ order: 2, q: 0.5411961 }, { order: 2, q: 1.3065630 }],
    36: [{ order: 2, q: 0.5176381 }, { order: 2, q: 0.7071068 }, { order: 2, q: 1.9318517 }],
    48: [{ order: 2, q: 0.5097956 }, { order: 2, q: 0.6013449 }, { order: 2, q: 0.8999762 }, { order: 2, q: 2.5629154 }]
  };
  function normalizeProQSlope(slope) {
    const v = Number(slope);
    return PROQ_SLOPES.includes(v) ? v : 24;
  }
  function normalizeProQBandType(tp, fallback = 'peaking') {
    const allowed = ['peaking', 'notch', 'lowshelf', 'highshelf', 'tilt', 'bandpass'];
    return allowed.includes(tp) ? tp : fallback;
  }

  const MODULE_META = {
    denoise: { id: 'denoise', category: 'dynamics', name: '噪音门 & 去噪', short: '去噪门', sub: '噪音门限拦截环境底噪 + 平滑谱减法降噪' },
    hpf_eq: { id: 'hpf_eq', category: 'eq', name: 'Pro-Q 参量均衡', short: 'Pro-Q', sub: '6–48dB/oct 低高切 + 钟形/黑洞陷波/倾斜/带通可视化 EQ' },
    tone_eq: { id: 'tone_eq', category: 'eq', name: '模拟润色 EQ', short: '润色EQ', sub: '温润低频 + 琴体中频 + 丝滑空气高频三旋钮润色' },
    transient: { id: 'transient', category: 'dynamics', name: '瞬态塑形器', short: '瞬态', sub: '独立调节拨片起音冲击与琴弦延音尾韵，吉他/钢琴/鼓利器' },
    trackspacer: { id: 'trackspacer', category: 'dynamics', name: '伴奏频谱避让', short: '频谱避让', sub: '16段动态/静态侧链，自动为主音轨让出频段空间' },
    comp: { id: 'comp', category: 'dynamics', name: '防翻车压缩', short: '压缩', sub: '软拐点自动补偿电平，压住爆音并稳住动态' },
    exciter: { id: 'exciter', category: 'color', name: '谐波激励 & 饱和', short: '谐波激励', sub: '电子管温暖偶次谐波 / 磁带紧实 / 高频空气感提亮' },
    chorus: { id: 'chorus', category: 'color', name: '立体声合唱 & 加宽', short: '合唱加宽', sub: '清透吉他/电钢双声道合唱 + 低频单声道保护声场加宽' },
    reverb: { id: 'reverb', category: 'space', name: '立体声混响', short: '混响', sub: '5种零版权算法空间，按乐器自动匹配自然混响' },
    delay: { id: 'delay', category: 'space', name: '空间延迟 (Delay)', short: '延迟', sub: 'BPM 节拍同步立体声/乒乓回声，带高频阻尼' }
  };

  const INSTRUMENT_TAGS = {
    fingerstyle_guitar: {
      id: 'fingerstyle_guitar', label: '指弹吉他',
      hpfHz: 80, lpfHz: 16500,
      eq: [
        { freqHz: 120, gainDb: -0.8, q: 1.0 },
        { freqHz: 380, gainDb: -1.2, q: 1.2 },
        { freqHz: 2600, gainDb: 1.4, q: 1.0 },
        { freqHz: 8800, gainDb: 1.6, q: 0.8 }
      ],
      comp: { preset: 'punch', amount: 38 },
      reverb: { preset: 'warm_hall', mix: 0.20, decay: 1.45 },
      delay: { subdiv: 'dotted_8', mix: 0.10, feedback: 0.22, pingPong: true, dampHz: 4200 }
    },
    strum_guitar: {
      id: 'strum_guitar', label: '扫弦吉他',
      hpfHz: 100, lpfHz: 15500,
      eq: [
        { freqHz: 150, gainDb: -1.4, q: 1.0 },
        { freqHz: 450, gainDb: -1.2, q: 1.2 },
        { freqHz: 3200, gainDb: 1.2, q: 1.1 },
        { freqHz: 9200, gainDb: 1.4, q: 0.8 }
      ],
      comp: { preset: 'gentle', amount: 42 },
      reverb: { preset: 'studio_room', mix: 0.16, decay: 0.90 },
      delay: { subdiv: 'eighth', mix: 0.08, feedback: 0.18, pingPong: true, dampHz: 4000 }
    },
    electric_guitar: {
      id: 'electric_guitar', label: '电吉他',
      hpfHz: 110, lpfHz: 9500,
      eq: [
        { freqHz: 160, gainDb: -1.4, q: 1.0 },
        { freqHz: 500, gainDb: -0.6, q: 1.1 },
        { freqHz: 2400, gainDb: 1.8, q: 1.2 },
        { freqHz: 6500, gainDb: 0.8, q: 0.9 }
      ],
      comp: { preset: 'tight', amount: 46 },
      reverb: { preset: 'livehouse', mix: 0.18, decay: 1.25 },
      delay: { subdiv: 'dotted_8', mix: 0.16, feedback: 0.28, pingPong: true, dampHz: 3600 }
    },
    vocal: {
      id: 'vocal', label: '人声',
      hpfHz: 110, lpfHz: 16500,
      eq: [
        { freqHz: 160, gainDb: -1.2, q: 1.1 },
        { freqHz: 340, gainDb: -1.5, q: 1.4 },
        { freqHz: 3000, gainDb: 1.8, q: 1.1 },
        { freqHz: 10500, gainDb: 1.6, q: 0.7 }
      ],
      comp: { preset: 'gentle', amount: 48 },
      reverb: { preset: 'plate', mix: 0.22, decay: 1.55 },
      delay: { subdiv: 'quarter', mix: 0.12, feedback: 0.22, pingPong: true, dampHz: 3800 }
    },
    piano: {
      id: 'piano', label: '钢琴',
      hpfHz: 60, lpfHz: 17500,
      eq: [
        { freqHz: 100, gainDb: -0.4, q: 1.0 },
        { freqHz: 320, gainDb: -1.0, q: 1.2 },
        { freqHz: 2400, gainDb: 1.0, q: 1.0 },
        { freqHz: 9500, gainDb: 1.4, q: 0.8 }
      ],
      comp: { preset: 'gentle', amount: 30 },
      reverb: { preset: 'warm_hall', mix: 0.24, decay: 1.75 },
      delay: { subdiv: 'quarter', mix: 0.08, feedback: 0.18, pingPong: false, dampHz: 4600 }
    },
    bass: {
      id: 'bass', label: '贝斯',
      hpfHz: 35, lpfHz: 6500,
      eq: [
        { freqHz: 75, gainDb: 1.4, q: 1.1 },
        { freqHz: 260, gainDb: -1.0, q: 1.2 },
        { freqHz: 900, gainDb: 1.2, q: 1.1 },
        { freqHz: 4000, gainDb: -0.8, q: 0.9 }
      ],
      comp: { preset: 'tight', amount: 54 },
      reverb: { preset: 'off', mix: 0, decay: 0.6 },
      delay: { subdiv: 'slapback', mix: 0, feedback: 0.1, pingPong: false, dampHz: 3000 }
    },
    drums: {
      id: 'drums', label: '架子鼓',
      hpfHz: 40, lpfHz: 17000,
      eq: [
        { freqHz: 65, gainDb: 1.4, q: 1.1 },
        { freqHz: 380, gainDb: -1.4, q: 1.3 },
        { freqHz: 3500, gainDb: 1.5, q: 1.0 },
        { freqHz: 10000, gainDb: 1.2, q: 0.8 }
      ],
      comp: { preset: 'punch', amount: 50 },
      reverb: { preset: 'studio_room', mix: 0.12, decay: 0.75 },
      delay: { subdiv: 'slapback', mix: 0, feedback: 0.1, pingPong: false, dampHz: 4000 }
    },
    backing_mix: {
      id: 'backing_mix', label: '伴奏/混合',
      hpfHz: 35, lpfHz: 18500,
      eq: [
        { freqHz: 90, gainDb: 0, q: 1.0 },
        { freqHz: 400, gainDb: 0, q: 1.0 },
        { freqHz: 2500, gainDb: 0, q: 1.0 },
        { freqHz: 9000, gainDb: 0, q: 0.8 }
      ],
      comp: { preset: 'gentle', amount: 20 },
      reverb: { preset: 'off', mix: 0, decay: 0.7 },
      delay: { subdiv: 'eighth', mix: 0, feedback: 0.15, pingPong: false, dampHz: 4500 }
    },
    metronome: {
      id: 'metronome', label: '节拍器',
      hpfHz: 120, lpfHz: 12000,
      eq: [
        { freqHz: 150, gainDb: 0, q: 1.0 },
        { freqHz: 500, gainDb: 0, q: 1.0 },
        { freqHz: 2000, gainDb: 0, q: 1.0 },
        { freqHz: 8000, gainDb: 0, q: 0.8 }
      ],
      comp: { preset: 'gentle', amount: 0 },
      reverb: { preset: 'off', mix: 0, decay: 0.5 },
      delay: { subdiv: 'slapback', mix: 0, feedback: 0, pingPong: false, dampHz: 4000 }
    }
  };

  const HPF_PRESETS = [
    { hz: 0, label: '关闭', desc: '全频段直通' },
    { hz: 50, label: '50 Hz', desc: '贝斯 / 架子鼓底鼓' },
    { hz: 80, label: '80 Hz', desc: '指弹吉他 / 钢琴' },
    { hz: 125, label: '125 Hz', desc: '弹唱人声 / 电吉他' }
  ];

  const COMP_PRESETS = {
    gentle: { id: 'gentle', label: '柔和防爆音', threshold: -18, ratio: 2.2, attack: 0.018, release: 0.18, makeup: 1.5 },
    tight: { id: 'tight', label: '紧凑稳态', threshold: -22, ratio: 3.5, attack: 0.010, release: 0.14, makeup: 3.0 },
    punch: { id: 'punch', label: '弹拨颗粒感', threshold: -20, ratio: 3.0, attack: 0.028, release: 0.12, makeup: 2.2 }
  };

  const REVERB_PRESETS = {
    off: { id: 'off', label: '纯干声', decay: 0.6, preDelayMs: 0, dampHz: 6000 },
    studio_room: { id: 'studio_room', label: '录音室小房', decay: 0.85, preDelayMs: 8, dampHz: 5200 },
    warm_hall: { id: 'warm_hall', label: '温暖音乐厅', decay: 1.85, preDelayMs: 18, dampHz: 4200 },
    plate: { id: 'plate', label: '丝滑板式', decay: 1.60, preDelayMs: 6, dampHz: 6800 },
    cathedral: { id: 'cathedral', label: '教堂大厅', decay: 2.75, preDelayMs: 26, dampHz: 3600 },
    livehouse: { id: 'livehouse', label: 'Livehouse', decay: 1.35, preDelayMs: 12, dampHz: 4800 }
  };

  const DELAY_SUBDIVS = {
    slapback: { id: 'slapback', label: '短贴片', beats: 0, fixedMs: 95 },
    eighth: { id: 'eighth', label: '1/8 拍', beats: 0.5 },
    dotted_8: { id: 'dotted_8', label: '附点 1/8', beats: 0.75 },
    quarter: { id: 'quarter', label: '1/4 拍', beats: 1.0 }
  };

  const SCENE_PRESETS = {
    acoustic_vocal: {
      id: 'acoustic_vocal',
      label: '原声弹唱',
      desc: '80Hz低切 · 伴奏中频温和避让 · 录音室小房混响',
      config: {
        hpf: { enabled: true, freqHz: 80 },
        eq: { enabled: true, lowDb: -1.0, midDb: 1.5, highDb: 2.0 },
        denoise: { enabled: true, amount: 28 },
        trackspacer: { enabled: true, mode: 'dynamic', depth: 42, focus: 'vocal' },
        comp: { enabled: true, preset: 'gentle', amount: 45 },
        reverb: { enabled: true, preset: 'studio_room', mix: 0.18, decay: 0.9 }
      }
    },
    fingerstyle: {
      id: 'fingerstyle',
      label: '指弹独奏',
      desc: '80Hz低切 · 清晰高频光泽 · 温暖音乐厅混响',
      config: {
        hpf: { enabled: true, freqHz: 80 },
        eq: { enabled: true, lowDb: 0.5, midDb: 0.5, highDb: 2.5 },
        denoise: { enabled: true, amount: 24 },
        trackspacer: { enabled: false, mode: 'dynamic', depth: 25, focus: 'mid' },
        comp: { enabled: true, preset: 'punch', amount: 42 },
        reverb: { enabled: true, preset: 'warm_hall', mix: 0.24, decay: 1.7 }
      }
    },
    electric_bgm: {
      id: 'electric_bgm',
      label: '电吉他+伴奏',
      desc: '125Hz低切 · 55%动态侧链让位伴奏 · 紧凑压缩',
      config: {
        hpf: { enabled: true, freqHz: 125 },
        eq: { enabled: true, lowDb: -1.5, midDb: 2.5, highDb: 1.5 },
        denoise: { enabled: true, amount: 34 },
        trackspacer: { enabled: true, mode: 'dynamic', depth: 55, focus: 'mid' },
        comp: { enabled: true, preset: 'tight', amount: 52 },
        reverb: { enabled: true, preset: 'livehouse', mix: 0.16, decay: 1.25 }
      }
    },
    piano_clear: {
      id: 'piano_clear',
      label: '钢琴清澈',
      desc: '50Hz低切保留低音浑厚 · 柔和防爆音 · 丝滑板式',
      config: {
        hpf: { enabled: true, freqHz: 50 },
        eq: { enabled: true, lowDb: 0.5, midDb: -0.5, highDb: 1.8 },
        denoise: { enabled: true, amount: 18 },
        trackspacer: { enabled: true, mode: 'dynamic', depth: 36, focus: 'all' },
        comp: { enabled: true, preset: 'gentle', amount: 35 },
        reverb: { enabled: true, preset: 'plate', mix: 0.22, decay: 1.55 }
      }
    },
    drum_practice: {
      id: 'drum_practice',
      label: '架子鼓跟练',
      desc: '50Hz低切 · 鼓组颗粒感压缩 · 伴奏低频避让',
      config: {
        hpf: { enabled: true, freqHz: 50 },
        eq: { enabled: true, lowDb: 1.8, midDb: -1.0, highDb: 2.2 },
        denoise: { enabled: false, amount: 12 },
        trackspacer: { enabled: true, mode: 'dynamic', depth: 48, focus: 'low' },
        comp: { enabled: true, preset: 'punch', amount: 58 },
        reverb: { enabled: true, preset: 'studio_room', mix: 0.12, decay: 0.75 }
      }
    }
  };

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function dbToLin(db) {
    return Math.pow(10, db / 20);
  }

  function linToDb(lin) {
    return 20 * Math.log10(Math.max(1e-7, Math.abs(lin)));
  }

  function resolveInstrumentProfile(tags) {
    const list = (Array.isArray(tags) ? tags : [])
      .map((id) => INSTRUMENT_TAGS[id])
      .filter(Boolean);
    if (!list.length) {
      const fb = INSTRUMENT_TAGS.backing_mix;
      return {
        tags: ['backing_mix'],
        isMultiTag: false,
        hpfHz: fb.hpfHz,
        lpfHz: fb.lpfHz,
        eq: fb.eq.map((b) => ({ ...b })),
        comp: { ...fb.comp },
        reverb: { ...fb.reverb },
        delay: { ...fb.delay },
        summary: `伴奏/混合 · 低切 ${fb.hpfHz} Hz / 高切 ${(fb.lpfHz / 1000).toFixed(1)} kHz`
      };
    }
    if (list.length === 1) {
      const p = list[0];
      return {
        tags: [p.id],
        isMultiTag: false,
        hpfHz: p.hpfHz,
        lpfHz: p.lpfHz,
        eq: p.eq.map((b) => ({ ...b })),
        comp: { ...p.comp },
        reverb: { ...p.reverb },
        delay: { ...p.delay },
        summary: `${p.label} · 推荐低切 ${p.hpfHz} Hz / 高切 ${(p.lpfHz / 1000).toFixed(1)} kHz`
      };
    }
    const minHpf = Math.min(...list.map((p) => p.hpfHz));
    const hpfHz = Math.max(25, Math.round((minHpf * 0.92) / 5) * 5);
    const lpfHz = Math.min(20000, Math.max(...list.map((p) => p.lpfHz)));
    const eq = [0, 1, 2, 3].map((idx) => {
      const avgFreq = Math.round(list.reduce((s, p) => s + p.eq[idx].freqHz, 0) / list.length);
      const avgGain = +(list.reduce((s, p) => s + p.eq[idx].gainDb, 0) / list.length * 0.65).toFixed(1);
      const avgQ = +(list.reduce((s, p) => s + p.eq[idx].q, 0) / list.length).toFixed(2);
      return { freqHz: avgFreq, gainDb: avgGain, q: avgQ };
    });
    const nonMetro = list.filter((p) => p.id !== 'metronome');
    const compAvg = nonMetro.length
      ? Math.min(38, Math.round(nonMetro.reduce((s, p) => s + p.comp.amount, 0) / nonMetro.length * 0.85))
      : 0;
    const revEligible = list.filter((p) => p.reverb.preset !== 'off' && p.reverb.mix > 0.02);
    const hasDryAnchor = list.some((p) => p.id === 'bass' || p.id === 'metronome' || p.id === 'backing_mix');
    let reverb = { preset: 'off', mix: 0, decay: 0.85 };
    if (revEligible.length && !list.every((p) => p.id === 'metronome')) {
      const baseMix = revEligible.reduce((s, p) => s + p.reverb.mix, 0) / revEligible.length;
      const scaledMix = hasDryAnchor ? Math.min(0.11, baseMix * 0.55) : Math.min(0.18, baseMix * 0.85);
      reverb = {
        preset: hasDryAnchor ? 'studio_room' : revEligible[0].reverb.preset,
        mix: +scaledMix.toFixed(2),
        decay: hasDryAnchor ? 0.85 : +Math.min(1.45, revEligible.reduce((s, p) => s + p.reverb.decay, 0) / revEligible.length).toFixed(2)
      };
    }
    const delEligible = list.filter((p) => p.delay.mix > 0.02);
    const delay = delEligible.length
      ? { ...delEligible[0].delay, mix: +Math.min(0.10, delEligible[0].delay.mix * 0.75).toFixed(2) }
      : { subdiv: 'dotted_8', mix: 0, feedback: 0.18, pingPong: true, dampHz: 4200 };
    const names = list.map((p) => p.label).join(' + ');
    return {
      tags: list.map((p) => p.id),
      isMultiTag: true,
      hpfHz,
      lpfHz,
      eq,
      comp: { preset: 'gentle', amount: compAvg },
      reverb,
      delay,
      summary: `兼容模式(${names}) · 保守低切 ${hpfHz} Hz / 高切 ${(lpfHz / 1000).toFixed(1)} kHz`
    };
  }

  function createDefaultTrackConfig(trackId) {
    if (trackId === 'master') {
      return {
        id: 'master',
        tags: ['backing_mix'],
        offsetMs: 0,
        moduleOrder: [...MASTER_MODULE_ORDER],
        installedPlugins: [],
        denoise: { enabled: false, amount: 15, gateEnabled: false, gateThresholdDb: -54, gateReleaseMs: 160 },
        hpf_eq: {
          enabled: false,
          proRange: false,
          hpf: { enabled: false, freqHz: 30, slope: 24 },
          lpf: { enabled: false, freqHz: 19500, slope: 24 },
          bands: [
            { id: 'b1', label: '低频', type: 'lowshelf', freqHz: 90, gainDb: 0, q: 0.9, slope: 12, enabled: true },
            { id: 'b2', label: '中低', type: 'peaking', freqHz: 350, gainDb: 0, q: 1.1, slope: 12, enabled: true },
            { id: 'b3', label: '中高频', type: 'peaking', freqHz: 3200, gainDb: 0, q: 1.0, slope: 12, enabled: true },
            { id: 'b4', label: '空气高频', type: 'highshelf', freqHz: 10000, gainDb: 0, q: 0.75, slope: 12, enabled: true }
          ]
        },
        tone_eq: { enabled: false, warmthDb: 0, bodyDb: 0, airDb: 0 },
        transient: { enabled: false, attack: 0, sustain: 0 },
        trackspacer: {
          enabled: false,
          mode: 'dynamic',
          depth: 45,
          focus: 'range',
          lowHz: 180,
          highHz: 6500,
          staticCurve: new Array(TRACKSPACER_BANDS.length).fill(0)
        },
        comp: { enabled: false, preset: 'gentle', amount: 26 },
        exciter: { enabled: false, mode: 'tape', drive: 22, mix: 20, toneHz: 3400 },
        chorus: { enabled: false, rateHz: 0.7, depth: 28, mix: 18, width: 112 },
        reverb: { enabled: false, preset: 'warm_hall', mix: 0.14, decay: 1.35 },
        delay: { enabled: false, subdiv: 'dotted_8', mix: 0.10, feedback: 0.20, pingPong: true, dampHz: 4200 }
      };
    }
    const meta = TRACK_META[trackId] || TRACK_META.synth;
    const tags = [...meta.defaultTags];
    const prof = resolveInstrumentProfile(tags);
    return {
      id: trackId,
      tags,
      offsetMs: 0,
      moduleOrder: [...DEFAULT_MODULE_ORDER],
      installedPlugins: [],
      denoise: { enabled: false, amount: 28, gateEnabled: false, gateThresholdDb: -48, gateReleaseMs: 140 },
      hpf_eq: {
        enabled: false,
        proRange: false,
        hpf: { enabled: false, freqHz: prof.hpfHz, slope: 24 },
        lpf: { enabled: false, freqHz: prof.lpfHz, slope: 24 },
        bands: [
          { id: 'b1', label: '低频', type: 'lowshelf', freqHz: prof.eq[0].freqHz, gainDb: 0, q: prof.eq[0].q, slope: 12, enabled: true },
          { id: 'b2', label: '中低', type: 'peaking', freqHz: prof.eq[1].freqHz, gainDb: 0, q: prof.eq[1].q, slope: 12, enabled: true },
          { id: 'b3', label: '中高频', type: 'peaking', freqHz: prof.eq[2].freqHz, gainDb: 0, q: prof.eq[2].q, slope: 12, enabled: true },
          { id: 'b4', label: '空气高频', type: 'highshelf', freqHz: prof.eq[3].freqHz, gainDb: 0, q: prof.eq[3].q, slope: 12, enabled: true }
        ]
      },
      tone_eq: { enabled: false, warmthDb: 0, bodyDb: 0, airDb: 0 },
      transient: { enabled: false, attack: 0, sustain: 0 },
      trackspacer: {
        enabled: false,
        mode: 'dynamic',
        depth: 45,
        focus: 'range',
        lowHz: 180,
        highHz: 6500,
        staticCurve: new Array(TRACKSPACER_BANDS.length).fill(0)
      },
      comp: { enabled: false, preset: prof.comp.preset || 'gentle', amount: prof.comp.amount || 38 },
      exciter: { enabled: false, mode: 'tube', drive: 26, mix: 24, toneHz: 3200 },
      chorus: { enabled: false, rateHz: 0.85, depth: 34, mix: 22, width: 115 },
      reverb: {
        enabled: false,
        preset: prof.reverb.preset === 'off' ? 'studio_room' : prof.reverb.preset,
        mix: prof.reverb.mix > 0.02 ? prof.reverb.mix : 0.16,
        decay: prof.reverb.decay || 1.15
      },
      delay: {
        enabled: false,
        subdiv: prof.delay.subdiv || 'dotted_8',
        mix: prof.delay.mix > 0.02 ? prof.delay.mix : 0.12,
        feedback: prof.delay.feedback || 0.24,
        pingPong: prof.delay.pingPong !== false,
        dampHz: prof.delay.dampHz || 4200
      }
    };
  }

  function normalizeTrackConfig(trackId, raw) {
    if (!raw || typeof raw !== 'object') {
      return createDefaultTrackConfig(trackId);
    }
    // Normalize strictly in-place so live UI canvases, faders and audio handlers never hold detached object refs
    const t = raw;
    let defCache = null;
    const getDef = () => (defCache || (defCache = createDefaultTrackConfig(trackId)));
    const allowedModules = trackId === 'master' ? MASTER_MODULE_ORDER : DEFAULT_MODULE_ORDER;
    t.id = trackId;

    if (!Array.isArray(t.tags) || !t.tags.length) {
      t.tags = [...getDef().tags];
    } else {
      let validTags = true;
      for (let i = 0; i < t.tags.length; i++) {
        if (!INSTRUMENT_TAGS[t.tags[i]]) { validTags = false; break; }
      }
      if (!validTags) {
        const filtered = t.tags.filter((id) => Boolean(INSTRUMENT_TAGS[id]));
        t.tags = filtered.length ? filtered : [...getDef().tags];
      }
    }
    t.offsetMs = clamp(Number(t.offsetMs) || 0, -5000, 5000);

    if (!Array.isArray(t.moduleOrder)) {
      t.moduleOrder = [...allowedModules];
    } else {
      let validOrder = t.moduleOrder.length === allowedModules.length;
      if (validOrder) {
        const seenCheck = new Set();
        for (let i = 0; i < t.moduleOrder.length; i++) {
          const k = t.moduleOrder[i];
          if (!allowedModules.includes(k) || seenCheck.has(k)) { validOrder = false; break; }
          seenCheck.add(k);
        }
      }
      if (!validOrder) {
        const seen = new Set();
        const cleaned = [];
        for (const k of t.moduleOrder) {
          if (allowedModules.includes(k) && !seen.has(k)) {
            seen.add(k);
            cleaned.push(k);
          }
        }
        for (const k of allowedModules) {
          if (!seen.has(k)) cleaned.push(k);
        }
        t.moduleOrder.splice(0, t.moduleOrder.length, ...cleaned);
      }
    }

    if (!t.denoise || typeof t.denoise !== 'object') {
      t.denoise = getDef().denoise;
    }
    t.denoise.enabled = Boolean(t.denoise.enabled);
    t.denoise.amount = clamp(Number(t.denoise.amount ?? 28) || 0, 0, 100);
    t.denoise.gateEnabled = Boolean(t.denoise.gateEnabled);
    t.denoise.gateThresholdDb = clamp(Number(t.denoise.gateThresholdDb ?? -48), -72, -12);
    t.denoise.gateReleaseMs = clamp(Number(t.denoise.gateReleaseMs ?? 140), 30, 500);

    if (!t.hpf_eq || typeof t.hpf_eq !== 'object') {
      t.hpf_eq = getDef().hpf_eq;
    }
    const eq = t.hpf_eq;
    const proRange = Boolean(eq.proRange);
    const maxGain = proRange ? 12 : 6;
    eq.enabled = Boolean(eq.enabled);
    eq.proRange = proRange;
    if (!eq.hpf || typeof eq.hpf !== 'object') eq.hpf = getDef().hpf_eq.hpf;
    eq.hpf.enabled = Boolean(eq.hpf.enabled);
    eq.hpf.freqHz = clamp(Number(eq.hpf.freqHz ?? 80) || 80, 20, 400);
    eq.hpf.slope = normalizeProQSlope(eq.hpf.slope);
    if (!eq.lpf || typeof eq.lpf !== 'object') eq.lpf = getDef().hpf_eq.lpf;
    eq.lpf.enabled = Boolean(eq.lpf.enabled);
    eq.lpf.freqHz = clamp(Number(eq.lpf.freqHz ?? 18000) || 18000, 1800, 20000);
    eq.lpf.slope = normalizeProQSlope(eq.lpf.slope);
    if (!Array.isArray(eq.bands) || eq.bands.length < 4) {
      const defBands = getDef().hpf_eq.bands;
      const prevBands = Array.isArray(eq.bands) ? eq.bands : [];
      eq.bands = defBands.map((db, idx) => {
        const sb = prevBands[idx] && typeof prevBands[idx] === 'object' ? prevBands[idx] : {};
        return {
          id: db.id,
          label: db.label,
          type: normalizeProQBandType(sb.type, db.type),
          freqHz: clamp(Number(sb.freqHz ?? db.freqHz) || db.freqHz, 25, 18500),
          gainDb: +clamp(Number(sb.gainDb ?? 0) || 0, -maxGain, maxGain).toFixed(2),
          q: +clamp(Number(sb.q ?? db.q) || db.q, 0.35, 18.0).toFixed(2),
          slope: sb.slope === 24 ? 24 : 12,
          enabled: sb.enabled !== false
        };
      });
    } else {
      if (eq.bands.length > 4) eq.bands.length = 4;
      for (let idx = 0; idx < 4; idx++) {
        let sb = eq.bands[idx];
        if (!sb || typeof sb !== 'object') {
          sb = { ...getDef().hpf_eq.bands[idx] };
          eq.bands[idx] = sb;
        }
        if (!sb.id) sb.id = `b${idx + 1}`;
        if (!sb.label) sb.label = getDef().hpf_eq.bands[idx].label;
        sb.type = normalizeProQBandType(sb.type, getDef().hpf_eq.bands[idx].type);
        sb.freqHz = clamp(Number(sb.freqHz ?? 1000) || 1000, 25, 18500);
        sb.gainDb = +clamp(Number(sb.gainDb ?? 0) || 0, -maxGain, maxGain).toFixed(2);
        sb.q = +clamp(Number(sb.q ?? 1.0) || 1.0, 0.35, 18.0).toFixed(2);
        sb.slope = sb.slope === 24 ? 24 : 12;
        sb.enabled = sb.enabled !== false;
      }
    }

    if (!t.tone_eq || typeof t.tone_eq !== 'object') t.tone_eq = getDef().tone_eq;
    t.tone_eq.enabled = Boolean(t.tone_eq.enabled);
    t.tone_eq.warmthDb = +clamp(Number(t.tone_eq.warmthDb ?? 0) || 0, -6, 6).toFixed(1);
    t.tone_eq.bodyDb = +clamp(Number(t.tone_eq.bodyDb ?? 0) || 0, -6, 6).toFixed(1);
    t.tone_eq.airDb = +clamp(Number(t.tone_eq.airDb ?? 0) || 0, -6, 6).toFixed(1);

    if (!t.transient || typeof t.transient !== 'object') t.transient = getDef().transient;
    t.transient.enabled = Boolean(t.transient.enabled);
    t.transient.attack = clamp(Math.round(Number(t.transient.attack ?? 0) || 0), -100, 100);
    t.transient.sustain = clamp(Math.round(Number(t.transient.sustain ?? 0) || 0), -100, 100);

    if (!t.trackspacer || typeof t.trackspacer !== 'object') {
      t.trackspacer = getDef().trackspacer;
    }
    t.trackspacer.enabled = Boolean(t.trackspacer.enabled);
    if (t.trackspacer.mode !== 'static' && t.trackspacer.mode !== 'dynamic') t.trackspacer.mode = 'dynamic';
    if (!t.trackspacer.focus) t.trackspacer.focus = 'range';
    t.trackspacer.depth = clamp(Number(t.trackspacer.depth ?? 45), 0, 100);
    t.trackspacer.lowHz = clamp(Number(t.trackspacer.lowHz ?? 180), 40, 8000);
    t.trackspacer.highHz = clamp(Number(t.trackspacer.highHz ?? 6500), Math.max(t.trackspacer.lowHz + 120, 300), 18000);
    if (!Array.isArray(t.trackspacer.staticCurve) || t.trackspacer.staticCurve.length !== TRACKSPACER_BANDS.length) {
      t.trackspacer.staticCurve = new Array(TRACKSPACER_BANDS.length).fill(0);
    }

    if (!t.comp || typeof t.comp !== 'object') t.comp = getDef().comp;
    t.comp.enabled = Boolean(t.comp.enabled);
    t.comp.amount = clamp(Number(t.comp.amount ?? 38), 0, 100);
    if (!COMP_PRESETS[t.comp.preset]) t.comp.preset = 'gentle';

    if (!t.exciter || typeof t.exciter !== 'object') t.exciter = getDef().exciter;
    t.exciter.enabled = Boolean(t.exciter.enabled);
    if (!['tube', 'tape', 'air'].includes(t.exciter.mode)) t.exciter.mode = 'tube';
    t.exciter.drive = clamp(Math.round(Number(t.exciter.drive ?? 26) || 0), 0, 100);
    t.exciter.mix = clamp(Math.round(Number(t.exciter.mix ?? 24) || 0), 0, 100);
    t.exciter.toneHz = clamp(Math.round(Number(t.exciter.toneHz ?? 3200) || 3200), 1200, 9000);

    if (!t.chorus || typeof t.chorus !== 'object') t.chorus = getDef().chorus;
    t.chorus.enabled = Boolean(t.chorus.enabled);
    t.chorus.rateHz = +clamp(Number(t.chorus.rateHz ?? 0.85) || 0.85, 0.15, 4.0).toFixed(2);
    t.chorus.depth = clamp(Math.round(Number(t.chorus.depth ?? 34) || 0), 0, 100);
    t.chorus.mix = clamp(Math.round(Number(t.chorus.mix ?? 22) || 0), 0, 70);
    t.chorus.width = clamp(Math.round(Number(t.chorus.width ?? 115) || 100), 0, 200);

    if (!t.reverb || typeof t.reverb !== 'object') t.reverb = getDef().reverb;
    t.reverb.enabled = Boolean(t.reverb.enabled);
    t.reverb.mix = clamp(Number(t.reverb.mix ?? 0.16), 0, 0.65);
    t.reverb.decay = clamp(Number(t.reverb.decay ?? 1.15), 0.35, 3.5);
    if (!REVERB_PRESETS[t.reverb.preset]) t.reverb.preset = 'studio_room';

    if (!t.delay || typeof t.delay !== 'object') t.delay = getDef().delay;
    t.delay.enabled = Boolean(t.delay.enabled);
    t.delay.mix = clamp(Number(t.delay.mix ?? 0.12), 0, 0.65);
    t.delay.feedback = clamp(Number(t.delay.feedback ?? 0.24), 0, 0.78);
    t.delay.dampHz = clamp(Number(t.delay.dampHz ?? 4200), 1000, 14000);
    t.delay.pingPong = t.delay.pingPong !== false;
    if (!DELAY_SUBDIVS[t.delay.subdiv]) t.delay.subdiv = 'dotted_8';

    // Dynamic mounted plugin rack (starts clean empty [] until user clicks "+ 添加插件" or applies a preset)
    if (!Array.isArray(t.installedPlugins)) {
      t.installedPlugins = [];
      for (const m of t.moduleOrder) {
        if (t[m]?.enabled) t.installedPlugins.push(m);
      }
    } else {
      const seenInst = new Set();
      const cleanInst = [];
      for (const m of t.installedPlugins) {
        if (allowedModules.includes(m) && !seenInst.has(m)) {
          seenInst.add(m);
          cleanInst.push(m);
        }
      }
      if (cleanInst.length !== t.installedPlugins.length || cleanInst.some((m, i) => t.installedPlugins[i] !== m)) {
        t.installedPlugins.splice(0, t.installedPlugins.length, ...cleanInst);
      }
    }

    return t;
  }

  function createDefaultMixConfig() {
    const tracks = {};
    for (const id of TRACK_IDS) tracks[id] = createDefaultTrackConfig(id);
    const masterBus = createDefaultTrackConfig('master');
    const cfg = {
      version: 2,
      presetId: 'dry_clean',
      bypassAB: false,
      selectedTrack: 'synth',
      focusTrack: 'synth',
      duckTargetTrack: 'bgm',
      activeSubview: 'tracks',
      activePlugin: 'hpf_eq',
      lazyPresetFlags: {
        instrumentHpf: true,
        instrumentLpf: false,
        ducking: true,
        safeComp: false,
        instrumentReverb: false,
        subtleDelay: false
      },
      tracks,
      masterBus,
      moduleOrder: [...DEFAULT_MODULE_ORDER],
      hpf: { enabled: false, freqHz: 80 },
      eq: { enabled: false, lowDb: 0, midDb: 0, highDb: 0 },
      denoise: { enabled: false, amount: 28 },
      trackspacer: { ...tracks.bgm.trackspacer },
      comp: { enabled: false, preset: 'gentle', amount: 38 },
      reverb: { enabled: false, preset: 'studio_room', mix: 0.16, decay: 1.15 },
      master: { gain: 1.0, lufsAlign: true, targetLufs: -14, ceilingDb: -1.0 }
    };
    return syncLegacyMirrors(cfg);
  }

  function getChannelConfig(cfg, channelId) {
    if (!cfg) return null;
    if (channelId === 'master') return cfg.masterBus || (cfg.masterBus = createDefaultTrackConfig('master'));
    return cfg.tracks?.[channelId] || cfg.tracks?.synth || null;
  }

  function syncLegacyMirrors(c) {
    if (!c || !c.tracks) return c;
    const sel = getChannelConfig(c, c.selectedTrack) || c.tracks.synth;
    const foc = c.tracks[c.focusTrack] || c.tracks.synth;
    const duck = c.tracks[c.duckTargetTrack] || c.tracks.bgm;
    c.moduleOrder = sel.moduleOrder;
    if (!c.hpf || typeof c.hpf !== 'object') c.hpf = {};
    c.hpf.enabled = Boolean(foc.hpf_eq.enabled && foc.hpf_eq.hpf.enabled);
    c.hpf.freqHz = foc.hpf_eq.hpf.freqHz;
    if (!c.eq || typeof c.eq !== 'object') c.eq = {};
    c.eq.enabled = Boolean(foc.hpf_eq.enabled);
    c.eq.lowDb = foc.hpf_eq.bands[0]?.gainDb || 0;
    c.eq.midDb = foc.hpf_eq.bands[2]?.gainDb || 0;
    c.eq.highDb = foc.hpf_eq.bands[3]?.gainDb || 0;
    if (!c.denoise || typeof c.denoise !== 'object') c.denoise = {};
    Object.assign(c.denoise, foc.denoise);
    c.trackspacer = duck.trackspacer;
    if (!c.comp || typeof c.comp !== 'object') c.comp = {};
    Object.assign(c.comp, foc.comp);
    if (!c.reverb || typeof c.reverb !== 'object') c.reverb = {};
    Object.assign(c.reverb, foc.reverb);
    return c;
  }

  const DEFAULT_LAZY_PRESET_FLAGS = {
    instrumentHpf: true,
    instrumentLpf: false,
    ducking: true,
    safeComp: false,
    instrumentReverb: false,
    subtleDelay: false
  };

  function ensureScoreMixConfig(score) {
    if (!score) return createDefaultMixConfig();
    if (!score.mixStudioConfig || typeof score.mixStudioConfig !== 'object') {
      score.mixStudioConfig = createDefaultMixConfig();
      return score.mixStudioConfig;
    }
    const c = score.mixStudioConfig;
    c.bypassAB = Boolean(c.bypassAB);
    if (!CHANNEL_IDS.includes(c.selectedTrack)) c.selectedTrack = 'synth';
    if (!TRACK_IDS.includes(c.focusTrack)) c.focusTrack = 'synth';
    if (!TRACK_IDS.includes(c.duckTargetTrack) || c.duckTargetTrack === c.focusTrack) {
      c.duckTargetTrack = c.focusTrack === 'bgm' ? 'synth' : 'bgm';
    }
    if (!['tracks', 'chain', 'detail'].includes(c.activeSubview)) c.activeSubview = 'tracks';
    if (!DEFAULT_MODULE_ORDER.includes(c.activePlugin)) c.activePlugin = 'hpf_eq';
    if (c.selectedTrack === 'master' && !MASTER_MODULE_ORDER.includes(c.activePlugin)) c.activePlugin = 'reverb';
    if (!c.lazyPresetFlags || typeof c.lazyPresetFlags !== 'object') {
      c.lazyPresetFlags = { ...DEFAULT_LAZY_PRESET_FLAGS };
    } else {
      for (const [k, v] of Object.entries(DEFAULT_LAZY_PRESET_FLAGS)) {
        if (c.lazyPresetFlags[k] === undefined) c.lazyPresetFlags[k] = v;
      }
    }

    const hadRawTracks = Boolean(c.tracks && typeof c.tracks === 'object');
    if (!hadRawTracks) c.tracks = {};
    for (const id of TRACK_IDS) {
      c.tracks[id] = normalizeTrackConfig(id, c.tracks[id]);
    }
    c.masterBus = normalizeTrackConfig('master', c.masterBus);
    if (!hadRawTracks && c.version !== 2) {
      const foc = c.tracks[c.focusTrack];
      const duck = c.tracks[c.duckTargetTrack];
      if (Array.isArray(c.moduleOrder)) {
        foc.moduleOrder = normalizeTrackConfig(c.focusTrack, { moduleOrder: c.moduleOrder }).moduleOrder;
      }
      if (c.hpf && c.hpf.enabled) {
        foc.hpf_eq.enabled = true;
        foc.hpf_eq.hpf.enabled = true;
        foc.hpf_eq.hpf.freqHz = clamp(Number(c.hpf.freqHz) || 80, 20, 400);
      }
      if (c.trackspacer && c.trackspacer.enabled) {
        duck.trackspacer.enabled = true;
        duck.trackspacer.depth = clamp(Number(c.trackspacer.depth) || 42, 0, 100);
        duck.trackspacer.mode = c.trackspacer.mode === 'static' ? 'static' : 'dynamic';
      }
    }
    c.version = 2;
    if (!c.master || typeof c.master !== 'object') {
      c.master = { gain: 1.0, lufsAlign: true, targetLufs: -14, ceilingDb: -1.0 };
    }
    if (c.master.lufsAlign === undefined) c.master.lufsAlign = true;
    if (c.master.targetLufs === undefined) c.master.targetLufs = -14;
    c.master.gain = clamp(Number(c.master.gain ?? 1.0), 0, 1.5);
    c.master.ceilingDb = clamp(Number(c.master.ceilingDb ?? -1.0), -3.0, -0.3);
    return syncLegacyMirrors(c);
  }

  function syncLegacyHpfFromStep4(score, enabled, freqHz) {
    const c = ensureScoreMixConfig(score);
    const foc = c.tracks[c.focusTrack] || c.tracks.synth;
    const hz = clamp(Number(freqHz) || foc.hpf_eq.hpf.freqHz || 80, 20, 400);
    foc.hpf_eq.hpf.freqHz = hz;
    foc.hpf_eq.hpf.enabled = Boolean(enabled);
    if (enabled) foc.hpf_eq.enabled = true;
    syncLegacyMirrors(c);
    LiveMixBus.syncFromScore(score);
    return c;
  }

  function getChannelActivePluginCount(score, channelId) {
    const c = ensureScoreMixConfig(score);
    const t = getChannelConfig(c, channelId);
    if (!t) return 0;
    const mods = channelId === 'master' ? MASTER_MODULE_ORDER : DEFAULT_MODULE_ORDER;
    let count = 0;
    for (const m of mods) {
      if (m === 'trackspacer' && channelId !== c.duckTargetTrack) continue;
      if (t[m]?.enabled) count++;
    }
    return count;
  }

  function getActivePluginCount(score) {
    const c = ensureScoreMixConfig(score);
    let count = 0;
    for (const id of CHANNEL_IDS) {
      count += getChannelActivePluginCount(score, id);
    }
    return count;
  }

  function applyInstrumentDefaultsToPlugin(score, trackId, modId) {
    const c = ensureScoreMixConfig(score);
    const t = getChannelConfig(c, trackId) || getChannelConfig(c, c.selectedTrack);
    if (trackId === 'master') {
      if (modId === 'hpf_eq') {
        t.hpf_eq.hpf.freqHz = 30;
        t.hpf_eq.hpf.enabled = true;
        t.hpf_eq.lpf.freqHz = 19000;
        t.hpf_eq.lpf.enabled = false;
        const busEq = [
          { freqHz: 90, gainDb: 0.8, q: 0.9 },
          { freqHz: 350, gainDb: -0.6, q: 1.1 },
          { freqHz: 3200, gainDb: 0.8, q: 1.0 },
          { freqHz: 10000, gainDb: 1.0, q: 0.75 }
        ];
        t.hpf_eq.bands.forEach((b, i) => {
          b.freqHz = busEq[i].freqHz;
          b.gainDb = busEq[i].gainDb;
          b.q = busEq[i].q;
          b.enabled = true;
        });
      } else if (modId === 'comp') {
        t.comp.preset = 'gentle';
        t.comp.amount = 26;
      } else if (modId === 'reverb') {
        t.reverb.preset = 'warm_hall';
        t.reverb.mix = 0.14;
        t.reverb.decay = 1.35;
      } else if (modId === 'delay') {
        t.delay.subdiv = 'dotted_8';
        t.delay.mix = 0.10;
        t.delay.feedback = 0.20;
        t.delay.pingPong = true;
        t.delay.dampHz = 4200;
      } else if (modId === 'denoise') {
        t.denoise.amount = 15;
        t.denoise.gateEnabled = false;
        t.denoise.gateThresholdDb = -54;
      } else if (modId === 'tone_eq') {
        t.tone_eq.warmthDb = 0.8;
        t.tone_eq.bodyDb = 0.0;
        t.tone_eq.airDb = 1.0;
      } else if (modId === 'exciter') {
        t.exciter.mode = 'tape';
        t.exciter.drive = 20;
        t.exciter.mix = 18;
        t.exciter.toneHz = 3600;
      } else if (modId === 'chorus') {
        t.chorus.rateHz = 0.65;
        t.chorus.depth = 20;
        t.chorus.mix = 12;
        t.chorus.width = 112;
      }
      syncLegacyMirrors(c);
      LiveMixBus.syncFromScore(score);
      return t;
    }
    const prof = resolveInstrumentProfile(t.tags);
    if (modId === 'hpf_eq') {
      t.hpf_eq.hpf.freqHz = prof.hpfHz;
      t.hpf_eq.hpf.enabled = true;
      t.hpf_eq.lpf.freqHz = prof.lpfHz;
      t.hpf_eq.lpf.enabled = prof.lpfHz < 18500;
      t.hpf_eq.bands.forEach((b, i) => {
        b.freqHz = prof.eq[i].freqHz;
        b.gainDb = prof.eq[i].gainDb;
        b.q = prof.eq[i].q;
        b.enabled = true;
      });
    } else if (modId === 'comp') {
      t.comp.preset = prof.comp.preset;
      t.comp.amount = prof.comp.amount;
    } else if (modId === 'reverb') {
      t.reverb.preset = prof.reverb.preset === 'off' ? 'studio_room' : prof.reverb.preset;
      t.reverb.mix = prof.reverb.mix > 0.02 ? prof.reverb.mix : 0.14;
      t.reverb.decay = prof.reverb.decay || 1.0;
    } else if (modId === 'delay') {
      t.delay.subdiv = prof.delay.subdiv || 'dotted_8';
      t.delay.mix = prof.delay.mix > 0.02 ? prof.delay.mix : 0.10;
      t.delay.feedback = prof.delay.feedback || 0.22;
      t.delay.pingPong = prof.delay.pingPong !== false;
      t.delay.dampHz = prof.delay.dampHz || 4200;
    } else if (modId === 'denoise') {
      t.denoise.amount = 28;
      t.denoise.gateEnabled = true;
      t.denoise.gateThresholdDb = -48;
    } else if (modId === 'trackspacer') {
      t.trackspacer.mode = 'dynamic';
      t.trackspacer.depth = 45;
      t.trackspacer.focus = 'range';
      t.trackspacer.lowHz = 180;
      t.trackspacer.highHz = 6500;
    } else if (modId === 'tone_eq') {
      const isGuitar = t.tags.some((g) => g.includes('guitar'));
      const isPiano = t.tags.includes('piano');
      t.tone_eq.warmthDb = isPiano ? 1.2 : (isGuitar ? 0.8 : 0.5);
      t.tone_eq.bodyDb = isGuitar ? -0.6 : 0.6;
      t.tone_eq.airDb = isGuitar ? 1.8 : 1.2;
    } else if (modId === 'transient') {
      const isPerc = t.tags.includes('drums') || t.tags.some((g) => g.includes('guitar'));
      t.transient.attack = isPerc ? 24 : 12;
      t.transient.sustain = t.tags.includes('piano') ? 16 : 6;
    } else if (modId === 'exciter') {
      t.exciter.mode = t.tags.includes('vocal') ? 'air' : 'tube';
      t.exciter.drive = 28;
      t.exciter.mix = 24;
      t.exciter.toneHz = t.tags.includes('vocal') ? 4500 : 3200;
    } else if (modId === 'chorus') {
      t.chorus.rateHz = 0.85;
      t.chorus.depth = 34;
      t.chorus.mix = 22;
      t.chorus.width = 118;
    }
    syncLegacyMirrors(c);
    LiveMixBus.syncFromScore(score);
    return t;
  }

  function syncModuleOrderWithInstalled(t) {
    if (!t || !Array.isArray(t.installedPlugins) || !Array.isArray(t.moduleOrder)) return;
    const instSet = new Set(t.installedPlugins);
    const rest = t.moduleOrder.filter((m) => !instSet.has(m));
    t.moduleOrder.splice(0, t.moduleOrder.length, ...t.installedPlugins, ...rest);
  }

  function addTrackPlugin(score, channelId, modId, autoEnable = true) {
    const c = ensureScoreMixConfig(score);
    const tid = CHANNEL_IDS.includes(channelId) ? channelId : c.selectedTrack;
    const t = getChannelConfig(c, tid);
    const allowed = tid === 'master' ? MASTER_MODULE_ORDER : DEFAULT_MODULE_ORDER;
    if (!t || !allowed.includes(modId)) return false;
    if (modId === 'trackspacer' && tid !== 'master' && tid !== c.duckTargetTrack) {
      c.duckTargetTrack = tid;
    }
    if (!t.installedPlugins.includes(modId)) {
      t.installedPlugins.push(modId);
      syncModuleOrderWithInstalled(t);
    }
    if (autoEnable && t[modId]) {
      t[modId].enabled = true;
      if (modId === 'hpf_eq' && !t.hpf_eq.hpf.enabled && !t.hpf_eq.lpf.enabled && t.hpf_eq.bands.every((b) => Math.abs(b.gainDb) < 0.05 && b.type !== 'notch')) {
        applyInstrumentDefaultsToPlugin(score, tid, 'hpf_eq');
      } else if (['tone_eq', 'transient', 'exciter', 'chorus'].includes(modId)) {
        applyInstrumentDefaultsToPlugin(score, tid, modId);
      }
    }
    c.selectedTrack = tid;
    c.activePlugin = modId;
    syncLegacyMirrors(c);
    LiveMixBus.syncFromScore(score);
    return true;
  }

  function removeTrackPlugin(score, channelId, modId) {
    const c = ensureScoreMixConfig(score);
    const tid = CHANNEL_IDS.includes(channelId) ? channelId : c.selectedTrack;
    const t = getChannelConfig(c, tid);
    if (!t) return false;
    const idx = t.installedPlugins.indexOf(modId);
    if (idx >= 0) t.installedPlugins.splice(idx, 1);
    if (t[modId]) {
      t[modId].enabled = false;
      if (modId === 'hpf_eq') {
        t.hpf_eq.hpf.enabled = false;
        t.hpf_eq.lpf.enabled = false;
      }
    }
    if (c.selectedTrack === tid && c.activePlugin === modId) {
      c.activePlugin = t.installedPlugins[0] || 'hpf_eq';
    }
    syncLegacyMirrors(c);
    LiveMixBus.syncFromScore(score);
    return true;
  }

  function reorderInstalledPlugin(score, channelId, fromIdx, toIdx) {
    const c = ensureScoreMixConfig(score);
    const tid = CHANNEL_IDS.includes(channelId) ? channelId : c.selectedTrack;
    const t = getChannelConfig(c, tid);
    if (!t || !Array.isArray(t.installedPlugins) || t.installedPlugins.length < 2) return [];
    const src = clamp(Math.floor(fromIdx), 0, t.installedPlugins.length - 1);
    const dst = clamp(Math.floor(toIdx), 0, t.installedPlugins.length - 1);
    if (src === dst) return t.installedPlugins;
    const [item] = t.installedPlugins.splice(src, 1);
    t.installedPlugins.splice(dst, 0, item);
    syncModuleOrderWithInstalled(t);
    syncLegacyMirrors(c);
    LiveMixBus.syncFromScore(score);
    return t.installedPlugins;
  }

  function previewLazyPresetCombo(score, opts = {}) {
    const c = ensureScoreMixConfig(score);
    return TRACK_IDS.map((id) => {
      const t = c.tracks[id];
      const prof = resolveInstrumentProfile(t.tags);
      const actions = [];
      if (opts.resetAll) {
        actions.push('原声直通');
      } else {
        if (opts.instrumentHpf) actions.push(`低切 ${prof.hpfHz}Hz`);
        if (opts.instrumentLpf && prof.lpfHz < 19000) actions.push(`高切 ${(prof.lpfHz / 1000).toFixed(1)}kHz`);
        if (opts.ducking && id === c.duckTargetTrack) actions.push('伴奏动态避让 45%');
        if (opts.safeComp && prof.comp.amount > 0 && !(t.tags.length === 1 && t.tags[0] === 'metronome')) {
          actions.push(`压缩 ${prof.comp.amount}%`);
        }
        if (opts.instrumentReverb && prof.reverb.preset !== 'off' && prof.reverb.mix > 0.02) {
          actions.push(`${REVERB_PRESETS[prof.reverb.preset]?.label || '混响'} ${Math.round(prof.reverb.mix * 100)}%`);
        }
        if (opts.subtleDelay && id === c.focusTrack && prof.delay.mix > 0.02) {
          actions.push(`轻延迟 ${Math.round(prof.delay.mix * 100)}%`);
        }
      }
      return {
        trackId: id,
        name: TRACK_META[id].name,
        tagLabels: t.tags.map((tid) => INSTRUMENT_TAGS[tid]?.label || tid),
        isMultiTag: prof.isMultiTag,
        hpfHz: prof.hpfHz,
        lpfHz: prof.lpfHz,
        actions: actions.length ? actions : ['保持原声']
      };
    });
  }

  function applyLazyPresetCombo(score, opts = {}) {
    const c = ensureScoreMixConfig(score);
    c.bypassAB = false;
    if (opts.resetAll) {
      c.presetId = 'dry_clean';
      for (const id of CHANNEL_IDS) {
        const t = getChannelConfig(c, id);
        const mods = id === 'master' ? MASTER_MODULE_ORDER : DEFAULT_MODULE_ORDER;
        for (const m of mods) {
          if (t[m]) t[m].enabled = false;
        }
        t.hpf_eq.hpf.enabled = false;
        t.hpf_eq.lpf.enabled = false;
        t.installedPlugins.length = 0;
      }
      syncLegacyMirrors(c);
      LiveMixBus.syncFromScore(score);
      return c;
    }
    c.lazyPresetFlags = {
      instrumentHpf: Boolean(opts.instrumentHpf),
      instrumentLpf: Boolean(opts.instrumentLpf),
      ducking: Boolean(opts.ducking),
      safeComp: Boolean(opts.safeComp),
      instrumentReverb: Boolean(opts.instrumentReverb),
      subtleDelay: Boolean(opts.subtleDelay)
    };
    c.presetId = 'lazy_combo';
    for (const id of TRACK_IDS) {
      const t = c.tracks[id];
      const prof = resolveInstrumentProfile(t.tags);
      const isPureMetro = t.tags.length === 1 && t.tags[0] === 'metronome';
      t.hpf_eq.hpf.enabled = Boolean(opts.instrumentHpf);
      if (opts.instrumentHpf) t.hpf_eq.hpf.freqHz = prof.hpfHz;
      t.hpf_eq.lpf.enabled = Boolean(opts.instrumentLpf && prof.lpfHz < 19000);
      if (opts.instrumentLpf) t.hpf_eq.lpf.freqHz = prof.lpfHz;
      t.hpf_eq.enabled = Boolean(t.hpf_eq.hpf.enabled || t.hpf_eq.lpf.enabled);
      if (id === c.duckTargetTrack) {
        t.trackspacer.enabled = Boolean(opts.ducking);
        if (opts.ducking) {
          t.trackspacer.mode = 'dynamic';
          t.trackspacer.depth = clamp(Number(t.trackspacer.depth) || 45, 20, 80);
        }
      } else {
        t.trackspacer.enabled = false;
      }
      if (opts.safeComp && !isPureMetro && prof.comp.amount > 0) {
        t.comp.enabled = true;
        t.comp.preset = prof.comp.preset;
        t.comp.amount = prof.comp.amount;
      } else {
        t.comp.enabled = false;
      }
      if (opts.instrumentReverb && !isPureMetro && prof.reverb.preset !== 'off' && prof.reverb.mix > 0.02) {
        t.reverb.enabled = true;
        t.reverb.preset = prof.reverb.preset;
        t.reverb.mix = prof.reverb.mix;
        t.reverb.decay = prof.reverb.decay;
      } else {
        t.reverb.enabled = false;
      }
      if (opts.subtleDelay && id === c.focusTrack && !isPureMetro && prof.delay.mix > 0.02) {
        t.delay.enabled = true;
        t.delay.subdiv = prof.delay.subdiv;
        t.delay.mix = prof.delay.mix;
        t.delay.feedback = prof.delay.feedback;
        t.delay.pingPong = prof.delay.pingPong;
        t.delay.dampHz = prof.delay.dampHz;
      } else {
        t.delay.enabled = false;
      }
      // Sync mounted rack with enabled plugins for this preset combo
      const mounted = [];
      for (const m of t.moduleOrder) {
        if (m === 'trackspacer' && id !== c.duckTargetTrack) continue;
        if (t[m]?.enabled) mounted.push(m);
      }
      t.installedPlugins.splice(0, t.installedPlugins.length, ...mounted);
    }
    syncLegacyMirrors(c);
    LiveMixBus.syncFromScore(score);
    return c;
  }

  function applyScenePreset(score, presetId) {
    const p = SCENE_PRESETS[presetId];
    if (!p) return ensureScoreMixConfig(score);
    const c = ensureScoreMixConfig(score);
    c.presetId = presetId;
    c.bypassAB = false;
    const foc = c.tracks[c.focusTrack] || c.tracks.synth;
    const duck = c.tracks[c.duckTargetTrack] || c.tracks.bgm;
    foc.hpf_eq.enabled = Boolean(p.config.hpf.enabled || p.config.eq.enabled);
    foc.hpf_eq.hpf.enabled = Boolean(p.config.hpf.enabled);
    foc.hpf_eq.hpf.freqHz = p.config.hpf.freqHz;
    foc.hpf_eq.bands[0].gainDb = p.config.eq.lowDb;
    foc.hpf_eq.bands[2].gainDb = p.config.eq.midDb;
    foc.hpf_eq.bands[3].gainDb = p.config.eq.highDb;
    foc.denoise = { ...foc.denoise, ...p.config.denoise };
    duck.trackspacer = { ...duck.trackspacer, ...p.config.trackspacer, staticCurve: duck.trackspacer.staticCurve };
    foc.comp = { ...foc.comp, ...p.config.comp };
    foc.reverb = { ...foc.reverb, ...p.config.reverb };
    for (const tid of TRACK_IDS) {
      const tr = c.tracks[tid];
      const mounted = tr.moduleOrder.filter((m) => (m !== 'trackspacer' || tid === c.duckTargetTrack) && tr[m]?.enabled);
      tr.installedPlugins.splice(0, tr.installedPlugins.length, ...mounted);
    }
    syncLegacyMirrors(c);
    if (score && typeof score.motionConfig === 'object' && score.motionConfig?.reverb) {
      score.motionConfig.reverb.mode = c.reverb.enabled ? c.reverb.preset : 'off';
      score.motionConfig.reverb.mix = c.reverb.mix;
    }
    LiveMixBus.syncFromScore(score);
    return c;
  }

  function reorderTrackModule(score, trackId, fromIdx, toIdx) {
    const c = ensureScoreMixConfig(score);
    const t = getChannelConfig(c, trackId) || getChannelConfig(c, c.selectedTrack);
    const len = t.moduleOrder.length;
    const src = clamp(Math.floor(fromIdx), 0, len - 1);
    const dst = clamp(Math.floor(toIdx), 0, len - 1);
    if (src === dst) return t.moduleOrder;
    const next = [...t.moduleOrder];
    const [item] = next.splice(src, 1);
    next.splice(dst, 0, item);
    t.moduleOrder = next;
    syncLegacyMirrors(c);
    LiveMixBus.syncFromScore(score);
    return t.moduleOrder;
  }

  function moveModuleInOrder(score, moduleId, delta, trackId = null) {
    const c = ensureScoreMixConfig(score);
    const tid = trackId && CHANNEL_IDS.includes(trackId) ? trackId : c.selectedTrack;
    const t = getChannelConfig(c, tid);
    const idx = t.moduleOrder.indexOf(moduleId);
    if (idx < 0) return t.moduleOrder;
    const nextIdx = clamp(idx + (delta < 0 ? -1 : 1), 0, t.moduleOrder.length - 1);
    return reorderTrackModule(score, tid, idx, nextIdx);
  }

  // =========================================================================
  // Radix-2 In-Place FFT (Cooley-Tukey)
  // =========================================================================
  function fftRadix2(re, im, inverse = false) {
    const n = re.length;
    if (n <= 1) return;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    const sign = inverse ? 1 : -1;
    for (let len = 2; len <= n; len <<= 1) {
      const half = len >> 1;
      const ang = (sign * 2 * Math.PI) / len;
      const wLenRe = Math.cos(ang);
      const wLenIm = Math.sin(ang);
      for (let i = 0; i < n; i += len) {
        let wRe = 1;
        let wIm = 0;
        for (let j = 0; j < half; j++) {
          const uRe = re[i + j];
          const uIm = im[i + j];
          const vRe = re[i + j + half] * wRe - im[i + j + half] * wIm;
          const vIm = re[i + j + half] * wIm + im[i + j + half] * wRe;
          re[i + j] = uRe + vRe;
          im[i + j] = uIm + vIm;
          re[i + j + half] = uRe - vRe;
          im[i + j + half] = uIm - vIm;
          const nwRe = wRe * wLenRe - wIm * wLenIm;
          wIm = wRe * wLenIm + wIm * wLenRe;
          wRe = nwRe;
        }
      }
    }
    if (inverse) {
      const invN = 1 / n;
      for (let i = 0; i < n; i++) {
        re[i] *= invN;
        im[i] *= invN;
      }
    }
  }

  function makeHannWindow(n) {
    const w = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      w[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1)));
    }
    return w;
  }

  function bandFocusWeight(freqHz, focus, lowHz = 0, highHz = 0) {
    if (focus === 'range' && lowHz > 0 && highHz > lowHz) {
      if (freqHz >= lowHz && freqHz <= highHz) return 1.08;
      if (freqHz < lowHz) {
        const oct = Math.log2(lowHz / Math.max(20, freqHz));
        return clamp(1 - oct * 0.72, 0.08, 1.0);
      }
      const oct = Math.log2(freqHz / Math.max(lowHz + 1, highHz));
      return clamp(1 - oct * 0.72, 0.08, 1.0);
    }
    if (focus === 'vocal') {
      if (freqHz >= 280 && freqHz <= 4200) return 1.15;
      if (freqHz >= 160 && freqHz <= 6500) return 0.72;
      return 0.28;
    }
    if (focus === 'mid') {
      if (freqHz >= 220 && freqHz <= 3200) return 1.15;
      if (freqHz >= 120 && freqHz <= 5000) return 0.65;
      return 0.25;
    }
    if (focus === 'low') {
      if (freqHz <= 260) return 1.25;
      if (freqHz <= 550) return 0.75;
      return 0.22;
    }
    return 1.0;
  }

  function buildBandBinRanges(fftSize, sampleRate) {
    const nyq = sampleRate * 0.5;
    const half = fftSize >> 1;
    return TRACKSPACER_BANDS.map((fc, idx) => {
      const prev = idx === 0 ? Math.max(25, fc * 0.65) : Math.sqrt(TRACKSPACER_BANDS[idx - 1] * fc);
      const next = idx === TRACKSPACER_BANDS.length - 1 ? Math.min(nyq, fc * 1.45) : Math.sqrt(fc * TRACKSPACER_BANDS[idx + 1]);
      const b0 = clamp(Math.floor((prev / nyq) * half), 1, half - 1);
      const b1 = clamp(Math.ceil((next / nyq) * half), b0, half);
      return { fc, b0, b1 };
    });
  }

  // =========================================================================
  // 1. Trackspacer Dynamic & Static Spectral Sidechain (Offline STFT)
  // =========================================================================
  function analyzeStaticTrackspacerCurve(keySamples, sampleRate) {
    const bands = new Float32Array(TRACKSPACER_BANDS.length);
    if (!keySamples || !keySamples.length || !sampleRate) return Array.from(bands);
    const N = 1024;
    const hop = 512;
    const win = makeHannWindow(N);
    const ranges = buildBandBinRanges(N, sampleRate);
    const re = new Float32Array(N);
    const im = new Float32Array(N);
    const frameStep = Math.max(1, Math.floor((keySamples.length / hop) / 140));
    let count = 0;
    for (let pos = 0, fi = 0; pos + N <= keySamples.length; pos += hop, fi++) {
      if (fi % frameStep !== 0) continue;
      let rms = 0;
      for (let i = 0; i < N; i++) {
        const s = keySamples[pos + i];
        rms += s * s;
        re[i] = s * win[i];
        im[i] = 0;
      }
      if (Math.sqrt(rms / N) < 0.002) continue;
      fftRadix2(re, im, false);
      for (let b = 0; b < ranges.length; b++) {
        const { b0, b1 } = ranges[b];
        let sum = 0;
        for (let k = b0; k <= b1; k++) {
          sum += Math.hypot(re[k], im[k]);
        }
        bands[b] += sum / Math.max(1, b1 - b0 + 1);
      }
      count++;
    }
    if (!count) return Array.from(bands);
    let maxVal = 1e-6;
    for (let b = 0; b < bands.length; b++) {
      bands[b] /= count;
      if (bands[b] > maxVal) maxVal = bands[b];
    }
    return Array.from(bands).map((v) => +clamp(Math.pow(v / maxVal, 0.72), 0, 1).toFixed(3));
  }

  function processTrackspacerOffline(bgmSamples, keySamples, sampleRate, cfg = {}) {
    const out = new Float32Array(bgmSamples.length);
    if (!bgmSamples || !bgmSamples.length) return out;
    const depth = clamp(Number(cfg.depth ?? 42), 0, 100) / 100;
    if (!cfg.enabled || depth <= 0.001) {
      out.set(bgmSamples);
      return out;
    }
    const mode = cfg.mode === 'static' ? 'static' : 'dynamic';
    const focus = cfg.focus || 'all';
    const N = 1024;
    const hop = 512;
    const win = makeHannWindow(N);
    const ranges = buildBandBinRanges(N, sampleRate);
    const half = N >> 1;
    const norm = new Float32Array(bgmSamples.length);

    let staticCurve = Array.isArray(cfg.staticCurve) && cfg.staticCurve.length === TRACKSPACER_BANDS.length
      ? cfg.staticCurve
      : null;
    const hasStaticSignal = staticCurve && staticCurve.some((v) => v > 0.02);
    if (mode === 'static' && !hasStaticSignal) {
      staticCurve = analyzeStaticTrackspacerCurve(keySamples, sampleRate);
    }

    const bRe = new Float32Array(N);
    const bIm = new Float32Array(N);
    const kRe = new Float32Array(N);
    const kIm = new Float32Array(N);
    const smoothEnv = new Float32Array(TRACKSPACER_BANDS.length);
    const binGain = new Float32Array(half + 1);

    for (let pos = 0; pos < bgmSamples.length; pos += hop) {
      for (let i = 0; i < N; i++) {
        const idx = pos + i;
        bRe[i] = idx < bgmSamples.length ? bgmSamples[idx] * win[i] : 0;
        bIm[i] = 0;
        if (mode === 'dynamic') {
          kRe[i] = (keySamples && idx < keySamples.length) ? keySamples[idx] * win[i] : 0;
          kIm[i] = 0;
        }
      }
      fftRadix2(bRe, bIm, false);
      if (mode === 'dynamic') fftRadix2(kRe, kIm, false);

      binGain.fill(1);
      for (let b = 0; b < ranges.length; b++) {
        const { fc, b0, b1 } = ranges[b];
        const fw = bandFocusWeight(fc, focus, Number(cfg.lowHz) || 0, Number(cfg.highHz) || 0);
        let mask = 0;
        if (mode === 'static') {
          mask = clamp((staticCurve && staticCurve[b]) || 0, 0, 1);
        } else {
          let kMag = 0;
          let bMag = 0;
          for (let k = b0; k <= b1; k++) {
            kMag += Math.hypot(kRe[k], kIm[k]);
            bMag += Math.hypot(bRe[k], bIm[k]);
          }
          const cnt = Math.max(1, b1 - b0 + 1);
          const kAvg = kMag / cnt;
          const bAvg = bMag / cnt;
          // Collision ratio weighted by absolute key presence
          const presence = clamp((kAvg - 0.15) / 8.0, 0, 1);
          const ratio = kAvg / (kAvg + bAvg * 0.45 + 0.35);
          const rawMask = clamp(Math.max(presence, ratio * clamp(kAvg / 1.5, 0, 1)), 0, 1);
          const alpha = rawMask > smoothEnv[b] ? 0.55 : 0.18;
          smoothEnv[b] = smoothEnv[b] * (1 - alpha) + rawMask * alpha;
          mask = smoothEnv[b];
        }
        // Up to -16 dB carve at 100% depth
        const cutDb = -16.0 * depth * mask * fw;
        const g = dbToLin(clamp(cutDb, -18, 0));
        for (let k = b0; k <= b1; k++) binGain[k] = Math.min(binGain[k], g);
      }

      // Apply symmetric real FFT gain
      bRe[0] *= binGain[0];
      bIm[0] *= binGain[0];
      bRe[half] *= binGain[half];
      bIm[half] *= binGain[half];
      for (let k = 1; k < half; k++) {
        const g = binGain[k];
        bRe[k] *= g;
        bIm[k] *= g;
        bRe[N - k] *= g;
        bIm[N - k] *= g;
      }

      fftRadix2(bRe, bIm, true);
      for (let i = 0; i < N; i++) {
        const idx = pos + i;
        if (idx >= bgmSamples.length) break;
        const w = win[i];
        out[idx] += bRe[i] * w;
        norm[idx] += w * w;
      }
    }
    for (let i = 0; i < out.length; i++) {
      if (norm[i] > 1e-6) out[i] /= norm[i];
      else out[i] = bgmSamples[i];
    }
    return out;
  }

  // =========================================================================
  // 2. Spectral Subtraction Denoise (Offline)
  // =========================================================================
  function processNoiseGateOffline(samples, sampleRate, cfg = {}) {
    const out = new Float32Array(samples);
    if (!samples || !samples.length || !cfg.enabled || !cfg.gateEnabled) return out;
    const threshLin = dbToLin(clamp(Number(cfg.gateThresholdDb ?? -48), -72, -12));
    const relSec = clamp(Number(cfg.gateReleaseMs ?? 140), 30, 500) / 1000;
    const atk = Math.exp(-1 / (0.004 * sampleRate));
    const rel = Math.exp(-1 / (relSec * sampleRate));
    const envCoeff = Math.exp(-1 / (0.012 * sampleRate));
    let env = 0;
    let gate = 1;
    for (let i = 0; i < out.length; i++) {
      const a = Math.abs(out[i]);
      env = envCoeff * env + (1 - envCoeff) * a;
      const target = env >= threshLin ? 1.0 : clamp(env / Math.max(1e-6, threshLin) * 0.18, 0.04, 1.0);
      const c = target > gate ? atk : rel;
      gate = c * gate + (1 - c) * target;
      out[i] *= gate;
    }
    return out;
  }

  function processDenoiseOffline(samples, sampleRate, cfg = {}) {
    const out = new Float32Array(samples.length);
    if (!samples || !samples.length) return out;
    const gated = cfg.gateEnabled ? processNoiseGateOffline(samples, sampleRate, cfg) : samples;
    const amount = clamp(Number(cfg.amount ?? 28), 0, 100) / 100;
    if (!cfg.enabled || amount <= 0.005) {
      out.set(gated);
      return out;
    }
    samples = gated;
    const N = 1024;
    const hop = 512;
    const half = N >> 1;
    const win = makeHannWindow(N);
    const re = new Float32Array(N);
    const im = new Float32Array(N);

    // Pass 1: find quietest 20% frames to estimate stationary noise spectrum
    const frameRms = [];
    for (let pos = 0; pos + N <= samples.length; pos += hop) {
      let s2 = 0;
      for (let i = 0; i < N; i += 4) {
        const v = samples[pos + i];
        s2 += v * v;
      }
      frameRms.push({ pos, rms: Math.sqrt(s2 / (N / 4)) });
    }
    frameRms.sort((a, b) => a.rms - b.rms);
    const quietCount = Math.max(1, Math.min(24, Math.ceil(frameRms.length * 0.2)));
    const noiseMag = new Float32Array(half + 1);
    for (let qi = 0; qi < quietCount; qi++) {
      const pos = frameRms[qi].pos;
      for (let i = 0; i < N; i++) {
        re[i] = samples[pos + i] * win[i];
        im[i] = 0;
      }
      fftRadix2(re, im, false);
      for (let k = 0; k <= half; k++) {
        noiseMag[k] += Math.hypot(re[k], im[k]);
      }
    }
    for (let k = 0; k <= half; k++) noiseMag[k] /= quietCount;

    // Pass 2: Wiener-style spectral subtraction with musical-noise floor
    const norm = new Float32Array(samples.length);
    const overSub = 0.8 + amount * 1.9;
    const floorGain = 1 - amount * 0.86;
    for (let pos = 0; pos < samples.length; pos += hop) {
      for (let i = 0; i < N; i++) {
        const idx = pos + i;
        re[i] = idx < samples.length ? samples[idx] * win[i] : 0;
        im[i] = 0;
      }
      fftRadix2(re, im, false);
      for (let k = 0; k <= half; k++) {
        const mag = Math.hypot(re[k], im[k]);
        const cleanMag = Math.max(mag * floorGain, mag - noiseMag[k] * overSub);
        const g = mag > 1e-7 ? clamp(cleanMag / mag, floorGain, 1) : floorGain;
        re[k] *= g;
        im[k] *= g;
        if (k > 0 && k < half) {
          re[N - k] *= g;
          im[N - k] *= g;
        }
      }
      fftRadix2(re, im, true);
      for (let i = 0; i < N; i++) {
        const idx = pos + i;
        if (idx >= samples.length) break;
        const w = win[i];
        out[idx] += re[i] * w;
        norm[idx] += w * w;
      }
    }
    for (let i = 0; i < out.length; i++) {
      out[i] = norm[i] > 1e-6 ? out[i] / norm[i] : samples[i];
    }
    return out;
  }

  // =========================================================================
  // 3. Biquad Filters: 24dB/oct HPF/LPF + 6-Node Pro-Q Analytical & Offline EQ
  // =========================================================================
  function calcBiquadCoeffs(type, freqHz, sampleRate, q, gainDb = 0) {
    const w0 = (2 * Math.PI * clamp(freqHz, 12, sampleRate * 0.45)) / sampleRate;
    const cosW = Math.cos(w0);
    const sinW = Math.sin(w0);
    const alpha = sinW / (2 * Math.max(0.1, q));
    const A = Math.pow(10, gainDb / 40);
    let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
    if (type === 'highpass1') {
      const k = Math.tan(w0 * 0.5);
      const inv = 1 / (1 + k);
      return { b0: inv, b1: -inv, b2: 0, a1: (k - 1) * inv, a2: 0 };
    } else if (type === 'lowpass1') {
      const k = Math.tan(w0 * 0.5);
      const inv = 1 / (1 + k);
      return { b0: k * inv, b1: k * inv, b2: 0, a1: (k - 1) * inv, a2: 0 };
    } else if (type === 'highpass') {
      b0 = (1 + cosW) / 2;
      b1 = -(1 + cosW);
      b2 = (1 + cosW) / 2;
      a0 = 1 + alpha;
      a1 = -2 * cosW;
      a2 = 1 - alpha;
    } else if (type === 'lowpass') {
      b0 = (1 - cosW) / 2;
      b1 = 1 - cosW;
      b2 = (1 - cosW) / 2;
      a0 = 1 + alpha;
      a1 = -2 * cosW;
      a2 = 1 - alpha;
    } else if (type === 'notch') {
      b0 = 1;
      b1 = -2 * cosW;
      b2 = 1;
      a0 = 1 + alpha;
      a1 = -2 * cosW;
      a2 = 1 - alpha;
    } else if (type === 'bandpass') {
      b0 = alpha;
      b1 = 0;
      b2 = -alpha;
      a0 = 1 + alpha;
      a1 = -2 * cosW;
      a2 = 1 - alpha;
    } else if (type === 'lowshelf') {
      const sq = 2 * Math.sqrt(A) * alpha;
      b0 = A * ((A + 1) - (A - 1) * cosW + sq);
      b1 = 2 * A * ((A - 1) - (A + 1) * cosW);
      b2 = A * ((A + 1) - (A - 1) * cosW - sq);
      a0 = (A + 1) + (A - 1) * cosW + sq;
      a1 = -2 * ((A - 1) + (A + 1) * cosW);
      a2 = (A + 1) + (A - 1) * cosW - sq;
    } else if (type === 'highshelf') {
      const sq = 2 * Math.sqrt(A) * alpha;
      b0 = A * ((A + 1) + (A - 1) * cosW + sq);
      b1 = -2 * A * ((A - 1) + (A + 1) * cosW);
      b2 = A * ((A + 1) + (A - 1) * cosW - sq);
      a0 = (A + 1) - (A - 1) * cosW + sq;
      a1 = 2 * ((A - 1) - (A + 1) * cosW);
      a2 = (A + 1) - (A - 1) * cosW - sq;
    } else if (type === 'peaking') {
      b0 = 1 + alpha * A;
      b1 = -2 * cosW;
      b2 = 1 - alpha * A;
      a0 = 1 + alpha / A;
      a1 = -2 * cosW;
      a2 = 1 - alpha / A;
    }
    return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
  }

  function biquadMagnitudeDb(c, freqHz, sampleRate = 48000) {
    const w = (2 * Math.PI * clamp(freqHz, 10, sampleRate * 0.49)) / sampleRate;
    const cos1 = Math.cos(w);
    const sin1 = Math.sin(w);
    const cos2 = Math.cos(2 * w);
    const sin2 = Math.sin(2 * w);
    const numRe = c.b0 + c.b1 * cos1 + c.b2 * cos2;
    const numIm = -(c.b1 * sin1 + c.b2 * sin2);
    const denRe = 1 + c.a1 * cos1 + c.a2 * cos2;
    const denIm = -(c.a1 * sin1 + c.a2 * sin2);
    const mag2 = (numRe * numRe + numIm * numIm) / Math.max(1e-18, denRe * denRe + denIm * denIm);
    return 10 * Math.log10(Math.max(1e-12, mag2));
  }

  function computeProQMagnitudeDb(hpfEqCfg, freqHz, sampleRate = 48000) {
    if (!hpfEqCfg) return 0;
    let db = 0;
    if (hpfEqCfg.hpf?.enabled && Number(hpfEqCfg.hpf.freqHz) >= 20) {
      const hz = clamp(Number(hpfEqCfg.hpf.freqHz), 20, 400);
      const stages = BUTTERWORTH_STAGES[normalizeProQSlope(hpfEqCfg.hpf.slope)] || BUTTERWORTH_STAGES[24];
      for (const st of stages) {
        db += biquadMagnitudeDb(calcBiquadCoeffs(st.order === 1 ? 'highpass1' : 'highpass', hz, sampleRate, st.q), freqHz, sampleRate);
      }
    }
    if (Array.isArray(hpfEqCfg.bands)) {
      const lim = hpfEqCfg.proRange ? 12 : 6;
      for (const b of hpfEqCfg.bands) {
        if (!b || b.enabled === false) continue;
        const g = clamp(Number(b.gainDb) || 0, -lim, lim);
        const q = clamp(Number(b.q) || 1.0, 0.35, 18.0);
        const fHz = clamp(Number(b.freqHz) || 1000, 25, 18500);
        const type = normalizeProQBandType(b.type, 'peaking');
        if (type === 'notch') {
          const cNotch = calcBiquadCoeffs('notch', fHz, sampleRate, q);
          db += biquadMagnitudeDb(cNotch, freqHz, sampleRate);
          if (b.slope === 24) db += biquadMagnitudeDb(cNotch, freqHz, sampleRate);
        } else if (type === 'bandpass') {
          db += biquadMagnitudeDb(calcBiquadCoeffs('bandpass', fHz, sampleRate, q), freqHz, sampleRate);
        } else if (type === 'tilt') {
          if (Math.abs(g) < 0.02) continue;
          const qTilt = clamp(q, 0.35, 1.8);
          db += biquadMagnitudeDb(calcBiquadCoeffs('highshelf', fHz, sampleRate, qTilt, g * 0.5), freqHz, sampleRate);
          db += biquadMagnitudeDb(calcBiquadCoeffs('lowshelf', fHz, sampleRate, qTilt, -g * 0.5), freqHz, sampleRate);
        } else {
          if (Math.abs(g) < 0.02) continue;
          db += biquadMagnitudeDb(calcBiquadCoeffs(type, fHz, sampleRate, q, g), freqHz, sampleRate);
        }
      }
    }
    if (hpfEqCfg.lpf?.enabled && Number(hpfEqCfg.lpf.freqHz) <= 19500) {
      const hz = clamp(Number(hpfEqCfg.lpf.freqHz), 1800, 20000);
      const stages = BUTTERWORTH_STAGES[normalizeProQSlope(hpfEqCfg.lpf.slope)] || BUTTERWORTH_STAGES[24];
      for (const st of stages) {
        db += biquadMagnitudeDb(calcBiquadCoeffs(st.order === 1 ? 'lowpass1' : 'lowpass', hz, sampleRate, st.q), freqHz, sampleRate);
      }
    }
    return clamp(db, -42, 18);
  }

  function processProQOffline(samples, sampleRate, hpfEqCfg = {}) {
    const out = new Float32Array(samples);
    if (!hpfEqCfg || !hpfEqCfg.enabled) return out;
    if (hpfEqCfg.hpf?.enabled && Number(hpfEqCfg.hpf.freqHz) >= 20) {
      const hz = clamp(Number(hpfEqCfg.hpf.freqHz), 20, 400);
      const stages = BUTTERWORTH_STAGES[normalizeProQSlope(hpfEqCfg.hpf.slope)] || BUTTERWORTH_STAGES[24];
      for (const st of stages) {
        applyBiquadInPlace(out, calcBiquadCoeffs(st.order === 1 ? 'highpass1' : 'highpass', hz, sampleRate, st.q));
      }
    }
    if (Array.isArray(hpfEqCfg.bands)) {
      const lim = hpfEqCfg.proRange ? 12 : 6;
      for (const b of hpfEqCfg.bands) {
        if (!b || b.enabled === false) continue;
        const g = clamp(Number(b.gainDb) || 0, -lim, lim);
        const q = clamp(Number(b.q) || 1.0, 0.35, 18.0);
        const fHz = clamp(Number(b.freqHz) || 1000, 25, 18500);
        const type = normalizeProQBandType(b.type, 'peaking');
        if (type === 'notch') {
          const cNotch = calcBiquadCoeffs('notch', fHz, sampleRate, q);
          applyBiquadInPlace(out, cNotch);
          if (b.slope === 24) applyBiquadInPlace(out, cNotch);
        } else if (type === 'bandpass') {
          applyBiquadInPlace(out, calcBiquadCoeffs('bandpass', fHz, sampleRate, q));
        } else if (type === 'tilt') {
          if (Math.abs(g) < 0.05) continue;
          const qTilt = clamp(q, 0.35, 1.8);
          applyBiquadInPlace(out, calcBiquadCoeffs('highshelf', fHz, sampleRate, qTilt, g * 0.5));
          applyBiquadInPlace(out, calcBiquadCoeffs('lowshelf', fHz, sampleRate, qTilt, -g * 0.5));
        } else {
          if (Math.abs(g) < 0.05) continue;
          applyBiquadInPlace(out, calcBiquadCoeffs(type, fHz, sampleRate, q, g));
        }
      }
    }
    if (hpfEqCfg.lpf?.enabled && Number(hpfEqCfg.lpf.freqHz) <= 19500) {
      const hz = clamp(Number(hpfEqCfg.lpf.freqHz), 1800, 20000);
      const stages = BUTTERWORTH_STAGES[normalizeProQSlope(hpfEqCfg.lpf.slope)] || BUTTERWORTH_STAGES[24];
      for (const st of stages) {
        applyBiquadInPlace(out, calcBiquadCoeffs(st.order === 1 ? 'lowpass1' : 'lowpass', hz, sampleRate, st.q));
      }
    }
    return out;
  }

  function processToneEqOffline(samples, sampleRate, cfg = {}) {
    const out = new Float32Array(samples);
    if (!cfg || !cfg.enabled) return out;
    const warm = clamp(Number(cfg.warmthDb) || 0, -6, 6);
    const body = clamp(Number(cfg.bodyDb) || 0, -6, 6);
    const air = clamp(Number(cfg.airDb) || 0, -6, 6);
    if (Math.abs(warm) >= 0.05) applyBiquadInPlace(out, calcBiquadCoeffs('lowshelf', 85, sampleRate, 0.72, warm));
    if (Math.abs(body) >= 0.05) applyBiquadInPlace(out, calcBiquadCoeffs('peaking', 520, sampleRate, 0.75, body));
    if (Math.abs(air) >= 0.05) applyBiquadInPlace(out, calcBiquadCoeffs('highshelf', 10500, sampleRate, 0.68, air));
    return out;
  }

  function processTransientOffline(samples, sampleRate, cfg = {}) {
    const out = new Float32Array(samples);
    if (!cfg || !cfg.enabled) return out;
    const atkAmt = clamp(Number(cfg.attack) || 0, -100, 100) / 100;
    const susAmt = clamp(Number(cfg.sustain) || 0, -100, 100) / 100;
    if (Math.abs(atkAmt) < 0.01 && Math.abs(susAmt) < 0.01) return out;
    const fastA = Math.exp(-1 / (0.0022 * sampleRate));
    const fastR = Math.exp(-1 / (0.022 * sampleRate));
    const slowA = Math.exp(-1 / (0.028 * sampleRate));
    const slowR = Math.exp(-1 / (0.18 * sampleRate));
    let envFast = 0;
    let envSlow = 0;
    let gainSmooth = 1.0;
    const gSmoothCoeff = Math.exp(-1 / (0.004 * sampleRate));
    for (let i = 0; i < out.length; i++) {
      const a = Math.abs(out[i]);
      envFast = (a > envFast ? fastA : fastR) * envFast + (1 - (a > envFast ? fastA : fastR)) * a;
      envSlow = (a > envSlow ? slowA : slowR) * envSlow + (1 - (a > envSlow ? slowA : slowR)) * a;
      const denom = envFast + envSlow + 1e-4;
      const diff = clamp((envFast - envSlow) / denom, -1, 1);
      let dbDelta = 0;
      if (diff > 0) dbDelta += atkAmt * diff * 11.5;
      else dbDelta += susAmt * (-diff) * 9.5;
      const targetG = dbToLin(clamp(dbDelta, -12, 10));
      gainSmooth = gSmoothCoeff * gainSmooth + (1 - gSmoothCoeff) * targetG;
      out[i] = clamp(out[i] * gainSmooth, -0.995, 0.995);
    }
    return out;
  }

  function makeExciterCurve(mode, drivePct) {
    const n = 1024;
    const curve = new Float32Array(n);
    const k = 1 + (clamp(drivePct, 0, 100) / 100) * (mode === 'tape' ? 4.2 : 5.6);
    const bias = mode === 'tube' ? 0.16 * (clamp(drivePct, 0, 100) / 100) : 0;
    const norm = Math.max(1e-4, Math.tanh(k));
    const biasOffset = Math.tanh(bias);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      const y = (Math.tanh(k * x + bias) - biasOffset) / norm;
      curve[i] = clamp(y, -1, 1);
    }
    return curve;
  }

  function processExciterOffline(samples, sampleRate, cfg = {}) {
    const out = new Float32Array(samples);
    if (!cfg || !cfg.enabled) return out;
    const mix = clamp(Number(cfg.mix ?? 24), 0, 100) / 100;
    const drive = clamp(Number(cfg.drive ?? 26), 0, 100);
    if (mix < 0.005 || drive < 0.5) return out;
    const mode = ['tube', 'tape', 'air'].includes(cfg.mode) ? cfg.mode : 'tube';
    const wet = new Float32Array(samples);
    if (mode === 'air') {
      const toneHz = clamp(Number(cfg.toneHz ?? 3200), 1200, 9000);
      applyBiquadInPlace(wet, calcBiquadCoeffs('highpass', toneHz, sampleRate, 0.707));
    }
    const k = 1 + (drive / 100) * (mode === 'tape' ? 4.2 : 5.6);
    const bias = mode === 'tube' ? 0.16 * (drive / 100) : 0;
    const norm = Math.max(1e-4, Math.tanh(k));
    const biasOffset = Math.tanh(bias);
    for (let i = 0; i < out.length; i++) {
      const sat = (Math.tanh(k * wet[i] + bias) - biasOffset) / norm;
      out[i] = mode === 'air'
        ? clamp(samples[i] + sat * mix * 0.55, -0.995, 0.995)
        : clamp(samples[i] * (1 - mix * 0.65) + sat * mix * 0.72, -0.995, 0.995);
    }
    return out;
  }

  function processChorusOffline(left, right, sampleRate, cfg = {}) {
    const outL = new Float32Array(left);
    const outR = new Float32Array(right || left);
    if (!cfg || !cfg.enabled) return { left: outL, right: outR };
    const mix = clamp(Number(cfg.mix ?? 22), 0, 70) / 100;
    const depth = clamp(Number(cfg.depth ?? 34), 0, 100) / 100;
    const rateHz = clamp(Number(cfg.rateHz ?? 0.85), 0.15, 4.0);
    const width = clamp(Number(cfg.width ?? 115), 0, 200) / 100;
    const baseDelaySamp = Math.round(0.014 * sampleRate);
    const maxModSamp = Math.round(0.0065 * depth * sampleRate);
    const bufLen = baseDelaySamp + maxModSamp + 16;
    const ringL = new Float32Array(bufLen);
    const ringR = new Float32Array(bufLen);
    const dryG = Math.cos(mix * Math.PI * 0.45);
    const wetG = Math.sin(mix * Math.PI * 0.5);
    const omega = (2 * Math.PI * rateHz) / sampleRate;
    let wp = 0;
    for (let i = 0; i < outL.length; i++) {
      const inL = left[i];
      const inR = (right || left)[i];
      ringL[wp] = inL;
      ringR[wp] = inR;
      const dL = baseDelaySamp + maxModSamp * Math.sin(omega * i);
      const dR = baseDelaySamp + maxModSamp * Math.cos(omega * i);
      const readFrac = (ring, d) => {
        let rp = wp - d;
        while (rp < 0) rp += bufLen;
        const i0 = Math.floor(rp) % bufLen;
        const i1 = (i0 + 1) % bufLen;
        const f = rp - Math.floor(rp);
        return ring[i0] * (1 - f) + ring[i1] * f;
      };
      let sL = mix > 0.005 ? (inL * dryG + readFrac(ringL, dL) * wetG) : inL;
      let sR = mix > 0.005 ? (inR * dryG + readFrac(ringR, dR) * wetG) : inR;
      if (Math.abs(width - 1.0) > 0.01) {
        const mid = 0.5 * (sL + sR);
        const side = 0.5 * (sL - sR) * width;
        sL = clamp(mid + side, -0.995, 0.995);
        sR = clamp(mid - side, -0.995, 0.995);
      }
      outL[i] = sL;
      outR[i] = sR;
      wp = (wp + 1) % bufLen;
    }
    return { left: outL, right: outR };
  }

  function computeDelayTimeSec(subdiv, bpm = 96) {
    const d = DELAY_SUBDIVS[subdiv] || DELAY_SUBDIVS.dotted_8;
    if (d.fixedMs) return clamp(d.fixedMs / 1000, 0.04, 1.5);
    const safeBpm = clamp(Number(bpm) || 96, 40, 240);
    return clamp((d.beats * 60) / safeBpm, 0.05, 1.5);
  }

  function processDelayOffline(left, right, sampleRate, cfg = {}, bpm = 96) {
    const outL = new Float32Array(left);
    const outR = new Float32Array(right || left);
    const mix = clamp(Number(cfg.mix ?? 0.12), 0, 0.65);
    if (!cfg.enabled || mix <= 0.005) return { left: outL, right: outR };
    const timeSec = computeDelayTimeSec(cfg.subdiv, bpm);
    const delaySampL = Math.max(64, Math.round(timeSec * sampleRate));
    const delaySampR = cfg.pingPong !== false ? Math.max(64, Math.round(timeSec * 0.5 * sampleRate)) : delaySampL;
    const bufSize = Math.max(delaySampL, delaySampR) + 8;
    const bufL = new Float32Array(bufSize);
    const bufR = new Float32Array(bufSize);
    const fb = clamp(Number(cfg.feedback ?? 0.24), 0, 0.78);
    const dampAlpha = clamp((2 * Math.PI * clamp(Number(cfg.dampHz ?? 4200), 1000, 14000)) / (sampleRate + 2 * Math.PI * clamp(Number(cfg.dampHz ?? 4200), 1000, 14000)), 0.05, 0.92);
    const dryG = Math.cos(mix * Math.PI * 0.45);
    const wetG = Math.sin(mix * Math.PI * 0.5);
    let wp = 0, lpL = 0, lpR = 0;
    const pp = cfg.pingPong !== false;
    for (let i = 0; i < outL.length; i++) {
      const rpL = (wp - delaySampL + bufSize) % bufSize;
      const rpR = (wp - delaySampR + bufSize) % bufSize;
      const tapL = bufL[rpL];
      const tapR = bufR[rpR];
      lpL += dampAlpha * (tapL - lpL);
      lpR += dampAlpha * (tapR - lpR);
      const inL = left[i];
      const inR = (right || left)[i];
      if (pp) {
        bufL[wp] = inL + lpR * fb;
        bufR[wp] = inR + lpL * fb;
      } else {
        bufL[wp] = inL + lpL * fb;
        bufR[wp] = inR + lpR * fb;
      }
      outL[i] = inL * dryG + lpL * wetG;
      outR[i] = inR * dryG + lpR * wetG;
      wp = (wp + 1) % bufSize;
    }
    return { left: outL, right: outR };
  }
  function applyBiquadInPlace(buf, c) {
    let z1 = 0, z2 = 0;
    const { b0, b1, b2, a1, a2 } = c;
    for (let i = 0; i < buf.length; i++) {
      const x = buf[i];
      const y = b0 * x + z1;
      z1 = b1 * x - a1 * y + z2;
      z2 = b2 * x - a2 * y;
      buf[i] = y;
    }
  }

  function processHpfAndEqOffline(samples, sampleRate, hpfCfg = {}, eqCfg = {}) {
    const out = new Float32Array(samples);
    if (hpfCfg.enabled && Number(hpfCfg.freqHz) >= 20) {
      const hz = clamp(Number(hpfCfg.freqHz), 20, 260);
      // 4th-order Butterworth (24dB/oct): Q1=0.5412, Q2=1.3065
      applyBiquadInPlace(out, calcBiquadCoeffs('highpass', hz, sampleRate, 0.5411961));
      applyBiquadInPlace(out, calcBiquadCoeffs('highpass', hz, sampleRate, 1.3065630));
    }
    if (eqCfg.enabled) {
      const lowDb = clamp(Number(eqCfg.lowDb) || 0, -6, 6);
      const midDb = clamp(Number(eqCfg.midDb) || 0, -6, 6);
      const highDb = clamp(Number(eqCfg.highDb) || 0, -6, 6);
      if (Math.abs(lowDb) > 0.05) applyBiquadInPlace(out, calcBiquadCoeffs('lowshelf', 120, sampleRate, 0.707, lowDb));
      if (Math.abs(midDb) > 0.05) applyBiquadInPlace(out, calcBiquadCoeffs('peaking', 1000, sampleRate, 1.0, midDb));
      if (Math.abs(highDb) > 0.05) applyBiquadInPlace(out, calcBiquadCoeffs('highshelf', 6500, sampleRate, 0.707, highDb));
    }
    return out;
  }

  // =========================================================================
  // 4. Foolproof Soft-Knee Compressor (Offline)
  // =========================================================================
  function processCompressorOffline(samples, sampleRate, cfg = {}) {
    const out = new Float32Array(samples);
    const amt = clamp(Number(cfg.amount ?? 42), 0, 100) / 100;
    if (!cfg.enabled || amt <= 0.005) return out;
    const preset = COMP_PRESETS[cfg.preset] || COMP_PRESETS.gentle;
    const threshDb = preset.threshold + (1 - amt) * 10;
    const ratio = 1 + (preset.ratio - 1) * (0.45 + 0.55 * amt);
    const knee = 6.0;
    const atk = Math.exp(-1 / (Math.max(0.002, preset.attack) * sampleRate));
    const rel = Math.exp(-1 / (Math.max(0.02, preset.release) * sampleRate));
    const makeupLin = dbToLin(preset.makeup * amt * 0.75);

    let envDb = -90;
    for (let i = 0; i < out.length; i++) {
      const inDb = linToDb(out[i]);
      const coeff = inDb > envDb ? atk : rel;
      envDb = coeff * envDb + (1 - coeff) * inDb;
      let over = envDb - threshDb;
      let grDb = 0;
      if (over > knee * 0.5) {
        grDb = over * (1 - 1 / ratio);
      } else if (over > -knee * 0.5) {
        const x = over + knee * 0.5;
        grDb = ((1 - 1 / ratio) * x * x) / (2 * knee);
      }
      out[i] *= dbToLin(-grDb) * makeupLin;
    }
    return out;
  }

  // =========================================================================
  // 5. Procedural Velvet-Noise Stereo IR Reverb (Shared by Live & Offline)
  // =========================================================================
  function buildProceduralStereoIR(sampleRate, presetId = 'studio_room', decayOverride = null) {
    const p = REVERB_PRESETS[presetId] || REVERB_PRESETS.studio_room;
    const decay = clamp(Number(decayOverride) || p.decay || 1.0, 0.35, 3.2);
    const len = Math.max(1024, Math.min(Math.round(sampleRate * decay), Math.round(sampleRate * 3.2)));
    const left = new Float32Array(len);
    const right = new Float32Array(len);
    const preDelaySamp = Math.round((p.preDelayMs / 1000) * sampleRate);

    // Deterministic Mulberry32 PRNG for reproducible velvet noise
    let seed = 0x5f3759df ^ (presetId.length * 2654435761);
    const rand = () => {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    const gridStep = Math.max(12, Math.round(sampleRate / 2400));
    for (let i = preDelaySamp; i < len; i += gridStep) {
      const env = Math.exp((-6.91 * (i - preDelaySamp)) / Math.max(1, len - preDelaySamp));
      const offL = Math.min(len - 1, i + Math.floor(rand() * gridStep));
      const offR = Math.min(len - 1, i + Math.floor(rand() * gridStep));
      left[offL] += (rand() > 0.5 ? 1 : -1) * env;
      right[offR] += (rand() > 0.5 ? 1 : -1) * env;
    }

    // Subtle early reflections
    const earlyMs = [11, 19, 29, 43, 61];
    earlyMs.forEach((ms, idx) => {
      const sL = preDelaySamp + Math.round((ms / 1000) * sampleRate);
      const sR = preDelaySamp + Math.round(((ms + 3.5) / 1000) * sampleRate);
      const g = 0.35 * Math.pow(0.74, idx);
      if (sL < len) left[sL] += g * (idx % 2 ? -1 : 1);
      if (sR < len) right[sR] += g * (idx % 2 ? 1 : -1);
    });

    // 180Hz HPF so reverb tail stays clean and never muddies low-end
    const hpfC = calcBiquadCoeffs('highpass', 180, sampleRate, 0.707);
    applyBiquadInPlace(left, hpfC);
    applyBiquadInPlace(right, hpfC);
    // Gentle high-frequency damping
    const lpAlpha = clamp((p.dampHz || 4800) / (sampleRate * 0.5), 0.12, 0.75);
    let lpL = 0, lpR = 0;
    for (let i = 0; i < len; i++) {
      lpL += lpAlpha * (left[i] - lpL);
      lpR += lpAlpha * (right[i] - lpR);
      left[i] = lpL;
      right[i] = lpR;
    }
    // Normalize RMS energy for predictable wet mix
    let e = 0;
    for (let i = 0; i < len; i++) e += left[i] * left[i] + right[i] * right[i];
    const normGain = 0.42 / Math.max(0.01, Math.sqrt(e / (len * 2)) * Math.sqrt(len / (sampleRate * 0.05)));
    for (let i = 0; i < len; i++) {
      left[i] *= normGain;
      right[i] *= normGain;
    }
    return { left, right, sampleRate, length: len };
  }

  function convolveOverlapAdd(signal, ir) {
    // Partitioned FFT overlap-add convolution (blockSize=2048, FFT=4096)
    const B = 2048;
    const F = B * 2;
    const out = new Float32Array(signal.length);
    const irTruncLen = Math.min(ir.length, B * 24);
    const numParts = Math.ceil(irTruncLen / B);
    const irReParts = [];
    const irImParts = [];
    for (let p = 0; p < numParts; p++) {
      const re = new Float32Array(F);
      const im = new Float32Array(F);
      const off = p * B;
      const nCopy = Math.min(B, irTruncLen - off);
      for (let i = 0; i < nCopy; i++) re[i] = ir[off + i];
      fftRadix2(re, im, false);
      irReParts.push(re);
      irImParts.push(im);
    }

    const sigRe = new Float32Array(F);
    const sigIm = new Float32Array(F);
    const accRe = new Float32Array(F);
    const accIm = new Float32Array(F);
    const histRe = [];
    const histIm = [];

    for (let pos = 0; pos < signal.length; pos += B) {
      sigRe.fill(0);
      sigIm.fill(0);
      const nCopy = Math.min(B, signal.length - pos);
      for (let i = 0; i < nCopy; i++) sigRe[i] = signal[pos + i];
      fftRadix2(sigRe, sigIm, false);
      histRe.unshift(new Float32Array(sigRe));
      histIm.unshift(new Float32Array(sigIm));
      if (histRe.length > numParts) {
        histRe.pop();
        histIm.pop();
      }
      accRe.fill(0);
      accIm.fill(0);
      const activeParts = Math.min(numParts, histRe.length);
      for (let p = 0; p < activeParts; p++) {
        const hR = histRe[p], hI = histIm[p];
        const kR = irReParts[p], kI = irImParts[p];
        for (let i = 0; i < F; i++) {
          accRe[i] += hR[i] * kR[i] - hI[i] * kI[i];
          accIm[i] += hR[i] * kI[i] + hI[i] * kR[i];
        }
      }
      fftRadix2(accRe, accIm, true);
      for (let i = 0; i < F; i++) {
        const idx = pos + i;
        if (idx >= out.length) break;
        out[idx] += accRe[i];
      }
    }
    return out;
  }

  function applyProceduralReverbOffline(left, right, sampleRate, cfg = {}) {
    const outL = new Float32Array(left);
    const outR = new Float32Array(right);
    const mix = clamp(Number(cfg.mix ?? 0.18), 0, 0.65);
    if (!cfg.enabled || cfg.preset === 'off' || mix <= 0.005) {
      return { left: outL, right: outR };
    }
    const ir = buildProceduralStereoIR(sampleRate, cfg.preset, cfg.decay);
    const wetL = convolveOverlapAdd(left, ir.left);
    const wetR = convolveOverlapAdd(right, ir.right);
    const dryG = Math.cos(mix * Math.PI * 0.45);
    const wetG = Math.sin(mix * Math.PI * 0.5);
    for (let i = 0; i < outL.length; i++) {
      outL[i] = left[i] * dryG + wetL[i] * wetG;
      outR[i] = right[i] * dryG + wetR[i] * wetG;
    }
    return { left: outL, right: outR };
  }

  // =========================================================================
  // 6. ITU-R BS.1770 K-Weighted LUFS & Lookahead -1 dBTP Brickwall Limiter
  // =========================================================================
  function measureIntegratedLufs(left, right, sampleRate) {
    if (!left || !left.length) return -70;
    const lF = new Float32Array(left);
    const rF = new Float32Array(right || left);
    // Stage 1: K-weighting high-shelf (+4 dB @ 1681 Hz) + Stage 2: RLB HPF (38 Hz)
    const shelf = calcBiquadCoeffs('highshelf', 1681.97, sampleRate, 0.707, 4.0);
    const hpf = calcBiquadCoeffs('highpass', 38.13, sampleRate, 0.5);
    applyBiquadInPlace(lF, shelf);
    applyBiquadInPlace(lF, hpf);
    applyBiquadInPlace(rF, shelf);
    applyBiquadInPlace(rF, hpf);

    const blockSamp = Math.max(256, Math.round(sampleRate * 0.4));
    const stepSamp = Math.max(64, Math.round(sampleRate * 0.1));
    const energies = [];
    for (let pos = 0; pos + blockSamp <= lF.length; pos += stepSamp) {
      let sL = 0, sR = 0;
      for (let i = 0; i < blockSamp; i++) {
        const a = lF[pos + i];
        const b = rF[pos + i];
        sL += a * a;
        sR += b * b;
      }
      const z = (sL + sR) / blockSamp;
      const lufs = -0.691 + 10 * Math.log10(Math.max(1e-12, z));
      if (lufs > -70) energies.push(z);
    }
    if (!energies.length) {
      let sum = 0;
      for (let i = 0; i < lF.length; i++) sum += lF[i] * lF[i] + rF[i] * rF[i];
      return -0.691 + 10 * Math.log10(Math.max(1e-12, sum / Math.max(1, lF.length)));
    }
    const meanAbs = energies.reduce((a, b) => a + b, 0) / energies.length;
    const relThresh = meanAbs * 0.1; // -10 LU relative gate
    const gated = energies.filter((z) => z >= relThresh);
    const finalMean = (gated.length ? gated : energies).reduce((a, b) => a + b, 0) / Math.max(1, (gated.length ? gated : energies).length);
    return +(-0.691 + 10 * Math.log10(Math.max(1e-12, finalMean))).toFixed(2);
  }

  function applyMasterLufsAndLimiter(left, right, sampleRate, cfg = {}) {
    const outL = new Float32Array(left);
    const outR = new Float32Array(right || left);
    const targetLufs = Number(cfg.targetLufs ?? -14);
    const ceilingDb = clamp(Number(cfg.ceilingDb ?? -1.0), -3.0, -0.3);
    const ceilingLin = dbToLin(ceilingDb);

    if (cfg.lufsAlign !== false) {
      const curLufs = measureIntegratedLufs(outL, outR, sampleRate);
      if (curLufs > -55) {
        const gainDb = clamp(targetLufs - curLufs, -12, 12);
        const gainLin = dbToLin(gainDb);
        for (let i = 0; i < outL.length; i++) {
          outL[i] *= gainLin;
          outR[i] *= gainLin;
        }
      }
    }

    // 2ms lookahead brickwall peak limiter with smooth release
    const lookahead = Math.max(16, Math.round(sampleRate * 0.002));
    const relCoeff = Math.exp(-1 / (0.065 * sampleRate));
    let gain = 1.0;
    for (let i = 0; i < outL.length; i++) {
      let peak = Math.max(Math.abs(outL[i]), Math.abs(outR[i]));
      const end = Math.min(outL.length, i + lookahead);
      for (let j = i + 1; j < end; j += 2) {
        const p = Math.max(Math.abs(outL[j]), Math.abs(outR[j]));
        if (p > peak) peak = p;
      }
      const desired = peak > ceilingLin ? (ceilingLin / peak) : 1.0;
      if (desired < gain) gain = desired;
      else gain = relCoeff * gain + (1 - relCoeff) * desired;
      outL[i] = clamp(outL[i] * gain, -ceilingLin, ceilingLin);
      outR[i] = clamp(outR[i] * gain, -ceilingLin, ceilingLin);
    }

    let maxPeak = 0;
    for (let i = 0; i < outL.length; i++) {
      const p = Math.max(Math.abs(outL[i]), Math.abs(outR[i]));
      if (p > maxPeak) maxPeak = p;
    }
    return {
      left: outL,
      right: outR,
      peakDb: +linToDb(maxPeak).toFixed(2),
      integratedLufs: measureIntegratedLufs(outL, outR, sampleRate)
    };
  }

  // =========================================================================
  // Unified 4-Track Offline Render Entry (Matches Step 5 DAW Console Settings)
  // =========================================================================
  function renderOfflineMixedAudio(score, tracks = {}) {
    const sampleRate = tracks.sampleRate || 48000;
    const len = Math.max(
      tracks.videoLeft?.length || 0,
      tracks.bgmLeft?.length || 0,
      tracks.synthLeft?.length || 0,
      tracks.keyLeft?.length || 0,
      tracks.metroLeft?.length || 0
    );
    if (!len) {
      return { left: new Float32Array(0), right: new Float32Array(0), peakDb: -90, integratedLufs: -70, staticCurve: new Array(16).fill(0) };
    }
    const ensureCh = (arr) => {
      if (!arr) return new Float32Array(len);
      if (arr.length === len) return new Float32Array(arr);
      const r = new Float32Array(len);
      r.set(arr.subarray(0, Math.min(len, arr.length)));
      return r;
    };

    const cfg = ensureScoreMixConfig(score);
    const bpm = Number(score?.editBpm) || Number(score?.bpm) || 96;
    const gains = tracks.gains || ((typeof BgmRuntime !== 'undefined' && BgmRuntime && score)
      ? BgmRuntime.getEffectiveMixGains(score)
      : { bgm: 1, video: 1, synth: 1, metro: 0.8 });

    const hasExplicit4 = Boolean(tracks.videoLeft || tracks.synthLeft);
    const chData = {
      video: {
        L: ensureCh(tracks.videoLeft),
        R: ensureCh(tracks.videoRight || tracks.videoLeft),
        gain: Number(gains.video ?? (tracks.videoLeft ? 1 : 0))
      },
      bgm: {
        L: ensureCh(tracks.bgmLeft),
        R: ensureCh(tracks.bgmRight || tracks.bgmLeft),
        gain: Number(gains.bgm ?? 1)
      },
      synth: {
        L: ensureCh(hasExplicit4 ? tracks.synthLeft : tracks.keyLeft),
        R: ensureCh(hasExplicit4 ? (tracks.synthRight || tracks.synthLeft) : (tracks.keyRight || tracks.keyLeft)),
        gain: Number(hasExplicit4 ? (gains.synth ?? 1) : (gains.key ?? gains.synth ?? 1))
      },
      metro: {
        L: ensureCh(tracks.metroLeft),
        R: ensureCh(tracks.metroRight || tracks.metroLeft),
        gain: Number(gains.metro ?? 0.8)
      }
    };

    const focusId = (!hasExplicit4 && tracks.keyLeft && !tracks.videoLeft) ? 'synth' : cfg.focusTrack;
    const duckId = cfg.duckTargetTrack;
    const duckTrackCfg = cfg.tracks[duckId];
    let computedStaticCurve = duckTrackCfg?.trackspacer?.staticCurve || new Array(TRACKSPACER_BANDS.length).fill(0);

    const processSingleTrack = (id, allowTrackspacer) => {
      const d = chData[id];
      const tc = cfg.tracks[id];
      if (!d || !tc || d.gain <= 0.0005) return;
      for (const modId of tc.moduleOrder) {
        if (modId === 'denoise' && tc.denoise.enabled) {
          d.L = processDenoiseOffline(d.L, sampleRate, tc.denoise);
          d.R = processDenoiseOffline(d.R, sampleRate, tc.denoise);
        } else if (modId === 'hpf_eq' && tc.hpf_eq.enabled) {
          d.L = processProQOffline(d.L, sampleRate, tc.hpf_eq);
          d.R = processProQOffline(d.R, sampleRate, tc.hpf_eq);
        } else if (modId === 'tone_eq' && tc.tone_eq?.enabled) {
          d.L = processToneEqOffline(d.L, sampleRate, tc.tone_eq);
          d.R = processToneEqOffline(d.R, sampleRate, tc.tone_eq);
        } else if (modId === 'transient' && tc.transient?.enabled) {
          d.L = processTransientOffline(d.L, sampleRate, tc.transient);
          d.R = processTransientOffline(d.R, sampleRate, tc.transient);
        } else if (modId === 'trackspacer' && allowTrackspacer && id === duckId && tc.trackspacer.enabled) {
          const keyD = chData[focusId] || chData.synth;
          const keyMono = new Float32Array(len);
          for (let i = 0; i < len; i++) keyMono[i] = 0.5 * (keyD.L[i] + keyD.R[i]);
          if (tc.trackspacer.mode === 'static' && !tc.trackspacer.staticCurve.some((v) => v > 0.02)) {
            computedStaticCurve = analyzeStaticTrackspacerCurve(keyMono, sampleRate);
          }
          const tsCfg = { ...tc.trackspacer, staticCurve: computedStaticCurve };
          d.L = processTrackspacerOffline(d.L, keyMono, sampleRate, tsCfg);
          d.R = processTrackspacerOffline(d.R, keyMono, sampleRate, tsCfg);
        } else if (modId === 'comp' && tc.comp.enabled) {
          d.L = processCompressorOffline(d.L, sampleRate, tc.comp);
          d.R = processCompressorOffline(d.R, sampleRate, tc.comp);
        } else if (modId === 'exciter' && tc.exciter?.enabled) {
          d.L = processExciterOffline(d.L, sampleRate, tc.exciter);
          d.R = processExciterOffline(d.R, sampleRate, tc.exciter);
        } else if (modId === 'chorus' && tc.chorus?.enabled) {
          const ch = processChorusOffline(d.L, d.R, sampleRate, tc.chorus);
          d.L = ch.left;
          d.R = ch.right;
        } else if (modId === 'reverb' && tc.reverb.enabled && tc.reverb.preset !== 'off') {
          const rv = applyProceduralReverbOffline(d.L, d.R, sampleRate, tc.reverb);
          d.L = rv.left;
          d.R = rv.right;
        } else if (modId === 'delay' && tc.delay.enabled) {
          const dl = processDelayOffline(d.L, d.R, sampleRate, tc.delay, bpm);
          d.L = dl.left;
          d.R = dl.right;
        }
      }
    };

    if (!cfg.bypassAB) {
      processSingleTrack(focusId, false);
      for (const id of TRACK_IDS) {
        if (id === focusId) continue;
        processSingleTrack(id, true);
      }
    }

    let mixL = new Float32Array(len);
    let mixR = new Float32Array(len);
    const masterGain = clamp(Number(cfg.master?.gain ?? 1.0), 0, 1.5);
    for (let i = 0; i < len; i++) {
      let sL = 0, sR = 0;
      for (const id of TRACK_IDS) {
        const d = chData[id];
        if (d.gain > 0.0005) {
          sL += d.L[i] * d.gain;
          sR += d.R[i] * d.gain;
        }
      }
      mixL[i] = sL;
      mixR[i] = sR;
    }

    if (cfg.bypassAB) {
      let maxPeak = 0;
      for (let i = 0; i < len; i++) {
        mixL[i] = clamp(mixL[i] * masterGain, -0.99, 0.99);
        mixR[i] = clamp(mixR[i] * masterGain, -0.99, 0.99);
        maxPeak = Math.max(maxPeak, Math.abs(mixL[i]), Math.abs(mixR[i]));
      }
      return {
        left: mixL,
        right: mixR,
        peakDb: +linToDb(maxPeak).toFixed(2),
        integratedLufs: measureIntegratedLufs(mixL, mixR, sampleRate),
        staticCurve: computedStaticCurve
      };
    }

    // Master Bus FX Chain (Bus EQ / Glue Comp / Bus Reverb / Bus Delay / Denoise)
    const mb = cfg.masterBus;
    if (mb) {
      for (const modId of mb.moduleOrder) {
        if (modId === 'denoise' && mb.denoise.enabled) {
          mixL = processDenoiseOffline(mixL, sampleRate, mb.denoise);
          mixR = processDenoiseOffline(mixR, sampleRate, mb.denoise);
        } else if (modId === 'hpf_eq' && mb.hpf_eq.enabled) {
          mixL = processProQOffline(mixL, sampleRate, mb.hpf_eq);
          mixR = processProQOffline(mixR, sampleRate, mb.hpf_eq);
        } else if (modId === 'tone_eq' && mb.tone_eq?.enabled) {
          mixL = processToneEqOffline(mixL, sampleRate, mb.tone_eq);
          mixR = processToneEqOffline(mixR, sampleRate, mb.tone_eq);
        } else if (modId === 'comp' && mb.comp.enabled) {
          mixL = processCompressorOffline(mixL, sampleRate, mb.comp);
          mixR = processCompressorOffline(mixR, sampleRate, mb.comp);
        } else if (modId === 'exciter' && mb.exciter?.enabled) {
          mixL = processExciterOffline(mixL, sampleRate, mb.exciter);
          mixR = processExciterOffline(mixR, sampleRate, mb.exciter);
        } else if (modId === 'chorus' && mb.chorus?.enabled) {
          const ch = processChorusOffline(mixL, mixR, sampleRate, mb.chorus);
          mixL = ch.left;
          mixR = ch.right;
        } else if (modId === 'reverb' && mb.reverb.enabled && mb.reverb.preset !== 'off') {
          const rv = applyProceduralReverbOffline(mixL, mixR, sampleRate, mb.reverb);
          mixL = rv.left;
          mixR = rv.right;
        } else if (modId === 'delay' && mb.delay.enabled) {
          const dl = processDelayOffline(mixL, mixR, sampleRate, mb.delay, bpm);
          mixL = dl.left;
          mixR = dl.right;
        }
      }
    }
    if (Math.abs(masterGain - 1.0) > 1e-4) {
      for (let i = 0; i < len; i++) {
        mixL[i] *= masterGain;
        mixR[i] *= masterGain;
      }
    }

    const mastered = applyMasterLufsAndLimiter(mixL, mixR, sampleRate, cfg.master);
    return { ...mastered, staticCurve: computedStaticCurve };
  }

  // =========================================================================
  // Real-Time 4-Track DAW Web Audio Bus (Instant A/B, Per-Track FX, RTA & Meters)
  // =========================================================================
  function createLiveTrackStrip(ctx, trackId) {
    const input = ctx.createGain();
    const trimGain = ctx.createGain();
    input.connect(trimGain);

    const keyTapAnalyser = ctx.createAnalyser();
    keyTapAnalyser.fftSize = 1024;
    keyTapAnalyser.smoothingTimeConstant = 0.72;
    trimGain.connect(keyTapAnalyser);

    const dryGain = ctx.createGain();
    const wetIn = ctx.createGain();
    const wetOut = ctx.createGain();
    const stripOut = ctx.createGain();
    trimGain.connect(dryGain);
    trimGain.connect(wetIn);
    dryGain.connect(stripOut);
    wetOut.connect(stripOut);

    const denoiseFilter = ctx.createBiquadFilter();
    denoiseFilter.type = 'highshelf';
    denoiseFilter.frequency.value = 7200;
    denoiseFilter.gain.value = 0;
    const gateGain = ctx.createGain();
    gateGain.gain.value = 1;
    denoiseFilter.connect(gateGain);

    const hpfStages = [0, 1, 2, 3].map(() => {
      const f = ctx.createBiquadFilter();
      f.type = 'allpass'; f.frequency.value = 10; f.Q.value = 0.707;
      return f;
    });
    const eqBands = ['lowshelf', 'peaking', 'peaking', 'highshelf'].map((tp, idx) => {
      const f = ctx.createBiquadFilter();
      f.type = tp;
      f.frequency.value = [120, 420, 2600, 9000][idx];
      f.Q.value = 1.0;
      f.gain.value = 0;
      return f;
    });
    const eqBands2 = [0, 1, 2, 3].map(() => {
      const f = ctx.createBiquadFilter();
      f.type = 'allpass'; f.frequency.value = 1000; f.Q.value = 1.0; f.gain.value = 0;
      return f;
    });
    const lpfStages = [0, 1, 2, 3].map(() => {
      const f = ctx.createBiquadFilter();
      f.type = 'allpass'; f.frequency.value = 20000; f.Q.value = 0.707;
      return f;
    });
    const hpf1 = hpfStages[0];
    const lpf2 = lpfStages[3];
    hpfStages[0].connect(hpfStages[1]);
    hpfStages[1].connect(hpfStages[2]);
    hpfStages[2].connect(hpfStages[3]);
    hpfStages[3].connect(eqBands[0]);
    eqBands[0].connect(eqBands2[0]);
    eqBands2[0].connect(eqBands[1]);
    eqBands[1].connect(eqBands2[1]);
    eqBands2[1].connect(eqBands[2]);
    eqBands[2].connect(eqBands2[2]);
    eqBands2[2].connect(eqBands[3]);
    eqBands[3].connect(eqBands2[3]);
    eqBands2[3].connect(lpfStages[0]);
    lpfStages[0].connect(lpfStages[1]);
    lpfStages[1].connect(lpfStages[2]);
    lpfStages[2].connect(lpfStages[3]);

    // Analog Tone EQ (3 musical shelves/bells)
    const toneLow = ctx.createBiquadFilter();
    toneLow.type = 'lowshelf'; toneLow.frequency.value = 85; toneLow.gain.value = 0;
    const toneMid = ctx.createBiquadFilter();
    toneMid.type = 'peaking'; toneMid.frequency.value = 520; toneMid.Q.value = 0.75; toneMid.gain.value = 0;
    const toneAir = ctx.createBiquadFilter();
    toneAir.type = 'highshelf'; toneAir.frequency.value = 10500; toneAir.gain.value = 0;
    toneLow.connect(toneMid);
    toneMid.connect(toneAir);

    // Transient Shaper (live presence punch + dynamic gain stage)
    const transShelf = ctx.createBiquadFilter();
    transShelf.type = 'peaking'; transShelf.frequency.value = 3800; transShelf.Q.value = 0.9; transShelf.gain.value = 0;
    const transBody = ctx.createBiquadFilter();
    transBody.type = 'lowshelf'; transBody.frequency.value = 260; transBody.gain.value = 0;
    const transGain = ctx.createGain();
    transGain.gain.value = 1;
    transShelf.connect(transBody);
    transBody.connect(transGain);

    // Harmonic Exciter & Tube Saturation
    const excIn = ctx.createGain();
    const excDry = ctx.createGain();
    const excWet = ctx.createGain();
    const excOut = ctx.createGain();
    const excHpf = ctx.createBiquadFilter();
    excHpf.type = 'highpass'; excHpf.frequency.value = 20; excHpf.Q.value = 0.707;
    const excShaper = ctx.createWaveShaper();
    excShaper.oversample = '2x';
    excShaper.curve = makeExciterCurve('tube', 0);
    excDry.gain.value = 1;
    excWet.gain.value = 0;
    excIn.connect(excDry);
    excDry.connect(excOut);
    excIn.connect(excHpf);
    excHpf.connect(excShaper);
    excShaper.connect(excWet);
    excWet.connect(excOut);

    // Stereo Chorus & Widener
    const choIn = ctx.createGain();
    const choDry = ctx.createGain();
    const choWet = ctx.createGain();
    const choOut = ctx.createGain();
    const choDelL = ctx.createDelay(0.1);
    const choDelR = ctx.createDelay(0.1);
    choDelL.delayTime.value = 0.014;
    choDelR.delayTime.value = 0.018;
    const choModL = ctx.createGain();
    const choModR = ctx.createGain();
    choModL.gain.value = 0;
    choModR.gain.value = 0;
    choModL.connect(choDelL.delayTime);
    choModR.connect(choDelR.delayTime);
    const choMerger = ctx.createChannelMerger(2);
    choDry.gain.value = 1;
    choWet.gain.value = 0;
    choIn.connect(choDry);
    choDry.connect(choOut);
    choIn.connect(choDelL);
    choIn.connect(choDelR);
    choDelL.connect(choMerger, 0, 0);
    choDelR.connect(choMerger, 0, 1);
    choMerger.connect(choWet);
    choWet.connect(choOut);

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = 0;
    comp.knee.value = 10;
    comp.ratio.value = 1;
    comp.attack.value = 0.018;
    comp.release.value = 0.16;
    const compMakeup = ctx.createGain();
    compMakeup.gain.value = 1;
    comp.connect(compMakeup);

    const revIn = ctx.createGain();
    const revDry = ctx.createGain();
    const revWet = ctx.createGain();
    const revOut = ctx.createGain();
    revDry.gain.value = 1;
    revWet.gain.value = 0;
    revIn.connect(revDry);
    revDry.connect(revOut);
    revWet.connect(revOut);

    const delIn = ctx.createGain();
    const delDry = ctx.createGain();
    const delWet = ctx.createGain();
    const delOut = ctx.createGain();
    const delNodeL = ctx.createDelay(2.0);
    const delNodeR = ctx.createDelay(2.0);
    const delFbL = ctx.createGain();
    const delFbR = ctx.createGain();
    const delDampL = ctx.createBiquadFilter();
    const delDampR = ctx.createBiquadFilter();
    delDampL.type = 'lowpass'; delDampL.frequency.value = 4200;
    delDampR.type = 'lowpass'; delDampR.frequency.value = 4200;
    const delMerger = ctx.createChannelMerger(2);
    delDry.gain.value = 1;
    delWet.gain.value = 0;
    delFbL.gain.value = 0.24;
    delFbR.gain.value = 0.24;
    delIn.connect(delDry);
    delDry.connect(delOut);
    delIn.connect(delNodeL);
    delIn.connect(delNodeR);
    delNodeL.connect(delDampL);
    delNodeR.connect(delDampR);
    delDampL.connect(delMerger, 0, 0);
    delDampR.connect(delMerger, 0, 1);
    delMerger.connect(delWet);
    delWet.connect(delOut);
    delDampL.connect(delFbR);
    delFbR.connect(delNodeR);
    delDampR.connect(delFbL);
    delFbL.connect(delNodeL);

    const splitter = ctx.createChannelSplitter(2);
    const analyserL = ctx.createAnalyser();
    const analyserR = ctx.createAnalyser();
    analyserL.fftSize = 256;
    analyserR.fftSize = 256;
    stripOut.connect(splitter);
    splitter.connect(analyserL, 0);
    splitter.connect(analyserR, 1);

    const rtaAnalyser = ctx.createAnalyser();
    rtaAnalyser.fftSize = 2048;
    rtaAnalyser.smoothingTimeConstant = 0.78;
    stripOut.connect(rtaAnalyser);

    return {
      id: trackId,
      input, trimGain, keyTapAnalyser,
      dryGain, wetIn, wetOut, stripOut,
      denoiseFilter, gateGain,
      hpf1, lpf2, hpfStages, eqBands, eqBands2, lpfStages,
      toneLow, toneMid, toneAir,
      transShelf, transBody, transGain,
      excIn, excDry, excWet, excOut, excHpf, excShaper, lastExcKey: '',
      choIn, choDry, choWet, choOut, choDelL, choDelR, choLfo: null, choModL, choModR,
      comp, compMakeup,
      revIn, revDry, revWet, revOut, convolver: null,
      delIn, delDry, delWet, delOut, delNodeL, delNodeR, delFbL, delFbR, delDampL, delDampR, delMerger,
      lastDelayPingPong: true,
      lastIrKey: '',
      lastOrderKey: '',
      analyserL, analyserR, rtaAnalyser,
      timeL: new Float32Array(analyserL.fftSize),
      timeR: new Float32Array(analyserR.fftSize),
      keyTime: new Float32Array(keyTapAnalyser.fftSize),
      gateCur: 1.0
    };
  }

  const LiveMixBus = {
    ctx: null,
    nodes: null,
    activeScore: null,
    rafId: 0,
    bandReductions: new Float32Array(TRACKSPACER_BANDS.length),
    keyBands: new Float32Array(TRACKSPACER_BANDS.length),
    freqData: null,
    rtaFreqData: null,
    timeDataL: null,
    timeDataR: null,

    ensure(audioContext, score) {
      if (!audioContext || typeof audioContext.createGain !== 'function') return null;
      if (this.ctx === audioContext && this.nodes) {
        if (score && this.activeScore !== score) this.syncFromScore(score);
        return this.nodes;
      }
      if (score) this.activeScore = score;
      this.stopLoop();
      this.ctx = audioContext;
      const ctx = audioContext;

      const tracks = {};
      for (const id of TRACK_IDS) {
        tracks[id] = createLiveTrackStrip(ctx, id);
      }

      const tsBands = TRACKSPACER_BANDS.map((fc) => {
        const f = ctx.createBiquadFilter();
        f.type = 'peaking';
        f.frequency.value = fc;
        f.Q.value = 2.4;
        f.gain.value = 0;
        return f;
      });
      for (let i = 0; i < tsBands.length - 1; i++) tsBands[i].connect(tsBands[i + 1]);

      // Master Sum -> Master Bus FX Strip -> Master Gain -> Brickwall Limiter -> Stereo Meter Analysers -> Destination
      const masterSum = ctx.createGain();
      for (const id of TRACK_IDS) {
        tracks[id].stripOut.connect(masterSum);
      }
      const masterBusStrip = createLiveTrackStrip(ctx, 'master');
      const masterGain = ctx.createGain();
      masterGain.gain.value = 1.0;

      const masterLim = ctx.createDynamicsCompressor();
      masterLim.threshold.value = -1.2;
      masterLim.knee.value = 2.0;
      masterLim.ratio.value = 20;
      masterLim.attack.value = 0.002;
      masterLim.release.value = 0.065;
      const masterOut = ctx.createGain();
      masterOut.gain.value = 0.96;

      masterSum.connect(masterBusStrip.input);
      masterBusStrip.stripOut.connect(masterGain);
      masterGain.connect(masterLim);
      masterLim.connect(masterOut);
      masterOut.connect(ctx.destination);

      const splitter = ctx.createChannelSplitter(2);
      const analyserL = ctx.createAnalyser();
      const analyserR = ctx.createAnalyser();
      analyserL.fftSize = 512;
      analyserR.fftSize = 512;
      masterOut.connect(splitter);
      splitter.connect(analyserL, 0);
      splitter.connect(analyserR, 1);

      this.freqData = new Uint8Array(tracks.synth.keyTapAnalyser.frequencyBinCount);
      this.bandBinRanges = buildBandBinRanges(tracks.synth.keyTapAnalyser.fftSize, ctx.sampleRate);
      this.rtaFreqData = new Float32Array(tracks.synth.rtaAnalyser.frequencyBinCount);
      this.timeDataL = new Float32Array(analyserL.fftSize);
      this.timeDataR = new Float32Array(analyserR.fftSize);

      this.nodes = {
        tracks,
        masterBusStrip,
        tsBands,
        lastDuckTrackId: '',
        masterSum, masterGain, masterLim, masterOut, analyserL, analyserR
      };
      this.rewireAllTracks(ensureScoreMixConfig(score));
      if (score) this.syncFromScore(score);
      return this.nodes;
    },

    rewireAllTracks(cfg) {
      if (!this.nodes || !cfg) return;
      const n = this.nodes;
      const safeDisconnect = (node) => { try { node.disconnect(); } catch (_) {} };
      const duckChanged = n.lastDuckTrackId !== cfg.duckTargetTrack;
      if (duckChanged) {
        safeDisconnect(n.tsBands[n.tsBands.length - 1]);
        n.lastDuckTrackId = cfg.duckTargetTrack;
      }
      for (const tid of TRACK_IDS) {
        const st = n.tracks[tid];
        const tc = cfg.tracks[tid];
        const isDuck = tid === cfg.duckTargetTrack;
        const orderKey = `${tc.moduleOrder.join(',')}|${isDuck ? 'D' : 'N'}`;
        if (!duckChanged && st.lastOrderKey === orderKey) continue;
        st.lastOrderKey = orderKey;
        [st.wetIn, st.gateGain, st.lpf2, st.toneAir, st.transGain, st.compMakeup, st.excOut, st.choOut, st.revOut, st.delOut].forEach(safeDisconnect);
        if (isDuck) safeDisconnect(n.tsBands[n.tsBands.length - 1]);
        const stages = [];
        for (const modId of tc.moduleOrder) {
          if (modId === 'denoise') stages.push({ in: st.denoiseFilter, out: st.gateGain });
          else if (modId === 'hpf_eq') stages.push({ in: st.hpf1, out: st.lpf2 });
          else if (modId === 'tone_eq') stages.push({ in: st.toneLow, out: st.toneAir });
          else if (modId === 'transient') stages.push({ in: st.transShelf, out: st.transGain });
          else if (modId === 'trackspacer' && isDuck) stages.push({ in: n.tsBands[0], out: n.tsBands[n.tsBands.length - 1] });
          else if (modId === 'comp') stages.push({ in: st.comp, out: st.compMakeup });
          else if (modId === 'exciter') stages.push({ in: st.excIn, out: st.excOut });
          else if (modId === 'chorus') stages.push({ in: st.choIn, out: st.choOut });
          else if (modId === 'reverb') stages.push({ in: st.revIn, out: st.revOut });
          else if (modId === 'delay') stages.push({ in: st.delIn, out: st.delOut });
        }
        let prev = st.wetIn;
        for (const s of stages) {
          prev.connect(s.in);
          prev = s.out;
        }
        prev.connect(st.wetOut);
      }
      // Rewire Master Bus FX Strip
      if (n.masterBusStrip && cfg.masterBus) {
        const st = n.masterBusStrip;
        const tc = cfg.masterBus;
        const orderKey = tc.moduleOrder.join(',');
        if (st.lastOrderKey !== orderKey) {
          st.lastOrderKey = orderKey;
          [st.wetIn, st.gateGain, st.lpf2, st.toneAir, st.transGain, st.compMakeup, st.excOut, st.choOut, st.revOut, st.delOut].forEach(safeDisconnect);
          const stages = [];
          for (const modId of tc.moduleOrder) {
            if (modId === 'denoise') stages.push({ in: st.denoiseFilter, out: st.gateGain });
            else if (modId === 'hpf_eq') stages.push({ in: st.hpf1, out: st.lpf2 });
            else if (modId === 'tone_eq') stages.push({ in: st.toneLow, out: st.toneAir });
            else if (modId === 'comp') stages.push({ in: st.comp, out: st.compMakeup });
            else if (modId === 'exciter') stages.push({ in: st.excIn, out: st.excOut });
            else if (modId === 'chorus') stages.push({ in: st.choIn, out: st.choOut });
            else if (modId === 'reverb') stages.push({ in: st.revIn, out: st.revOut });
            else if (modId === 'delay') stages.push({ in: st.delIn, out: st.delOut });
          }
          let prev = st.wetIn;
          for (const s of stages) {
            prev.connect(s.in);
            prev = s.out;
          }
          prev.connect(st.wetOut);
        }
      }
    },

    syncFromScore(score) {
      if (score) this.activeScore = score;
      if (!this.nodes || !this.ctx) return;
      const cfg = ensureScoreMixConfig(this.activeScore);
      const n = this.nodes;
      const now = this.ctx.currentTime;
      const bpm = Number(this.activeScore?.editBpm) || Number(this.activeScore?.bpm) || 96;
      this.rewireAllTracks(cfg);

      const bypass = Boolean(cfg.bypassAB);
      const gains = (typeof BgmRuntime !== 'undefined' && BgmRuntime && this.activeScore)
        ? BgmRuntime.getEffectiveMixGains(this.activeScore)
        : { bgm: 1, video: 1, synth: 1, metro: 1 };

      const syncStrip = (st, tc, trimVal) => {
        st.trimGain.gain.setTargetAtTime(trimVal, now, 0.015);

        st.wetOut.gain.setTargetAtTime(bypass ? 0 : 1, now, 0.012);
        st.dryGain.gain.setTargetAtTime(bypass ? 1 : 0, now, 0.012);

        st.denoiseFilter.gain.setTargetAtTime(tc.denoise.enabled ? -(tc.denoise.amount / 100) * 6.5 : 0, now, 0.02);
        if (!tc.denoise.enabled || !tc.denoise.gateEnabled) {
          st.gateCur = 1.0;
          st.gateGain.gain.setTargetAtTime(1.0, now, 0.015);
        }

        const eqOn = tc.hpf_eq.enabled;
        const hpfActive = eqOn && tc.hpf_eq.hpf.enabled && tc.hpf_eq.hpf.freqHz >= 20;
        const hpfHz = hpfActive ? clamp(tc.hpf_eq.hpf.freqHz, 20, 400) : 10;
        const hpfSt = BUTTERWORTH_STAGES[normalizeProQSlope(tc.hpf_eq.hpf.slope)] || BUTTERWORTH_STAGES[24];
        st.hpfStages.forEach((f, idx) => {
          if (hpfActive && idx < hpfSt.length) {
            if (f.type !== 'highpass') f.type = 'highpass';
            f.frequency.setTargetAtTime(hpfHz, now, 0.015);
            f.Q.setTargetAtTime(hpfSt[idx].q, now, 0.015);
          } else {
            if (f.type !== 'allpass') f.type = 'allpass';
            f.frequency.setTargetAtTime(20, now, 0.015);
            f.Q.setTargetAtTime(0.707, now, 0.015);
          }
        });
        const lpfActive = eqOn && tc.hpf_eq.lpf.enabled && tc.hpf_eq.lpf.freqHz <= 19500;
        const lpfHz = lpfActive ? clamp(tc.hpf_eq.lpf.freqHz, 1800, 20000) : 20000;
        const lpfSt = BUTTERWORTH_STAGES[normalizeProQSlope(tc.hpf_eq.lpf.slope)] || BUTTERWORTH_STAGES[24];
        st.lpfStages.forEach((f, idx) => {
          if (lpfActive && idx < lpfSt.length) {
            if (f.type !== 'lowpass') f.type = 'lowpass';
            f.frequency.setTargetAtTime(lpfHz, now, 0.015);
            f.Q.setTargetAtTime(lpfSt[idx].q, now, 0.015);
          } else {
            if (f.type !== 'allpass') f.type = 'allpass';
            f.frequency.setTargetAtTime(20000, now, 0.015);
            f.Q.setTargetAtTime(0.707, now, 0.015);
          }
        });
        const maxGain = tc.hpf_eq.proRange ? 12 : 6;
        tc.hpf_eq.bands.forEach((b, idx) => {
          const f = st.eqBands[idx];
          const f2 = st.eqBands2[idx];
          if (!f) return;
          const active = eqOn && b.enabled !== false;
          const tp = normalizeProQBandType(b.type, 'peaking');
          const fHz = clamp(b.freqHz, 25, 18500);
          const qVal = clamp(b.q, 0.35, 18.0);
          const gVal = active ? clamp(b.gainDb, -maxGain, maxGain) : 0;
          if (!active) {
            if (f.type !== 'allpass') f.type = 'allpass';
            if (f2 && f2.type !== 'allpass') f2.type = 'allpass';
            f.gain.setTargetAtTime(0, now, 0.015);
            if (f2) f2.gain.setTargetAtTime(0, now, 0.015);
          } else if (tp === 'notch') {
            if (f.type !== 'notch') f.type = 'notch';
            f.frequency.setTargetAtTime(fHz, now, 0.015);
            f.Q.setTargetAtTime(qVal, now, 0.015);
            if (f2) {
              if (b.slope === 24) {
                if (f2.type !== 'notch') f2.type = 'notch';
                f2.frequency.setTargetAtTime(fHz, now, 0.015);
                f2.Q.setTargetAtTime(qVal, now, 0.015);
              } else if (f2.type !== 'allpass') {
                f2.type = 'allpass';
              }
            }
          } else if (tp === 'tilt') {
            const qTilt = clamp(qVal, 0.35, 1.8);
            if (f.type !== 'highshelf') f.type = 'highshelf';
            f.frequency.setTargetAtTime(fHz, now, 0.015);
            f.Q.setTargetAtTime(qTilt, now, 0.015);
            f.gain.setTargetAtTime(gVal * 0.5, now, 0.015);
            if (f2) {
              if (f2.type !== 'lowshelf') f2.type = 'lowshelf';
              f2.frequency.setTargetAtTime(fHz, now, 0.015);
              f2.Q.setTargetAtTime(qTilt, now, 0.015);
              f2.gain.setTargetAtTime(-gVal * 0.5, now, 0.015);
            }
          } else if (tp === 'bandpass') {
            if (f.type !== 'bandpass') f.type = 'bandpass';
            f.frequency.setTargetAtTime(fHz, now, 0.015);
            f.Q.setTargetAtTime(qVal, now, 0.015);
            if (f2 && f2.type !== 'allpass') f2.type = 'allpass';
          } else {
            if (f.type !== tp) f.type = tp;
            f.frequency.setTargetAtTime(fHz, now, 0.015);
            f.Q.setTargetAtTime(qVal, now, 0.015);
            f.gain.setTargetAtTime(gVal, now, 0.015);
            if (f2 && f2.type !== 'allpass') f2.type = 'allpass';
          }
        });

        // Analog Tone EQ
        const toneOn = Boolean(tc.tone_eq?.enabled);
        st.toneLow.gain.setTargetAtTime(toneOn ? clamp(tc.tone_eq.warmthDb, -6, 6) : 0, now, 0.015);
        st.toneMid.gain.setTargetAtTime(toneOn ? clamp(tc.tone_eq.bodyDb, -6, 6) : 0, now, 0.015);
        st.toneAir.gain.setTargetAtTime(toneOn ? clamp(tc.tone_eq.airDb, -6, 6) : 0, now, 0.015);

        // Transient Shaper (live spectral/envelope approximation; offline uses sample-accurate dual-envelope)
        const trOn = Boolean(tc.transient?.enabled);
        const trAtk = trOn ? clamp(tc.transient.attack, -100, 100) / 100 : 0;
        const trSus = trOn ? clamp(tc.transient.sustain, -100, 100) / 100 : 0;
        st.transShelf.gain.setTargetAtTime(trAtk * 4.2, now, 0.018);
        st.transBody.gain.setTargetAtTime(trSus * 3.0, now, 0.018);
        st.transGain.gain.setTargetAtTime(dbToLin(clamp(trAtk * 1.2 + trSus * 0.9, -4, 4)), now, 0.018);

        // Harmonic Exciter
        const excOn = Boolean(tc.exciter?.enabled && tc.exciter.mix > 0 && tc.exciter.drive > 0);
        if (excOn) {
          const eKey = `${tc.exciter.mode}_${tc.exciter.drive}`;
          if (st.lastExcKey !== eKey) {
            st.excShaper.curve = makeExciterCurve(tc.exciter.mode, tc.exciter.drive);
            st.lastExcKey = eKey;
          }
          st.excHpf.frequency.setTargetAtTime(tc.exciter.mode === 'air' ? clamp(tc.exciter.toneHz, 1200, 9000) : 20, now, 0.02);
          const eMix = clamp(tc.exciter.mix, 0, 100) / 100;
          st.excDry.gain.setTargetAtTime(tc.exciter.mode === 'air' ? 1.0 : (1 - eMix * 0.62), now, 0.02);
          st.excWet.gain.setTargetAtTime(tc.exciter.mode === 'air' ? (eMix * 0.55) : (eMix * 0.72), now, 0.02);
        } else {
          st.excDry.gain.setTargetAtTime(1, now, 0.02);
          st.excWet.gain.setTargetAtTime(0, now, 0.02);
        }

        // Stereo Chorus
        const choOn = Boolean(!bypass && tc.chorus?.enabled && tc.chorus.mix > 0);
        if (choOn) {
          if (!st.choLfo) {
            st.choLfo = this.ctx.createOscillator();
            st.choLfo.frequency.value = clamp(tc.chorus.rateHz, 0.15, 4.0);
            st.choLfo.connect(st.choModL);
            st.choLfo.connect(st.choModR);
            st.choLfo.start();
          }
          const cMix = clamp(tc.chorus.mix, 0, 70) / 100;
          const modDepthSec = (clamp(tc.chorus.depth, 0, 100) / 100) * 0.0048;
          st.choLfo.frequency.setTargetAtTime(clamp(tc.chorus.rateHz, 0.15, 4.0), now, 0.025);
          st.choModL.gain.setTargetAtTime(modDepthSec, now, 0.025);
          st.choModR.gain.setTargetAtTime(-modDepthSec, now, 0.025);
          st.choDry.gain.setTargetAtTime(Math.cos(cMix * Math.PI * 0.45), now, 0.02);
          st.choWet.gain.setTargetAtTime(Math.sin(cMix * Math.PI * 0.5), now, 0.02);
        } else {
          if (st.choLfo) {
            st.choLfo.stop();
            st.choLfo.disconnect();
            st.choLfo = null;
          }
          st.choDry.gain.setTargetAtTime(1, now, 0.02);
          st.choWet.gain.setTargetAtTime(0, now, 0.02);
          st.choModL.gain.setTargetAtTime(0, now, 0.02);
          st.choModR.gain.setTargetAtTime(0, now, 0.02);
        }

        const cp = COMP_PRESETS[tc.comp.preset] || COMP_PRESETS.gentle;
        const cAmt = tc.comp.enabled ? clamp(tc.comp.amount, 0, 100) / 100 : 0;
        st.comp.threshold.setTargetAtTime(cAmt > 0.01 ? cp.threshold + (1 - cAmt) * 12 : 0, now, 0.02);
        st.comp.ratio.setTargetAtTime(cAmt > 0.01 ? 1 + (cp.ratio - 1) * (0.45 + 0.55 * cAmt) : 1, now, 0.02);
        st.comp.attack.setTargetAtTime(cp.attack, now, 0.02);
        st.comp.release.setTargetAtTime(cp.release, now, 0.02);
        st.compMakeup.gain.setTargetAtTime(cAmt > 0.01 ? dbToLin(cp.makeup * cAmt * 0.65) : 1, now, 0.02);

        const revOn = !bypass && tc.reverb.enabled && tc.reverb.preset !== 'off' && tc.reverb.mix > 0.005;
        if (revOn) {
          if (!st.convolver) {
            st.convolver = this.ctx.createConvolver();
            st.revIn.connect(st.convolver);
            st.convolver.connect(st.revWet);
          }
          const irKey = `${tc.reverb.preset}_${tc.reverb.decay.toFixed(2)}_${this.ctx.sampleRate}`;
          if (st.lastIrKey !== irKey) {
            const ir = buildProceduralStereoIR(this.ctx.sampleRate, tc.reverb.preset, tc.reverb.decay);
            const buf = this.ctx.createBuffer(2, ir.length, this.ctx.sampleRate);
            buf.getChannelData(0).set(ir.left);
            buf.getChannelData(1).set(ir.right);
            st.convolver.buffer = buf;
            st.lastIrKey = irKey;
          }
          const mix = clamp(tc.reverb.mix, 0, 0.65);
          st.revDry.gain.setTargetAtTime(Math.cos(mix * Math.PI * 0.45), now, 0.02);
          st.revWet.gain.setTargetAtTime(Math.sin(mix * Math.PI * 0.5), now, 0.02);
        } else {
          st.revDry.gain.setTargetAtTime(1, now, 0.02);
          st.revWet.gain.setTargetAtTime(0, now, 0.02);
        }

        const delOn = tc.delay.enabled && tc.delay.mix > 0.005;
        if (delOn) {
          const tSec = computeDelayTimeSec(tc.delay.subdiv, bpm);
          const pp = tc.delay.pingPong !== false;
          st.delNodeL.delayTime.setTargetAtTime(tSec, now, 0.025);
          st.delNodeR.delayTime.setTargetAtTime(pp ? tSec * 0.5 : tSec, now, 0.025);
          const fb = clamp(tc.delay.feedback, 0, 0.78);
          st.delFbL.gain.setTargetAtTime(fb, now, 0.02);
          st.delFbR.gain.setTargetAtTime(fb, now, 0.02);
          st.delDampL.frequency.setTargetAtTime(clamp(tc.delay.dampHz, 1000, 14000), now, 0.02);
          st.delDampR.frequency.setTargetAtTime(clamp(tc.delay.dampHz, 1000, 14000), now, 0.02);
          if (st.lastDelayPingPong !== pp) {
            st.lastDelayPingPong = pp;
            try { st.delDampL.disconnect(); } catch (_) {}
            try { st.delDampR.disconnect(); } catch (_) {}
            st.delDampL.connect(st.delMerger, 0, 0);
            st.delDampR.connect(st.delMerger, 0, 1);
            if (pp) {
              st.delDampL.connect(st.delFbR);
              st.delDampR.connect(st.delFbL);
            } else {
              st.delDampL.connect(st.delFbL);
              st.delDampR.connect(st.delFbR);
            }
          }
          const dMix = clamp(tc.delay.mix, 0, 0.65);
          st.delDry.gain.setTargetAtTime(Math.cos(dMix * Math.PI * 0.45), now, 0.02);
          st.delWet.gain.setTargetAtTime(Math.sin(dMix * Math.PI * 0.5), now, 0.02);
        } else {
          st.delDry.gain.setTargetAtTime(1, now, 0.02);
          st.delWet.gain.setTargetAtTime(0, now, 0.02);
          st.delFbL.gain.setTargetAtTime(0, now, 0.02);
          st.delFbR.gain.setTargetAtTime(0, now, 0.02);
        }
      };

      for (const tid of TRACK_IDS) {
        const gVal = Number(gains[tid] ?? 1);
        const trim = gVal <= 0.001 ? 0 : (tid === 'video' ? Math.max(1.0, gVal) : 1.0);
        syncStrip(n.tracks[tid], cfg.tracks[tid], trim);
      }
      if (n.masterBusStrip && cfg.masterBus) {
        syncStrip(n.masterBusStrip, cfg.masterBus, 1.0);
      }

      n.masterGain.gain.setTargetAtTime(clamp(Number(cfg.master?.gain ?? 1.0), 0, 1.5), now, 0.015);
      const limOn = cfg.master.lufsAlign !== false && !bypass;
      n.masterLim.threshold.setTargetAtTime(limOn ? -1.2 : 0, now, 0.02);
      n.masterLim.ratio.setTargetAtTime(limOn ? 20 : 1, now, 0.02);

      const duckTs = cfg.tracks[cfg.duckTargetTrack]?.trackspacer;
      if (!duckTs || !duckTs.enabled || bypass) {
        for (let i = 0; i < n.tsBands.length; i++) {
          n.tsBands[i].gain.setTargetAtTime(0, now, 0.02);
          this.bandReductions[i] = 0;
        }
      } else if (duckTs.mode === 'static') {
        const depth = clamp(duckTs.depth, 0, 100) / 100;
        for (let i = 0; i < n.tsBands.length; i++) {
          const m = clamp(duckTs.staticCurve[i] || 0, 0, 1);
          const cutDb = -14 * depth * m * bandFocusWeight(TRACKSPACER_BANDS[i], duckTs.focus, duckTs.lowHz, duckTs.highHz);
          n.tsBands[i].gain.setTargetAtTime(clamp(cutDb, -16, 0), now, 0.025);
          this.bandReductions[i] = Math.abs(cutDb);
        }
      }
      this.startLoop();
    },

    stopLoop() {
      if (this.rafId) cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    },

    startLoop() {
      if (this.rafId || typeof requestAnimationFrame !== 'function') return;
      const tick = () => {
        this.rafId = 0;
        if (!this.nodes || !this.ctx || !(typeof state !== 'undefined' && (state.isPlaying || (typeof isVidPlaying !== 'undefined' && isVidPlaying)))) return;
        const cfg = ensureScoreMixConfig(this.activeScore);
        const n = this.nodes;
        const now = this.ctx.currentTime;
        const focusStrip = n.tracks[cfg.focusTrack] || n.tracks.synth;
        const duckTs = cfg.tracks[cfg.duckTargetTrack]?.trackspacer;
        const dynamic = !cfg.bypassAB && duckTs?.enabled && duckTs.mode === 'dynamic';
        const gate = !cfg.bypassAB && TRACK_IDS.some(id => cfg.tracks[id].denoise.enabled && cfg.tracks[id].denoise.gateEnabled);
        if (!dynamic && !gate) return;
        this.rafId = requestAnimationFrame(tick);
        if (this.ctx.state !== 'running') return;
        if (dynamic) {
        focusStrip.keyTapAnalyser.getByteFrequencyData(this.freqData);
        const ranges = this.bandBinRanges;
        const depth = clamp(duckTs?.depth ?? 45, 0, 100) / 100;
        for (let b = 0; b < ranges.length; b++) {
          const { fc, b0, b1 } = ranges[b];
          let sum = 0;
          for (let k = b0; k <= b1; k++) sum += this.freqData[k] || 0;
          const norm = clamp((sum / Math.max(1, b1 - b0 + 1)) / 210, 0, 1);
          this.keyBands[b] = this.keyBands[b] * 0.65 + norm * 0.35;
          {
            const cutDb = -14 * depth * this.keyBands[b] * bandFocusWeight(fc, duckTs.focus, duckTs.lowHz, duckTs.highHz);
            n.tsBands[b].gain.setTargetAtTime(clamp(cutDb, -16, 0), now, 0.028);
            this.bandReductions[b] = Math.abs(cutDb);
          }
        }
        }
        for (const tid of TRACK_IDS) {
          const tc = cfg.tracks[tid];
          const st = n.tracks[tid];
          if (!cfg.bypassAB && tc.denoise.enabled && tc.denoise.gateEnabled) {
            st.keyTapAnalyser.getFloatTimeDomainData(st.keyTime);
            let s2 = 0;
            for (let i = 0; i < st.keyTime.length; i += 4) s2 += st.keyTime[i] * st.keyTime[i];
            const rms = Math.sqrt(s2 / (st.keyTime.length / 4));
            const threshLin = dbToLin(tc.denoise.gateThresholdDb);
            const target = rms >= threshLin ? 1.0 : clamp((rms / Math.max(1e-6, threshLin)) * 0.2, 0.05, 1.0);
            st.gateCur = target > st.gateCur ? (st.gateCur * 0.4 + target * 0.6) : (st.gateCur * 0.86 + target * 0.14);
            st.gateGain.gain.setTargetAtTime(st.gateCur, now, 0.015);
          }
        }
      };
      this.rafId = requestAnimationFrame(tick);
    },

    getTrackInput(audioContext, trackId, score) {
      const n = this.ensure(audioContext, score);
      if (!n) return audioContext?.destination;
      return (n.tracks[trackId] || n.tracks.synth).input;
    },

    getBgmInput(audioContext, score) {
      return this.getTrackInput(audioContext, 'bgm', score);
    },

    getKeyInput(audioContext, score) {
      return this.getTrackInput(audioContext, 'synth', score);
    },

    getMetroInput(audioContext, score) {
      return this.getTrackInput(audioContext, 'metro', score);
    },

    getVideoInput(audioContext, score) {
      return this.getTrackInput(audioContext, 'video', score);
    },

    attachVideoElement(audioContext, videoEl, score) {
      if (!audioContext || !videoEl) return false;
      const n = this.ensure(audioContext, score);
      if (!n) return false;
      try {
        if (!videoEl._studioAudio) {
          videoEl._studioAudio = audioContext.createMediaElementSource(videoEl);
        }
        if (!videoEl._connectedToLiveMixBus) {
          try { videoEl._studioAudio.disconnect(); } catch (_) {}
          videoEl._studioAudio.connect(n.tracks.video.input);
          videoEl._connectedToLiveMixBus = true;
        }
        return true;
      } catch (_) {
        return false;
      }
    },

    getTelemetry() {
      const emptyTracks = {};
      for (const id of CHANNEL_IDS) emptyTracks[id] = { peakL: 0, peakR: 0, rms: 0, grDb: 0, gateGain: 1 };
      const emptyRta = new Array(64).fill(-72);
      if (!this.nodes || !this.timeDataL || !this.timeDataR) {
        return {
          peakL: 0, peakR: 0, rmsL: 0, rmsR: 0, lufsApprox: -60,
          bandReductions: Array.from(this.bandReductions),
          keyBands: Array.from(this.keyBands),
          tracks: emptyTracks,
          rtaBins: emptyRta
        };
      }
      this.nodes.analyserL.getFloatTimeDomainData(this.timeDataL);
      this.nodes.analyserR.getFloatTimeDomainData(this.timeDataR);
      let pL = 0, pR = 0, sL = 0, sR = 0;
      for (let i = 0; i < this.timeDataL.length; i++) {
        const a = Math.abs(this.timeDataL[i]);
        const b = Math.abs(this.timeDataR[i]);
        if (a > pL) pL = a;
        if (b > pR) pR = b;
        sL += a * a;
        sR += b * b;
      }
      const rmsL = Math.sqrt(sL / this.timeDataL.length);
      const rmsR = Math.sqrt(sR / this.timeDataR.length);
      const avgRms = 0.5 * (rmsL + rmsR);
      const lufsApprox = avgRms > 1e-5 ? +(linToDb(avgRms) - 0.7).toFixed(1) : -60;
      const tracksTel = {};
      for (const tid of TRACK_IDS) {
        const st = this.nodes.tracks[tid];
        st.analyserL.getFloatTimeDomainData(st.timeL);
        st.analyserR.getFloatTimeDomainData(st.timeR);
        let tpL = 0, tpR = 0, ts2 = 0;
        for (let i = 0; i < st.timeL.length; i++) {
          const a = Math.abs(st.timeL[i]);
          const b = Math.abs(st.timeR[i]);
          if (a > tpL) tpL = a;
          if (b > tpR) tpR = b;
          ts2 += a * a + b * b;
        }
        tracksTel[tid] = {
          peakL: tpL,
          peakR: tpR,
          rms: Math.sqrt(ts2 / (st.timeL.length * 2)),
          grDb: Math.max(0, -(Number(st.comp.reduction) || 0)),
          gateGain: st.gateCur
        };
      }
      if (this.nodes.masterBusStrip) {
        tracksTel.master = {
          peakL: pL,
          peakR: pR,
          rms: avgRms,
          grDb: Math.max(0, -(Number(this.nodes.masterBusStrip.comp.reduction) || 0)),
          gateGain: this.nodes.masterBusStrip.gateCur
        };
      }
      const cfg = ensureScoreMixConfig(this.activeScore);
      const selStrip = cfg.selectedTrack === 'master'
        ? (this.nodes.masterBusStrip || this.nodes.tracks.synth)
        : (this.nodes.tracks[cfg.selectedTrack] || this.nodes.tracks.synth);
      const rtaBins = new Array(64).fill(-72);
      if (selStrip && this.rtaFreqData && this.ctx) {
        selStrip.rtaAnalyser.getFloatFrequencyData(this.rtaFreqData);
        const nyq = this.ctx.sampleRate * 0.5;
        const binCnt = this.rtaFreqData.length;
        const minLog = Math.log10(20);
        const maxLog = Math.log10(20000);
        for (let i = 0; i < 64; i++) {
          const f0 = Math.pow(10, minLog + (i / 64) * (maxLog - minLog));
          const f1 = Math.pow(10, minLog + ((i + 1) / 64) * (maxLog - minLog));
          const b0 = clamp(Math.floor((f0 / nyq) * binCnt), 1, binCnt - 1);
          const b1 = clamp(Math.ceil((f1 / nyq) * binCnt), b0, binCnt - 1);
          let mx = -90;
          for (let k = b0; k <= b1; k++) {
            if (this.rtaFreqData[k] > mx) mx = this.rtaFreqData[k];
          }
          rtaBins[i] = clamp(mx, -72, 0);
        }
      }
      return {
        peakL: pL,
        peakR: pR,
        rmsL,
        rmsR,
        lufsApprox,
        bandReductions: Array.from(this.bandReductions),
        keyBands: Array.from(this.keyBands),
        tracks: tracksTel,
        rtaBins
      };
    }
  };

  globalScope.MixMasterEngine = {
    TRACKSPACER_BANDS,
    TRACK_IDS,
    CHANNEL_IDS,
    MASTER_MODULE_ORDER,
    TRACK_META,
    CHANNEL_META,
    DEFAULT_MODULE_ORDER,
    PLUGIN_CATEGORIES,
    PROQ_SLOPES,
    PROQ_BAND_TYPES,
    MODULE_META,
    INSTRUMENT_TAGS,
    HPF_PRESETS,
    COMP_PRESETS,
    REVERB_PRESETS,
    DELAY_SUBDIVS,
    SCENE_PRESETS,
    resolveInstrumentProfile,
    createDefaultTrackConfig,
    createDefaultMixConfig,
    ensureScoreMixConfig,
    getChannelConfig,
    syncLegacyMirrors,
    syncLegacyHpfFromStep4,
    getChannelActivePluginCount,
    getActivePluginCount,
    applyInstrumentDefaultsToPlugin,
    addTrackPlugin,
    removeTrackPlugin,
    reorderInstalledPlugin,
    previewLazyPresetCombo,
    applyLazyPresetCombo,
    applyScenePreset,
    reorderTrackModule,
    moveModuleInOrder,
    fftRadix2,
    analyzeStaticTrackspacerCurve,
    processTrackspacerOffline,
    processNoiseGateOffline,
    processDenoiseOffline,
    calcBiquadCoeffs,
    biquadMagnitudeDb,
    computeProQMagnitudeDb,
    processProQOffline,
    processToneEqOffline,
    processTransientOffline,
    processExciterOffline,
    processChorusOffline,
    processHpfAndEqOffline,
    processCompressorOffline,
    buildProceduralStereoIR,
    applyProceduralReverbOffline,
    computeDelayTimeSec,
    processDelayOffline,
    measureIntegratedLufs,
    applyMasterLufsAndLimiter,
    renderOfflineMixedAudio,
    LiveMixBus
  };
})(typeof window !== 'undefined' ? window : globalThis);
