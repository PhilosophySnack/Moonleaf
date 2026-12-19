// Match the original tab switch timer even when animation frames are delayed.
export function scheduleTabSpray(emit:()=>void) {
  const timer = setTimeout(emit, 110)
  return () => clearTimeout(timer)
}
