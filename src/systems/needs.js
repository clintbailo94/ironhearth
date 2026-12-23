export function createInitialGameState(config) {
  const diff = config.difficulty || 'normal';
  const mult = diff === 'calm' ? 1.35 : diff === 'harsh' ? 0.72 : 1.0;

  const validBoat = ['trawler', 'sloop', 'ketch'].includes(config.boatType) ? config.boatType : 'catamaran';
  return {
    config: {
      boatType: validBoat,
      survivorName: config.survivorName || 'Captain',
      dogName: config.dogName || 'Rusty',
      zombies: 'off',
      terrain: config.terrain || 'world',
      startCity: config.startCity || 'Southampton',
      weather: config.weather || 'dynamic',
      seaState: config.seaState || 'auto',
      extremeEvents: config.extremeEvents || 'occasional',
      hurricaneCategory: config.hurricaneCategory || 'random',
      temperature: config.temperature || 'mild',
      dayLengthMin: Number(config.dayLengthMin) || 20,
      difficulty: diff,
    },
    day: 1,
    dayFraction: 0.42, // Start around 10:05 AM bright polar morning!
    alive: true,
    deathReason: '',
    stats: {
      zombiesKilled: 0,
      poisLooted: 0,
      cropsHarvested: 0,
    },
    needs: {
      hunger: 88,
      thirst: 86,
      energy: 84,
      hygiene: 90,
      bladder: 85,
      warmth: 92,
      morale: 85,
      health: 100,
    },
    dogNeeds: {
      hunger: 85,
      thirst: 88,
      happiness: 90,
    },
    inventory: {
      food: validBoat === 'ketch' ? 40 : validBoat === 'sloop' ? 32 : Math.round(12 * mult), // r31: the sloop sets off with full stores
      crops: Math.round(2 * mult),
      dogFood: Math.round(8 * mult),
      water: validBoat === 'sloop' || validBoat === 'ketch' ? 100 : Math.round(64 * mult),
      ammo: Math.round(48 * mult),
      parts: Math.round(8 * mult),
      scrap: Math.round(5 * mult),
      repairKits: 1,
      meds: Math.round(6 * mult),
      seeds: Math.round(6 * mult),
      warmClothes: 1,
      filters: Math.round(3 * mult),
      cloth: Math.round(2 * mult),
      smokeGrenades: 4,
    },
    equippedSuit: 'none', // 'none' | 'cold' | 'hazmat'
    exteriorKitHp: 100, // Solar panels, antenna, searchlight housing (repaired at workbench)
    activeTerrain: config.terrain || 'polar',
    crops: [
      { planted: true, growth: 72, water: 78 },
      { planted: true, growth: 44, water: 68 },
    ],
    waterRatePerHr: 2.2,
    lastRadio: 'Signal static... Emergency beacon active on Channel 4.',
    eventsLog: [],
  };
}

export class SurvivalSystem {
  constructor(state, addLog) {
    this.state = state;
    this.addLog = addLog;
    this.filterAccum = 0;
  }

  _diffDrain() {
    const d = this.state.config.difficulty;
    return d === 'calm' ? 0.65 : d === 'harsh' ? 1.4 : 1.0;
  }

  update(dt, tempC, weather, isOutside, brokenWindows, dayLenSec, solarDeployed = false) {
    if (!this.state.alive) return;

    // Advance in-game clock
    const prevFrac = this.state.dayFraction;
    const gameHoursDt = (dt / dayLenSec) * 24;
    this.state.dayFraction += dt / dayLenSec;
    if (this.state.dayFraction >= 1) {
      this.state.dayFraction -= 1;
      this.state.day += 1;
      this.addLog(`Day ${this.state.day} begins. Reactor steady at ∞.`, 'info');
    }

    const dm = this._diffDrain();
    const n = this.state.needs;
    const dn = this.state.dogNeeds;

    // Player needs decay per in-game hour (Heatwave drains thirst faster!)
    const heatThirstMult = weather.current === 'heatwave' ? 1.75 : 1.0;
    n.hunger = Math.max(0, n.hunger - 2.6 * dm * gameHoursDt);
    n.thirst = Math.max(0, n.thirst - 3.6 * heatThirstMult * dm * gameHoursDt);
    n.energy = Math.max(0, n.energy - 2.3 * dm * gameHoursDt);
    n.hygiene = Math.max(0, n.hygiene - 1.5 * dm * gameHoursDt);
    n.bladder = Math.max(0, n.bladder - 3.2 * dm * gameHoursDt);

    // Warmth, Radiation & Extreme Storm Outside Hazards
    let radDamage = 0;
    let stormDamage = 0;
    let stormCause = '';
    if (isOutside) {
      if (tempC < 4) {
        const coldFactor = Math.max(0.5, (4 - tempC) / 14);
        const suitMult = this.state.equippedSuit === 'cold' ? 0.25 : this.state.inventory.warmClothes > 0 ? 0.65 : 1.0;
        n.warmth = Math.max(0, n.warmth - 18.0 * coldFactor * suitMult * dm * gameHoursDt);
      } else {
        n.warmth = Math.min(100, n.warmth + 8 * gameHoursDt);
      }
      if (weather.current === 'radioactive' && this.state.equippedSuit !== 'hazmat') {
        radDamage = 22.0 * dm;
      }
      if (
        weather.current === 'hurricane' &&
        weather.hurricaneCat >= 3 &&
        weather.phase !== 'eye' &&
        weather.phase !== 'aftermath'
      ) {
        stormDamage = (18 + weather.hurricaneCat * 8) * dm;
        stormCause = `Swept away in Category ${weather.hurricaneCat} Hurricane`;
        if (!this._stormWarnTimer || this._stormWarnTimer <= 0) {
          this._stormWarnTimer = 4.0;
          this.addLog(`DANGER: Cat ${weather.hurricaneCat} Hurricane winds outside! Get back inside immediately!`, 'alert');
        }
      } else if (weather.current === 'firestorm' && weather.phase !== 'aftermath') {
        stormDamage = 32 * dm;
        stormCause = 'Burned in Firestorm heat';
        if (!this._stormWarnTimer || this._stormWarnTimer <= 0) {
          this._stormWarnTimer = 4.0;
          this.addLog('DANGER: Extreme Firestorm heat outside! Get inside!', 'alert');
        }
      }
    } else {
      // Inside heated by reactor (vehicle hull & windows are indestructible)
      n.warmth = Math.min(100, n.warmth + 24 * gameHoursDt);
    }
    if (this._stormWarnTimer > 0) this._stormWarnTimer = Math.max(0, this._stormWarnTimer - dt);
    if (this._solarWarnTimer > 0) this._solarWarnTimer = Math.max(0, this._solarWarnTimer - dt);

    // Dog needs decay
    dn.hunger = Math.max(0, dn.hunger - 2.1 * dm * gameHoursDt);
    dn.thirst = Math.max(0, dn.thirst - 2.8 * dm * gameHoursDt);
    dn.happiness = Math.max(0, dn.happiness - (1.4 + (weather.stormIntensity || 0) * 1.8) * dm * gameHoursDt);

    // Morale affected by low needs, dog happiness & extreme storms
    let moraleDelta = 0.4;
    if (n.hunger < 25 || n.thirst < 25 || n.hygiene < 25 || n.bladder < 15 || n.warmth < 25) {
      moraleDelta -= 4.5;
    }
    if (dn.happiness > 70) moraleDelta += 1.2;
    if (weather.stormIntensity > 0.5 && weather.phase !== 'eye' && weather.phase !== 'aftermath') {
      moraleDelta -= 3.5 * weather.stormIntensity;
    }
    n.morale = Math.max(0, Math.min(100, n.morale + moraleDelta * gameHoursDt));

    // Health drain if critical needs hit 0 or exposed to hazards
    let healthDelta = -radDamage - stormDamage;
    let cause = stormDamage > 0 ? stormCause : radDamage > 0 ? 'Acute Radiation Sickness (Needed Hazmat Suit)' : '';
    if (n.hunger <= 1) { healthDelta -= 8; cause = 'Starvation'; }
    if (n.thirst <= 1) { healthDelta -= 12; cause = 'Dehydration'; }
    if (n.warmth <= 1) { healthDelta -= 14; cause = 'Hypothermia'; }
    if (n.energy <= 1) { healthDelta -= 4; cause = 'Exhaustion'; }
    if (healthDelta === 0 && n.hunger > 55 && n.thirst > 55 && n.warmth > 55) {
      healthDelta = 1.2; // slow natural recovery
    }
    n.health = Math.max(0, Math.min(100, n.health + healthDelta * gameHoursDt));

    if (n.health <= 0) {
      this.state.alive = false;
      this.state.deathReason = cause || 'Succumbed to the wasteland';
    }

    // Air-to-water condensation + roof rain-catcher funnel
    const wProf = weather.getProfile();
    let rate = 0.6 + wProf.humidity * 2.8;
    if (weather.current === 'rain' || weather.current === 'thunderstorm') {
      rate += 1.6; // Roof rain-catcher funnel bonus!
    } else if (weather.current === 'heatwave') {
      rate *= 0.22; // Heatwave slows air-to-water unit severely
    }
    if (weather.current === 'acid_rain') {
      if (this.state.inventory.filters > 0) {
        this.filterAccum += gameHoursDt;
        if (this.filterAccum >= 6) {
          this.filterAccum = 0;
          this.state.inventory.filters = Math.max(0, this.state.inventory.filters - 1);
          this.addLog('Acid rain consumed 1 water filter.', 'warn');
        }
      } else {
        rate = 0.1; // Can't safely condense acid rain without filters
      }
    }
    this.state.waterRatePerHr = rate;
    this.state.inventory.water = Math.min(100, this.state.inventory.water + rate * gameHoursDt);

    // Crops growth (compact greenhouse pod) — owner: vegetables & plants grow VERY quickly
    const solarBonus = solarDeployed ? 1.25 : 1.0;
    for (const crop of this.state.crops) {
      if (!crop.planted) continue;
      crop.water = Math.max(0, crop.water - 1.5 * gameHoursDt);
      if (crop.water > 10 && crop.growth < 100) {
        crop.growth = Math.min(100, crop.growth + 75 * solarBonus * gameHoursDt);
      }
    }

    // Owner: ammo is unlimited but refills over time; food refills quickly (real seconds, not game hours)
    const inv = this.state.inventory;
    this._ammoAccum = (this._ammoAccum || 0) + dt / 2.0;      // +1 round every 2 s
    if (this._ammoAccum >= 1) {
      const add = Math.floor(this._ammoAccum); this._ammoAccum -= add;
      if (inv.ammo < 60) inv.ammo = Math.min(60, inv.ammo + add);
    }
    this._foodAccum = (this._foodAccum || 0) + dt / 20.0;     // +1 food tin every 20 s
    if (this._foodAccum >= 1) {
      const add = Math.floor(this._foodAccum); this._foodAccum -= add;
      if (inv.food < 32) inv.food = Math.min(32, inv.food + add); // bigger store: rear bump pantry
      if ((inv.dogFood || 0) < 12) inv.dogFood = Math.min(12, (inv.dogFood || 0) + add);
    }

    this._medAccum = (this._medAccum || 0) + dt / 90.0;      // +1 medkit every 90 s (rear bump first-aid store)
    if (this._medAccum >= 1) {
      const add = Math.floor(this._medAccum); this._medAccum -= add;
      if ((inv.meds || 0) < 10) inv.meds = Math.min(10, (inv.meds || 0) + add);
    }

    void prevFrac;
  }

  eat() {
    if (this.state.inventory.food <= 0) {
      this.addLog('No food tins left! Harvest crops or scavenge a POI.', 'warn');
      return false;
    }
    this.state.inventory.food -= 1;
    this.state.needs.hunger = Math.min(100, this.state.needs.hunger + 38);
    this.state.needs.morale = Math.min(100, this.state.needs.morale + 5);
    this.addLog('Ate a warm food tin (+38 Hunger).', 'info');
    return true;
  }

  drink() {
    if (this.state.inventory.water < 2) {
      this.addLog('Not enough water in the condenser tank.', 'warn');
      return false;
    }
    this.state.inventory.water = Math.max(0, this.state.inventory.water - 2);
    this.state.needs.thirst = Math.min(100, this.state.needs.thirst + 45);
    this.state.needs.bladder = Math.max(0, this.state.needs.bladder - 12);
    this.addLog('Drank fresh condensed water (-2L, +45 Thirst).', 'info');
    return true;
  }

  useToilet() {
    this.state.needs.bladder = 100;
    this.state.needs.morale = Math.min(100, this.state.needs.morale + 4);
    this.addLog('Used the toilet (Bladder relieved).', 'info');
    return true;
  }

  takeShower() {
    if (this.state.inventory.water < 8) {
      this.addLog('Need 8L of water for a hot shower.', 'warn');
      return false;
    }
    this.state.inventory.water -= 8;
    this.state.needs.hygiene = 100;
    this.state.needs.warmth = Math.min(100, this.state.needs.warmth + 25);
    this.state.needs.morale = Math.min(100, this.state.needs.morale + 14);
    this.addLog('Took a steaming hot shower (-8L Water, +Hygiene +Morale).', 'info');
    return true;
  }

  takeBath() {
    if (this.state.inventory.water < 10) {
      this.addLog('Need 10L of water to run a bath.', 'warn');
      return false;
    }
    this.state.inventory.water -= 10;
    this.state.needs.hygiene = 100;
    this.state.needs.warmth = Math.min(100, this.state.needs.warmth + 35);
    this.state.needs.morale = Math.min(100, this.state.needs.morale + 20);
    this.state.needs.energy = Math.min(100, this.state.needs.energy + 6);
    this.addLog('Ran a warm bubble bath (-10L Water, +Hygiene +Warmth +Morale).', 'info');
    return true;
  }

  sleep() {
    // Fast-forward 4 in-game hours
    this.state.dayFraction += 4 / 24;
    if (this.state.dayFraction >= 1) {
      this.state.dayFraction -= 1;
      this.state.day += 1;
    }
    this.state.needs.energy = Math.min(100, this.state.needs.energy + 48);
    this.state.needs.health = Math.min(100, this.state.needs.health + 12);
    this.state.needs.hunger = Math.max(0, this.state.needs.hunger - 9);
    this.state.needs.thirst = Math.max(0, this.state.needs.thirst - 11);
    const dreams = [
      'You dreamed of green summer fields and a quiet ocean.',
      'You dreamed the snow-cruiser was sailing across frozen clouds.',
      'You dreamed of a warm hearth and friendly voices on the radio.',
      'You slept soundly to the steady hum of the uranium reactor.',
    ];
    this.addLog(`Slept 4 hours (+48 Energy). ${dreams[Math.floor(Math.random() * dreams.length)]}`, 'info');
    return true;
  }

  useMedkit() {
    if (this.state.inventory.meds <= 0) {
      this.addLog('No medkits remaining.', 'warn');
      return false;
    }
    this.state.inventory.meds -= 1;
    this.state.needs.health = Math.min(100, this.state.needs.health + 48);
    this.addLog('Applied medkit (+48 Health).', 'info');
    return true;
  }

  feedDog() {
    const name = this.state.config.dogName;
    let did = false;
    if (this.state.inventory.dogFood > 0) {
      this.state.inventory.dogFood -= 1;
      this.state.dogNeeds.hunger = Math.min(100, this.state.dogNeeds.hunger + 45);
      did = true;
    }
    if (this.state.inventory.water >= 2) {
      this.state.inventory.water -= 2;
      this.state.dogNeeds.thirst = Math.min(100, this.state.dogNeeds.thirst + 50);
      did = true;
    }
    if (!did) {
      this.addLog(`No dog food or water for ${name}!`, 'warn');
      return false;
    }
    this.state.dogNeeds.happiness = Math.min(100, this.state.dogNeeds.happiness + 18);
    this.addLog(`Fed and watered ${name}. Tail wagging furiously!`, 'info');
    return true;
  }

  petDog() {
    const name = this.state.config.dogName;
    this.state.dogNeeds.happiness = Math.min(100, this.state.dogNeeds.happiness + 16);
    this.state.needs.morale = Math.min(100, this.state.needs.morale + 10);
    this.addLog(`Petted ${name} (+Dog Happiness, +Morale).`, 'info');
    return true;
  }

  interactPlanter(idx) {
    const crop = this.state.crops[idx];
    if (!crop) return false;
    if (!crop.planted) {
      if (this.state.inventory.seeds <= 0) {
        this.addLog('No seeds left to plant.', 'warn');
        return false;
      }
      this.state.inventory.seeds -= 1;
      crop.planted = true;
      crop.growth = 5;
      crop.water = 60;
      this.addLog('Planted fresh seeds in the conservatory.', 'info');
      return true;
    }
    if (crop.growth >= 100) {
      this.state.inventory.crops = (this.state.inventory.crops || 0) + 2;
      this.state.stats.cropsHarvested += 1;
      crop.planted = false;
      crop.growth = 0;
      crop.water = 40;
      this.addLog('Harvested fresh crops from greenhouse pod (+2 Fresh Crops — cook at kitchen)!', 'info');
      return true;
    }
    if (this.state.inventory.water >= 2) {
      this.state.inventory.water -= 2;
      crop.water = 100;
      this.addLog('Watered greenhouse pod planter (-2L Water).', 'info');
      return true;
    }
    this.addLog('Need 2L water to water the crops.', 'warn');
    return false;
  }

  cookMeal() {
    const inv = this.state.inventory;
    if (inv.food > 0 && (inv.crops || 0) > 0) {
      inv.food -= 1;
      inv.crops -= 1;
      this.state.needs.hunger = Math.min(100, this.state.needs.hunger + 68);
      this.state.needs.morale = Math.min(100, this.state.needs.morale + 20);
      this.state.needs.warmth = Math.min(100, this.state.needs.warmth + 18);
      this.addLog('Cooked a hearty stew (Tin + Fresh Crop → +68 Hunger, +20 Morale)!', 'info');
      return true;
    }
    if (inv.food > 0) {
      inv.food -= 1;
      this.state.needs.hunger = Math.min(100, this.state.needs.hunger + 52);
      this.state.needs.morale = Math.min(100, this.state.needs.morale + 14);
      this.state.needs.warmth = Math.min(100, this.state.needs.warmth + 12);
      this.addLog('Heated a hot ration meal on the stove (+52 Hunger, +14 Morale).', 'info');
      return true;
    }
    if ((inv.crops || 0) > 0) {
      inv.crops -= 1;
      this.state.needs.hunger = Math.min(100, this.state.needs.hunger + 44);
      this.state.needs.morale = Math.min(100, this.state.needs.morale + 14);
      this.addLog('Cooked fresh roasted vegetables (+44 Hunger, +14 Morale).', 'info');
      return true;
    }
    this.addLog('No food tins or crops to cook!', 'warn');
    return false;
  }

  craftAtWorkbench() {
    const inv = this.state.inventory;
    if ((inv.scrap || 0) >= 2) {
      inv.scrap -= 2;
      inv.ammo += 12;
      this.addLog('Reloaded +12 Ammo rounds from Scrap Metal at the workbench (-2 Scrap).', 'info');
      return true;
    }
    this.addLog('Workbench needs 2 Scrap Metal to reload +12 Ammo.', 'warn');
    return false;
  }

  toggleSuit() {
    const order = ['none', 'cold', 'hazmat'];
    const idx = order.indexOf(this.state.equippedSuit || 'none');
    const next = order[(idx + 1) % order.length];
    this.state.equippedSuit = next;
    const labels = {
      none: 'Standard Cabin Clothes',
      cold: 'Cold-Weather Suit (Polar Insulation)',
      hazmat: 'Hazmat Suit (Radiation Protection)',
    };
    this.addLog(`Equipped: ${labels[next]}.`, 'info');
    return next;
  }

  readBook() {
    this.state.needs.morale = Math.min(100, this.state.needs.morale + 12);
    this.addLog('Spent a quiet moment reading from the bookshelf (+12 Morale).', 'info');
    return true;
  }

  playHobby() {
    this.state.needs.morale = Math.min(100, this.state.needs.morale + 14);
    this.addLog('Played a round of chess & strummed the guitar (+14 Morale).', 'info');
    return true;
  }
}
