(function (global) {
  'use strict';

  var EC = global.EC;
  var ui = EC.ui;

  var loadedProfile = Object.assign({}, EC.DEFAULT_PROFILE, EC.loadJson(EC.STORAGE_KEYS.profile, {}));
  if (!loadedProfile.liverLevel) loadedProfile.liverLevel = EC.inferLiverLevel(loadedProfile.eliminationRate);
  loadedProfile.eliminationRate = EC.getLiverRate(loadedProfile);

  var state = {
    tab: 'dashboard',
    profile: loadedProfile,
    drinks: EC.loadJson(EC.STORAGE_KEYS.drinks, []),
    meals: EC.loadJson(EC.STORAGE_KEYS.meals, []),
    customPresets: EC.loadJson(EC.STORAGE_KEYS.customDrinks, []),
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
    var analysis = EC.analyzeAlcoholTimeline(state.drinks, state.meals, state.profile, state.now, state.chartWindow);
    var days = EC.computeDailySummaries(state.drinks, state.meals, analysis.dailyPeakMap);
    var weekly = EC.computeWeeklyStats(state.drinks, state.now);

    var tabHtml = '';
    if (state.tab === 'dashboard') tabHtml = ui.renderDashboardHtml(state, analysis);
    else if (state.tab === 'history') tabHtml = ui.renderHistoryHtml(days);
    else if (state.tab === 'stats') tabHtml = ui.renderStatsHtml(weekly);
    else tabHtml = ui.renderProfileAboutHtml(state);

    document.getElementById('app').innerHTML =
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
        var minTs = analysis.chartPoints[0].timestamp, maxTs = analysis.chartPoints[analysis.chartPoints.length - 1].timestamp;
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
      render(); return;
    }
    if (btn.dataset.window) { state.chartWindow = Number(btn.dataset.window); state.inspectedPoint = null; render(); return; }
    if (btn.dataset.onboardSex) { state.onboardingDraft.sex = btn.dataset.onboardSex; render(); return; }
    if (btn.dataset.onboardLiver) {
      state.onboardingDraft.liverLevel = Number(btn.dataset.onboardLiver);
      state.onboardingDraft.eliminationRate = EC.getLiverRate(state.onboardingDraft);
      render(); return;
    }
    if (btn.dataset.profileSex) { state.profileDraft.sex = btn.dataset.profileSex; render(); return; }
    if (btn.dataset.profileLiver) {
      state.profileDraft.liverLevel = Number(btn.dataset.profileLiver);
      state.profileDraft.eliminationRate = EC.getLiverRate(state.profileDraft);
      render(); return;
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
      render(); return;
    }
    if (btn.dataset.preset) {
      var pId = btn.dataset
