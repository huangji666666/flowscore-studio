// OpenScoreFlow v25.0 Global Undo / Redo Command History Manager
(function initCommandHistory(globalScope) {
  const MAX_HISTORY = 60;
  const undoStack = [];
  const redoStack = [];
  const listeners = new Set();

  function notify() {
    const status = {
      canUndo: undoStack.length > 0,
      canRedo: redoStack.length > 0,
      undoLabel: undoStack.length ? undoStack[undoStack.length - 1].label : '',
      redoLabel: redoStack.length ? redoStack[redoStack.length - 1].label : ''
    };
    listeners.forEach((fn) => {
      try { fn(status); } catch (_) {}
    });
  }

  function pushCommand(label, undoFn, redoFn) {
    if (typeof undoFn !== 'function' || typeof redoFn !== 'function') return;
    undoStack.push({ label: label || '编辑操作', undo: undoFn, redo: redoFn });
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack.length = 0;
    notify();
  }

  async function undoCommand() {
    if (!undoStack.length) return false;
    const entry = undoStack.pop();
    await entry.undo();
    redoStack.push(entry);
    notify();
    if (typeof showToast === 'function') showToast(`已撤销：${entry.label}`);
    return true;
  }

  async function redoCommand() {
    if (!redoStack.length) return false;
    const entry = redoStack.pop();
    await entry.redo();
    undoStack.push(entry);
    notify();
    if (typeof showToast === 'function') showToast(`已重做：${entry.label}`);
    return true;
  }

  function clearCommandHistory() {
    undoStack.length = 0;
    redoStack.length = 0;
    notify();
  }

  function onCommandHistoryChange(fn) {
    listeners.add(fn);
    notify();
    return () => listeners.delete(fn);
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('keydown', (event) => {
      const tag = event.target && event.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || event.target?.isContentEditable) return;
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) {
        if (undoStack.length) {
          event.preventDefault();
          undoCommand();
        }
      } else if (key === 'y' || (key === 'z' && event.shiftKey)) {
        if (redoStack.length) {
          event.preventDefault();
          redoCommand();
        }
      }
    });
  }

  globalScope.CommandHistory = {
    push: pushCommand,
    undo: undoCommand,
    redo: redoCommand,
    clear: clearCommandHistory,
    subscribe: onCommandHistoryChange,
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0
  };
})(typeof window !== 'undefined' ? window : globalThis);
