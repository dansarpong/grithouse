/** Bottom nav layout by the longest label word: one row if it fits, else two rows (data-two), else one tab per row (data-stack) (#239). */
export function navStack(nav: HTMLElement) {
  let frame = 0;
  const canvas = document.createElement('canvas').getContext('2d');
  function measure() {
    frame = 0;
    if (!canvas) return;
    const links = [...nav.querySelectorAll<HTMLElement>('a')];
    if (links.length === 0) return;
    let widest = 0;
    for (const a of links) {
      const style = getComputedStyle(a);
      canvas.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      for (const word of (a.textContent ?? '').split(/\s+/))
        widest = Math.max(widest, canvas.measureText(word).width);
    }
    const width = nav.clientWidth;
    if (width === 0) return;
    const one = width / links.length - 8;
    const rows = links.length >= 5 ? 3 : links.length === 4 ? 2 : links.length;
    const two = width / rows - 16;
    const stack = widest > (links.length === 3 ? one : two);
    nav.toggleAttribute('data-two', !stack && links.length > 3 && widest > one);
    nav.toggleAttribute('data-stack', stack);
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
