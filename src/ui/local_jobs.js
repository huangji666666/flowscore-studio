function runLocalWorker(source, data, transfer = [], signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    let worker;
    try { worker = new Worker(url); }
    finally { URL.revokeObjectURL(url); }
    const finish = (fn, value) => {
      worker.terminate();
      signal?.removeEventListener('abort', abort);
      fn(value);
    };
    const abort = () => finish(reject, signal.reason);
    signal?.addEventListener('abort', abort, { once: true });
    worker.onmessage = ({ data: result }) => {
      if (result.error) finish(reject, new Error(result.error));
      else finish(resolve, result);
    };
    worker.onerror = e => finish(reject, new Error(e.message || '后台处理失败'));
    worker.onmessageerror = () => finish(reject, new Error('后台处理结果无法读取'));
    try { worker.postMessage(data, transfer); }
    catch (err) { finish(reject, err); }
  });
}
