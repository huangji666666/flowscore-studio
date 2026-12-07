// FlowScore Studio v29.7.0 — Non-Destructive Multi-Track Clip Engine & Bound Video-Audio Detach Scheduler
(function initTimelineClipEngine(globalScope) {
  const MIN_SEG_DUR = 0.15;
  const AUDIO_CHANNEL = 'video'; // Strictly bound to MixMasterEngine.TRACK_IDS[0]
  let segSeq = 1;
  let activeSources = [];
  let activeMasterGain = null;
  let activePlaying = false;
  let activeStartedAtCtx = 0;
  let activeStartedMediaSec = 0;
  let activeSpeed = 1.0;
  let activeScoreId = null;
  let activeRefillTimer = null;
  let activeLoopMeta = null;

  // Filmstrip keyframe thumbnail cache keyed by video src + width bucket
  const thumbCache = {
    src: '',
    duration: 0,
    frames: [], // [{ t, canvas }]
    busy: false,
    token: 0
  };

  function nextId(prefix) {
    segSeq += 1;
    return `${prefix}_${Date.now().toString(36)}_${segSeq}`;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function round3(v) {
    return Math.round((Number(v) || 0) * 1000) / 1000;
  }

  function getRawVideoDuration(score) {
    const st = typeof state !== 'undefined' ? state : null;
    if (st && st.vidElement && !st.vidUsingSynthetic4K) {
      const d = Number(st.vidElement.duration);
      if (Number.isFinite(d) && d > 0.05) return round3(d);
    }
    const bufEntry = getVideoAudioEntry(score);
    if (bufEntry && Number.isFinite(bufEntry.durationSec) && bufEntry.durationSec > 0.05) {
      return round3(bufEntry.durationSec);
    }
    const cached = Number(score?.timelineClip?.sourceVideoDur);
    return Number.isFinite(cached) && cached > 0.05 ? round3(cached) : 0;
  }

  function getVideoAudioEntry(score) {
    if (typeof BgmRuntime === 'undefined' || !BgmRuntime) return null;
    if (score && score.id != null && BgmRuntime.videoTrackBuffers?.has?.(score.id)) {
      return BgmRuntime.videoTrackBuffers.get(score.id);
    }
    const st = typeof state !== 'undefined' ? state : null;
    if (st && st.vidElement && !st.vidUsingSynthetic4K && BgmRuntime.lastVideoAudio) {
      if (score && score.id != null && BgmRuntime.videoTrackBuffers?.set) {
        BgmRuntime.videoTrackBuffers.set(score.id, BgmRuntime.lastVideoAudio);
      }
      return BgmRuntime.lastVideoAudio;
    }
    return null;
  }

  function hasRealVideo() {
    const st = typeof state !== 'undefined' ? state : null;
    return Boolean(st && st.vidElement && !st.vidUsingSynthetic4K);
  }

  function hasDecodedVideoAudio(score) {
    const e = getVideoAudioEntry(score);
    return Boolean(e && e.buffer && e.buffer.duration > 0.02);
  }

  function getExactScoreTimelineDuration(score) {
    if (!score) return 16;
    const baseDur = typeof getExactScoreDurationSec === 'function'
      ? Math.max(0.5, Number(getExactScoreDurationSec(score)) || 16)
      : 16;
    const baseBpm = Math.max(20, Number(score.bpm) || 96);
    const editBpm = Math.max(20, Number(score.editBpm) || baseBpm);
    if (typeof ScoreTimeMap !== 'undefined' && typeof ScoreTimeMap.scoreTimeToMediaTime === 'function') {
      const sync = typeof ensureScoreAudioSync === 'function' ? ensureScoreAudioSync(score) : null;
      if (sync && Array.isArray(sync.anchors) && sync.anchors.length > 0) {
        const t0 = ScoreTimeMap.scoreTimeToMediaTime(score, 0);
        const t1 = ScoreTimeMap.scoreTimeToMediaTime(score, baseDur);
        if (Number.isFinite(t1) && t1 > t0) return round3(t1 - t0);
      }
    }
    return round3(baseDur * (baseBpm / editBpm));
  }

  function normalizeSeg(seg, maxDur, isAudio) {
    const lim = maxDur > 0.05 ? maxDur : Math.max(0.2, Number(seg.srcOut) || 15);
    const speed = isAudio
      ? clamp(Number(seg.speed) || 1, 0.25, 4)
      : clamp(Number(seg.speed) || 1, 0.25, 4);
    const srcIn = round3(clamp(Number(seg.srcIn) || 0, 0, Math.max(0, lim - MIN_SEG_DUR)));
    const srcOut = round3(clamp(Number(seg.srcOut) || lim, Math.min(lim, srcIn + MIN_SEG_DUR), lim));
    const timelineStart = round3(Math.max(0, Number(seg.timelineStart) || 0));
    const out = {
      id: String(seg.id || nextId(isAudio ? 'as' : 'vs')),
      srcIn,
      srcOut,
      timelineStart,
      speed,
      muted: Boolean(seg.muted)
    };
    if (isAudio) {
      out.gain = clamp(seg.gain !== undefined ? Number(seg.gain) : 1, 0, 2);
      out.fadeIn = round3(clamp(Number(seg.fadeIn) || 0, 0, 15));
      out.fadeOut = round3(clamp(Number(seg.fadeOut) || 0, 0, 15));
    }
    return out;
  }

  function segTimelineDuration(seg) {
    if (!seg) return 0;
    const sp = Math.max(0.25, Number(seg.speed) || 1);
    return Math.max(0, (Number(seg.srcOut) - Number(seg.srcIn)) / sp);
  }

  function segTimelineEnd(seg) {
    return round3((Number(seg?.timelineStart) || 0) + segTimelineDuration(seg));
  }

  function mirrorAudioFromVideo(tc) {
    const prevById = new Map((tc.audioSegments || []).map((a) => [a.id, a]));
    tc.audioSegments = (tc.videoSegments || []).map((v, idx) => {
      const prev = prevById.get(`a_${v.id}`) || tc.audioSegments?.[idx];
      return {
        id: `a_${v.id}`,
        srcIn: v.srcIn,
        srcOut: v.srcOut,
        timelineStart: v.timelineStart,
        speed: v.speed || 1,
        muted: Boolean(v.muted),
        gain: prev && Number.isFinite(Number(prev.gain)) ? clamp(Number(prev.gain), 0, 2) : 1,
        fadeIn: prev && Number.isFinite(Number(prev.fadeIn)) ? round3(clamp(Number(prev.fadeIn), 0, 15)) : 0,
        fadeOut: prev && Number.isFinite(Number(prev.fadeOut)) ? round3(clamp(Number(prev.fadeOut), 0, 15)) : 0
      };
    });
  }

  function ensureScoreTimelineClip(score) {
    const rawDur = getRawVideoDuration(score);
    const blank = {
      audioDetached: false,
      audioChannel: AUDIO_CHANNEL,
      sourceVideoDur: rawDur,
      initialized: rawDur > 0.05,
      videoSegments: rawDur > 0.05 ? [{ id: 'vs_init', srcIn: 0, srcOut: rawDur, timelineStart: 0, speed: 1, muted: false }] : [],
      audioSegments: rawDur > 0.05 ? [{ id: 'a_vs_init', srcIn: 0, srcOut: rawDur, timelineStart: 0, speed: 1, muted: false, gain: 1, fadeIn: 0, fadeOut: 0 }] : [],
      videoEndMode: 'hold', // 'hold' | 'blank' | 'loop'
      lastEditAt: 0
    };
    if (!score) return blank;
    if (!score.timelineClip || typeof score.timelineClip !== 'object') {
      score.timelineClip = blank;
      return score.timelineClip;
    }
    const tc = score.timelineClip;
    tc.audioChannel = AUDIO_CHANNEL; // Always bound to 'video' channel in MixMasterEngine
    tc.audioDetached = Boolean(tc.audioDetached);
    if (tc.videoEndMode !== 'hold' && tc.videoEndMode !== 'blank' && tc.videoEndMode !== 'loop') {
      tc.videoEndMode = 'hold';
    }
    if (rawDur > 0.05 && (!tc.sourceVideoDur || Math.abs(tc.sourceVideoDur - rawDur) > 0.25)) {
      const durChanged = Boolean(tc.sourceVideoDur && Math.abs(tc.sourceVideoDur - rawDur) > 0.25);
      const wasEmpty = !tc.initialized && (!Array.isArray(tc.videoSegments) || tc.videoSegments.length === 0);
      tc.sourceVideoDur = rawDur;
      if (wasEmpty || durChanged) {
        tc.initialized = true;
        tc.videoSegments = [normalizeSeg({ id: 'vs_init', srcIn: 0, srcOut: rawDur, timelineStart: 0, speed: 1 }, rawDur, false)];
        tc.audioDetached = false;
        mirrorAudioFromVideo(tc);
      }
    }
    const lim = rawDur > 0.05 ? rawDur : (Number(tc.sourceVideoDur) || 0);
    if (!Array.isArray(tc.videoSegments)) tc.videoSegments = [];
    if (lim > 0.05) {
      tc.videoSegments = tc.videoSegments
        .map((s) => normalizeSeg(s, lim, false))
        .sort((a, b) => a.timelineStart - b.timelineStart);
    }
    if (!tc.audioDetached) {
      mirrorAudioFromVideo(tc);
    } else {
      if (!Array.isArray(tc.audioSegments)) tc.audioSegments = [];
      if (lim > 0.05) {
        tc.audioSegments = tc.audioSegments
          .map((s) => normalizeSeg(s, lim, true))
          .sort((a, b) => a.timelineStart - b.timelineStart);
      }
    }
    return tc;
  }

  function initForVideoDuration(score, rawVidDur, forceReset = true) {
    if (!score) return null;
    const dur = round3(Math.max(0.2, Number(rawVidDur) || 0));
    const tc = ensureScoreTimelineClip(score);
    if (forceReset || !tc.videoSegments.length || Math.abs((tc.sourceVideoDur || 0) - dur) > 0.25) {
      tc.sourceVideoDur = dur;
      tc.initialized = true;
      tc.audioDetached = false;
      tc.audioChannel = AUDIO_CHANNEL;
      tc.videoSegments = [{ id: nextId('vs'), srcIn: 0, srcOut: dur, timelineStart: 0, speed: 1, muted: false }];
      mirrorAudioFromVideo(tc);
      tc.videoEndMode = (typeof state !== 'undefined' && state.vidLoopBgToFullScore) ? 'loop' : 'hold';
      tc.lastEditAt = Date.now();
    }
    syncMixVideoOffsetMeta(score);
    return tc;
  }

  function syncMixVideoOffsetMeta(score) {
    if (!score || typeof MixMasterEngine === 'undefined' || !MixMasterEngine?.ensureScoreMixConfig) return;
    try {
      const tc = ensureScoreTimelineClip(score);
      const cfg = MixMasterEngine.ensureScoreMixConfig(score);
      if (cfg?.tracks?.video) {
        const firstAud = tc.audioSegments?.[0];
        const firstVid = tc.videoSegments?.[0];
        const deltaSec = (firstAud && firstVid)
          ? ((firstAud.timelineStart - firstAud.srcIn) - (firstVid.timelineStart - firstVid.srcIn))
          : (firstAud ? firstAud.timelineStart : 0);
        cfg.tracks.video.offsetMs = clamp(Math.round(deltaSec * 1000), -5000, 5000);
      }
    } catch (_) {}
  }

  function isVideoSegmentsEdited(score) {
    const tc = ensureScoreTimelineClip(score);
    const rawDur = getRawVideoDuration(score);
    if (!rawDur || !tc.videoSegments.length) return tc.videoSegments.length === 0 && rawDur > 0.05;
    if (tc.videoSegments.length !== 1) return true;
    const s = tc.videoSegments[0];
    return Math.abs(s.timelineStart) > 0.02
      || Math.abs(s.srcIn) > 0.02
      || Math.abs(s.srcOut - rawDur) > 0.08
      || Math.abs((s.speed || 1) - 1) > 0.005
      || Boolean(s.muted);
  }

  function shouldUsePcmVideoAudio(score) {
    if (!score || (typeof state !== 'undefined' && state.vidUsingSynthetic4K) || !hasDecodedVideoAudio(score)) return false;
    const tc = ensureScoreTimelineClip(score);
    if (tc.audioDetached) return true;
    if (isVideoSegmentsEdited(score)) return true;
    const a0 = tc.audioSegments?.[0];
    if (a0 && (Math.abs((a0.gain ?? 1) - 1) > 0.01 || (a0.fadeIn || 0) > 0.01 || (a0.fadeOut || 0) > 0.01 || a0.muted)) {
      return true;
    }
    // In Step 5 Mix, <video> is hidden so always feed PCM straight into MixMasterEngine 'video' strip
    const step = globalScope.WorkbenchShell?.getActiveStep?.();
    if (step === 'mix') return true;
    return false;
  }

  function pushUndo(score, label, mutator) {
    const tc = ensureScoreTimelineClip(score);
    const before = JSON.stringify(tc);
    const result = mutator(tc);
    if (result === false) return false;
    tc.audioChannel = AUDIO_CHANNEL;
    tc.lastEditAt = Date.now();
    const after = JSON.stringify(tc);
    if (before === after) return result;
    syncMixVideoOffsetMeta(score);
    if (typeof syncVideoStudioDurationToActiveScore === 'function') {
      syncVideoStudioDurationToActiveScore(false);
    }
    if (typeof persistScoreToBrowserCache === 'function' && !score.isPublicDemo) {
      persistScoreToBrowserCache(score);
    }
    if (globalScope.CommandHistory && typeof globalScope.CommandHistory.push === 'function') {
      globalScope.CommandHistory.push(
        label,
        () => {
          score.timelineClip = JSON.parse(before);
          syncMixVideoOffsetMeta(score);
          notifyChanged(score);
        },
        () => {
          score.timelineClip = JSON.parse(after);
          syncMixVideoOffsetMeta(score);
          notifyChanged(score);
        }
      );
    }
    notifyChanged(score);
    return result;
  }

  function notifyChanged(score) {
    if (typeof state !== 'undefined' && score?.timelineClip?.initialized) {
      state.vidLoopBgToFullScore = score.timelineClip.videoEndMode === 'loop';
      if (typeof syncVideoOverlayControlsUI === 'function') syncVideoOverlayControlsUI();
    }
    if (typeof syncVideoStudioDurationToActiveScore === 'function') {
      syncVideoStudioDurationToActiveScore(false);
    }
    if (typeof state !== 'undefined' && state.vidElement && !state.vidUsingSynthetic4K) {
      const usePcm = shouldUsePcmVideoAudio(score);
      if (usePcm) {
        state.vidElement.muted = true;
      } else if (typeof BgmRuntime !== 'undefined' && BgmRuntime?.getEffectiveMixGains) {
        const g = BgmRuntime.getEffectiveMixGains(score).video;
        state.vidElement.volume = clamp(g, 0, 1);
        state.vidElement.muted = g <= 0.001;
      }
    }
    if (typeof state !== 'undefined' && state.videoStudioInitialized && typeof renderVideoCompositeFrame === 'function' && typeof getVideoStudioCurrentTime === 'function') {
      renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
    }
    const isAnyPlaying = Boolean(activePlaying || globalScope.isVideoStudioPlaying?.() || (typeof state !== 'undefined' && state.isPlaying));
    if (isAnyPlaying && score) {
      const step = globalScope.WorkbenchShell?.getActiveStep?.();
      if (shouldUsePcmVideoAudio(score)) {
        const nowMedia = step === 'sync' && typeof getVideoStudioCurrentTime === 'function'
          ? getVideoStudioCurrentTime()
          : (typeof ScoreTimeMap !== 'undefined' ? ScoreTimeMap.scoreTimeToMediaTime(score, Math.max(0, state?.currentTimeSec || 0)) : (state?.currentTimeSec || 0));
        startVideoAudioPlayback(score, nowMedia, Number(state?.speed) || 1);
      } else if (activePlaying) {
        stopVideoAudioPlayback();
      }
    }
    globalScope.JianyingTimeline?.refresh?.();
    globalScope.TimelineDock?.refresh?.();
    globalScope.syncStageAudioToggleUI?.(score);
    if (globalScope.WorkbenchShell?.getActiveStep?.() === 'mix') {
      const host = document.getElementById('osfStepMixView');
      if (host && globalScope.MixStudioPage?.renderMixStep) {
        globalScope.MixStudioPage.renderMixStep(host, score);
      }
    }
  }

  function detachVideoAudio(score) {
    if (!score || !hasRealVideo()) return { ok: false, reason: 'no_video' };
    const tc = ensureScoreTimelineClip(score);
    if (tc.audioDetached) return { ok: true, already: true };
    if (!hasDecodedVideoAudio(score)) {
      const tooBig = Boolean(typeof state !== 'undefined' && state._lastVideoSkippedDecode);
      return { ok: false, reason: tooBig ? 'large_undecoded' : 'no_audio' };
    }
    pushUndo(score, '分离视频音频（绑定原片混音轨）', (t) => {
      mirrorAudioFromVideo(t);
      t.audioSegments = t.audioSegments.map((a) => ({ ...a, id: nextId('as') }));
      t.audioDetached = true;
      t.audioChannel = AUDIO_CHANNEL;
    });
    return { ok: true };
  }

  function reattachVideoAudio(score) {
    if (!score) return { ok: false };
    const tc = ensureScoreTimelineClip(score);
    if (!tc.audioDetached) return { ok: true, already: true };
    pushUndo(score, '恢复音画合并同步', (t) => {
      t.audioDetached = false;
      mirrorAudioFromVideo(t);
      t.audioChannel = AUDIO_CHANNEL;
    });
    return { ok: true };
  }

  function splitSegmentAt(score, kind, timelineSec) {
    if (!score) return { ok: false, reason: 'no_score' };
    const t = round3(Number(timelineSec) || 0);
    const tc = ensureScoreTimelineClip(score);
    const isAudio = kind === 'audio' && tc.audioDetached;
    const listKey = isAudio ? 'audioSegments' : 'videoSegments';
    const target = tc[listKey].find((s) => t > s.timelineStart + MIN_SEG_DUR && t < segTimelineEnd(s) - MIN_SEG_DUR);
    if (!target) return { ok: false, reason: 'out_of_segment' };
    let rightId = null;
    pushUndo(score, isAudio ? '分割分离音频片段' : '分割视频片段', (model) => {
      const arr = model[listKey];
      const idx = arr.findIndex((s) => s.id === target.id);
      if (idx < 0) return false;
      const seg = arr[idx];
      const sp = Math.max(0.25, Number(seg.speed) || 1);
      const cutSrc = round3(seg.srcIn + (t - seg.timelineStart) * sp);
      if (cutSrc - seg.srcIn < MIN_SEG_DUR || seg.srcOut - cutSrc < MIN_SEG_DUR) return false;
      const left = { ...seg, srcOut: cutSrc };
      rightId = nextId(isAudio ? 'as' : 'vs');
      const right = { ...seg, id: rightId, srcIn: cutSrc, timelineStart: t };
      if (isAudio) {
        left.fadeOut = Math.min(left.fadeOut || 0, segTimelineDuration(left) * 0.4);
        right.fadeIn = Math.min(right.fadeIn || 0, segTimelineDuration(right) * 0.4);
      }
      arr.splice(idx, 1, left, right);
      if (!isAudio && !model.audioDetached) mirrorAudioFromVideo(model);
      return true;
    });
    return { ok: Boolean(rightId), rightId };
  }

  function deleteSegment(score, kind, segId, ripple = false) {
    if (!score || !segId) return false;
    const tc = ensureScoreTimelineClip(score);
    const isAudio = kind === 'audio' && tc.audioDetached;
    const listKey = isAudio ? 'audioSegments' : 'videoSegments';
    const idx0 = tc[listKey].findIndex((s) => s.id === segId);
    if (idx0 < 0) return false;
    const lbl = ripple
      ? (isAudio ? '波纹删除音频片段' : '波纹删除视频片段')
      : (isAudio ? '删除音频片段' : '删除视频片段');
    return Boolean(pushUndo(score, lbl, (model) => {
      const arr = model[listKey];
      const idx = arr.findIndex((s) => s.id === segId);
      if (idx < 0) return false;
      const removed = arr[idx];
      const gap = segTimelineDuration(removed);
      arr.splice(idx, 1);
      if (ripple && gap > 0) {
        for (let i = idx; i < arr.length; i++) {
          arr[i].timelineStart = round3(Math.max(0, arr[i].timelineStart - gap));
        }
      }
      if (!isAudio && !model.audioDetached) mirrorAudioFromVideo(model);
      return true;
    }));
  }

  function trimSegmentLive(score, kind, segId, edge, newTimelineSec) {
    if (!score || !segId) return false;
    const tc = ensureScoreTimelineClip(score);
    const rawDur = getRawVideoDuration(score) || tc.sourceVideoDur || 1;
    const isAudio = kind === 'audio' && tc.audioDetached;
    const arr = isAudio ? tc.audioSegments : tc.videoSegments;
    const idx = arr.findIndex((s) => s.id === segId);
    if (idx < 0) return false;
    const seg = arr[idx];
    const sp = Math.max(0.25, Number(seg.speed) || 1);
    const prevEnd = idx > 0 ? segTimelineEnd(arr[idx - 1]) : 0;
    const nextStart = idx < arr.length - 1 ? arr[idx + 1].timelineStart : Infinity;
    if (edge === 'in') {
      const curEnd = segTimelineEnd(seg);
      const minTBySrc = seg.timelineStart - seg.srcIn / sp;
      const minT = Math.max(0, prevEnd, minTBySrc);
      const maxT = curEnd - MIN_SEG_DUR / sp;
      const clampedT = round3(clamp(newTimelineSec, minT, maxT));
      const dt = clampedT - seg.timelineStart;
      seg.srcIn = round3(clamp(seg.srcIn + dt * sp, 0, seg.srcOut - MIN_SEG_DUR));
      seg.timelineStart = clampedT;
    } else {
      const maxDurBySrc = (rawDur - seg.srcIn) / sp;
      const maxT = Math.min(nextStart, seg.timelineStart + maxDurBySrc);
      const minT = seg.timelineStart + MIN_SEG_DUR / sp;
      const clampedT = round3(clamp(newTimelineSec, minT, maxT));
      seg.srcOut = round3(clamp(seg.srcIn + (clampedT - seg.timelineStart) * sp, seg.srcIn + MIN_SEG_DUR, rawDur));
    }
    if (!isAudio && !tc.audioDetached) mirrorAudioFromVideo(tc);
    syncMixVideoOffsetMeta(score);
    return true;
  }

  function moveSegmentLive(score, kind, segId, newTimelineStart) {
    if (!score || !segId) return false;
    const tc = ensureScoreTimelineClip(score);
    const isAudio = kind === 'audio' && tc.audioDetached;
    const arr = isAudio ? tc.audioSegments : tc.videoSegments;
    const idx = arr.findIndex((s) => s.id === segId);
    if (idx < 0) return false;
    const seg = arr[idx];
    const dur = segTimelineDuration(seg);
    const prevEnd = idx > 0 ? segTimelineEnd(arr[idx - 1]) : 0;
    const nextStart = idx < arr.length - 1 ? arr[idx + 1].timelineStart : Infinity;
    const maxStart = Number.isFinite(nextStart) ? Math.max(prevEnd, nextStart - dur) : Infinity;
    seg.timelineStart = round3(clamp(newTimelineStart, Math.max(0, prevEnd), maxStart));
    if (!isAudio && !tc.audioDetached) mirrorAudioFromVideo(tc);
    syncMixVideoOffsetMeta(score);
    return true;
  }

  function commitSnapshotUndo(score, label, beforeJson) {
    if (!score) return;
    const tc = ensureScoreTimelineClip(score);
    tc.audioChannel = AUDIO_CHANNEL;
    tc.lastEditAt = Date.now();
    const afterJson = JSON.stringify(tc);
    if (beforeJson === afterJson) return;
    syncMixVideoOffsetMeta(score);
    if (typeof persistScoreToBrowserCache === 'function' && !score.isPublicDemo) {
      persistScoreToBrowserCache(score);
    }
    if (globalScope.CommandHistory?.push) {
      globalScope.CommandHistory.push(
        label,
        () => {
          score.timelineClip = JSON.parse(beforeJson);
          syncMixVideoOffsetMeta(score);
          notifyChanged(score);
        },
        () => {
          score.timelineClip = JSON.parse(afterJson);
          syncMixVideoOffsetMeta(score);
          notifyChanged(score);
        }
      );
    }
    notifyChanged(score);
  }

  function updateSegmentProps(score, kind, segId, patch, label = '调整片段参数') {
    if (!score || !segId) return false;
    const tc = ensureScoreTimelineClip(score);
    const isAudio = kind === 'audio';
    return Boolean(pushUndo(score, label, (model) => {
      const targetList = (isAudio && model.audioDetached) ? model.audioSegments : (isAudio ? model.audioSegments : model.videoSegments);
      const seg = targetList.find((s) => s.id === segId);
      if (!seg) return false;
      if (patch.speed !== undefined) {
        seg.speed = clamp(Number(patch.speed) || 1, 0.25, 4);
        targetList.sort((a, b) => a.timelineStart - b.timelineStart);
        for (let i = 1; i < targetList.length; i++) {
          const prevEnd = round3(segTimelineEnd(targetList[i - 1]));
          if (targetList[i].timelineStart < prevEnd) {
            targetList[i].timelineStart = prevEnd;
          }
        }
      }
      if (patch.muted !== undefined) seg.muted = Boolean(patch.muted);
      if (isAudio) {
        if (patch.gain !== undefined) seg.gain = clamp(Number(patch.gain), 0, 2);
        if (patch.fadeIn !== undefined) seg.fadeIn = round3(clamp(Number(patch.fadeIn) || 0, 0, 15));
        if (patch.fadeOut !== undefined) seg.fadeOut = round3(clamp(Number(patch.fadeOut) || 0, 0, 15));
      } else if (!model.audioDetached) {
        mirrorAudioFromVideo(model);
      }
      return true;
    }));
  }

  function nudgeAudioMs(score, deltaMs, segId = null) {
    if (!score) return false;
    const deltaSec = (Number(deltaMs) || 0) / 1000;
    if (Math.abs(deltaSec) < 0.0005) return false;
    const tc = ensureScoreTimelineClip(score);
    if (!tc.audioDetached) return false;
    return Boolean(pushUndo(score, `音频微调 ${deltaMs >= 0 ? '+' : ''}${deltaMs}ms`, (model) => {
      const targets = segId ? model.audioSegments.filter((s) => s.id === segId) : model.audioSegments;
      if (!targets.length) return false;
      for (const s of targets) {
        s.timelineStart = round3(Math.max(0, s.timelineStart + deltaSec));
      }
      model.audioSegments.sort((a, b) => a.timelineStart - b.timelineStart);
      return true;
    }));
  }

  function resetSegments(score, keepDetached = false) {
    if (!score) return false;
    const rawDur = getRawVideoDuration(score);
    if (rawDur <= 0.05) return false;
    return Boolean(pushUndo(score, '恢复完整视频与音频长度', (model) => {
      model.sourceVideoDur = rawDur;
      model.initialized = true;
      model.videoSegments = [{ id: nextId('vs'), srcIn: 0, srcOut: rawDur, timelineStart: 0, speed: 1, muted: false }];
      if (!keepDetached) model.audioDetached = false;
      mirrorAudioFromVideo(model);
      return true;
    }));
  }

  function setVideoEndMode(score, mode) {
    if (!score) return;
    const next = (mode === 'loop' || mode === 'blank') ? mode : 'hold';
    pushUndo(score, '切换视频结尾模式', (model) => {
      model.videoEndMode = next;
    });
    if (typeof state !== 'undefined') {
      state.vidLoopBgToFullScore = next === 'loop';
      if (typeof syncVideoOverlayControlsUI === 'function') syncVideoOverlayControlsUI();
    }
  }

  function getVideoTrackEnd(score) {
    const tc = ensureScoreTimelineClip(score);
    if (tc.videoSegments.length) {
      return tc.videoSegments.reduce((mx, s) => Math.max(mx, segTimelineEnd(s)), 0);
    }
    if (tc.initialized) return 0;
    return hasRealVideo() ? getRawVideoDuration(score) : 0;
  }

  function getAudioTrackEnd(score) {
    const tc = ensureScoreTimelineClip(score);
    if (!tc.audioSegments.length) return 0;
    return tc.audioSegments.reduce((mx, s) => Math.max(mx, segTimelineEnd(s)), 0);
  }

  function getScoreTrackBounds(score) {
    const sync = (score && typeof ensureScoreAudioSync === 'function') ? ensureScoreAudioSync(score) : null;
    const startSec = round3(Math.max(0, Number(sync?.downbeatSec ?? (typeof state !== 'undefined' ? state.vidScoreOffsetSec : 0)) || 0));
    const fullDur = getExactScoreTimelineDuration(score);
    return { startSec, endSec: round3(startSec + fullDur), durSec: fullDur };
  }

  function getBgmTrackBounds(score) {
    if (!score || typeof BgmRuntime === 'undefined' || !BgmRuntime?.buffers?.has?.(score.id)) return null;
    const entry = BgmRuntime.buffers.get(score.id);
    const dur = Number(entry?.durationSec || entry?.buffer?.duration || 0);
    if (dur <= 0.05) return null;
    const sync = typeof ensureScoreAudioSync === 'function' ? ensureScoreAudioSync(score) : null;
    const off = (Number(sync?.mix?.bgmOffsetMs) || 0) / 1000;
    // bgmOffsetMs shifts playback point (playAt = mediaSec + offsetSec), so clip starts at -off on timeline
    const startSec = round3(-off);
    return { startSec, endSec: round3(Math.max(0, startSec + dur)), durSec: round3(dur), name: entry.name || sync?.bgmName || 'BGM 伴奏' };
  }

  function getTotalTimelineDuration(score) {
    const vidEnd = hasRealVideo() ? getVideoTrackEnd(score) : 0;
    const audEnd = hasRealVideo() ? getAudioTrackEnd(score) : 0;
    const sc = getScoreTrackBounds(score);
    const bgm = getBgmTrackBounds(score);
    let ovEnd = 0;
    const items = score?.overlayLayers?.items;
    if (Array.isArray(items)) {
      for (const it of items) ovEnd = Math.max(ovEnd, Number(it?.endSec) || 0);
    }
    return round3(Math.max(4, vidEnd, audEnd, sc.endSec, bgm?.endSec || 0, ovEnd));
  }

  function resolveVideoFrameAt(score, timelineSec, rawVidDur, loopBg = false) {
    const t = Math.max(0, Number(timelineSec) || 0);
    const dur = Number(rawVidDur) || getRawVideoDuration(score);
    if (!Number.isFinite(dur) || dur <= 0.05) {
      return { active: false, srcTime: 0, seg: null, hold: false };
    }
    const tc = ensureScoreTimelineClip(score);
    const segs = tc.videoSegments;
    if (!segs || !segs.length) {
      return { active: false, srcTime: 0, seg: null, hold: false };
    }
    const endMode = loopBg ? 'loop' : (tc.videoEndMode || 'hold');
    const lastEnd = segs.reduce((mx, s) => Math.max(mx, segTimelineEnd(s)), 0);
    const queryT = (endMode === 'loop' && lastEnd > 0.1) ? (t % lastEnd) : t;
    for (const seg of segs) {
      const sEnd = segTimelineEnd(seg);
      if (queryT >= seg.timelineStart - 0.001 && queryT <= sEnd + 0.001) {
        const sp = Math.max(0.25, Number(seg.speed) || 1);
        const srcT = clamp(seg.srcIn + (queryT - seg.timelineStart) * sp, 0, Math.max(0, dur - 0.02));
        return { active: true, srcTime: srcT, seg, hold: false, speed: sp };
      }
    }
    if (endMode === 'hold' && queryT > lastEnd) {
      const last = segs[segs.length - 1];
      return { active: true, srcTime: clamp(last.srcOut - 0.02, 0, Math.max(0, dur - 0.02)), seg: last, hold: true, speed: 1 };
    }
    return { active: false, srcTime: 0, seg: null, hold: false };
  }

  // =========================================================================
  // Real-Time WebAudio Scheduler for Bound 'video' Track Audio Segments
  // =========================================================================
  function stopVideoAudioPlayback() {
    if (activeRefillTimer) {
      clearInterval(activeRefillTimer);
      activeRefillTimer = null;
    }
    activeLoopMeta = null;
    for (const item of activeSources) {
      try { item.src.stop(); } catch (_) {}
      try { item.src.disconnect(); } catch (_) {}
      try { item.gain.disconnect(); } catch (_) {}
    }
    activeSources = [];
    if (activeMasterGain) {
      try { activeMasterGain.disconnect(); } catch (_) {}
      activeMasterGain = null;
    }
    activePlaying = false;
    activeScoreId = null;
  }

  function startVideoAudioPlayback(score, mediaSec, speed = 1.0, destination = null, opts = null) {
    stopVideoAudioPlayback();
    if (!score || !hasDecodedVideoAudio(score)) return false;
    if (!shouldUsePcmVideoAudio(score) && !destination) return false;
    const entry = getVideoAudioEntry(score);
    if (!entry?.buffer) return false;
    if (typeof ensureAudio === 'function') ensureAudio();
    const ctx = typeof audioCtx !== 'undefined' ? audioCtx : null;
    if (!ctx) return false;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    const tc = ensureScoreTimelineClip(score);
    const segs = (tc.audioSegments || []).map((s) => ({ ...s }));
    const spd = clamp(Number(speed) || 1, 0.25, 2.5);
    const gains = (typeof BgmRuntime !== 'undefined' && BgmRuntime?.getEffectiveMixGains)
      ? BgmRuntime.getEffectiveMixGains(score)
      : { video: 1 };

    const master = ctx.createGain();
    master.gain.value = clamp(Number(gains.video ?? 1), 0, 1.5);
    const liveTarget = (!destination && typeof MixMasterEngine !== 'undefined' && MixMasterEngine?.LiveMixBus)
      ? MixMasterEngine.LiveMixBus.getVideoInput(ctx, score)
      : null;
    master.connect(destination || liveTarget || ctx.destination);
    activeMasterGain = master;

    const nowCtx = ctx.currentTime;
    const bufDur = entry.buffer.duration;
    const loopMode = Boolean(((typeof state !== 'undefined' && state.vidLoopBgToFullScore) || tc.videoEndMode === 'loop') && !tc.audioDetached);
    const totalSpan = Math.max(0.2, getAudioTrackEnd(score));
    const startT = Math.max(0, Number(mediaSec) || 0);
    const explicitEnd = Number(opts?.maxEndSec);
    const endHorizon = Number.isFinite(explicitEnd) && explicitEnd > startT
      ? explicitEnd
      : Math.max(startT + totalSpan, getTotalTimelineDuration(score) + 0.5);
    const firstPass = loopMode ? Math.floor(startT / totalSpan) : 0;
    const maxPass = loopMode ? Math.ceil(endHorizon / totalSpan) : 0;
    const PASS_BATCH = 24;
    const schedulePassRange = (fromPass, toPass) => {
      const curCtx = ctx.currentTime;
      for (let pass = fromPass; pass <= toPass; pass++) {
        const passOff = pass * totalSpan;
        for (const seg of segs) {
          if (seg.muted) continue;
          const segSp = Math.max(0.25, Number(seg.speed) || 1);
          const segDurTl = segTimelineDuration(seg);
          const sStartTl = seg.timelineStart + passOff;
          const segEndTl = sStartTl + segDurTl;
          if (segEndTl <= startT + 0.005 || sStartTl >= endHorizon + 0.05) continue;

          let whenCtx = nowCtx;
          let offsetBuf = clamp(seg.srcIn, 0, Math.max(0, bufDur - 0.01));
          let playDurBuf = Math.max(0.01, Math.min(bufDur - offsetBuf, seg.srcOut - seg.srcIn));
          let elapsedInSegTl = 0;

          if (startT >= sStartTl) {
            elapsedInSegTl = startT - sStartTl;
            offsetBuf = clamp(seg.srcIn + elapsedInSegTl * segSp, 0, Math.max(0, bufDur - 0.01));
            playDurBuf = Math.max(0, Math.min(bufDur - offsetBuf, seg.srcOut - offsetBuf));
            if (playDurBuf <= 0.01) continue;
          } else {
            whenCtx = nowCtx + (sStartTl - startT) / spd;
            if (whenCtx < curCtx - 0.01) {
              const lateTl = (curCtx - whenCtx) * spd;
              elapsedInSegTl = lateTl;
              offsetBuf = clamp(seg.srcIn + lateTl * segSp, 0, Math.max(0, bufDur - 0.01));
              playDurBuf = Math.max(0, Math.min(bufDur - offsetBuf, seg.srcOut - offsetBuf));
              if (playDurBuf <= 0.01) continue;
              whenCtx = curCtx;
            }
          }

          const src = ctx.createBufferSource();
          src.buffer = entry.buffer;
          const effRate = clamp(segSp * spd, 0.25, 4);
          src.playbackRate.value = effRate;

          const gNode = ctx.createGain();
          const segGain = clamp(seg.gain !== undefined ? Number(seg.gain) : 1, 0, 2);
          gNode.gain.setValueAtTime(segGain, whenCtx);
          src.connect(gNode);
          gNode.connect(master);

          const segStartCtx = whenCtx - elapsedInSegTl / spd;
          const segEndCtx = segStartCtx + segDurTl / spd;
          const fi = clamp(Number(seg.fadeIn) || 0, 0, segDurTl * 0.5) / spd;
          const fo = clamp(Number(seg.fadeOut) || 0, 0, segDurTl * 0.5) / spd;
          if (fi > 0.01 && whenCtx < segStartCtx + fi) {
            const frac = clamp((whenCtx - segStartCtx) / fi, 0, 1);
            gNode.gain.setValueAtTime(segGain * frac, whenCtx);
            gNode.gain.linearRampToValueAtTime(segGain, segStartCtx + fi);
          }
          if (fo > 0.01 && segEndCtx > whenCtx) {
            const foStart = Math.max(whenCtx, segEndCtx - fo);
            const fracAtStart = foStart > segEndCtx - fo ? clamp((segEndCtx - foStart) / fo, 0, 1) : 1;
            gNode.gain.setValueAtTime(segGain * fracAtStart, foStart);
            gNode.gain.linearRampToValueAtTime(0.0001, segEndCtx);
          }

          try {
            src.start(whenCtx, offsetBuf, playDurBuf);
            const recItem = { src, gain: gNode, endCtx: segEndCtx };
            src.onended = () => {
              try { src.disconnect(); gNode.disconnect(); } catch (_) {}
              const ix = activeSources.indexOf(recItem);
              if (ix >= 0) activeSources.splice(ix, 1);
            };
            activeSources.push(recItem);
          } catch (_) {
            try { src.disconnect(); gNode.disconnect(); } catch (__) {}
          }
        }
      }
    };

    const initialLast = loopMode ? Math.min(firstPass + PASS_BATCH - 1, maxPass) : 0;
    schedulePassRange(firstPass, initialLast);
    if (loopMode && initialLast < maxPass) {
      activeLoopMeta = { scheduledThroughPass: initialLast, maxPass, totalSpan, startT, nowCtx, spd };
      const refillMs = Math.max(150, Math.min(1200, Math.round((totalSpan / spd) * 2000)));
      activeRefillTimer = setInterval(() => {
        if (!activePlaying || !activeLoopMeta || activeMasterGain !== master) {
          if (activeRefillTimer) { clearInterval(activeRefillTimer); activeRefillTimer = null; }
          return;
        }
        const mediaNow = startT + Math.max(0, ctx.currentTime - nowCtx) * spd;
        const lookaheadPass = Math.min(maxPass, Math.floor(mediaNow / totalSpan) + PASS_BATCH);
        if (lookaheadPass > activeLoopMeta.scheduledThroughPass) {
          schedulePassRange(activeLoopMeta.scheduledThroughPass + 1, lookaheadPass);
          activeLoopMeta.scheduledThroughPass = lookaheadPass;
        }
        if (activeLoopMeta.scheduledThroughPass >= maxPass) {
          clearInterval(activeRefillTimer);
          activeRefillTimer = null;
        }
      }, refillMs);
    }

    if (typeof state !== 'undefined' && state.vidElement && !state.vidUsingSynthetic4K && !destination) {
      state.vidElement.muted = true;
    }
    activePlaying = true;
    activeStartedAtCtx = nowCtx;
    activeStartedMediaSec = startT;
    activeSpeed = spd;
    activeScoreId = score.id;
    return true;
  }

  function getPlaybackMediaTime(score) {
    if (!activePlaying || (score && activeScoreId && score.id !== activeScoreId)) return null;
    const ctx = typeof audioCtx !== 'undefined' ? audioCtx : null;
    if (!ctx) return null;
    return activeStartedMediaSec + Math.max(0, ctx.currentTime - activeStartedAtCtx) * activeSpeed;
  }

  function syncVideoAudioLiveGain(score) {
    if (!score) return;
    const gains = (typeof BgmRuntime !== 'undefined' && BgmRuntime?.getEffectiveMixGains)
      ? BgmRuntime.getEffectiveMixGains(score)
      : { video: 1 };
    const vGain = clamp(Number(gains.video ?? 1), 0, 1.5);
    if (activeMasterGain && typeof audioCtx !== 'undefined' && audioCtx) {
      activeMasterGain.gain.setTargetAtTime(vGain, audioCtx.currentTime, 0.018);
    }
    if (typeof state !== 'undefined' && state.vidElement && !state.vidUsingSynthetic4K) {
      if (shouldUsePcmVideoAudio(score)) {
        state.vidElement.muted = true;
      } else {
        state.vidElement.volume = clamp(vGain, 0, 1);
        state.vidElement.muted = vGain <= 0.001;
      }
    }
  }

  // =========================================================================
  // Offline Sample-Accurate PCM Renderer for Export + MixMasterEngine
  // =========================================================================
  function renderVideoAudioTrackOffline(score, startSec, durationSec, targetSampleRate = 48000) {
    const entry = getVideoAudioEntry(score);
    const buf = entry?.buffer;
    const totalSamples = Math.max(0, Math.ceil(Math.max(0, durationSec) * targetSampleRate));
    if (!buf || totalSamples === 0) return null;
    const tc = ensureScoreTimelineClip(score);
    const segs = tc.audioSegments || [];
    const left = new Float32Array(totalSamples);
    const right = new Float32Array(totalSamples);
    if (!segs.length) return { left, right };

    const srcSr = buf.sampleRate;
    const srcL = buf.getChannelData(0);
    const srcR = buf.numberOfChannels > 1 ? buf.getChannelData(1) : srcL;
    const srcLen = srcL.length;
    const t0 = Math.max(0, Number(startSec) || 0);
    const t1 = t0 + durationSec;
    const loopMode = Boolean(((typeof state !== 'undefined' && state.vidLoopBgToFullScore) || tc.videoEndMode === 'loop') && !tc.audioDetached);
    const loopSpan = Math.max(0.2, getAudioTrackEnd(score));
    const passes = loopMode ? Math.max(1, Math.ceil(t1 / loopSpan)) : 1;

    for (let pass = 0; pass < passes; pass++) {
      const passOff = pass * loopSpan;
      for (const seg of segs) {
        if (seg.muted) continue;
        const sp = Math.max(0.25, Number(seg.speed) || 1);
        const segDurTl = segTimelineDuration(seg);
        const sStart = seg.timelineStart + passOff;
        const sEnd = sStart + segDurTl;
        if (sEnd <= t0 || sStart >= t1) continue;
        const oStart = Math.max(t0, sStart);
        const oEnd = Math.min(t1, sEnd);
        const i0 = Math.max(0, Math.floor((oStart - t0) * targetSampleRate));
        const i1 = Math.min(totalSamples, Math.ceil((oEnd - t0) * targetSampleRate));
        const segGain = clamp(seg.gain !== undefined ? Number(seg.gain) : 1, 0, 2);
        const fi = clamp(Number(seg.fadeIn) || 0, 0, segDurTl * 0.5);
        const fo = clamp(Number(seg.fadeOut) || 0, 0, segDurTl * 0.5);
        const ratio = (srcSr * sp) / targetSampleRate;
        const baseSrcSample = seg.srcIn * srcSr;

        for (let i = i0; i < i1; i++) {
          const tlT = t0 + i / targetSampleRate;
          const localTl = tlT - sStart;
          if (localTl < 0 || localTl > segDurTl) continue;
          let env = segGain;
          if (fi > 0.002 && localTl < fi) env *= localTl / fi;
          if (fo > 0.002 && localTl > segDurTl - fo) env *= Math.max(0, (segDurTl - localTl) / fo);
          const pos = baseSrcSample + localTl * srcSr * sp;
          const idx = Math.floor(pos);
          if (idx < 0 || idx >= srcLen - 1) continue;
          const frac = pos - idx;
          left[i] += (srcL[idx] + (srcL[idx + 1] - srcL[idx]) * frac) * env;
          right[i] += (srcR[idx] + (srcR[idx + 1] - srcR[idx]) * frac) * env;
        }
      }
    }
    return { left, right };
  }

  function renderBgmAudioTrackOffline(score, startSec, durationSec, targetSampleRate = 48000) {
    if (!score || typeof BgmRuntime === 'undefined' || !BgmRuntime?.buffers?.has?.(score.id)) return null;
    const buf = BgmRuntime.buffers.get(score.id)?.buffer;
    const totalSamples = Math.max(0, Math.ceil(Math.max(0, durationSec) * targetSampleRate));
    if (!buf || totalSamples === 0) return null;
    const sync = typeof ensureScoreAudioSync === 'function' ? ensureScoreAudioSync(score) : null;
    const offsetSec = (Number(sync?.mix?.bgmOffsetMs) || 0) / 1000;
    const left = new Float32Array(totalSamples);
    const right = new Float32Array(totalSamples);
    const srcSr = buf.sampleRate;
    const srcL = buf.getChannelData(0);
    const srcR = buf.numberOfChannels > 1 ? buf.getChannelData(1) : srcL;
    const srcLen = srcL.length;
    for (let i = 0; i < totalSamples; i++) {
      const srcT = startSec + i / targetSampleRate + offsetSec;
      if (srcT < 0) continue;
      const pos = srcT * srcSr;
      const idx = Math.floor(pos);
      if (idx >= srcLen - 1) break;
      const frac = pos - idx;
      left[i] = srcL[idx] + (srcL[idx + 1] - srcL[idx]) * frac;
      right[i] = srcR[idx] + (srcR[idx + 1] - srcR[idx]) * frac;
    }
    return { left, right };
  }

  // =========================================================================
  // Lazy Filmstrip Thumbnail Extractor (Offscreen clone so live playback never stutters)
  // =========================================================================
  function ensureVideoThumbnails(videoEl, onFrameReady) {
    if (!videoEl || !videoEl.src || !Number.isFinite(videoEl.duration) || videoEl.duration < 0.2) return thumbCache.frames;
    if (thumbCache.src === videoEl.src && (thumbCache.frames.length > 0 || thumbCache.busy)) {
      return thumbCache.frames;
    }
    thumbCache.token += 1;
    const myToken = thumbCache.token;
    thumbCache.src = videoEl.src;
    thumbCache.duration = videoEl.duration;
    thumbCache.frames = [];
    thumbCache.busy = true;

    const count = clamp(Math.round(videoEl.duration / 2.2), 6, 18);
    const aspect = (videoEl.videoWidth || 16) / Math.max(1, videoEl.videoHeight || 9);
    const th = 44;
    const tw = clamp(Math.round(th * aspect), 28, 86);

    (async () => {
      const clone = document.createElement('video');
      clone.muted = true;
      clone.playsInline = true;
      clone.preload = 'auto';
      clone.crossOrigin = 'anonymous';
      clone.src = videoEl.src;
      try {
        await new Promise((res, rej) => {
          const tm = setTimeout(rej, 4500);
          clone.onloadeddata = () => { clearTimeout(tm); res(); };
          clone.onerror = () => { clearTimeout(tm); rej(new Error('thumb_err')); };
        });
        for (let i = 0; i < count; i++) {
          if (thumbCache.token !== myToken) break;
          const t = clamp(((i + 0.5) / count) * videoEl.duration, 0.02, Math.max(0.02, videoEl.duration - 0.05));
          await new Promise((res) => {
            const tm = setTimeout(res, 1100);
            clone.onseeked = () => { clearTimeout(tm); res(); };
            try { clone.currentTime = t; } catch (_) { clearTimeout(tm); res(); }
          });
          if (thumbCache.token !== myToken) break;
          const c = document.createElement('canvas');
          c.width = tw;
          c.height = th;
          const g = c.getContext('2d');
          if (g) g.drawImage(clone, 0, 0, tw, th);
          thumbCache.frames.push({ t, canvas: c });
          if (typeof onFrameReady === 'function' && (i === 0 || i % 3 === 2 || i === count - 1)) {
            onFrameReady();
          }
          await new Promise((r) => setTimeout(r, 18));
        }
      } catch (_) {
        // Non-fatal: fallback to clean gradient filmstrip bar
      } finally {
        try { clone.pause(); clone.removeAttribute('src'); clone.load(); } catch (_) {}
        if (thumbCache.token === myToken) thumbCache.busy = false;
      }
    })();
    return thumbCache.frames;
  }

  function getNearestThumb(srcTime) {
    const list = thumbCache.frames;
    if (!list.length) return null;
    let best = list[0];
    let bestD = Math.abs(list[0].t - srcTime);
    for (let i = 1; i < list.length; i++) {
      const d = Math.abs(list[i].t - srcTime);
      if (d < bestD) { bestD = d; best = list[i]; }
    }
    return best.canvas;
  }

  function clearThumbnailCache() {
    thumbCache.token += 1;
    thumbCache.src = '';
    thumbCache.frames = [];
    thumbCache.busy = false;
  }

  // Live waveform level readout for animated bouncing wave feel during playback
  function getLiveTrackMeter(trackId) {
    try {
      const tel = globalScope.MixMasterEngine?.LiveMixBus?.getTelemetry?.();
      const tr = tel?.tracks?.[trackId];
      if (tr) return clamp(Math.max(tr.peakL || 0, tr.peakR || 0, (tr.rms || 0) * 1.45), 0, 1);
    } catch (_) {}
    return 0;
  }

  globalScope.ensureScoreTimelineClip = ensureScoreTimelineClip;
  globalScope.TimelineClipEngine = {
    AUDIO_CHANNEL,
    MIN_SEG_DUR,
    ensureScoreTimelineClip,
    initForVideoDuration,
    getRawVideoDuration,
    getVideoAudioEntry,
    hasRealVideo,
    hasDecodedVideoAudio,
    getExactScoreTimelineDuration,
    segTimelineDuration,
    segTimelineEnd,
    isVideoSegmentsEdited,
    shouldUsePcmVideoAudio,
    detachVideoAudio,
    reattachVideoAudio,
    splitSegmentAt,
    deleteSegment,
    trimSegmentLive,
    moveSegmentLive,
    commitSnapshotUndo,
    updateSegmentProps,
    nudgeAudioMs,
    resetSegments,
    setVideoEndMode,
    getVideoTrackEnd,
    getAudioTrackEnd,
    getScoreTrackBounds,
    getBgmTrackBounds,
    getTotalTimelineDuration,
    resolveVideoFrameAt,
    startVideoAudioPlayback,
    stopVideoAudioPlayback,
    getPlaybackMediaTime,
    syncVideoAudioLiveGain,
    isPcmVideoAudioPlaying: () => activePlaying,
    renderVideoAudioTrackOffline,
    renderBgmAudioTrackOffline,
    ensureVideoThumbnails,
    getNearestThumb,
    clearThumbnailCache,
    getLiveTrackMeter,
    notifyChanged
  };
})(typeof window !== 'undefined' ? window : globalThis);
