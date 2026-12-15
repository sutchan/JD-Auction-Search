// JD-Auction-Search/src/telemetry/buffer.js v1.6.28
// 环形缓冲：localStorage 持久化最近 100 条事件，断网/关页后可续传；损坏数据自愈

(function (global) {
  'use strict';

  const T = global.JDSTelemetry = global.JDSTelemetry || {};

  T.MAX_QUEUE = 100;

  /** 取存储对象；不可用时返回 null（此后全部操作降级为内存态） */
  function storage() {
    const s = global.JDSPlatform && global.JDSPlatform.storage;
    return s && typeof s.get === 'function' ? s : null;
  }

  /**
   * 读取队列：任何解析异常都视为空队列并就地重置，避免坏数据永久阻塞上报。
   * @returns {Array<Object>}
   */
  function read() {
    const s = storage();
    if (!s) return [];
    try {
      const raw = s.get(T.QUEUE_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      try { s.remove(T.QUEUE_KEY); } catch (e2) { /* 忽略 */ }
      return [];
    }
  }

  /** 写回队列；超配额时静默丢弃（丢埋点不报错） */
  function write(arr) {
    const s = storage();
    if (!s) return;
    try { s.set(T.QUEUE_KEY, JSON.stringify(arr)); } catch (e) { /* 配额满：放弃本次写入 */ }
  }

  /** 当前队列长度（含坏数据自愈后的真实值） */
  T.bufferSize = function bufferSize() {
    return read().length;
  };

  /**
   * 入队：超过 MAX_QUEUE 时丢弃最旧事件（保新弃旧，保证近期行为可观测）。
   * @param {Object} ev
   */
  T.push = function push(ev) {
    if (!ev) return;
    const arr = read();
    arr.push(ev);
    if (arr.length > T.MAX_QUEUE) arr.splice(0, arr.length - T.MAX_QUEUE);
    write(arr);
  };

  /**
   * 取出最多 n 条并从队列移除（用于发送批次）。
   * @param {number} n
   * @returns {Array<Object>}
   */
  T.take = function take(n) {
    const arr = read();
    const batch = arr.splice(0, Math.max(0, n | 0));
    if (batch.length) write(arr);
    return batch;
  };

  /**
   * 发送失败时把批次放回队首，保证恢复后按原序补发；超上限则丢最旧。
   * @param {Array<Object>} batch
   */
  T.requeue = function requeue(batch) {
    if (!batch || !batch.length) return;
    const arr = batch.concat(read());
    if (arr.length > T.MAX_QUEUE) arr.length = T.MAX_QUEUE;
    write(arr);
  };

  /** 清空队列（用户关闭开关或调试重置时调用） */
  T.clear = function clear() {
    const s = storage();
    if (s) { try { s.remove(T.QUEUE_KEY); } catch (e) { /* 忽略 */ } }
  };
})(window.__JDS__ || (window.__JDS__ = {}));
