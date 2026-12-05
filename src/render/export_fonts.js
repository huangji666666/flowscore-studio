const scoreFontCoverage = (() => {
 try {
  const el = typeof document !== 'undefined' ? document.getElementById('exportFontCoverage') : null;
  const raw = el && el.textContent ? JSON.parse(el.textContent) : {};
  return new Set(Object.values(raw).join(''));
 } catch (_) {
  return new Set();
 }
})();
const scoreFontFamilies = ['Inter', 'EB Garamond', 'OpenScoreFlow CJK', 'OpenScoreFlow Music'];
let checkingExportText = false;
let scoreFontLoad;

function loadScoreFonts() {
 if (typeof document === 'undefined' || !document.fonts || typeof document.fonts.load !== 'function') {
  return Promise.resolve();
 }
 if (!scoreFontLoad) {
  scoreFontLoad = Promise.all(scoreFontFamilies.map(async family => {
   const faces = await document.fonts.load(`16px "${family}"`);
   if (!faces.length || faces.some(face => face.status !== 'loaded')) throw Error(`离线字体加载失败：${family}`);
  })).catch(error => {scoreFontLoad = null; throw error;});
 }
 return scoreFontLoad;
}

function withExportFonts(draw) {
 const previous = checkingExportText;
 checkingExportText = true;
 try {return draw();}
 finally {checkingExportText = previous;}
}

function scoreText(ctx, method, text, ...args) {
 const font = ctx.font;
 const sizeEnd = font.indexOf('px ') + 2;
 const first = /garamond|^(?:serif|georgia)$/i.test(font.slice(sizeEnd).trim()) ? 'EB Garamond' : 'Inter';
 const stack = [first, 'OpenScoreFlow CJK', 'OpenScoreFlow Music', 'Inter', 'EB Garamond'];
 const resolved = `${font.slice(0, sizeEnd)} ${[...new Set(stack)].map(f => `"${f}"`).join(', ')}`;
 const normalized = Array.from(String(text).normalize('NFC').replace(/[\t\r\n]/g,' '), ch => {
  if (scoreFontCoverage.has(ch)) return ch;
  if (checkingExportText) throw Error(`离线字体缺少字符「${ch}」。请修改标题、歌词或备注后重试。`);
  return '□';
 }).join('');
 ctx.font = resolved;
 try {return ctx[method](normalized, ...args);}
 finally {ctx.font = font;}
}

function scoreFillText(ctx, ...args) {return scoreText(ctx, 'fillText', ...args);}
function scoreMeasureText(ctx, ...args) {return scoreText(ctx, 'measureText', ...args);}
