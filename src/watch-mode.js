import { Player, positionAt, record, secondsAt, stepAt } from './recorder.js';
import { HEIGHT, STEPS, WIDTH } from './scene.js';

const $ = (id) => document.getElementById(id);

export function startWatching(show) {
  const recording = record(WIDTH, HEIGHT, STEPS);
  const player = new Player(recording, [18, 17, 52]);
  const total = recording.writes.length;
  const duration = STEPS.reduce((sum, step) => sum + step.seconds, 0);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let seconds = calm ? duration : 0;
  let frame = 0, last = 0, shownStep = null, visited = false;
  $('progress').max = total;

  function render() {
    show(player.fb);
    const step = STEPS[stepAt(recording, player.position)];
    if (step !== shownStep) {
      shownStep = step;
      $('step-name').textContent = step.name;
      $('step-idea').textContent = step.idea;
      $('step-technique').textContent = step.technique;
    }
    $('progress').value = player.position;
    $('count').textContent = `${player.position.toLocaleString('en')} of ${total.toLocaleString('en')} pixels placed`;
  }

  function tick(now) {
    seconds = Math.min(duration, seconds + Math.min(0.1, (now - last) / 1000) * Number($('speed').value));
    last = now;
    player.seek(positionAt(recording, seconds));
    render();
    if (seconds >= duration) pause();
    else frame = requestAnimationFrame(tick);
  }

  function play() {
    if (seconds >= duration) seconds = 0;
    last = performance.now();
    frame = requestAnimationFrame(tick);
    $('play').textContent = 'Pause';
  }

  function pause() {
    cancelAnimationFrame(frame);
    frame = 0;
    $('play').textContent = seconds >= duration ? 'Play again' : 'Play';
  }

  $('play').addEventListener('click', () => (frame ? pause() : play()));
  $('progress').addEventListener('input', (event) => {
    player.seek(Number(event.target.value));
    seconds = player.position === total ? duration : secondsAt(recording, player.position);
    pause();
    render();
  });

  return {
    enter() {
      player.seek(positionAt(recording, seconds));
      render();
      if (!visited && !calm) play();
      else pause();
      visited = true;
    },
    leave: pause,
  };
}
