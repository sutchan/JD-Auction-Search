// JD-Auction-Search/src/telemetry/transport.js v1.6.28
// 出站通道：5s 合并、单批 20 条、失败指数退避重试；端点为空的构建始终零出站

(function (global) {
  'use strict';

  const T = global.JDSTelemetry = global.JDSTelemetry || {};

  // 载入时抓取原生 fetch 快照：避免被本项目注册的 fetch 拦截器二次包裹，
  // 也避免上报请求混入页面请求链路。jsdom 等无 fetch 环境保持 null（即不发）。
  T._fetch = typeof window.fetch === 'function' ? window.fetch.bind(window) : null;
  T.MAX_RETRY = 3;
  T._retry = 0;
  T._timer = null;

  /** 一次 HTTP 投递；成功返回 true。任何异常按失败处理，不向上抛。 */
  async function post(events) {
    const f = T._fetch;
    if (typeof f !== 'function') return false;
    try {
      const res = await f(T.ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify(events),
        credentials: 'omit',
        keepalive: true
      });
      return !!(res && (res.ok === true || res.status === 204));
    } catch (e) {
      return false;
    }
  }

  /** 取消已排程的发送（开关关闭、页面卸载时调用） */
  T.cancelFlush = function cancelFlush() {
    if (T._timer) {
      clearTimeout(T._timer);
      T._timer = null;
    }
  };

  /** 排程一次合并发送：已有排程时不重复计时 */
  T.scheduleFlush = function scheduleFlush() {
    if (!T.ENDPOINT || T._timer) return;
    T._timer = setTimeout(function onTimer() {
      T._timer = null;
      T.sendNow();
    }, T.FLUSH_MS);
  };

  /**
   * 立即发送一批：成功则继续排程排空，失败则放回队首并按 1s/2s/4s 退避重试。
   * @returns {Promise<number>} 本次成功发送条数（0 表示未发送或失败）
   */
  T.sendNow = async function sendNow() {
    if (!T.ENDPOINT || typeof T.take !== 'function') return 0;
    const batch = T.take(T.BATCH_SIZE);
    if (!batch.length) return 0;
    if (await post(batch)) {
      T._retry = 0;
      if (T.bufferSize() > 0) T.scheduleFlush();
      return batch.length;
    }
    T.requeue(batch);
    T._retry++;
    if (T._retry < T.MAX_RETRY) {
      // 抖动 ±20%，避免多标签页同一时刻重试造成尖峰
      const delay = 1000 * Math.pow(2, T._retry - 1) * (0.8 + Math.random() * 0.4);
      T._timer = setTimeout(function onRetry() {
        T._timer = null;
        T.sendNow();
      }, delay);
    } else {
      T._retry = 0; // 放弃本轮重试，事件留在队列等下次会话补发
    }
    return 0;
  };
})(window.__JDS__ || (window.__JDS__ = {}));
