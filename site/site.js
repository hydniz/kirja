// Everything on the page can be read without this file. It plays the pictures of the app, switches
// the tabs and copies the commands.
document.documentElement.classList.add('js');

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = { look: 1900, tap: 600, end: 2600 };

/** Plays one scene after the other on a phone, as long as it is in sight and nobody stopped it. */
function player(stage, onScene) {
  const scenes = [...stage.querySelectorAll('.scene')];
  const button = stage.querySelector('.play');
  const tap = stage.querySelector('.tap');
  let current = 0;
  let frame = 0;
  let timer = 0;
  let isWanted = !calm;
  let isVisible = false;

  const images = () => [...scenes[current].querySelectorAll('img')];
  function show() {
    scenes.forEach((scene, i) => scene.classList.toggle('on', i === current));
    images().forEach((image, i) => image.classList.toggle('on', i === frame));
    tap.classList.remove('on');
    onScene?.(current, frame / Math.max(1, images().length - 1));
  }
  function next() {
    const all = images();
    if (frame < all.length - 1) {
      const [x, y] = all[frame].dataset.tap.split(' ');
      tap.style.left = `${x}%`;
      tap.style.top = `${y}%`;
      tap.classList.add('on');
      timer = setTimeout(() => {
        frame += 1;
        show();
        run();
      }, wait.tap);
    } else {
      current = (current + 1) % scenes.length;
      frame = 0;
      show();
      run();
    }
  }
  function run() {
    clearTimeout(timer);
    button.textContent = isWanted ? button.dataset.stop : button.dataset.play;
    if (!isWanted || !isVisible) return;
    timer = setTimeout(next, frame === images().length - 1 ? wait.end : wait.look);
  }

  button.addEventListener('click', () => {
    isWanted = !isWanted;
    run();
  });
  new IntersectionObserver(([entry]) => {
    isVisible = entry.isIntersecting;
    run();
  }).observe(stage);
  show();
  return (scene) => {
    current = scene;
    frame = 0;
    show();
    run();
  };
}

player(document.querySelector('.scene-table'));

const steps = [...document.querySelectorAll('.steps article')];
const goTo = player(document.querySelector('.stage'), (scene, done) => {
  steps.forEach((step, i) => {
    step.classList.toggle('on', i === scene);
    step.querySelector('button').setAttribute('aria-pressed', String(i === scene));
    const bar = step.querySelector('i');
    bar.style.transition = calm || done === 0 ? 'none' : 'transform 0.6s';
    bar.style.transform = `scaleX(${i === scene ? Math.max(0.08, done) : 0})`;
  });
});
steps.forEach((step, i) => step.querySelector('button').addEventListener('click', () => goTo(i)));

const tabs = [...document.querySelectorAll('[role=tab]')];
function choose(tab) {
  for (const other of tabs) {
    const isChosen = other === tab;
    other.setAttribute('aria-selected', String(isChosen));
    other.tabIndex = isChosen ? 0 : -1;
    document.getElementById(other.getAttribute('aria-controls')).hidden = !isChosen;
  }
}
tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => choose(tab));
  tab.addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const other = tabs[(i + step + tabs.length) % tabs.length];
    choose(other);
    other.focus();
  });
});
choose(tabs[/Windows/.test(navigator.userAgent) ? 1 : 0]);

for (const button of document.querySelectorAll('.copy')) {
  const label = button.textContent;
  button.addEventListener('click', async () => {
    const code = button.parentElement.querySelector('code');
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.textContent = button.dataset.done;
      setTimeout(() => (button.textContent = label), 2000);
    } catch {
      // Without the right to copy the text is at least selected.
      getSelection().selectAllChildren(code);
    }
  });
}
