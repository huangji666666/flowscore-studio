function clipRect(w, h) {
  const b = state.vidOvBox;
  const width = Math.min(w, Math.round(w * Math.max(0.25, Math.min(1, b.widthPct / 100)))),
    height = Math.min(h, Math.round(h * Math.max(0.1, Math.min(0.85, b.heightPct / 100))));
  return {
    x: Math.round(Math.max(0, Math.min(w - width, b.cx * w - width / 2))),
    y: Math.round(Math.max(0, Math.min(h - height, b.cy * h - height / 2))),
    width,
    height,
  };
}
function clipFade(t) {
  const b = state.vidOvBox;
  return Math.max(
    0,
    Math.min(
      1,
      b.fadeIn ? (t - state.vidTrimIn) / b.fadeIn : 1,
      b.fadeOut ? (state.vidTrimOut - t) / b.fadeOut : 1,
    ),
  );
}
function clipHasVideo() {
  return (!!state.vidElement && !state.vidUsingSynthetic4K) || !!state.clipDemo;
}
function clipBackground() {
  return flowId('clipBg')?.value || (clipHasVideo() ? 'video' : 'white');
}
function refreshClipControls() {
  const b = state.vidOvBox,
    s = getActiveScore(),
    video = clipHasVideo();
  for (const [id, val] of [
    ['clipAspect', state.vidAspectMode],
    ['fadeIn', b.fadeIn || 0],
    ['fadeOut', b.fadeOut || 0],
  ])
    flowId(id).value = val;
  flowId('alphaPlate').checked = !!b.alphaPlate;
  flowId('clipNeck').checked = !!b.neck;
  flowId('clipNeck').disabled = !!s.matteOnly || isDrumTrack(s);
  flowId('clipBg').querySelector('[value=video]').disabled = !video;
  flowId('clipBg').value =
    b.background === 'video' && !video ? 'white' : b.background || (video ? 'video' : 'white');
  flowId('mixFormat').closest('label').hidden = clipBackground() === 'alpha';
  refreshAlphaAvailability();
}
function saveClipPlacement() {
  const s = getActiveScore();
  s.designSettings = {
    ...s.designSettings,
    vidOvBox: structuredClone(state.vidOvBox),
    vidAspectMode: state.vidAspectMode,
  };
  persistScoreToBrowserCache(s);
}
function installClipControls(move, trim) {
  if ((state.hwProfile || detectSmartHardwareProfile()).isIOS) {
    for (const option of flowId('vidOutResSelect').options) if (+option.value > 1080) {
      option.disabled = true;
      option.textContent += ' · 此设备限 1080p';
    }
  }
  move.insertAdjacentHTML(
    'afterbegin',
    '<label>成片画幅<select id="clipAspect"><option value="sync_stage">随谱面设计</option><option>16:9</option><option>9:16</option><option>4:3</option><option>3:4</option><option value="native_vid">原片画幅</option></select></label><div id="clipPositions" class="equal-row"></div><label>透明导出保留谱面底板<input type="checkbox" id="alphaPlate"></label><label>横向指板<input id="clipNeck" type="checkbox"></label>',
  );
  for (const [label, cy] of [
    ['靠顶', 0],
    ['居中', 0.5],
    ['靠底', 1],
  ])
    flowId('clipPositions').append(
      flowButton(label, () => {
        Object.assign(state.vidOvBox, { cx: 0.5, cy });
        syncVideoOverlayControlsUI();
        renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
      }),
    );
  trim.insertAdjacentHTML(
    'afterbegin',
    '<label>叠谱淡入（秒）<input type="number" id="fadeIn" min="0" max="60" step="0.1" value="0"></label><label>叠谱淡出（秒）<input type="number" id="fadeOut" min="0" max="60" step="0.1" value="0"></label>',
  );
  flowId('clipAspect').onchange = (e) => applyVideoStudioAspectRatioSync(e.target.value);
  flowId('alphaPlate').onchange = (e) => {
    state.vidOvBox.alphaPlate = e.target.checked;
    renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
  };
  flowId('clipNeck').onchange = (e) => {
    state.vidOvBox.neck = e.target.checked;
    renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
  };
  for (const id of ['fadeIn', 'fadeOut'])
    flowId(id).onchange = (e) => {
      state.vidOvBox[id] = Math.min(60, Math.max(0, Number(e.target.value) || 0));
      e.target.value = state.vidOvBox[id];
      renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
    };
  const pane = flowId('publishVideoTools');
  pane.insertAdjacentHTML(
    'afterbegin',
    '<div class="export-choices"><label>输出范围<select id="clipRange"><option value="frame">完整画幅 · 保留摆位</option><option value="strip">紧贴谱面的长条</option></select></label><label>背景<select id="clipBg"><option value="white">白底</option><option value="alpha">透明 · WebM</option><option value="green">绿幕</option><option value="video">合成视频素材</option></select></label></div>',
  );
  for (const id of ['vidOutResSelect', 'clipRange', 'flowSound'])
    flowId(id).addEventListener('change', refreshAlphaAvailability);
  flowId('clipBg').onchange = (e) => {
    state.vidOvBox.background = e.target.value;
    saveClipPlacement();
    refreshClipControls();
    if (state.videoStudioInitialized) renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
  };
  const fold = flowButton('收起时间线', () => {
    const dock = flowId('vidTransportCard');
    dock.hidden = !dock.hidden;
    fold.replaceChildren(studioIcon(dock.hidden ? 'up' : 'down'), dock.hidden ? '展开时间线' : '收起时间线');
    requestAnimationFrame(resizeVideoStudioStage);
  });
  fold.id = 'clipTimelineFold';
  flowId('vidTransportCard').before(fold);
  // Keep transport available when the timeline is folded.
  const play = flowButton('播放', () => flowId('btnVidPlayPause').click());
  play.id = 'clipMiniPlay';
  play.prepend(studioIcon('play'));
  fold.before(play);
}

let alphaCheck = 0;
async function refreshAlphaAvailability() {
  const generation = ++alphaCheck,
    option = flowId('clipBg').querySelector('[value=alpha]');
  const { width, height } = clipExportSize(),
    crop = clipRect(width, height),
    strip = flowId('clipRange').value === 'strip',
    score = getActiveScore();
  const supported = await canEncodeAlpha(
    strip ? Math.ceil(crop.width / 2) * 2 : width,
    strip ? Math.ceil(crop.height / 2) * 2 : height,
    !score.matteOnly && score.mixSound !== false,
  );
  if (generation !== alphaCheck) return;
  option.disabled = !supported;
  option.textContent = supported ? '透明 · WebM' : '透明 · 当前设备或尺寸不可用';
  if (!supported && flowId('clipBg').value === 'alpha') {
    flowId('clipBg').value = 'white';
    flowId('mixFormat').closest('label').hidden = false;
    showToast('当前尺寸无法编码透明通道，背景已切换为白底');
  }
}
function clipExportSize() {
  const aspect = getEffectiveVideoStudioAspect(),
    edge = Number(state.vidOutRes) || 1080,
    hw = state.hwProfile || detectSmartHardwareProfile();
  let width = edge * Math.max(1, aspect),
    height = edge * Math.max(1, 1 / aspect);
  const scale = hw.isIOS ? Math.min(1, 1920 / Math.max(width, height)) : 1;
  return { width: 2 * Math.round((width * scale) / 2), height: 2 * Math.round((height * scale) / 2) };
}
