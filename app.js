(function (global) {
  'use strict';

  var EC = global.EC;
  var ui = EC.ui;

  var rawProfile = EC.loadJson(EC.STORAGE_KEYS.profile, {});
  var loadedProfile = Object.assign({}, EC.DEFAULT_PROFILE, rawProfile || {});
  if (!loadedProfile.liverLevel) {
    loadedProfile.liverLevel = EC.inferLiverLevel(loadedProfile.eliminationRate);
  }
  loadedProfile.eliminationRate = EC.getLiverRate(loadedProfile);

  var loadedDrinks = EC.loadJson(EC.STORAGE_KEYS.drinks, []);
  var loadedMeals = EC.loadJson(EC.STORAGE_KEYS.meals, []);
  var loadedCustom = EC.loadJson(EC.STORAGE_KEYS.customDrinks, []);

  var state = {
    tab: 'dashboard',
    profile: loadedProfile,
    drinks: Array.isArray(loadedDrinks) ? loadedDrinks : [],
    meals: Array.isArray(loadedMeals) ? loadedMeals : [],
    customPresets: Array.isArray(loadedCustom) ? loadedCustom : [],
    onboardingOpen: !EC.loadJson(EC.STORAGE_KEYS.onboarding, false),
    onboardingStep: 'warning',
    onboardingDraft: Object.assign({}, loadedProfile),
    chartWindow: 24,
    now: Date.now(),
    modal: null,
    confirmClear: false,
    profileSavedBanner: false,
    profileDraft: Object.assign({}, loadedProfile),
    inspectedPoint: null,
    linkCopied: false,
  };

  function getShareUrl() {
    return global.location.href.split('#')[0];
  }

  function handleShareClick() {
    var url = getShareUrl();
    var text = "Voici ÉthyloCalc, une appli gratuite pour estimer son taux d'alcoolémie (100 % privée sur ton téléphone) :";
    if (navigator.share) {
      navigator.share({ title: 'ÉthyloCalc', text: text, url: url }).catch(function (err) {
        if (err && err.name !== 'AbortError') {
          state.modal = { kind: 'share' };
          state.linkCopied = false;
          render();
        }
      });
    } else {
      state.modal = { kind: 'share' };
      state.linkCopied = false;
      render();
    }
  }

  function render() {
    var root = document.getElementById('app');
    if (!root) return;

    try {
      var analysis = EC.analyzeAlcoholTimeline(state.drinks, state.meals, state.profile, state.now, state.chartWindow);
      var days = EC.computeDailySummaries(state.drinks, state.meals, analysis.dailyPeakMap);
      var weekly = EC.computeWeeklyStats(state.drinks, state.now);

      var tabHtml = '';
      if (state.tab === 'dashboard') tabHtml = ui.renderDashboardHtml(state, analysis);
      else if (state.tab === 'history') tabHtml = ui.renderHistoryHtml(days);
      else if (state.tab === 'stats') tabHtml = ui.renderStatsHtml(weekly);
      else tabHtml = ui.renderProfileAboutHtml(state);

      root.innerHTML =
        '<div class="app-shell">' +
        '  <header class="header"><div class="container header-row">' +
        '    <div class="brand"><div class="brand-badge">📉</div><span>ÉthyloCalc</span></div>' +
        '    <div class="header-actions"><button type="button" data-action="share-app" class="share-pill">📤 Partager</button><span class="local-pill">🔒 Local</span></div>' +
        '  </div></header>' +
        '  <main class="container main">' + ui.renderBannersHtml(analysis.summary) + tabHtml + '</main>' +
        '  <nav class="bottom-nav"><div class="nav-grid">' +
        '    <button type="button" data-tab="dashboard" class="nav-btn ' + (state.tab === 'dashboard' ? 'active' : '') + '"><span style="font-size:18px">⏱️</span><span>Taux</span></button>' +
        '    <button type="button" data-tab="history" class="nav-btn ' + (state.tab === 'history' ? 'active' : '') + '"><span style="font-size:18px">📅</span><span>Historique</span></button>' +
        '    <button type="button" data-tab="stats" class="nav-btn ' + (state.tab === 'stats' ? 'active' : '') + '"><span style="font-size:18px">📊</span><span>Stats</span></button>' +
        '    <button type="button" data-tab="profile" class="nav-btn ' + (state.tab === 'profile' ? 'active' : '') + '"><span style="font-size:18px">👤</span><span>Profil</span></button>' +
        '  </div></nav>' +
        ui.renderOnboardingModal(state) + ui.renderDrinkModal(state) + ui.renderMealModal(state) + ui.renderShareModal(state, getShareUrl()) +
        '</div>';

      var svg = document.getElementById('evolution-svg');
      if (svg && analysis.chartPoints.length > 0) {
        svg.addEventListener('click', function (e) {
          var rect = svg.getBoundingClientRect();
          var relX = ((e.clientX - rect.left) / rect.width) * 360;
          var minTs = analysis.chartPoints[0].timestamp;
          var maxTs = analysis.chartPoints[analysis.chartPoints.length - 1].timestamp;
          var targetTs = minTs + Math.max(0, Math.min(1, (relX - 34) / 314)) * (maxTs - minTs);
          var bestPt = analysis.chartPoints[0], bestDiff = Infinity;
          analysis.chartPoints.forEach(function (pt) {
            var diff = Math.abs(pt.timestamp - targetTs);
            if (diff < bestDiff) { bestDiff = diff; bestPt = pt; }
          });
          state.inspectedPoint = bestPt;
          render();
        });
      }
    } catch (err) {
      root.innerHTML =
        '<div style="padding:24px;color:#fca5a5;font-family:sans-serif">' +
        '<h2>Erreur d’affichage</h2><p style="margin-top:8px">' + EC.esc(err && err.message ? err.message : String(err)) + '</p>' +
        '</div>';
    }
  }

  setInterval(function () {
    var activeTag = document.activeElement ? document.activeElement.tagName : '';
    if (!state.modal && !state.onboardingOpen && activeTag !== 'INPUT') {
      state.now = Date.now();
      render();
    }
  }, 30000);

  var appEl = document.getElementById('app');

  appEl.addEventListener('click', function (e) {
    var btn = e.target.closest('button');
    if (!btn) return;

    if (btn.dataset.tab) {
      state.tab = btn.dataset.tab;
      state.inspectedPoint = null;
      if (state.tab === 'profile') state.profileDraft = Object.assign({}, state.profile);
      render();
      return;
    }
    if (btn.dataset.window) {
      state.chartWindow = Number(btn.dataset.window);
      state.inspectedPoint = null;
      render();
      return;
    }
    if (btn.dataset.onboardSex) {
      state.onboardingDraft.sex = btn.dataset.onboardSex;
      render();
      return;
    }
    if (btn.dataset.onboardLiver) {
      state.onboardingDraft.liverLevel = Number(btn.dataset.onboardLiver);
      state.onboardingDraft.eliminationRate = EC.getLiverRate(state.onboardingDraft);
      render();
      return;
    }
    if (btn.dataset.profileSex) {
      state.profileDraft.sex = btn.dataset.profileSex;
      render();
      return;
    }
    if (btn.dataset.profileLiver) {
      state.profileDraft.liverLevel = Number(btn.dataset.profileLiver);
      state.profileDraft.eliminationRate = EC.getLiverRate(state.profileDraft);
      render();
      return;
    }
    if (btn.dataset.deleteCustom) {
      var delId = btn.dataset.deleteCustom;
      state.customPresets = state.customPresets.filter(function (x) { return x.id !== delId; });
      EC.saveJson(EC.STORAGE_KEYS.customDrinks, state.customPresets);
      if (state.modal && state.modal.presetId === delId) {
        state.modal.presetId = EC.DRINK_PRESETS[0].id;
        state.modal.name = EC.DRINK_PRESETS[0].name;
        state.modal.volumeCl = String(EC.DRINK_PRESETS[0].cl);
        state.modal.abv = String(EC.DRINK_PRESETS[0].abv);
      }
      render();
      return;
    }
    if (btn.dataset.preset) {
      var pId = btn.dataset.preset;
      if (pId === 'custom') {
        state.modal.isCustom = true;
        state.modal.saveAsPreset = true;
        state.modal.name = '';
      } else {
        var found = state.customPresets.concat(EC.DRINK_PRESETS).find(function (x) { return x.id === pId; });
        if (found) {
          state.modal.isCustom = false;
          state.modal.presetId = found.id;
          state.modal.name = found.name;
          state.modal.volumeCl = String(found.cl);
          state.modal.abv = String(found.abv);
        }
      }
      render();
      return;
    }
    if (btn.dataset.mealType) {
      state.modal.type = btn.dataset.mealType;
      render();
      return;
    }

    var action = btn.dataset.action;
    if (!action) return;

    if (action === 'share-app') {
      handleShareClick();
    } else if (action === 'copy-share-link') {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(getShareUrl()).then(function () {
          state.linkCopied = true;
          render();
        }).catch(function () {});
      }
    } else if (action === 'onboard-next') {
      state.onboardingStep = 'profile';
      render();
    } else if (action === 'open-drink') {
      state.modal = {
        kind: 'drink',
        editId: null,
        isCustom: false,
        saveAsPreset: true,
        presetId: EC.DRINK_PRESETS[0].id,
        name: EC.DRINK_PRESETS[0].name,
        volumeCl: String(EC.DRINK_PRESETS[0].cl),
        abv: String(EC.DRINK_PRESETS[0].abv),
        dateTimeStr: EC.toDateTimeLocal(Date.now()),
      };
      render();
    } else if (action === 'open-meal') {
      state.modal = { kind: 'meal', editId: null, type: 'full', dateTimeStr: EC.toDateTimeLocal(Date.now()) };
      render();
    } else if (action === 'close-modal') {
      state.modal = null;
      render();
    } else if (action === 'edit-drink') {
      var d = state.drinks.find(function (x) { return x.id === btn.dataset.id; });
      if (d) {
        var match = state.customPresets.concat(EC.DRINK_PRESETS).find(function (p) { return p.name === d.name; });
        state.modal = {
          kind: 'drink',
          editId: d.id,
          isCustom: !match,
          saveAsPreset: false,
          presetId: match ? match.id : EC.DRINK_PRESETS[0].id,
          name: d.name,
          volumeCl: String(d.volumeCl),
          abv: String(d.abv),
          dateTimeStr: EC.toDateTimeLocal(d.timestamp),
        };
        render();
      }
    } else if (action === 'delete-drink') {
      state.drinks = state.drinks.filter(function (x) { return x.id !== btn.dataset.id; });
      EC.saveJson(EC.STORAGE_KEYS.drinks, state.drinks);
      render();
    } else if (action === 'edit-meal') {
      var m = state.meals.find(function (x) { return x.id === btn.dataset.id; });
      if (m) {
        state.modal = { kind: 'meal', editId: m.id, type: m.type, dateTimeStr: EC.toDateTimeLocal(m.timestamp) };
        render();
      }
    } else if (action === 'delete-meal') {
      state.meals = state.meals.filter(function (x) { return x.id !== btn.dataset.id; });
      EC.saveJson(EC.STORAGE_KEYS.meals, state.meals);
      render();
    } else if (action === 'review-disclaimer') {
      state.onboardingStep = 'warning';
      state.onboardingDraft = Object.assign({}, state.profile);
      state.onboardingOpen = true;
      render();
    } else if (action === 'ask-clear') {
      state.confirmClear = true;
      render();
    } else if (action === 'cancel-clear') {
      state.confirmClear = false;
      render();
    } else if (action === 'confirm-clear') {
      state.drinks = [];
      state.meals = [];
      state.confirmClear = false;
      EC.saveJson(EC.STORAGE_KEYS.drinks, []);
      EC.saveJson(EC.STORAGE_KEYS.meals, []);
      render();
    }
  });

  appEl.addEventListener('change', function (e) {
    if (e.target && e.target.id === 'd-save-preset' && state.modal && state.modal.kind === 'drink') {
      state.modal.saveAsPreset = e.target.checked;
    }
  });

  appEl.addEventListener('input', function (e) {
    var target = e.target;
    if (!target || !target.id) return;

    if (target.id === 'd-vol' || target.id === 'd-abv' || target.id === 'd-name' || target.id === 'd-dt') {
      if (state.modal && state.modal.kind === 'drink') {
        if (target.id === 'd-vol') state.modal.volumeCl = target.value;
        if (target.id === 'd-abv') state.modal.abv = target.value;
        if (target.id === 'd-name') state.modal.name = target.value;
        if (target.id === 'd-dt') state.modal.dateTimeStr = target.value;
        var g = EC.calculatePureAlcoholGrams(state.modal.volumeCl, state.modal.abv);
        var gEl = document.getElementById('drink-preview-grams');
        var sEl = document.getElementById('drink-preview-std');
        if (gEl) gEl.textContent = EC.fmtNum(g, 1) + ' g';
        if (sEl) sEl.textContent = EC.fmtNum(EC.calculateStandardDrinks(g), 1) + ' verre(s)';
      }
    }

    if (target.id === 'p-age' || target.id === 'p-weight' || target.id === 'p-height') {
      if (target.id === 'p-age') state.profileDraft.age = Number(target.value) || 30;
      if (target.id === 'p-weight') state.profileDraft.weightKg = Number(target.value) || 70;
      if (target.id === 'p-height') state.profileDraft.heightCm = Number(target.value) || 170;
      var wid = EC.calculateWidmarkFactor(state.profileDraft);
      var tbwEl = document.getElementById('preview-tbw');
      var rEl = document.getElementById('preview-r');
      if (tbwEl) tbwEl.textContent = EC.fmtNum(wid.tbw, 1) + ' L';
      if (rEl) rEl.textContent = EC.fmtNum(wid.widmarkR, 3) + ' L/kg';
    }

    if (target.id === 'ob-age') state.onboardingDraft.age = Number(target.value) || 30;
    if (target.id === 'ob-weight') state.onboardingDraft.weightKg = Number(target.value) || 70;
    if (target.id === 'ob-height') state.onboardingDraft.heightCm = Number(target.value) || 170;
  });

  appEl.addEventListener('submit', function (e) {
    e.preventDefault();
    var form = e.target;
    if (!form || !form.id) return;

    if (form.id === 'onboarding-profile-form') {
      var lvl = state.onboardingDraft.liverLevel || 3;
      state.profile = {
        sex: state.onboardingDraft.sex,
        age: Math.min(110, Math.max(18, Number(document.getElementById('ob-age').value) || 30)),
        weightKg: Math.min(250, Math.max(35, Number(document.getElementById('ob-weight').value) || 70)),
        heightCm: Math.min(230, Math.max(120, Number(document.getElementById('ob-height').value) || 170)),
        liverLevel: lvl,
        eliminationRate: EC.LIVER_LEVELS[lvl].rate,
      };
      state.profileDraft = Object.assign({}, state.profile);
      EC.saveJson(EC.STORAGE_KEYS.profile, state.profile);
      EC.saveJson(EC.STORAGE_KEYS.onboarding, true);
      state.onboardingOpen = false;
      render();
    } else if (form.id === 'profile-form') {
      var lvl2 = state.profileDraft.liverLevel || 3;
      state.profile = {
        sex: state.profileDraft.sex,
        age: Math.min(110, Math.max(18, Number(document.getElementById('p-age').value) || 30)),
        weightKg: Math.min(250, Math.max(35, Number(document.getElementById('p-weight').value) || 70)),
        heightCm: Math.min(230, Math.max(120, Number(document.getElementById('p-height').value) || 170)),
        liverLevel: lvl2,
        eliminationRate: EC.LIVER_LEVELS[lvl2].rate,
      };
      state.profileDraft = Object.assign({}, state.profile);
      EC.saveJson(EC.STORAGE_KEYS.profile, state.profile);
      state.profileSavedBanner = true;
      render();
      setTimeout(function () {
        state.profileSavedBanner = false;
        render();
      }, 2200);
    } else if (form.id === 'drink-form' && state.modal && state.modal.kind === 'drink') {
      var vol = Math.max(0.5, Number(document.getElementById('d-vol').value) || 0);
      var abv = Math.max(0.1, Math.min(96, Number(document.getElementById('d-abv').value) || 0));
      var dtVal = document.getElementById('d-dt').value;
      var nameInput = document.getElementById('d-name');
      var name = nameInput ? nameInput.value.trim() || 'Alcool personnalisé' : state.modal.name;
      var grams = EC.calculatePureAlcoholGrams(vol, abv);

      if (state.modal.isCustom && state.modal.saveAsPreset) {
        var exists = state.customPresets.some(function (p) {
          return p.name.toLowerCase() === name.toLowerCase() && p.cl === vol && p.abv === abv;
        });
        if (!exists) {
          state.customPresets.unshift({ id: 'cp-' + Date.now(), name: name, cl: vol, abv: abv });
          EC.saveJson(EC.STORAGE_KEYS.customDrinks, state.customPresets);
        }
      }

      var entry = {
        id: state.modal.editId || 'drk-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        name: name,
        volumeCl: vol,
        abv: abv,
        pureAlcoholGrams: Number(grams.toFixed(2)),
        standardDrinks: Number(EC.calculateStandardDrinks(grams).toFixed(2)),
        timestamp: EC.fromDateTimeLocal(dtVal),
      };
      if (state.modal.editId) {
        state.drinks = state.drinks.map(function (d) { return d.id === entry.id ? entry : d; });
      } else {
        state.drinks.push(entry);
      }
      EC.saveJson(EC.STORAGE_KEYS.drinks, state.drinks);
      state.modal = null;
      state.now = Date.now();
      render();
    } else if (form.id === 'meal-form' && state.modal && state.modal.kind === 'meal') {
      var mEntry = {
        id: state.modal.editId || 'meal-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        type: state.modal.type,
        timestamp: EC.fromDateTimeLocal(document.getElementById('m-dt').value),
      };
      if (state.modal.editId) {
        state.meals = state.meals.map(function (m) { return m.id === mEntry.id ? mEntry : m; });
      } else {
        state.meals.push(mEntry);
      }
      EC.saveJson(EC.STORAGE_KEYS.meals, state.meals);
      state.modal = null;
      state.now = Date.now();
      render();
    }
  });

  render();
})(window);
