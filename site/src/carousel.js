// « Types de questions »: a strip that scrolls from one question to the next, by itself under a finger
// or a trackpad; the tabs and the arrows only scroll it, and follow it.
import { scrollBehavior } from './motion.js';

export function startCarousel(carousel) {
  const strip = carousel.querySelector('.strip');
  const questions = [...strip.children];
  const tabs = [...carousel.querySelectorAll('.types button')];
  const previous = carousel.querySelector('.previous');
  const next = carousel.querySelector('.next');
  const last = questions.length - 1;

  let current = 0; // the question the tabs and the arrows show
  let inView = 0; // the one the strip shows
  let travelling = 0; // the timer of a move asked for by a click

  function show(index) {
    current = index;
    tabs.forEach((tab, i) => tab.setAttribute('aria-current', String(i === index)));
    // Not `disabled`: the arrow would lose the keyboard's focus on the last question.
    previous.setAttribute('aria-disabled', String(index === 0));
    next.setAttribute('aria-disabled', String(index === last));
  }

  function go(index) {
    if (index < 0 || index > last) return;
    show(index);
    // The strip passes over the questions in between: the tabs wait until it has arrived.
    clearTimeout(travelling);
    travelling = setTimeout(() => {
      travelling = 0;
      show(inView);
    }, 900);
    strip.scrollTo({ left: questions[index].offsetLeft, behavior: scrollBehavior() });
  }

  tabs.forEach((tab, index) => tab.addEventListener('click', () => go(index)));
  previous.addEventListener('click', () => go(current - 1));
  next.addEventListener('click', () => go(current + 1));

  const eye = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.intersectionRatio >= 0.5) inView = questions.indexOf(entry.target);
      }
      if (!travelling) show(inView);
    },
    { root: strip, threshold: 0.5 },
  );
  questions.forEach((question) => eye.observe(question));
}
