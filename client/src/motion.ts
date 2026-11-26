/**
 * 滚动动画策略。
 *
 * Space 翻页、章内大纲跳转都用了 scrollBy / scrollIntoView 的 smooth。系统的
 * 「减少动态效果」打开时,这段滑动对前庭敏感用户是实打实的眩晕来源 —— CSS 里的
 * prefers-reduced-motion 管不到 JS 传入的 behavior,必须在这里读一次。
 *
 * 不用模块级常量缓存:该偏好可能在页面存活期间被系统改掉,调用时再读。
 */
export function scrollBehavior(): ScrollBehavior {
  const reduced = typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  return reduced ? 'auto' : 'smooth'
}
