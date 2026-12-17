// Leave touch gestures, precision trackpads and resource-constrained devices native.
function useSmoothScroll(enabled) {
  z.useEffect(() => {
    if (!enabled || document.documentElement.classList.contains('light-scroll')) return
    const motion = matchMedia('(prefers-reduced-motion: no-preference) and (pointer: fine)')
    let frame = 0, previous = 0, target = 0, position = 0
    function cancel() {
      cancelAnimationFrame(frame)
      frame = 0
    }
    function step(now) {
      const dt = Math.max(1, now - previous)
      previous = now
      if (Math.abs(window.scrollY - position) > 2) return cancel()
      position += (target - position) * (1 - Math.exp(-dt / 70))
      if (Math.abs(target - position) < 0.6) position = target
      window.scrollTo({top:position, behavior:'instant'})
      frame = position === target ? 0 : requestAnimationFrame(step)
    }
    function wheel(event) {
      const {deltaMode,deltaY} = event
      if (!event.cancelable || event.defaultPrevented || event.ctrlKey || event.metaKey ||
          event.shiftKey || event.deltaX || !deltaY || (!deltaMode && Math.abs(deltaY)<60) ||
          event.target.closest?.('input,textarea,select,[contenteditable],[role=dialog],.modal') ||
          document.querySelector('[aria-modal=true]')) return cancel()
      const delta = deltaY * (deltaMode===1 ? 20 : deltaMode===2 ? innerHeight : 1)
      if (!frame || (target-position)*delta < 0) position = target = window.scrollY
      const limit = document.documentElement.scrollHeight - innerHeight
      target = Math.max(0,Math.min(limit,target+delta))
      if (target===position) return cancel()
      event.preventDefault()
      if (!frame) {
        previous = performance.now()
        frame = requestAnimationFrame(step)
      }
    }
    function detach() {
      cancel()
      window.removeEventListener('wheel',wheel)
      for (const type of ['keydown','pointerdown','resize','blur']) window.removeEventListener(type,cancel)
    }
    function sync() {
      detach()
      if (!motion.matches) return
      window.addEventListener('wheel',wheel,{passive:false})
      for (const type of ['keydown','pointerdown','resize','blur']) window.addEventListener(type,cancel)
    }
    sync()
    motion.addEventListener('change',sync)
    return () => {detach();motion.removeEventListener('change',sync)}
  },[enabled])
}
