window.NKDateRangePicker = (() => {
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const FULL_MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  function toLocalIso(year, monthIdx, day) {
    return `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  function parseLocalIso(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
    const [y, m, d] = iso.split('-').map(Number);
    return { y, m: m - 1, d };
  }

  function todayLocalIso() {
    const now = new Date();
    return toLocalIso(now.getFullYear(), now.getMonth(), now.getDate());
  }

  function addDaysLocal(iso, delta) {
    const p = parseLocalIso(iso);
    if (!p) return todayLocalIso();
    const dt = new Date(p.y, p.m, p.d + delta);
    return toLocalIso(dt.getFullYear(), dt.getMonth(), dt.getDate());
  }

  function formatReadable(iso) {
    const p = parseLocalIso(iso);
    if (!p) return 'Select date';
    return `${String(p.d).padStart(2, '0')} ${MONTHS[p.m]} ${p.y}`;
  }

  function diffDaysInclusive(startIso, endIso) {
    const s = parseLocalIso(startIso);
    const e = parseLocalIso(endIso);
    if (!s || !e) return 0;
    const msS = new Date(s.y, s.m, s.d).getTime();
    const msE = new Date(e.y, e.m, e.d).getTime();
    return Math.round((msE - msS) / 86400000) + 1;
  }

  function getPresetRange(key) {
    const today = todayLocalIso();
    const t = parseLocalIso(today);
    if (key === 'today') return { start: today, end: today };
    if (key === 'last7') return { start: addDaysLocal(today, -6), end: today };
    if (key === 'last30') return { start: addDaysLocal(today, -29), end: today };
    if (key === 'this_month') return { start: toLocalIso(t.y, t.m, 1), end: today };
    if (key === 'last_month') {
      const firstThis = new Date(t.y, t.m, 1);
      const lastPrev = new Date(firstThis.getTime() - 86400000);
      return {
        start: toLocalIso(lastPrev.getFullYear(), lastPrev.getMonth(), 1),
        end: toLocalIso(lastPrev.getFullYear(), lastPrev.getMonth(), lastPrev.getDate()),
      };
    }
    return null;
  }

  function detectPreset(start, end) {
    for (const k of ['today', 'last7', 'last30', 'this_month', 'last_month']) {
      const r = getPresetRange(k);
      if (r && r.start === start && r.end === end) return k;
    }
    return 'custom';
  }

  function open({ startDate, endDate, defaultStart = null, defaultEnd = null, onApply, onReset = null } = {}) {
    const today = todayLocalIso();
    const prevStart = startDate || addDaysLocal(today, -29);
    const prevEnd = endDate || today;

    let selStart = prevStart;
    let selEnd = prevEnd;
    let activeField = 'start'; // 'start' | 'end'
    let activePreset = detectPreset(selStart, selEnd);

    const viewAnchor = parseLocalIso(selEnd || selStart || today);
    let viewYear = viewAnchor.y;
    let viewMonth = viewAnchor.m;

    const existing = document.getElementById('nkDrpBackdrop');
    if (existing) existing.remove();

    const backdrop = document.createElement('div');
    backdrop.id = 'nkDrpBackdrop';
    backdrop.className = 'drp-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', 'Select date range');
    document.body.appendChild(backdrop);

    function closeAndCancel() {
      backdrop.classList.remove('open');
      document.removeEventListener('keydown', onKeyDown);
      setTimeout(() => backdrop.remove(), 220);
    }

    function onKeyDown(e) {
      if (e.key === 'Escape') closeAndCancel();
    }
    document.addEventListener('keydown', onKeyDown);

    backdrop.onclick = (e) => {
      if (e.target === backdrop) closeAndCancel();
    };

    if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
      const handler = window.Capacitor.Plugins.App.addListener('backButton', () => {
        closeAndCancel();
        if (handler && handler.remove) handler.remove();
      });
    }

    function renderSheet() {
      const todayParsed = parseLocalIso(today);
      const canGoNext = viewYear < todayParsed.y || (viewYear === todayParsed.y && viewMonth < todayParsed.m);

      const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
      const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

      const cellsHtml = [];
      for (let i = 0; i < firstDayOfWeek; i++) {
        cellsHtml.push('<div class="drp-day-cell"></div>');
      }
      for (let d = 1; d <= daysInMonth; d++) {
        const iso = toLocalIso(viewYear, viewMonth, d);
        const isFuture = iso > today;
        const isStart = selStart && iso === selStart;
        const isEnd = selEnd && iso === selEnd;
        const isSelected = isStart || isEnd;
        const inRange = selStart && selEnd && iso > selStart && iso < selEnd;
        const startHasEnd = isStart && selEnd && selEnd > selStart;
        const endHasStart = isEnd && selStart && selEnd > selStart;

        const cellClasses = [
          'drp-day-cell',
          inRange ? 'in-range' : '',
          startHasEnd ? 'range-start-has-end' : '',
          endHasStart ? 'range-end-has-start' : '',
        ].filter(Boolean).join(' ');

        const btnClasses = [
          'drp-day-btn',
          iso === today ? 'is-today' : '',
          isSelected ? 'is-selected' : '',
        ].filter(Boolean).join(' ');

        cellsHtml.push(`
          <div class="${cellClasses}">
            <button type="button" class="${btnClasses}" data-drp-day="${iso}" ${isFuture ? 'disabled' : ''}>${d}</button>
          </div>
        `);
      }

      const validRange = Boolean(selStart && selEnd && selEnd >= selStart);
      const totalDays = validRange ? diffDaysInclusive(selStart, selEnd) : 0;

      backdrop.innerHTML = `
        <div class="drp-sheet">
          <div class="drp-handle-wrap"><div class="drp-handle"></div></div>
          <div class="drp-header">
            <div class="drp-title-group">
              <div class="drp-cal-badge"><i data-lucide="calendar-days"></i></div>
              <h3 class="drp-title">Select date range</h3>
            </div>
            <button type="button" class="drp-close-btn" id="drpCloseBtn" aria-label="Close">
              <i data-lucide="x"></i>
            </button>
          </div>

          <div class="drp-scroll-body">
            <div class="drp-presets" role="tablist" aria-label="Date presets">
              ${[
                { k: 'today', l: 'Today' },
                { k: 'last7', l: 'Last 7 days' },
                { k: 'last30', l: 'Last 30 days' },
                { k: 'this_month', l: 'This month' },
                { k: 'last_month', l: 'Last month' },
                { k: 'custom', l: 'Custom' },
              ].map((p) => `
                <button type="button" class="drp-preset-pill ${activePreset === p.k ? 'active' : ''}" data-drp-preset="${p.k}">${p.l}</button>
              `).join('')}
            </div>

            <div class="drp-preview-row">
              <button type="button" class="drp-preview-box ${activeField === 'start' ? 'active' : ''}" id="drpPrevStart">
                <div class="drp-preview-lbl">Start Date</div>
                <div class="drp-preview-val">${formatReadable(selStart)}</div>
              </button>
              <div class="drp-preview-arrow"><i data-lucide="arrow-right"></i></div>
              <button type="button" class="drp-preview-box ${activeField === 'end' ? 'active' : ''}" id="drpPrevEnd">
                <div class="drp-preview-lbl">End Date</div>
                <div class="drp-preview-val">${formatReadable(selEnd)}</div>
              </button>
            </div>

            <div class="drp-cal-nav">
              <div class="drp-month-label">${FULL_MONTHS[viewMonth]} ${viewYear}</div>
              <div class="drp-nav-btns">
                <button type="button" class="drp-nav-btn" id="drpPrevMonth" aria-label="Previous month">
                  <i data-lucide="chevron-left"></i>
                </button>
                <button type="button" class="drp-nav-btn" id="drpNextMonth" aria-label="Next month" ${canGoNext ? '' : 'disabled'}>
                  <i data-lucide="chevron-right"></i>
                </button>
              </div>
            </div>

            <div class="drp-weekdays">
              ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((w) => `<div class="drp-weekday">${w}</div>`).join('')}
            </div>

            <div class="drp-days-grid">
              ${cellsHtml.join('')}
            </div>
          </div>

          <div class="drp-footer">
            <div class="drp-summary-line">
              ${validRange
                ? `<strong>${formatReadable(selStart)} → ${formatReadable(selEnd)}</strong> · ${totalDays} day${totalDays === 1 ? '' : 's'}`
                : 'Select start and end dates'}
            </div>
            <div class="drp-footer-actions">
              <button type="button" class="drp-btn-reset" id="drpResetBtn">Reset</button>
              <button type="button" class="drp-btn-apply" id="drpApplyBtn" ${validRange ? '' : 'disabled'}>Apply Date Range</button>
            </div>
          </div>
        </div>
      `;

      backdrop.querySelector('#drpCloseBtn').onclick = closeAndCancel;

      backdrop.querySelector('#drpPrevStart').onclick = () => {
        activeField = 'start';
        renderSheet();
      };
      backdrop.querySelector('#drpPrevEnd').onclick = () => {
        activeField = 'end';
        renderSheet();
      };

      backdrop.querySelectorAll('[data-drp-preset]').forEach((btn) => {
        btn.onclick = () => {
          const k = btn.dataset.drpPreset;
          activePreset = k;
          if (k !== 'custom') {
            const r = getPresetRange(k);
            if (r) {
              selStart = r.start;
              selEnd = r.end;
              const p = parseLocalIso(selEnd);
              viewYear = p.y;
              viewMonth = p.m;
            }
          } else {
            activeField = 'start';
          }
          renderSheet();
        };
      });

      backdrop.querySelector('#drpPrevMonth').onclick = () => {
        viewMonth -= 1;
        if (viewMonth < 0) {
          viewMonth = 11;
          viewYear -= 1;
        }
        renderSheet();
      };

      backdrop.querySelector('#drpNextMonth').onclick = () => {
        if (!canGoNext) return;
        viewMonth += 1;
        if (viewMonth > 11) {
          viewMonth = 0;
          viewYear += 1;
        }
        renderSheet();
      };

      backdrop.querySelectorAll('[data-drp-day]').forEach((btn) => {
        btn.onclick = () => {
          const picked = btn.dataset.drpDay;
          if (activeField === 'start') {
            selStart = picked;
            if (selEnd && selEnd < selStart) selEnd = '';
            activeField = 'end';
          } else {
            if (!selStart || picked < selStart) {
              selStart = picked;
              selEnd = '';
              activeField = 'end';
            } else {
              selEnd = picked;
            }
          }
          activePreset = (selStart && selEnd) ? detectPreset(selStart, selEnd) : 'custom';
          renderSheet();
        };
      });

      backdrop.querySelector('#drpResetBtn').onclick = () => {
        if (onReset) {
          closeAndCancel();
          onReset();
          return;
        }
        selStart = defaultStart || addDaysLocal(today, -29);
        selEnd = defaultEnd || today;
        activePreset = detectPreset(selStart, selEnd);
        activeField = 'start';
        const p = parseLocalIso(selEnd);
        viewYear = p.y;
        viewMonth = p.m;
        renderSheet();
      };

      backdrop.querySelector('#drpApplyBtn').onclick = () => {
        if (!validRange) return;
        const s = selStart;
        const e = selEnd;
        closeAndCancel();
        if (onApply) onApply({ startDate: s, endDate: e, preset: activePreset });
      };

      if (window.NKUtils && window.NKUtils.refreshIcons) NKUtils.refreshIcons();
    }

    renderSheet();
    requestAnimationFrame(() => backdrop.classList.add('open'));
  }

  return { open, formatReadable, toLocalIso, parseLocalIso };
})();
