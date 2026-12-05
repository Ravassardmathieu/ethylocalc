(function (global) {
  'use strict';

  var EC = global.EC;
  var ui = (EC.ui = {});

  ui.renderGaugeHtml = function (summary) {
    var bac = summary.currentBac;
    var color = bac > 0.5 ? '#ef4444' : bac >= 0.2 ? '#f59e0b' : '#10b981';
    var badgeBg = bac > 0.5 ? 'rgba(239,68,68,0.15)' : bac >= 0.2 ? 'rgba(245,158,11,0.15)' : 'rgba(16,185,129,0.15)';
    var badgeBorder = bac > 0.5 ? 'rgba(239,68,68,0.35)' : bac >= 0.2 ? 'rgba(245,158,11,0.35)' : 'rgba(16,185,129,0.35)';
    var statusText = bac > 0.5 ? 'Au-dessus du seuil légal' : bac >= 0.2 ? 'Attention (permis probatoire ≥ 0,2)' : bac < 0.01 ? 'Sobre (estimation)' : 'Sous 0,20 g/L';
    var r = 84, circ = 2 * Math.PI * r, arcLen = circ * (240 / 360);
    var dashOffset = arcLen * (1 - Math.min(1, Math.max(0, bac / 1.5)));

    var trendHtml = '';
    if (summary.hasActiveSession) {
      if (summary.isRising) {
        trendHtml = '<div class="xs" style="margin-top:8px;color:#fdba74;font-weight:700;">↗ En hausse (pic ' + EC.fmtNum(summary.activePeakBac, 2) + ' g/L' + (summary.activePeakTime ? ' à ' + EC.formatTime(summary.activePeakTime) : '') + ')</div>';
      } else if (bac >= 0.005) {
        trendHtml = '<div class="xs" style="margin-top:8px;color:#cbd5e1;font-weight:600;">↘ En phase d’élimination</div>';
      }
    }

    return (
      '<div class="card gauge-wrap">' +
      '  <div class="gauge-svg-box">' +
      '    <svg viewBox="0 0 220 220" width="220" height="220" style="overflow:visible">' +
      '      <circle cx="110" cy="110" r="' + r + '" fill="none" stroke="#1e293b" stroke-width="16" stroke-linecap="round" stroke-dasharray="' + arcLen + ' ' + circ + '" transform="rotate(150 110 110)" />' +
      '      <circle cx="110" cy="110" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="16" stroke-linecap="round" stroke-dasharray="' + arcLen + ' ' + circ + '" stroke-dashoffset="' + dashOffset + '" transform="rotate(150 110 110)" />' +
      '    </svg>' +
      '    <div class="gauge-center">' +
      '      <span class="xs muted" style="text-transform:uppercase;letter-spacing:0.06em;font-weight:700">Taux estimé</span>' +
      '      <div style="margin-top:4px;display:flex;align-items:baseline;gap:4px"><span class="gauge-value" style="color:' + color + '">' + EC.fmtNum(bac, 2) + '</span><span style="font-size:15px;font-weight:700;color:#94a3b8">g/L</span></div>' +
      trendHtml +
      '    </div>' +
      '  </div>' +
      '  <span class="status-pill" style="color:' + color + ';background:' + badgeBg + ';border-color:' + badgeBorder + '">' + statusText + '</span>' +
      '</div>'
    );
  };

  ui.renderEvolutionChartHtml = function (points, now, windowHours, inspectedPoint) {
    var w = 360, h = 190, padL = 34, padR = 12, padT = 16, padB = 26, plotW = w - padL - padR, plotH = h - padT - padB;
    var minTs = points.length ? points[0].timestamp : now - 3600000;
    var maxTs = points.length ? points[points.length - 1].timestamp : now + 3600000;
    var spanTs = Math.max(1, maxTs - minTs);
    var maxBac = 0.6;
    points.forEach(function (p) { if (p.bac > maxBac) maxBac = p.bac; });
    var yMax = Math.ceil((maxBac + 0.1) * 10) / 10;
    function xOf(ts) { return padL + ((ts - minTs) / spanTs) * plotW; }
    function yOf(val) { return padT + (1 - Math.min(1, Math.max(0, val / yMax))) * plotH; }

    var pastPath = '', futurePath = '';
    points.forEach(function (p) {
      var x = xOf(p.timestamp).toFixed(1), y = yOf(p.bac).toFixed(1);
      if (p.timestamp <= now) pastPath += (pastPath ? ' L ' : 'M ') + x + ' ' + y;
      if (p.timestamp >= now) futurePath += (futurePath ? ' L ' : 'M ') + x + ' ' + y;
    });
    var nowVal = 0;
    if (points.length) {
      var closest = points[0], best = Infinity;
      points.forEach(function (p) { var d = Math.abs(p.timestamp - now); if (d < best) { best = d; closest = p; } });
      nowVal = closest.bac;
    }
    var nowX = xOf(now).toFixed(1), nowY = yOf(nowVal).toFixed(1);
    if (pastPath) pastPath += ' L ' + nowX + ' ' + nowY;
    if (futurePath) futurePath = 'M ' + nowX + ' ' + nowY + ' ' + futurePath.replace(/^M /, 'L ');

    var gridHtml = '', xTicksHtml = '';
    [0, yMax / 2, yMax].forEach(function (val) {
      var y = yOf(val).toFixed(1);
      gridHtml += '<line x1="' + padL + '" y1="' + y + '" x2="' + (w - padR) + '" y2="' + y + '" stroke="#1e293b" stroke-dasharray="3 3" /><text x="' + (padL - 5) + '" y="' + (Number(y) + 3) + '" text-anchor="end" fill="#94a3b8" font-size="9.5">' + val.toFixed(1) + '</text>';
    });
    for (var i = 0; i <= 4; i++) {
      var ts = minTs + (spanTs * i) / 4, x = xOf(ts).toFixed(1);
      var lbl = windowHours >= 48 ? new Date(ts).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) + ' ' + EC.formatTime(ts) : EC.formatTime(ts);
      xTicksHtml += '<text x="' + x + '" y="' + (h - 6) + '" text-anchor="' + (i === 0 ? 'start' : i === 4 ? 'end' : 'middle') + '" fill="#94a3b8" font-size="9">' + lbl + '</text>';
    }

    var inspectedHtml = '';
    if (inspectedPoint) {
      var ix = xOf(inspectedPoint.timestamp).toFixed(1), iy = yOf(inspectedPoint.bac).toFixed(1);
      inspectedHtml = '<line x1="' + ix + '" y1="' + padT + '" x2="' + ix + '" y2="' + (padT + plotH) + '" stroke="#94a3b8" stroke-dasharray="2 2" /><circle cx="' + ix + '" cy="' + iy + '" r="4.5" fill="#fff" stroke="#10b981" stroke-width="2" />';
    }
    var windowBtns = [12, 24, 48, 72].map(function (hrs) {
      return '<button type="button" data-window="' + hrs + '" class="' + (windowHours === hrs ? 'active' : '') + '">' + hrs + 'h</button>';
    }).join('');

    return (
      '<div class="card">' +
      '  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px">' +
      '    <div><h3>Évolution & projection</h3><p class="xs muted">Touchez la courbe pour lire une heure</p></div>' +
      '    <div class="segmented">' + windowBtns + '</div>' +
      '  </div>' +
      (inspectedPoint ? '<div class="xs" style="margin-bottom:6px;padding:6px 10px;border-radius:10px;background:#020617;border:1px solid #334155;display:flex;justify-content:space-between"><span>' + EC.formatShortDateTime(inspectedPoint.timestamp) + '</span><strong style="color:#fff">' + EC.fmtNum(inspectedPoint.bac, 2) + ' g/L</strong></div>' : '') +
      '  <svg id="evolution-svg" viewBox="0 0 ' + w + ' ' + h + '" style="width:100%;height:auto;display:block;touch-action:pan-y">' +
      gridHtml + xTicksHtml +
      '    <line x1="' + padL + '" y1="' + yOf(0.2).toFixed(1) + '" x2="' + (w - padR) + '" y2="' + yOf(0.2).toFixed(1) + '" stroke="#f59e0b" stroke-dasharray="4 4" stroke-opacity="0.75" />' +
      '    <line x1="' + padL + '" y1="' + yOf(0.5).toFixed(1) + '" x2="' + (w - padR) + '" y2="' + yOf(0.5).toFixed(1) + '" stroke="#ef4444" stroke-dasharray="4 4" stroke-opacity="0.85" />' +
      '    <line x1="' + nowX + '" y1="' + padT + '" x2="' + nowX + '" y2="' + (padT + plotH) + '" stroke="#38bdf8" stroke-width="1.5" />' +
      '    <text x="' + (Number(nowX) + 4) + '" y="' + (padT + 10) + '" fill="#38bdf8" font-size="9.5" font-weight="700">Maint.</text>' +
      (pastPath ? '<path d="' + pastPath + '" fill="none" stroke="#10b981" stroke-width="2.6" stroke-linecap="round" />' : '') +
      (futurePath ? '<path d="' + futurePath + '" fill="none" stroke="#38bdf8" stroke-width="2.6" stroke-dasharray="5 5" stroke-linecap="round" />' : '') +
      inspectedHtml +
      '  </svg>' +
      '  <div class="xs muted" style="display:flex;justify-content:center;gap:14px;margin-top:8px;flex-wrap:wrap">' +
      '    <span><span style="color:#10b981">━━</span> Passé</span><span><span style="color:#38bdf8">┅┅</span> Projection</span>' +
      '    <span><span style="color:#f59e0b">┈</span> 0,20 g/L</span><span><span style="color:#ef4444">┈</span> 0,50 g/L</span>' +
      '  </div>' +
      '</div>'
    );
  };

  ui.renderWeeklyBarsSvg = function (weeklyStats) {
    var w = 360, h = 175, padL = 28, padR = 10, padT = 18, padB = 28, plotW = w - padL - padR, plotH = h - padT - padB;
    var maxVal = 12;
    weeklyStats.forEach(function (wk) { if (wk.standardDrinks > maxVal) maxVal = wk.standardDrinks + 2; });
    var yMax = Math.ceil(maxVal / 2) * 2, yRef10 = padT + (1 - 10 / yMax) * plotH;
    var slotW = plotW / weeklyStats.length, barW = Math.min(34, slotW * 0.56);
    var barsHtml = '';
    weeklyStats.forEach(function (wk, idx) {
      var barH = (wk.standardDrinks / yMax) * plotH, x = padL + idx * slotW + (slotW - barW) / 2, y = padT + plotH - barH;
      barsHtml += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + Math.max(2, barH).toFixed(1) + '" rx="6" fill="' + (wk.standardDrinks > 10 ? '#f59e0b' : '#10b981') + '" />' +
        '<text x="' + (x + barW / 2).toFixed(1) + '" y="' + (y - 4).toFixed(1) + '" text-anchor="middle" fill="#e2e8f0" font-size="9.5" font-weight="700">' + EC.fmtNum(wk.standardDrinks, 1) + '</text>' +
        '<text x="' + (x + barW / 2).toFixed(1) + '" y="' + (h - 7) + '" text-anchor="middle" fill="#94a3b8" font-size="9">' + wk.label.replace('Sem. ', '') + '</text>';
    });
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" style="width:100%;height:auto;display:block"><line x1="' + padL + '" y1="' + (padT + plotH) + '" x2="' + (w - padR) + '" y2="' + (padT + plotH) + '" stroke="#334155" /><line x1="' + padL + '" y1="' + yRef10.toFixed(1) + '" x2="' + (w - padR) + '" y2="' + yRef10.toFixed(1) + '" stroke="#f59e0b" stroke-dasharray="4 4" /><text x="' + (padL - 4) + '" y="' + (yRef10 + 3).toFixed(1) + '" text-anchor="end" fill="#f59e0b" font-size="9">10</text>' + barsHtml + '</svg>';
  };

  ui.renderBannersHtml = function (summary) {
    var html = '<div class="disclaimer-strip"><span>ℹ️</span><span>Estimations théoriques uniquement — ne jamais utiliser pour décider de conduire.</span></div>';
    if (summary.currentBac > EC.DANGER_HEALTH_LIMIT || summary.willExceed20) {
      html += '<div class="alert-danger"><p style="font-size:13px;font-weight:800;color:#fca5a5;margin-bottom:4px">⚠️ RISQUE SANITAIRE GRAVE (&gt; 2,00 g/L)</p><p class="small" style="line-height:1.4;margin-bottom:10px">Danger de coma éthylique ou de détresse respiratoire. Ne reste pas seul(e) et mets-toi en sécurité.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><a href="tel:15" class="btn btn-danger btn-sm">📞 Appeler le 15</a><a href="tel:112" class="btn btn-ghost btn-sm" style="border-color:rgba(248,113,113,0.5)">📞 112 (Urgences)</a></div></div>';
    }
    if (summary.currentBac > EC.LEGAL_LIMIT_GENERAL || summary.willExceed05) {
      var msg = summary.currentBac <= EC.LEGAL_LIMIT_GENERAL ? 'Le taux estimé va dépasser 0,50 g/L avec l’alcool déjà consommé. ' : 'Le seuil légal de 0,50 g/L est dépassé. ';
      html += '<div class="alert-warning"><p style="font-size:14px;font-weight:800;color:#fdba74;margin-bottom:3px">🚗 Ne prends pas le volant</p><p class="small" style="line-height:1.4">' + msg + 'Appelle un proche pour rentrer, prends un taxi/VTC ou dors sur place.</p></div>';
    }
    return html;
  };

  ui.renderDashboardHtml = function (state, analysis) {
    var s = analysis.summary;
    return (
      ui.renderGaugeHtml(s) +
      '<div class="action-grid">' +
      '  <button type="button" data-action="open-drink" class="btn btn-primary">＋ Boisson</button>' +
      '  <button type="button" data-action="open-meal" class="btn btn-secondary">🍽️ Repas</button>' +
      '</div>' +
      '<section class="card">' +
      '  <h2 style="margin-bottom:10px;font-size:15px">⏱️ Prochaines échéances estimées</h2>' +
      '  <div class="grid-2">' +
      '    <div class="inner-box"><p class="xs muted">Pic estimé</p><p style="font-size:15px;font-weight:800;margin-top:3px">' + (s.hasActiveSession ? EC.fmtNum(s.activePeakBac, 2) + ' g/L' : '0,00 g/L') + '</p><p class="xs muted" style="margin-top:2px">' + (s.activePeakTime ? 'à ' + EC.formatTime(s.activePeakTime) : '—') + '</p></div>' +
      '    <div class="inner-box"><p class="xs muted">Retour à 0,00 g/L</p><p style="font-size:14px;font-weight:800;color:#34d399;margin-top:4px">' + (s.timeToZero ? EC.formatFutureTarget(s.timeToZero, state.now) : 'Déjà à 0,00') + '</p></div>' +
      '    <div class="inner-box"><p class="xs muted">Sous 0,50 g/L (légal)</p><p style="font-size:14px;font-weight:800;margin-top:4px;color:' + (s.timeBelow05 ? '#fca5a5' : '#34d399') + '">' + (s.timeBelow05 ? EC.formatFutureTarget(s.timeBelow05, state.now) : 'Sous le seuil') + '</p></div>' +
      '    <div class="inner-box"><p class="xs muted">Sous 0,20 g/L (probatoire)</p><p style="font-size:14px;font-weight:800;margin-top:4px;color:' + (s.timeBelow02 ? '#fcd34d' : '#34d399') + '">' + (s.timeBelow02 ? EC.formatFutureTarget(s.timeBelow02, state.now) : 'Sous le seuil') + '</p></div>' +
      '  </div>' +
      '</section>' +
      ui.renderEvolutionChartHtml(analysis.chartPoints, state.now, state.chartWindow, state.inspectedPoint)
    );
  };

  ui.renderHistoryHtml = function (days) {
    if (days.length === 0) {
      return '<div class="card" style="text-align:center;padding:40px 20px"><div style="font-size:34px;margin-bottom:8px">📅</div><h2>Aucune entrée enregistrée</h2><p class="small muted" style="margin-top:6px">Appuyez sur « ＋ Boisson » ou « Repas » depuis l’accueil.</p></div>';
    }
    var html = '<div style="padding:0 2px"><h2>Historique par soirée / jour</h2><p class="xs muted" style="margin-top:3px">Les verres pris jusqu’à 06h00 restent regroupés avec la soirée.</p></div>';
    days.forEach(function (day) {
      var items = [];
      day.drinks.forEach(function (d) { items.push({ kind: 'drink', ts: d.timestamp, item: d }); });
      day.meals.forEach(function (m) { items.push({ kind: 'meal', ts: m.timestamp, item: m }); });
      items.sort(function (a, b) { return b.ts - a.ts; });
      var peakColor = day.peakBac > 0.5 ? '#fca5a5' : day.peakBac >= 0.2 ? '#fcd34d' : '#34d399';
      var itemsHtml = '';
      items.forEach(function (entry) {
        if (entry.kind === 'drink') {
          var d = entry.item;
          itemsHtml += '<div class="inner-box" style="display:flex;align-items:center;justify-content:space-between;gap:8px"><div style="min-width:0"><p style="font-size:14px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">🍷 ' + EC.esc(d.name) + '</p><p class="xs muted" style="margin-top:2px">' + EC.formatTime(d.timestamp) + ' • ' + d.volumeCl + ' cl (' + d.abv + ' %) • ' + EC.fmtNum(d.pureAlcoholGrams, 1) + ' g</p></div><div style="display:flex;gap:6px;flex-shrink:0"><button type="button" data-action="edit-drink" data-id="' + EC.esc(d.id) + '" class="btn btn-ghost btn-sm" aria-label="Modifier">✏️</button><button type="button" data-action="delete-drink" data-id="' + EC.esc(d.id) + '" class="btn btn-danger-outline btn-sm" aria-label="Supprimer">🗑️</button></div></div>';
        } else {
          var m = entry.item, mCfg = EC.MEAL_PHARMACOKINETICS[m.type] || EC.MEAL_PHARMACOKINETICS.full;
          itemsHtml += '<div class="inner-box" style="display:flex;align-items:center;justify-content:space-between;gap:8px"><div style="min-width:0"><p style="font-size:14px;font-weight:700">' + mCfg.emoji + ' ' + EC.esc(mCfg.label) + '</p><p class="xs muted" style="margin-top:2px">' + EC.formatTime(m.timestamp) + '</p></div><div style="display:flex;gap:6px;flex-shrink:0"><button type="button" data-action="edit-meal" data-id="' + EC.esc(m.id) + '" class="btn btn-ghost btn-sm" aria-label="Modifier">✏️</button><button type="button" data-action="delete-meal" data-id="' + EC.esc(m.id) + '" class="btn btn-danger-outline btn-sm" aria-label="Supprimer">🗑️</button></div></div>';
        }
      });
      html += '<section class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding-bottom:10px;margin-bottom:10px;border-bottom:1px solid #1e293b"><h3>' + EC.esc(day.label) + '</h3><span class="xs" style="font-weight:800;color:' + peakColor + '">Pic : ' + EC.fmtNum(day.peakBac, 2) + ' g/L</span></div><div class="grid-2" style="margin-bottom:10px"><div class="inner-box"><p class="xs muted">Alcool pur total</p><p style="font-size:15px;font-weight:800;margin-top:2px">' + EC.fmtNum(day.totalGrams, 1) + ' g</p></div><div class="inner-box"><p class="xs muted">Verres standards</p><p style="font-size:15px;font-weight:800;color:#34d399;margin-top:2px">' + EC.fmtNum(day.standardDrinks, 1) + '</p></div></div><div style="display:flex;flex-direction:column;gap:8px">' + itemsHtml + '</div></section>';
    });
    return html;
  };

  ui.renderStatsHtml = function (weeklyStats) {
    var cur = weeklyStats[weeklyStats.length - 1], rows = '';
    weeklyStats.slice().reverse().forEach(function (w) {
      rows += '<div class="inner-box" style="display:flex;justify-content:space-between;align-items:center"><div><p class="small" style="font-weight:700">' + EC.esc(w.label) + (w.isCurrentWeek ? ' (en cours)' : '') + '</p><p class="xs muted">' + w.alcoholFreeDays + ' / ' + w.totalTrackedDays + ' jours sans alcool</p></div><div style="text-align:right"><p class="small" style="font-weight:800;color:#34d399">' + EC.fmtNum(w.standardDrinks, 1) + ' verres</p><p class="xs muted">' + Math.round(w.totalGrams) + ' g</p></div></div>';
    });
    return '<div style="padding:0 2px"><h2>Statistiques hebdomadaires</h2><p class="xs muted" style="margin-top:3px">Repères Santé publique France : max 10 verres/semaine et des jours sans alcool.</p></div><div class="grid-2"><div class="card"><p class="xs muted">Cette semaine</p><p style="font-size:26px;font-weight:900;margin-top:4px">' + EC.fmtNum(cur.standardDrinks, 1) + '</p><p class="xs muted">verres standards</p></div><div class="card"><p class="xs muted">Jours sans alcool</p><p style="font-size:26px;font-weight:900;margin-top:4px">' + cur.alcoholFreeDays + ' <span class="small muted">/ ' + cur.totalTrackedDays + ' j</span></p><p class="xs muted">depuis lundi</p></div></div><div class="card"><h3 style="margin-bottom:4px">Verres standards par semaine</h3><p class="xs muted" style="margin-bottom:10px">Ligne orange : repère de 10 verres / semaine</p>' + ui.renderWeeklyBarsSvg(weeklyStats) + '</div><div class="card"><h3 style="margin-bottom:10px">Détail des 6 dernières semaines</h3><div style="display:flex;flex-direction:column;gap:8px">' + rows + '</div></div>';
  };

  ui.renderLiverSelectorHtml = function (currentLevel, targetAttr) {
    var curCfg = EC.LIVER_LEVELS[currentLevel] || EC.LIVER_LEVELS[3];
    var buttons = [1, 2, 3, 4, 5].map(function (lvl) {
      return '<button type="button" ' + targetAttr + '="' + lvl + '" class="level-btn ' + (currentLevel === lvl ? 'active' : '') + '"><span style="font-size:17px;font-weight:900">' + lvl + '</span><span style="font-size:9.5px">' + EC.fmtNum(EC.LIVER_LEVELS[lvl].rate, 2) + '</span></button>';
    }).join('');
    return '<div class="inner-box"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><span class="xs" style="font-weight:700">Entraînement du foie (1 à 5)</span><span style="font-size:12.5px;font-weight:800;color:#34d399">' + curCfg.label + '</span></div><div class="grid-5">' + buttons + '</div><p class="xs muted" style="margin-top:8px;line-height:1.35">' + curCfg.desc + '</p><p class="xs" style="margin-top:6px;color:#fcd34d;line-height:1.35">⚠️ Tenir l’alcool dans la tête ne diminue pas le taux dans le sang : ce réglage ajuste uniquement la vitesse de nettoyage du foie après coup.</p></div>';
  };

  ui.renderProfileAboutHtml = function (state) {
    var pd = state.profileDraft, wid = EC.calculateWidmarkFactor(pd);
    return (
      '<form id="profile-form" class="card" style="display:flex;flex-direction:column;gap:12px">' +
      '  <h2>Profil & Paramètres</h2>' +
      '  <div class="grid-2"><button type="button" data-profile-sex="male" class="choice-btn ' + (pd.sex === 'male' ? 'active' : '') + '" style="justify-content:center;font-weight:700">Homme</button><button type="button" data-profile-sex="female" class="choice-btn ' + (pd.sex === 'female' ? 'active' : '') + '" style="justify-content:center;font-weight:700">Femme</button></div>' +
      '  <div class="grid-3"><div><label class="field-label">Âge (ans)</label><input id="p-age" type="number" inputmode="numeric" min="18" max="110" value="' + pd.age + '" /></div><div><label class="field-label">Poids (kg)</label><input id="p-weight" type="number" inputmode="decimal" step="0.5" min="35" max="250" value="' + pd.weightKg + '" /></div><div><label class="field-label">Taille (cm)</label><input id="p-height" type="number" inputmode="numeric" min="120" max="230" value="' + pd.heightCm + '" /></div></div>' +
      ui.renderLiverSelectorHtml(pd.liverLevel || 3, 'data-profile-liver') +
      '  <div class="grid-2"><div class="inner-box"><p class="xs muted">Eau corporelle (Watson)</p><p id="preview-tbw" style="font-size:14px;font-weight:800;margin-top:3px">' + EC.fmtNum(wid.tbw, 1) + ' L</p></div><div class="inner-box"><p class="xs muted">Facteur Widmark (r)</p><p id="preview-r" style="font-size:14px;font-weight:800;margin-top:3px">' + EC.fmtNum(wid.widmarkR, 3) + ' L/kg</p></div></div>' +
      '  <button type="submit" class="btn btn-primary">' + (state.profileSavedBanner ? '✔ Profil enregistré !' : 'Enregistrer le profil') + '</button>' +
      '</form>' +
      '<button type="button" data-action="share-app" class="btn btn-sky">📤 Partager l’application à mes amis</button>' +
      '<section class="card" style="display:flex;flex-direction:column;gap:10px">' +
      '  <h2>📘 À propos & Formules</h2>' +
      '  <div class="inner-box"><p class="small" style="font-weight:700;margin-bottom:4px">1. Alcool pur & verres standards</p><p class="mono-box">Alcool (g) = Volume (ml) × Degré (%) × 0,789 / 100</p><p class="xs muted" style="margin-top:4px">1 verre standard en France = 10 g d’alcool pur.</p></div>' +
      '  <div class="inner-box"><p class="small" style="font-weight:700;margin-bottom:4px">2. Eau corporelle totale (Watson)</p><p class="mono-box">Homme : TBW = 2,447 − 0,09516×âge + 0,1074×taille(cm) + 0,3362×poids(kg)</p><p class="mono-box">Femme : TBW = −2,097 + 0,1069×taille(cm) + 0,2466×poids(kg)</p></div>' +
      '  <div class="inner-box"><p class="small" style="font-weight:700;margin-bottom:4px">3. Diffusion de Widmark & absorption</p><p class="mono-box">Vd (L) = TBW / f_eau_sang (0,823 H / 0,839 F) • r = Vd / poids(kg)</p><p class="xs muted" style="margin-top:4px">Absorption progressive (Erlang-2 selon le repas) + élimination linéaire selon le niveau du foie (1 à 5).</p></div>' +
      '</section>' +
      '<section class="card" style="border-color:rgba(56,189,248,0.35);background:rgba(8,47,73,0.28);display:flex;flex-direction:column;gap:10px">' +
      '  <h3>📞 Besoin d’écoute ou d’aide ?</h3><p class="small" style="color:#e2e8f0"><strong>Alcool Info Service</strong> : 7j/7 de 8h à 2h, appel anonyme et non surtaxé.</p>' +
      '  <div style="display:flex;gap:8px;flex-wrap:wrap"><a href="tel:0980980930" class="btn btn-sky btn-sm">📞 0 980 980 930</a><a href="https://www.alcool-info-service.fr" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm">🌐 alcool-info-service.fr</a></div>' +
      '</section>' +
      '<button type="button" data-action="review-disclaimer" class="btn btn-ghost">Revoir l’avertissement initial</button>' +
      (!state.confirmClear
        ? '<button type="button" data-action="ask-clear" class="btn btn-danger-outline">Effacer tout l’historique local</button>'
        : '<div class="grid-2"><button type="button" data-action="confirm-clear" class="btn btn-danger">Confirmer</button><button type="button" data-action="cancel-clear" class="btn btn-ghost">Annuler</button></div>')
    );
  };

  ui.renderOnboardingModal = function (state) {
    if (!state.onboardingOpen) return '';
    if (state.onboardingStep === 'warning') {
      return '<div class="modal-backdrop"><div class="modal-sheet" style="display:flex;flex-direction:column;gap:14px"><h2>⚠️ Avertissement important</h2><div class="alert-warning" style="font-size:13px;line-height:1.45"><p style="font-weight:800;color:#fcd34d;margin-bottom:6px">Estimations théoriques uniquement.</p><p style="margin-bottom:6px">La réalité varie selon chaque personne (métabolisme, médicaments, fatigue, hydratation, foie...).</p><p style="font-weight:800;color:#fca5a5">Ne vous servez JAMAIS de cette application pour décider si vous pouvez conduire.</p></div><div class="inner-box small" style="display:flex;flex-direction:column;gap:6px"><p>🔒 <strong>100 % privé :</strong> vos données restent uniquement sur votre téléphone.</p><p>📞 <strong>Alcool Info Service :</strong> 0 980 980 930 • Urgences : <strong>15 / 112</strong></p></div><button type="button" data-action="onboard-next" class="btn btn-primary">J’ai compris, continuer</button></div></div>';
    }
    var od = state.onboardingDraft;
    return (
      '<div class="modal-backdrop"><form id="onboarding-profile-form" class="modal-sheet" style="display:flex;flex-direction:column;gap:12px">' +
      '  <h2>👤 Votre profil</h2><p class="small muted">Enregistré une seule fois sur votre téléphone.</p>' +
      '  <div class="grid-2"><button type="button" data-onboard-sex="male" class="choice-btn ' + (od.sex === 'male' ? 'active' : '') + '" style="justify-content:center;font-weight:700">Homme</button><button type="button" data-onboard-sex="female" class="choice-btn ' + (od.sex === 'female' ? 'active' : '') + '" style="justify-content:center;font-weight:700">Femme</button></div>' +
      '  <div class="grid-3"><div><label class="field-label">Âge</label><input id="ob-age" type="number" inputmode="numeric" min="18" max="110" required value="' + od.age + '" /></div><div><label class="field-label">Poids (kg)</label><input id="ob-weight" type="number" inputmode="decimal" step="0.5" min="35" max="250" required value="' + od.weightKg + '" /></div><div><label class="field-label">Taille (cm)</label><input id="ob-height" type="number" inputmode="numeric" min="120" max="230" required value="' + od.heightCm + '" /></div></div>' +
      ui.renderLiverSelectorHtml(od.liverLevel || 3, 'data-onboard-liver') +
      '  <button type="submit" class="btn btn-primary">Enregistrer et démarrer</button>' +
      '</form></div>'
    );
  };

  ui.renderDrinkModal = function (state) {
    var m = state.modal;
    if (!m || m.kind !== 'drink') return '';
    var customPresetsHtml = state.customPresets.map(function (p) {
      var active = !m.isCustom && m.presetId === p.id;
      return '<div class="custom-chip-wrap"><button type="button" data-preset="' + EC.esc(p.id) + '" class="choice-btn ' + (active ? 'active' : '') + '" style="padding-right:28px"><span style="font-size:19px">🥃</span><div style="min-width:0"><p class="xs" style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + EC.esc(p.name) + '</p><p style="font-size:10.5px" class="muted">' + p.cl + ' cl • ' + p.abv + ' %</p></div></button><button type="button" data-delete-custom="' + EC.esc(p.id) + '" class="custom-chip-del" aria-label="Supprimer">✕</button></div>';
    }).join('');
    var presetsHtml = EC.DRINK_PRESETS.map(function (p) {
      var active = !m.isCustom && m.presetId === p.id;
      return '<button type="button" data-preset="' + p.id + '" class="choice-btn ' + (active ? 'active' : '') + '"><span style="font-size:20px">' + p.emoji + '</span><div style="min-width:0"><p class="xs" style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + EC.esc(p.name) + '</p><p style="font-size:10.5px" class="muted">' + p.cl + ' cl • ' + p.abv + ' %</p></div></button>';
    }).join('');
    var g = EC.calculatePureAlcoholGrams(m.volumeCl, m.abv), std = EC.calculateStandardDrinks(g);
    return (
      '<div class="modal-backdrop"><form id="drink-form" class="modal-sheet" style="display:flex;flex-direction:column;gap:12px">' +
      '  <div style="display:flex;justify-content:space-between;align-items:center"><h2>' + (m.editId ? 'Modifier la boisson' : 'Ajouter une boisson') + '</h2><button type="button" data-action="close-modal" class="btn btn-ghost btn-sm">✕</button></div>' +
      '  <button type="button" data-preset="custom" class="btn ' + (m.isCustom ? 'btn-sky' : 'btn-secondary') + ' btn-sm" style="min-height:46px;width:100%">✨ ＋ Ajouter un autre alcool (nom &amp; taux)</button>' +
      (m.isCustom
        ? '<div class="inner-box" style="display:flex;flex-direction:column;gap:10px;border-color:rgba(56,189,248,0.45)"><div><label class="field-label">Nom de l’alcool / boisson</label><input id="d-name" type="text" required placeholder="Ex : Rhum arrangé, Pastis, IPA..." value="' + EC.esc(m.name) + '" /></div><label style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:#cbd5e1;cursor:pointer"><input id="d-save-preset" type="checkbox" ' + (m.saveAsPreset ? 'checked' : '') + ' style="width:18px;height:18px;accent-color:#38bdf8" /> Mémoriser dans mes boissons rapides</label></div>'
        : '') +
      '  <div class="grid-2">' + customPresetsHtml + presetsHtml + '</div>' +
      '  <div class="grid-2"><div><label class="field-label">Volume (cl)</label><input id="d-vol" type="number" inputmode="decimal" step="0.5" min="0.5" max="300" required value="' + m.volumeCl + '" /></div><div><label class="field-label">Degré (% vol.)</label><input id="d-abv" type="number" inputmode="decimal" step="0.1" min="0.1" max="96" required value="' + m.abv + '" /></div></div>' +
      '  <div><label class="field-label">Date et heure</label><input id="d-dt" type="datetime-local" required value="' + m.dateTimeStr + '" /></div>' +
      '  <div class="inner-box" style="display:flex;justify-content:space-between;align-items:center"><div><p class="xs muted">Alcool pur</p><p id="drink-preview-grams" style="font-size:16px;font-weight:800">' + EC.fmtNum(g, 1) + ' g</p></div><div style="text-align:right"><p class="xs muted">Verres standards (10 g)</p><p id="drink-preview-std" style="font-size:16px;font-weight:800;color:#34d399">' + EC.fmtNum(std, 1) + ' verre(s)</p></div></div>' +
      '  <button type="submit" class="btn btn-primary">' + (m.editId ? 'Enregistrer' : 'Ajouter cette boisson') + '</button>' +
      '</form></div>'
    );
  };

  ui.renderMealModal = function (state) {
    var m = state.modal;
    if (!m || m.kind !== 'meal') return '';
    var optionsHtml = ['fasting', 'snack', 'full', 'fatty'].map(function (t) {
      var cfg = EC.MEAL_PHARMACOKINETICS[t];
      return '<button type="button" data-meal-type="' + t + '" class="choice-btn ' + (m.type === t ? 'active-sky' : '') + '"><span style="font-size:24px">' + cfg.emoji + '</span><div><p class="small" style="font-weight:800">' + cfg.label + '</p><p class="xs muted">' + cfg.desc + '</p></div></button>';
    }).join('');
    return '<div class="modal-backdrop"><form id="meal-form" class="modal-sheet" style="display:flex;flex-direction:column;gap:12px"><div style="display:flex;justify-content:space-between;align-items:center"><h2>' + (m.editId ? 'Modifier le repas' : 'Ajouter un repas') + '</h2><button type="button" data-action="close-modal" class="btn btn-ghost btn-sm">✕</button></div><div style="display:flex;flex-direction:column;gap:8px">' + optionsHtml + '</div><div><label class="field-label">Date et heure du repas</label><input id="m-dt" type="datetime-local" required value="' + m.dateTimeStr + '" /></div><button type="submit" class="btn btn-sky">' + (m.editId ? 'Enregistrer' : 'Valider le repas') + '</button></form></div>';
  };

  ui.renderShareModal = function (state, url) {
    var m = state.modal;
    if (!m || m.kind !== 'share') return '';
    var waHref = 'https://wa.me/?text=' + encodeURIComponent("Voici ÉthyloCalc, une appli gratuite pour estimer son taux d'alcoolémie : " + url);
    return '<div class="modal-backdrop"><div class="modal-sheet" style="display:flex;flex-direction:column;gap:12px"><div style="display:flex;justify-content:space-between;align-items:center"><h2>📤 Partager l’application</h2><button type="button" data-action="close-modal" class="btn btn-ghost btn-sm">✕</button></div><p class="small muted">Vos amis n’ont rien à installer : ils ouvrent simplement le lien sur Android ou iPhone.</p><div class="inner-box mono-box" style="word-break:break-all">' + EC.esc(url) + '</div><a href="' + waHref + '" target="_blank" rel="noopener noreferrer" class="btn btn-primary">💬 Envoyer sur WhatsApp</a><button type="button" data-action="copy-share-link" class="btn btn-secondary">' + (state.linkCopied ? '✔ Lien copié !' : '📋 Copier le lien (Messenger / SMS)') + '</button></div></div>';
  };
})(window);
