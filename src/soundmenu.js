// The sound menu: how loud the whole museum plays, and how loud the voices on the tape speak.
// One panel for the whole site, opened from the top bar or from the bar of a room. An open room makes the rest of the
// page inert, so the panel moves into the room while the room is open, and back out when it closes.
import './css/soundmenu.css';
import { sound } from './audio.js';

const LEVELS = [
  ['quiet', 'Quiet', 'Soft and low. Made for earphones.'],
  ['normal', 'Normal', 'The usual level of a website or a podcast.'],
  ['loud', 'Loud, capped', 'For laptop speakers or a noisy room. A limiter stops every peak: turn headphones down first.'],
];
const VOICES = [
  ['off', 'Off'],
  ['soft', 'Softer'],
  ['normal', 'Normal'],
  ['loud', 'Louder'],
];
const ID = 'sound-menu';

// the button that opens the menu: an icon, what it is, and the level chosen now
export const soundButton = (cls) => `<button class="${cls}" type="button" popovertarget="${ID}">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4v16M12 4v16M19 4v16" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><rect x="2.5" y="13" width="5" height="3.4" rx="1.2" fill="currentColor"/><rect x="9.5" y="7" width="5" height="3.4" rx="1.2" fill="currentColor"/><rect x="16.5" y="15" width="5" height="3.4" rx="1.2" fill="currentColor"/></svg>
    <span class="snd-btn-text"><span class="snd-btn-what">Sound ·</span> <b data-sound-level>Quiet</b></span>
    <svg class="snd-btn-chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
  </button>`;

export function createSoundMenu({ setSound }) {
  const home = document.body;
  const panel = document.createElement('div');
  panel.className = 'snd';
  panel.id = ID;
  panel.popover = 'auto';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-labelledby', 'snd-title');
  panel.innerHTML = `
    <div class="snd-head">
      <h2 class="snd-title" id="snd-title">Sound</h2>
      <button class="snd-power" type="button" role="switch" aria-checked="false" data-snd-power>
        <span class="snd-power-track" aria-hidden="true"><span></span></span><span data-snd-power-label>Off</span>
      </button>
      <button class="snd-x" type="button" popovertarget="${ID}" popovertargetaction="hide" aria-label="Close the sound menu">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>
      </button>
    </div>
    <fieldset class="snd-set">
      <legend class="snd-legend">How loud is the museum?</legend>
      ${LEVELS.map(
        ([v, name, help], i) => `<label class="snd-opt snd-opt--${v}">
          <input type="radio" name="snd-level" value="${v}" />
          <span class="snd-bars" aria-hidden="true">${[0, 1, 2].map((k) => `<i${k <= i ? ' class="on"' : ''}></i>`).join('')}</span>
          <span class="snd-opt-text"><b>${name}</b><small>${help}</small></span>
        </label>`,
      ).join('')}
    </fieldset>
    <fieldset class="snd-set">
      <legend class="snd-legend">Voices <small>the tape recording in room 6</small></legend>
      <div class="snd-seg">${VOICES.map(([v, name]) => `<label><input type="radio" name="snd-voices" value="${v}" /><span>${name}</span></label>`).join('')}</div>
    </fieldset>`;
  home.append(panel);

  const power = panel.querySelector('[data-snd-power]');
  function paint() {
    const level = LEVELS.find((l) => l[0] === sound.preset)[1];
    document.querySelectorAll('[data-sound-level]').forEach((el) => (el.textContent = sound.on ? level : 'Off'));
    power.setAttribute('aria-checked', String(sound.on));
    panel.querySelector('[data-snd-power-label]').textContent = sound.on ? 'On' : 'Off';
    panel.classList.toggle('is-off', !sound.on);
    for (const input of panel.querySelectorAll('input')) input.checked = input.value === (input.name === 'snd-level' ? sound.preset : sound.voices);
  }
  sound.onChange(paint);

  power.addEventListener('click', async () => {
    await setSound(!sound.on);
    paint();
  });
  panel.addEventListener('change', async (e) => {
    const { name, value } = e.target;
    if (name === 'snd-level') sound.setLevel(value);
    if (name === 'snd-voices') sound.setVoices(value);
    // choosing how loud means wanting to hear it
    if (!sound.on) await setSound(true);
    paint();
  });

  // the panel opens under the button that called it, right edges aligned
  panel.addEventListener('beforetoggle', (e) => {
    if (e.newState !== 'open') return;
    const scope = panel.parentElement.closest('dialog') || document;
    const btn = [...scope.querySelectorAll(`[popovertarget="${ID}"]:not(.snd-x)`)].find((b) => b.offsetParent);
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    panel.style.setProperty('--snd-top', `${Math.round(r.bottom + 10)}px`);
    panel.style.setProperty('--snd-right', `${Math.max(10, Math.round(innerWidth - r.right))}px`);
    paint();
  });

  paint();
  return {
    paint,
    // while a room is open, the panel lives inside it
    into(dlg) {
      if (panel.matches(':popover-open')) panel.hidePopover();
      dlg.append(panel);
      paint();
    },
    home() {
      if (panel.matches(':popover-open')) panel.hidePopover();
      home.append(panel);
    },
  };
}
