const RADIO_MESSAGES = [
  'Static... "Station Vostok-9 to any mobile crawler... ice shelf shifting east."',
  'Crackling voice... "If you hear this, keep your reactor warm and your hatch locked."',
  'Automated beacon: "Northern corridor clear for 40 miles. Traders spotted near milepost."',
  'Faint piano music plays for 10 seconds before fading into blizzard static.',
  'Distress loop: "Supply drop landed off the polar track. Watch for frozen walkers."',
  'Ham operator: "Aurora is bright tonight. Anyone still rolling out there?"',
];

export class EventSystem {
  constructor(addLog, sound) {
    this.addLog = addLog;
    this.sound = sound;
    this.nextEventTimer = 28;
    this.reactorFlickerTimer = 0;
  }

  tuneRadio(state, nextPOI) {
    this.sound.playRadioStatic();
    if (nextPOI && nextPOI.deltaS > 0) {
      const tag = nextPOI.poi.isTrader ? 'TRADER CARAVAN' : nextPOI.poi.name.toUpperCase();
      const msg = `Signal locked: ${tag} detected ${Math.round(nextPOI.deltaS)}m ahead!`;
      state.lastRadio = msg;
      this.addLog(`Radio Tuner: ${msg}`, 'info');
    } else {
      const msg = RADIO_MESSAGES[Math.floor(Math.random() * RADIO_MESSAGES.length)];
      state.lastRadio = msg;
      this.addLog(`Radio Tuner: ${msg}`, 'info');
    }
    state.needs.morale = Math.min(100, state.needs.morale + 5);
  }

  update(dt, state, world, interior, weather, tank, dayFraction) {
    if (this.reactorFlickerTimer > 0) {
      this.reactorFlickerTimer = Math.max(0, this.reactorFlickerTimer - dt);
    }

    this.nextEventTimer -= dt;
    if (this.nextEventTimer > 0) return;
    this.nextEventTimer = 42 + Math.random() * 48;

    const sunElev = Math.sin((dayFraction - 0.25) * Math.PI * 2);
    const isNight = sunElev < 0.05;
    const roll = Math.random();

    if (roll < 0.28) {
      // Dashboard radio message
      const msg = RADIO_MESSAGES[Math.floor(Math.random() * RADIO_MESSAGES.length)];
      state.lastRadio = msg;
      this.sound.playRadioStatic();
      this.addLog(`Radio: ${msg}`, 'info');
    } else if (roll < 0.44 && isNight) {
      // Meteor shower or bright aurora
      if (Math.random() < 0.5) {
        world.meteorShowerTimer = 22;
        state.needs.morale = Math.min(100, state.needs.morale + 8);
        this.addLog('A silver meteor shower streaks across the frozen sky (+8 Morale).', 'info');
      } else {
        state.needs.morale = Math.min(100, state.needs.morale + 10);
        this.addLog('Vivid emerald aurora curtains shimmer overhead (+10 Morale).', 'info');
      }
    } else if (roll < 0.58) {
      // Reactor hum flicker (harmless atmospheric event)
      this.reactorFlickerTimer = 2.5;
      this.sound.playTone(62, 0.6, 'sawtooth', 0.08, 40);
      this.addLog('Reactor hum flickered briefly — shielding nominal, power ∞ steady.', 'warn');
    } else if (roll < 0.72 && (weather.current === 'blizzard' || weather.current === 'sandstorm')) {
      // Storm gust slamming against the armoured glass (vehicle is indestructible)
      this.sound.playWindowHit();
      this.addLog('A fierce storm gust lashed sea spray against the armoured windscreen.', 'info');
    } else if (roll < 0.88) {
      // Dog finds something inside the hull
      const finds = [
        { key: 'food', label: 'a spare Food Tin', qty: 1 },
        { key: 'parts', label: 'a loose Spare Part', qty: 1 },
        { key: 'seeds', label: 'a hidden Seed Pack', qty: 1 },
      ];
      const f = finds[Math.floor(Math.random() * finds.length)];
      state.inventory[f.key] += f.qty;
      this.sound.playDogBark(0, 0.9);
      this.addLog(`${state.config.dogName} nudged ${f.label} out from under a bunk!`, 'info');
    } else {
      // Distant lights on the horizon
      state.needs.morale = Math.min(100, state.needs.morale + 4);
      this.addLog('Distant amber lights flickered across the horizon, then vanished.', 'info');
    }
  }
}
