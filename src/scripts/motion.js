// Появление блоков и лёгкое смещение при прокрутке
export function startMotion() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const blocks = [...document.querySelectorAll('[data-reveal]')];
  blocks.forEach((el) => el.classList.add('will-reveal'));
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting }) => {
      if (!isIntersecting) return;
      target.classList.add('is-revealed');
      observer.unobserve(target);
    });
  }, { rootMargin: '0px 0px -12% 0px' });
  blocks.forEach((el) => observer.observe(el));

  const drifting = [...document.querySelectorAll('[data-drift]')];
  let isQueued = false;
  const update = () => {
    isQueued = false;
    const middle = window.innerHeight / 2;
    drifting.forEach((el) => {
      const box = el.parentElement.getBoundingClientRect();
      if (box.bottom < -200 || box.top > window.innerHeight + 200) return;
      el.style.translate = `0 ${((box.top + box.height / 2 - middle) * Number(el.dataset.drift)).toFixed(1)}px`;
    });
  };
  window.addEventListener('scroll', () => {
    if (isQueued) return;
    isQueued = true;
    requestAnimationFrame(update);
  }, { passive: true });
  update();
}
