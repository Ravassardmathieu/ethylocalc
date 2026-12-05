(function (global) {
  'use strict';

  var EC = (global.EC = global.EC || {});

  // =====================================================================
  // CALCULS PHARMACOCINÉTIQUES ISOLÉS (Watson + Widmark + Repas)
  // =====================================================================

  EC.ETHANOL_DENSITY = 0.789;
  EC.STANDARD_DRINK_GRAMS = 10;
  EC.LEGAL_LIMIT_GENERAL = 0.5;
  EC.LEGAL_LIMIT_PROBATIONARY = 0.2;
  EC.DANGER_HEALTH_LIMIT = 2.0;

  EC.LIVER_LEVELS = {
    1: { level: 1, rate: 0.11, label: 'Très sensible', desc: 'Peu habitué, élimination lente (0,11 g/L/h)' },
    2: { level: 2, rate: 0.13, label: 'Occasionnel', desc: 'Élimination un peu lente (0,13 g/L/h)' },
    3: { level: 3, rate: 0.15, label: 'Moyen', desc: 'Référence standard (0,15 g/L/h)' },
    4: { level: 4, rate: 0.18, label: 'Habitué', desc: 'Élimination rapide (0,18 g/L/h)' },
    5: { level: 5, rate: 0.22, label: 'Très entraîné', desc: 'Foie très habitué, élimination rapide (0,22 g/L/h)' },
  };

  EC.MEAL_PHARMACOKINETICS = {
    fasting: { label: 'À jeun', emoji: '🫗', desc: 'Estomac vide : montée rapide et pic plus élevé.', tauMin: 10, bioavailability: 1.0, activeBeforeMin: 0, activeAfterMin: 60 },
    snack: { label: 'Collation légère', emoji: '🥨', desc: 'Biscuits, encas : ralentit légèrement l’absorption.', tauMin: 22, bioavailability: 0.94, activeBeforeMin: 20, activeAfterMin: 120 },
    full: { label: 'Repas complet', emoji: '🍽️', desc: 'Repas équilibré : absorption étalée, pic modéré.', tauMin: 40, bioavailability: 0.86, activeBeforeMin: 25, activeAfterMin: 210 },
    fatty: { label: 'Repas gras / copieux', emoji: '🍔', desc: 'Repas riche : vidange lente, pic nettement réduit.', tauMin: 58, bioavailability: 0.8, activeBeforeMin: 30, activeAfterMin: 270 },
  };

  EC.DRINK_PRESETS = [
    { id: 'beer-25', name: 'Bière (demi)', emoji: '🍺', cl: 25, abv: 5 },
    { id: 'beer-33', name: 'Bière (33 cl)', emoji: '🍺', cl: 33, abv: 5 },
    { id: 'beer-50', name: 'Bière (pinte)', emoji: '🍻', cl: 50, abv: 5 },
    { id: 'beer-strong', name: 'Bière forte', emoji: '🍺', cl: 33, abv: 8 },
    { id: 'wine', name: 'Vin', emoji: '🍷', cl: 12, abv: 12.5 },
    { id: 'champagne', name: 'Champagne', emoji: '🥂', cl: 12, abv: 12 },
    { id: 'cocktail', name: 'Cocktail', emoji: '🍸', cl: 15, abv: 15 },
    { id: 'aperitif', name: 'Apéritif / Spritz', emoji: '🍹', cl: 12, abv: 14 },
    { id: 'spirits', name: 'Spiritueux / Shot', emoji: '🥃', cl: 4, abv: 40 },
    { id: 'digestif', name: 'Digestif', emoji: '🥃', cl: 4, abv: 40 },
    { id: 'cider', name: 'Cidre', emoji: '🍏', cl: 25, abv: 4.5 },
  ];

  EC.STORAGE_KEYS = {
    profile: 'ethylocalc_profile_v1',
    drinks: 'ethylocalc_drinks_v1',
    meals: 'ethylocalc_meals_v1',
    customDrinks: 'ethylocalc_custom_drinks_v1',
    onboarding: 'ethylocalc_onboarding_v1',
  };

  EC.DEFAULT_PROFILE = { sex: 'male', age: 30, weightKg: 75, heightCm: 175, liverLevel: 3, eliminationRate: 0.15 };

  EC.getLiverRate = function (profile) {
    var lvl = EC.LIVER_LEVELS[profile.liverLevel];
    return lvl ? lvl.rate : Number(profile.eliminationRate) || 0.15;
  };

  EC.inferLiverLevel = function (rate) {
    var r = Number(rate) || 0.15;
    if (r <= 0.115) return 1;
    if (r <= 0.14) return 2;
    if (r <= 0.165) return 3;
    if (r <= 0.2) return 4;
    return 5;
  };

  /** Alcool pur (g) = volume (ml) × degré (%) × 0,789 / 100 */
  EC.calculatePureAlcoholGrams = function (volumeCl, abvPercent) {
    return (Math.max(0, Number(volumeCl) || 0) * 10 * Math.max(0, Number(abvPercent) || 0) * EC.ETHANOL_DENSITY) / 100;
  };

  EC.calculateStandardDrinks = function (pureGrams) {
    return pureGrams / EC.STANDARD_DRINK_GRAMS;
  };

  /** Eau Corporelle Totale (Watson, 1980) */
  EC.calculateWatsonTBW = function (profile) {
    var age = Math.max(18, Number(profile.age) || 30);
    var height = Math.max(100, Number(profile.heightCm) || 170);
    var weight = Math.max(30, Number(profile.weightKg) || 70);
    var tbw =
      profile.sex === 'male'
        ? 2.447 - 0.09516 * age + 0.1074 * height + 0.3362 * weight
        : -2.097 + 0.1069 * height + 0.2466 * weight;
    return Math.max(12, tbw);
  };

  /** Facteur de diffusion r de Widmark dérivé de Watson */
  EC.calculateWidmarkFactor = function (profile) {
    var tbw = EC.calculateWatsonTBW(profile);
    var bloodWaterFraction = profile.sex === 'male' ? 0.823 : 0.839;
    var volumeOfDistributionL = tbw / bloodWaterFraction;
    var weight = Math.max(30, Number(profile.weightKg) || 70);
    return {
      tbw: tbw,
      bloodWaterFraction: bloodWaterFraction,
      volumeOfDistributionL: volumeOfDistributionL,
      widmarkR: volumeOfDistributionL / weight,
    };
  };

  EC.getEffectiveMealForDrink = function (drinkTimestamp, meals) {
    if (!meals || meals.length === 0) return 'fasting';
    var sorted = meals.slice().sort(function (a, b) { return a.timestamp - b.timestamp; });
    var lastFastingReset = -Infinity;
    for (var i = 0; i < sorted.length; i++) {
      if (sorted[i].type === 'fasting' && sorted[i].timestamp <= drinkTimestamp) {
        lastFastingReset = sorted[i].timestamp;
      }
    }
    var selected = 'fasting';
    var maxTau = EC.MEAL_PHARMACOKINETICS.fasting.tauMin;
    for (var j = 0; j < sorted.length; j++) {
      var m = sorted[j];
      if (m.timestamp <= lastFastingReset) continue;
      var cfg = EC.MEAL_PHARMACOKINETICS[m.type] || EC.MEAL_PHARMACOKINETICS.fasting;
      if (
        drinkTimestamp >= m.timestamp - cfg.activeBeforeMin * 60000 &&
        drinkTimestamp <= m.timestamp + cfg.activeAfterMin * 60000 &&
        cfg.tauMin > maxTau
      ) {
        maxTau = cfg.tauMin;
        selected = m.type;
      }
    }
    return selected;
  };

  function erlang2Cdf(u) {
    if (u <= 0) return 0;
    if (u > 20) return 1;
    return 1 - (1 + u) * Math.exp(-u);
  }

  EC.analyzeAlcoholTimeline = function (drinks, meals, profile, now, chartWindowHours) {
    var dailyPeakMap = new Map();
    var emptySummary = {
      currentBac: 0, isRising: false, hasActiveSession: false,
      activePeakBac: 0, activePeakTime: null, timeToZero: null,
      timeBelow05: null, timeBelow02: null,
      willExceed05: false, willExceed02: false, willExceed20: false,
    };

    var windowMs = chartWindowHours * 3600000;
    var chartStart = Math.floor((now - windowMs * 0.35) / 60000) * 60000;
    var chartEnd = Math.ceil((now + windowMs * 0.65) / 60000) * 60000;
    var chartStepMs = chartWindowHours <= 12 ? 5 * 60000 : chartWindowHours <= 24 ? 10 * 60000 : 20 * 60000;

    if (!drinks || drinks.length === 0) {
      var emptyPts = [];
      for (var ts = chartStart; ts <= chartEnd; ts += chartStepMs) emptyPts.push({ timestamp: ts, bac: 0 });
      return { summary: emptySummary, chartPoints: emptyPts, dailyPeakMap: dailyPeakMap };
    }

    var widmark = EC.calculateWidmarkFactor(profile);
    var stepMs = 60000;
    var elimPerStep = EC.getLiverRate(profile) / 60;

    var prepared = drinks
      .slice()
      .sort(function (a, b) { return a.timestamp - b.timestamp; })
      .map(function (d) {
        var cfg = EC.MEAL_PHARMACOKINETICS[EC.getEffectiveMealForDrink(d.timestamp, meals)] || EC.MEAL_PHARMACOKINETICS.fasting;
        var tauMs = cfg.tauMin * 60000;
        return {
          timestamp: d.timestamp,
          effectiveGrams: d.pureAlcoholGrams * cfg.bioavailability,
          tauMs: tauMs,
          endAbsorptionMs: d.timestamp + 12 * tauMs,
          absorbedSoFar: 0,
        };
      });

    var simStart = Math.floor(prepared[0].timestamp / stepMs) * stepMs;
    var latestAbsEnd = simStart;
    for (var i = 0; i < prepared.length; i++) {
      if (prepared[i].endAbsorptionMs > latestAbsEnd) latestAbsEnd = prepared[i].endAbsorptionMs;
    }
    var simMaxEnd = Math.max(now + 48 * 3600000, latestAbsEnd + 72 * 3600000, chartEnd);

    var chartSampleMap = new Map();
    var episodes = [];
    var currentEpisode = null;
    var bac = 0, cursor = 0, t = simStart, guard = 0;

    while (t <= simMaxEnd && guard < 250000) {
      guard++;
      while (cursor < prepared.length && t > prepared[cursor].endAbsorptionMs && prepared[cursor].absorbedSoFar >= prepared[cursor].effectiveGrams * 0.9999) {
        cursor++;
      }

      var hasActiveAbs = false, deltaAbsGrams = 0;
      for (var k = cursor; k < prepared.length; k++) {
        var d = prepared[k];
        if (d.timestamp > t + stepMs) break;
        if (t <= d.endAbsorptionMs || d.absorbedSoFar < d.effectiveGrams * 0.9999) {
          hasActiveAbs = true;
          var u1 = Math.max(0, t - d.timestamp) / d.tauMs;
          var u2 = Math.max(0, t + stepMs - d.timestamp) / d.tauMs;
          var delta = Math.max(0, d.effectiveGrams * (erlang2Cdf(u2) - erlang2Cdf(u1)));
          d.absorbedSoFar += delta;
          deltaAbsGrams += delta;
        }
      }

      if (bac === 0 && !hasActiveAbs && deltaAbsGrams === 0) {
        if (currentEpisode) { currentEpisode.end = t; episodes.push(currentEpisode); currentEpisode = null; }
        if (cursor < prepared.length) {
          var nextTick = Math.floor(prepared[cursor].timestamp / stepMs) * stepMs;
          if (nextTick > t + stepMs) { t = nextTick; continue; }
        } else if (t >= chartEnd) break;
        else { t = chartEnd + stepMs; continue; }
      }

      if (bac > 0) {
        var dk = EC.getSoireeDayKey(t);
        if (bac > (dailyPeakMap.get(dk) || 0)) dailyPeakMap.set(dk, bac);
      }

      var nearNow = t >= now - 48 * 3600000 && t <= now + 96 * 3600000;
      if (bac > 0.0005 || hasActiveAbs || deltaAbsGrams > 0) {
        if (!currentEpisode) currentEpisode = { start: t, end: t, points: [] };
        if (nearNow) currentEpisode.points.push({ t: t, bac: bac });
      } else if (currentEpisode) {
        if (nearNow) currentEpisode.points.push({ t: t, bac: 0 });
        currentEpisode.end = t;
        episodes.push(currentEpisode);
        currentEpisode = null;
      }

      if (t >= chartStart && t <= chartEnd) chartSampleMap.set(t, bac);
      bac = Math.max(0, bac + deltaAbsGrams / widmark.volumeOfDistributionL - elimPerStep);

      if (bac === 0 && !hasActiveAbs && cursor >= prepared.length && t > Math.max(now, chartEnd)) {
        if (currentEpisode) { currentEpisode.end = t; episodes.push(currentEpisode); currentEpisode = null; }
        break;
      }
      t += stepMs;
    }
    if (currentEpisode) { currentEpisode.end = t; episodes.push(currentEpisode); }

    var nowMin = Math.round(now / stepMs) * stepMs;
    var tsSet = new Set();
    for (var ts2 = chartStart; ts2 <= chartEnd; ts2 += chartStepMs) tsSet.add(ts2);
    if (nowMin >= chartStart && nowMin <= chartEnd) tsSet.add(nowMin);
    var chartPoints = Array.from(tsSet).sort(function (a, b) { return a - b; }).map(function (ptTs) {
      return { timestamp: ptTs, bac: Number((chartSampleMap.get(ptTs) || 0).toFixed(3)) };
    });

    var activeEp = null;
    for (var e = 0; e < episodes.length; e++) {
      if (nowMin >= episodes[e].start && nowMin <= episodes[e].end) { activeEp = episodes[e]; break; }
    }
    if (!activeEp || activeEp.points.length === 0) {
      return { summary: emptySummary, chartPoints: chartPoints, dailyPeakMap: dailyPeakMap };
    }

    var pts = activeEp.points, nowPt = pts[0], bestDist = Infinity;
    for (var p = 0; p < pts.length; p++) {
      var dist = Math.abs(pts[p].t - nowMin);
      if (dist < bestDist) { bestDist = dist; nowPt = pts[p]; }
    }
    var currentBac = nowPt.bac, activePeakBac = 0, activePeakTime = null, maxFutureBac = currentBac;
    for (var q = 0; q < pts.length; q++) {
      if (pts[q].bac > activePeakBac) { activePeakBac = pts[q].bac; activePeakTime = pts[q].t; }
      if (pts[q].t >= nowMin && pts[q].bac > maxFutureBac) maxFutureBac = pts[q].bac;
    }

    function findReturnBelow(threshold) {
      var lastIdx = -1;
      for (var idx = 0; idx < pts.length; idx++) {
        if (pts[idx].t >= nowMin && pts[idx].bac >= threshold) lastIdx = idx;
      }
      if (lastIdx === -1) return null;
      return lastIdx + 1 < pts.length ? pts[lastIdx + 1].t : null;
    }

    var lastNonZeroIdx = -1;
    for (var z = 0; z < pts.length; z++) {
      if (pts[z].t >= nowMin && pts[z].bac >= 0.005) lastNonZeroIdx = z;
    }
    var timeToZero = null;
    if (lastNonZeroIdx !== -1 && lastNonZeroIdx + 1 < pts.length) timeToZero = pts[lastNonZeroIdx + 1].t;
    else if (activeEp.end > nowMin && (currentBac >= 0.005 || maxFutureBac >= 0.005)) timeToZero = activeEp.end;

    return {
      summary: {
        currentBac: currentBac,
        isRising: maxFutureBac > currentBac + 0.01,
        hasActiveSession: true,
        activePeakBac: activePeakBac,
        activePeakTime: activePeakTime,
        timeToZero: timeToZero,
        timeBelow05: findReturnBelow(EC.LEGAL_LIMIT_GENERAL),
        timeBelow02: findReturnBelow(EC.LEGAL_LIMIT_PROBATIONARY),
        willExceed05: maxFutureBac >= EC.LEGAL_LIMIT_GENERAL,
        willExceed02: maxFutureBac >= EC.LEGAL_LIMIT_PROBATIONARY,
        willExceed20: maxFutureBac > EC.DANGER_HEALTH_LIMIT,
      },
      chartPoints: chartPoints,
      dailyPeakMap: dailyPeakMap,
    };
  };

  EC.pad2 = function (n) { return String(n).padStart(2, '0'); };
  EC.toDateTimeLocal = function (ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + EC.pad2(d.getMonth() + 1) + '-' + EC.pad2(d.getDate()) + 'T' + EC.pad2(d.getHours()) + ':' + EC.pad2(d.getMinutes());
  };
  EC.fromDateTimeLocal = function (str) {
    var parts = (str || '').split('T');
    if (parts.length !== 2) return Date.now();
    var ymd = parts[0].split('-').map(Number), hm = parts[1].split(':').map(Number);
    return new Date(ymd[0], ymd[1] - 1, ymd[2], hm[0], hm[1], 0, 0).getTime();
  };
  EC.formatTime = function (ts) { return new Date(ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); };
  EC.formatShortDateTime = function (ts) {
    return new Date(ts).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  };
  EC.formatFutureTarget = function (ts, now) {
    var t = new Date(ts), r = new Date(now);
    var diff = Math.round((new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime() - new Date(r.getFullYear(), r.getMonth(), r.getDate()).getTime()) / 86400000);
    var timeStr = EC.formatTime(ts);
    if (diff === 0) return "Aujourd'hui à " + timeStr;
    if (diff === 1) return 'Demain à ' + timeStr;
    if (diff === -1) return 'Hier à ' + timeStr;
    return t.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }) + ' à ' + timeStr;
  };
  EC.getSoireeDayKey = function (ts) {
    var d = new Date(ts - 6 * 3600000);
    return d.getFullYear() + '-' + EC.pad2(d.getMonth() + 1) + '-' + EC.pad2(d.getDate());
  };
  EC.formatSoireeLabel = function (dayKey) {
    var p = dayKey.split('-').map(Number);
    var s = new Date(p[0], p[1] - 1, p[2], 12, 0, 0).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    return s.charAt(0).toUpperCase() + s.slice(1);
  };
  EC.getWeekKeyFromDayKey = function (dayKey) {
    var p = dayKey.split('-').map(Number);
    var d = new Date(p[0], p[1] - 1, p[2], 12, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d.getFullYear() + '-' + EC.pad2(d.getMonth() + 1) + '-' + EC.pad2(d.getDate());
  };
  EC.formatWeekLabel = function (weekKey) {
    var p = weekKey.split('-').map(Number);
    return 'Sem. ' + new Date(p[0], p[1] - 1, p[2], 12, 0, 0).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
  };
  EC.fmtNum = function (n, dec) { return Number(n).toFixed(dec).replace('.', ','); };
  EC.esc = function (str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  EC.computeDailySummaries = function (drinks, meals, dailyPeakMap) {
    var map = new Map();
    function ensure(k) { if (!map.has(k)) map.set(k, { drinks: [], meals: [] }); return map.get(k); }
    drinks.forEach(function (d) { ensure(EC.getSoireeDayKey(d.timestamp)).drinks.push(d); });
    meals.forEach(function (m) { ensure(EC.getSoireeDayKey(m.timestamp)).meals.push(m); });
    return Array.from(map.entries()).sort(function (a, b) { return b[0].localeCompare(a[0]); }).map(function (entry) {
      var dk = entry[0], data = entry[1], totalG = 0;
      data.drinks.forEach(function (d) { totalG += d.pureAlcoholGrams; });
      return {
        dayKey: dk, label: EC.formatSoireeLabel(dk), totalGrams: totalG,
        standardDrinks: EC.calculateStandardDrinks(totalG), peakBac: dailyPeakMap.get(dk) || 0,
        drinks: data.drinks.slice().sort(function (a, b) { return b.timestamp - a.timestamp; }),
        meals: data.meals.slice().sort(function (a, b) { return b.timestamp - a.timestamp; }),
      };
    });
  };

  EC.computeWeeklyStats = function (drinks, now) {
    var currentDk = EC.getSoireeDayKey(now), currentWk = EC.getWeekKeyFromDayKey(currentDk);
    var cp = currentDk.split('-').map(Number);
    var elapsedDays = ((new Date(cp[0], cp[1] - 1, cp[2], 12, 0, 0).getDay() + 6) % 7) + 1;
    var wp = currentWk.split('-').map(Number);
    var mondayCur = new Date(wp[0], wp[1] - 1, wp[2], 12, 0, 0);
    var weekKeys = [], buckets = new Map();
    for (var off = 5; off >= 0; off--) {
      var dt = new Date(mondayCur);
      dt.setDate(mondayCur.getDate() - off * 7);
      var wk = dt.getFullYear() + '-' + EC.pad2(dt.getMonth() + 1) + '-' + EC.pad2(dt.getDate());
      weekKeys.push(wk);
      buckets.set(wk, { totalGrams: 0, days: new Set() });
    }
    drinks.forEach(function (d) {
      var dk = EC.getSoireeDayKey(d.timestamp), b = buckets.get(EC.getWeekKeyFromDayKey(dk));
      if (b && d.pureAlcoholGrams > 0) { b.totalGrams += d.pureAlcoholGrams; b.days.add(dk); }
    });
    return weekKeys.map(function (wk) {
      var b = buckets.get(wk), isCur = wk === currentWk, tracked = isCur ? elapsedDays : 7;
      return {
        weekKey: wk, label: EC.formatWeekLabel(wk),
        standardDrinks: Number(EC.calculateStandardDrinks(b.totalGrams).toFixed(1)),
        totalGrams: b.totalGrams, alcoholFreeDays: Math.max(0, tracked - b.days.size),
        totalTrackedDays: tracked, isCurrentWeek: isCur,
      };
    });
  };

  EC.loadJson = function (key, fallback) {
    try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch (e) { return fallback; }
  };
  EC.saveJson = function (key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  };
})(window);
