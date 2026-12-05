// The page remains complete without JavaScript: enhancements only change its presentation.
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
const animations = new Set();
const motionToggle = document.querySelector('[data-motion-toggle]');
let presentationPaused = false;
let presentationPrinting = false;

function motionEnabled() {
  return !motion.matches && !presentationPaused && !presentationPrinting;
}

function animatePresentation(element, frames, options) {
  if (!motionEnabled() || typeof element.animate !== 'function') return;
  const animation = element.animate(frames, options);
  animations.add(animation);
  animation.addEventListener('finish', () => animations.delete(animation), { once: true });
  animation.addEventListener('cancel', () => animations.delete(animation), { once: true });
  return animation;
}

function stopAnimations() {
  for (const animation of animations) animation.cancel();
  animations.clear();
  // The global control also stops CSS hover and page transitions already in flight.
  for (const animation of document.getAnimations()) animation.cancel();
}

document.addEventListener('focusin', (event) => {
  for (const animation of animations) {
    if (animation.effect?.target?.contains(event.target)) animation.cancel();
  }
});

function updateMotionState() {
  document.documentElement.dataset.motionReady = String(motionEnabled());
  if (motionToggle) {
    motionToggle.hidden = motion.matches;
    motionToggle.textContent = presentationPaused ? 'Attiva animazioni' : 'Ferma animazioni';
  }
  if (!motionEnabled()) stopAnimations();
  window.dispatchEvent(new Event('presentationmotionchange'));
}

motionToggle?.addEventListener('click', () => {
  presentationPaused = !presentationPaused;
  updateMotionState();
});
motion.addEventListener('change', updateMotionState);
window.addEventListener('beforeprint', () => {
  presentationPrinting = true;
  updateMotionState();
});
window.addEventListener('afterprint', () => {
  presentationPrinting = false;
  updateMotionState();
});

const controls = document.querySelector('[data-role-controls]');
const buttons = [...document.querySelectorAll('[data-role-button]')];
const panels = [...document.querySelectorAll('[data-role-panel]')];
const status = document.querySelector('[data-role-status]');

if (
  controls &&
  buttons.length === panels.length &&
  buttons.length > 0 &&
  buttons.every((button) =>
    panels.some((panel) => panel.id === button.getAttribute('aria-controls')),
  )
) {
  let roleAnimation;
  function selectRole(role, announce = false) {
    const next = panels.find((panel) => panel.dataset.rolePanel === role);
    if (!next) return;
    const changed = next.hidden;
    roleAnimation?.cancel();
    for (const panel of panels) panel.hidden = panel.dataset.rolePanel !== role;
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(button.dataset.roleButton === role));
    }
    if (changed && announce) {
      roleAnimation = animatePresentation(
        next,
        [
          { opacity: 0.2, translate: '28px 0' },
          { opacity: 1, translate: '0 0' },
        ],
        { duration: 440, easing: 'cubic-bezier(.2,.7,.2,1)' },
      );
    }
    if (announce && status) {
      const label = buttons
        .find((button) => button.dataset.roleButton === role)
        ?.textContent.trim();
      status.textContent = `Punto di vista selezionato: ${label}. Illustrazione con dati inventati.`;
    }
  }

  function followFragment() {
    const panel = panels.find((panel) => `#${panel.id}` === window.location.hash);
    if (panel) selectRole(panel.dataset.rolePanel);
    return panel;
  }

  if (!followFragment()) selectRole(buttons[0].dataset.roleButton);
  controls.hidden = false;
  for (const button of buttons) {
    button.addEventListener('click', () => selectRole(button.dataset.roleButton, true));
  }
  window.addEventListener('hashchange', followFragment);
  window.addEventListener('beforeprint', () => {
    for (const panel of panels) panel.hidden = false;
  });
  window.addEventListener('afterprint', () => {
    const selected = buttons.find((button) => button.getAttribute('aria-pressed') === 'true');
    selectRole(selected.dataset.roleButton);
  });
}

const scene = document.querySelector('[data-scene]');
const plane = document.querySelector('[data-scene-plane]');
const pointer = window.matchMedia('(hover: hover) and (pointer: fine)');
if (scene && plane) {
  let frame;
  const replay = document.querySelector('[data-replay-scene]');
  const toggle = document.querySelector('[data-toggle-scene]');
  const sceneState = document.querySelector('[data-scene-state]');
  const motionNote = document.querySelector('[data-motion-note]');
  const layers = ['.scene-desktop', '.scene-paper', '.scene-phone'].map((selector) =>
    plane.querySelector(selector),
  );
  const transfer = plane.querySelector('.scene-transfer');
  const notice = plane.querySelector('.scene-notice');
  const message = plane.querySelector('.scene-phone .message');
  const readState = plane.querySelector('.scene-phone .read-state');
  const coordinate = plane.querySelector('.scene-coordinate');
  const labels = [
    '01 / La segreteria pubblica',
    '02 / L’avviso entra nel registro',
    '03 / La famiglia prende visione',
  ];
  let timer;
  let step = 0;
  let requested = true;
  let visible = !('IntersectionObserver' in window);
  let printing = false;
  let running = false;
  const sceneAnimations = new Set();

  function stopScene() {
    window.clearTimeout(timer);
    for (const animation of sceneAnimations) animation.cancel();
    sceneAnimations.clear();
    running = false;
  }

  function animateScene(element, frames, options) {
    const animation = animatePresentation(element, frames, options);
    if (!animation) return;
    sceneAnimations.add(animation);
    animation.addEventListener('finish', () => sceneAnimations.delete(animation), { once: true });
    animation.addEventListener('cancel', () => sceneAnimations.delete(animation), { once: true });
  }

  function showStep() {
    plane.dataset.sceneStep = String(step);
    if (coordinate) coordinate.textContent = labels[step];
    if (sceneState) sceneState.textContent = `Animazione attiva · ${labels[step]}`;
    if (readState) {
      readState.textContent = [
        'In attesa della comunicazione',
        'Comunicazione in arrivo',
        '✓ Presa visione registrata',
      ][step];
    }
    const target = [layers[1], layers[0], layers[2]][step];
    if (target) {
      animateScene(target, [{ translate: '0 24px' }, { translate: '0 0' }], {
        duration: 700,
        easing: 'cubic-bezier(.2,.7,.2,1)',
      });
    }

    // A visible envelope travels between the illustrations, not through an API.
    const from = step === 1 ? layers[1] : notice;
    const to = step === 1 ? notice : message;
    if (step > 0 && transfer && from && to) {
      const bounds = plane.getBoundingClientRect();
      const start = from.getBoundingClientRect();
      const end = to.getBoundingClientRect();
      const origin = `translate(${start.left - bounds.left + start.width / 2 - 20}px, ${start.top - bounds.top + start.height / 2 - 20}px)`;
      const destination = `translate(${end.left - bounds.left + end.width / 2 - 20}px, ${end.top - bounds.top + end.height / 2 - 20}px)`;
      animateScene(
        transfer,
        [
          { transform: origin, opacity: 0 },
          { transform: origin, opacity: 1, offset: 0.1 },
          { transform: destination, opacity: 1, offset: 0.85 },
          { transform: destination, opacity: 0 },
        ],
        { duration: 1400, easing: 'cubic-bezier(.3,.1,.3,1)' },
      );
    }
    timer = window.setTimeout(() => {
      step = (step + 1) % labels.length;
      showStep();
    }, 2600);
  }

  function updateScene() {
    const supported = typeof plane.animate === 'function';
    const shouldRun =
      requested && visible && !document.hidden && motionEnabled() && !printing && supported;
    if (shouldRun && !running) {
      running = true;
      showStep();
    } else if (!shouldRun) {
      stopScene();
      if (sceneState) {
        sceneState.textContent = motion.matches ? '' : 'Animazione in pausa';
      }
    }
    if (toggle) {
      toggle.hidden = !motionEnabled() || !supported;
      toggle.textContent = requested ? 'Pausa animazione' : 'Avvia animazione';
    }
    if (replay) replay.hidden = !motionEnabled() || !supported;
    if (motionNote) motionNote.hidden = !motion.matches;
  }

  replay?.addEventListener('click', () => {
    stopScene();
    step = 0;
    requested = true;
    updateScene();
  });
  toggle?.addEventListener('click', () => {
    requested = !requested;
    updateScene();
  });
  motion.addEventListener('change', updateScene);
  window.addEventListener('presentationmotionchange', updateScene);
  document.addEventListener('visibilitychange', updateScene);
  window.addEventListener('beforeprint', () => {
    printing = true;
    updateScene();
  });
  window.addEventListener('afterprint', () => {
    printing = false;
    updateScene();
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        updateScene();
      },
      { threshold: 0 },
    ).observe(scene);
  }
  updateScene();

  function resetScene() {
    window.cancelAnimationFrame(frame);
    plane.style.removeProperty('--scene-x');
    plane.style.removeProperty('--scene-y');
  }
  scene.addEventListener('pointermove', (event) => {
    if (!motionEnabled() || !pointer.matches || event.pointerType !== 'mouse') return;
    window.cancelAnimationFrame(frame);
    const bounds = scene.getBoundingClientRect();
    const x = Math.max(-1, Math.min(1, ((event.clientX - bounds.left) / bounds.width - 0.5) * 2));
    const y = Math.max(-1, Math.min(1, ((event.clientY - bounds.top) / bounds.height - 0.5) * 2));
    frame = window.requestAnimationFrame(() => {
      plane.style.setProperty('--scene-x', `${x * 2}deg`);
      plane.style.setProperty('--scene-y', `${y * -2}deg`);
    });
  });
  scene.addEventListener('pointerleave', resetScene);
  motion.addEventListener('change', resetScene);
  window.addEventListener('presentationmotionchange', resetScene);
  pointer.addEventListener('change', resetScene);
}

// Animate the reading path on every page, not just the opening illustration.
const revealCandidates = [
  ...document.querySelectorAll(
    '.hero-copy > *, .hero > *, .principles > span, .section-head > *, ' +
      '.role-copy, .role-stage, .manifesto-grid > div > *, .connection-diagram > span, ' +
      '.gallery-piece, .overview-heading > *, .editorial-rows a, .open-grid > div > *, ' +
      '.code-panel, .chapter > *, .flow > *, .faq-item > *, .state-section > *, ' +
      '.next > *, .footer-top > *, .footer-links a, .footer-name',
  ),
].filter((element) => !element.closest('[aria-hidden="true"]'));
const revealTargets = revealCandidates.filter(
  (element) => !revealCandidates.some((other) => other !== element && element.contains(other)),
);

if ('IntersectionObserver' in window) {
  const seen = new WeakSet();
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting || !motionEnabled()) continue;
        observer.unobserve(entry.target);
        seen.add(entry.target);
        const element = entry.target;
        const heading = element.matches('h1, h2, h3, .footer-name');
        const siblings = [...element.parentElement.children];
        const delay = Math.min(siblings.indexOf(element) * 70, 210);
        animatePresentation(
          element,
          [
            {
              opacity: 0,
              translate: `0 ${heading ? 48 : 32}px`,
              clipPath: heading ? 'inset(0 0 100% 0)' : 'none',
            },
            { opacity: 1, translate: '0 0', clipPath: heading ? 'inset(0 0 0% 0)' : 'none' },
          ],
          {
            duration: heading ? 850 : 700,
            delay,
            fill: 'backwards',
            easing: 'cubic-bezier(.16,1,.3,1)',
          },
        );
      }
    },
    { threshold: 0.08 },
  );
  for (const element of revealTargets) observer.observe(element);
  window.addEventListener('presentationmotionchange', () => {
    if (!motionEnabled()) return;
    for (const element of revealTargets) {
      if (seen.has(element)) continue;
      observer.unobserve(element);
      observer.observe(element);
    }
  });
}

const scrollArt = [
  ...document.querySelectorAll('.paper-art, .people-art, .connection-diagram, .footer-name'),
];
for (const element of scrollArt) element.dataset.scrollArt = '';
const progress = document.createElement('div');
progress.className = 'reading-progress';
progress.setAttribute('aria-hidden', 'true');
document.body.append(progress);
let scrollFrame;
function updateScroll() {
  window.cancelAnimationFrame(scrollFrame);
  if (!motionEnabled()) {
    for (const element of scrollArt) element.style.removeProperty('--scroll-shift');
    return;
  }
  scrollFrame = window.requestAnimationFrame(() => {
    const distance = document.documentElement.scrollHeight - window.innerHeight;
    progress.style.setProperty(
      '--reading-progress',
      String(distance > 0 ? Math.min(1, Math.max(0, window.scrollY / distance)) : 0),
    );
    for (const [index, element] of scrollArt.entries()) {
      const bounds = element.getBoundingClientRect();
      const offset = Math.max(
        -1,
        Math.min(1, (window.innerHeight / 2 - bounds.top - bounds.height / 2) / window.innerHeight),
      );
      element.style.setProperty('--scroll-shift', `${offset * (index % 2 ? -30 : 30)}px`);
    }
  });
}
window.addEventListener('scroll', updateScroll, { passive: true });
window.addEventListener('resize', updateScroll);
window.addEventListener('presentationmotionchange', updateScroll);
updateMotionState();
