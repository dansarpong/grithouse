/** Sets data-stack on the bottom nav when a label's longest word can't fit its cell even in two rows (#239). */
export function navStack(nav: HTMLElement) {
  let frame = 0;
  const canvas = document.createElement('canvas').getContext('2d');
  function measure() {
    frame = 0;
    if (!canvas) return;
    const links = [...nav.querySelectorAll<HTMLElement>('a')];
    if (links.length === 0) return;
    const columns = links.length >= 5 ? 3 : links.length === 4 ? 2 : links.length;
    const cell = nav.clientWidth / columns - 16;
    let widest = 0;
    for (const a of links) {
      const style = getComputedStyle(a);
      canvas.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      for (const word of (a.textContent ?? '').split(/\s+/))
        widest = Math.max(widest, canvas.measureText(word).width);
    }
    nav.toggleAttribute('data-stack', widest > cell);
  }
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(measure);
  };
  const resize = new ResizeObserver(schedule);
  resize.observe(nav);
  const mutate = new MutationObserver(schedule);
  mutate.observe(nav, { childList: true, subtree: true, characterData: true });
  void document.fonts?.ready.then(schedule);
  schedule();
  return {
    destroy() {
      resize.disconnect();
      mutate.disconnect();
      if (frame) cancelAnimationFrame(frame);
    },
  };
}
