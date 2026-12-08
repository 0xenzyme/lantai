export type AnalyticsEventData = Record<string, string | number>;

interface UmamiTracker {
  track?: (eventName: string, eventData?: AnalyticsEventData) => void;
}

/**
 * Umami 自定义事件上报。统计脚本 defer 加载、被广告拦截或 CSP 阻断时
 * window.umami 不存在，一律静默跳过；任何异常都不得影响产品功能。
 */
export function trackEvent(eventName: string, eventData?: AnalyticsEventData): void {
  try {
    const umami = (globalThis as { umami?: UmamiTracker }).umami;
    umami?.track?.(eventName, eventData);
  } catch {
    // 统计通道异常不得影响产品功能。
  }
}
