import { ZONE_LABELS, formatPeso, getCebuTodayString } from './catalog.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

const STATUS_LABELS = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  in_session: 'In Session',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export function initReceptionPortal() {
  const section = document.getElementById('reception');
  if (!section) return null;

  const authWrap = document.getElementById('recAuthWrap');
  const setupCard = document.getElementById('recSetupCard');
  const setupForm = document.getElementById('recSetupForm');
  const setupUser = document.getElementById('recSetupUser');
  const setupPass = document.getElementById('recSetupPass');
  const setupPassConfirm = document.getElementById('recSetupPassConfirm');
  const setupErr = document.getElementById('recSetupError');

  const loginCard = document.getElementById('recLoginCard');
  const loginForm = document.getElementById('recLoginForm');
  const loginUser = document.getElementById('recLoginUser');
  const loginPass = document.getElementById('recLoginPass');
  const loginErr = document.getElementById('recLoginError');

  const deskWrap = document.getElementById('recDeskWrap');
  const wsDot = document.getElementById('recWsDot');
  const wsLabel = document.getElementById('recWsLabel');
  const todayHeading = document.getElementById('recTodayLabel');
  const soundBtn = document.getElementById('recSoundToggle');
  const logoutBtn = document.getElementById('recLogoutBtn');
  const toastEl = document.getElementById('recToast');
  const toastText = document.getElementById('recToastText');
  const toastDismiss = document.getElementById('recToastDismiss');

  const kpiTotal = document.getElementById('kpiTotal');
  const kpiPending = document.getElementById('kpiPending');
  const kpiSession = document.getElementById('kpiSession');
  const kpiRevenue = document.getElementById('kpiRevenue');

  const scopeTabs = Array.from(document.querySelectorAll('.desk-scope-tab'));
  const searchInput = document.getElementById('deskSearch');
  const statusFilter = document.getElementById('deskStatusFilter');
  const modeFilter = document.getElementById('deskModeFilter');
  const listWrap = document.getElementById('deskBookingList');

  // Bearer token stored strictly in JS memory (never localStorage/sessionStorage)
  let authToken = null;
  let currentScope = 'today';
  let cebuToday = getCebuTodayString();
  let bookings = [];
  let knownBookingIds = new Set();
  let initialFetchDone = false;
  let realtimeMode = 'websocket';
  let ws = null;
  let reconnectTimer = null;
  let pollTimer = null;
  let soundEnabled = true;

  function playChime() {
    if (!soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.36);
    } catch {
      // Ignore audio policy block
    }
  }

  soundBtn.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    soundBtn.textContent = soundEnabled ? 'Alert sound: On' : 'Alert sound: Muted';
  });

  toastDismiss.addEventListener('click', () => {
    toastEl.hidden = true;
  });

  async function checkAuthStatus() {
    if (authToken) {
      showDesk();
      return;
    }
    try {
      const res = await fetch('/api/auth/status');
      const data = await res.json();
      cebuToday = data.cebuToday || cebuToday;
      realtimeMode = data.realtime === 'polling' ? 'polling' : 'websocket';
      if (data.needsSetup) {
        setupUser.value = data.username || 'asean';
        setupCard.hidden = false;
        loginCard.hidden = true;
      } else {
        loginUser.value = data.username || 'asean';
        setupCard.hidden = true;
        loginCard.hidden = false;
      }
      authWrap.hidden = false;
      deskWrap.hidden = true;
    } catch {
      loginErr.textContent = 'Unable to connect to reception server.';
      loginErr.hidden = false;
    }
  }

  setupForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    setupErr.hidden = true;
    if (setupPass.value !== setupPassConfirm.value) {
      setupErr.textContent = 'Passwords do not match.';
      setupErr.hidden = false;
      return;
    }
    try {
      const res = await fetch('/api/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: setupUser.value.trim(),
          password: setupPass.value,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Setup failed.');
      authToken = data.token;
      setupPass.value = '';
      setupPassConfirm.value = '';
      showDesk();
    } catch (err) {
      setupErr.textContent = err.message;
      setupErr.hidden = false;
    }
  });

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginErr.hidden = true;
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: loginUser.value.trim(),
          password: loginPass.value,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.needsSetup) {
          checkAuthStatus();
          return;
        }
        throw new Error(data.error || 'Sign-in failed.');
      }
      authToken = data.token;
      loginPass.value = '';
      showDesk();
    } catch (err) {
      loginErr.textContent = err.message;
      loginErr.hidden = false;
    }
  });

  logoutBtn.addEventListener('click', () => {
    authToken = null;
    bookings = [];
    knownBookingIds = new Set();
    initialFetchDone = false;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    if (ws) {
      try { ws.close(); } catch { /* ignore */ }
      ws = null;
    }
    deskWrap.hidden = true;
    authWrap.hidden = false;
    checkAuthStatus();
  });

  async function fetchBookings(notifyNew = false) {
    if (!authToken) return;
    const res = await fetch(`/api/bookings?scope=${encodeURIComponent(currentScope)}`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.status === 401) {
      logoutBtn.click();
      return;
    }
    const data = await res.json();
    cebuToday = data.cebuToday || cebuToday;
    const nextList = Array.isArray(data.bookings) ? data.bookings : [];

    if (notifyNew && initialFetchDone) {
      const newlyArrived = nextList.filter((b) => !knownBookingIds.has(b.id));
      if (newlyArrived.length > 0) {
        const latest = newlyArrived[0];
        playChime();
        toastText.textContent = `New booking ${latest.reference}: ${latest.customerName} · ${latest.treatmentName} (${latest.bookingDate} ${latest.bookingTime})`;
        toastEl.hidden = false;
      }
    }

    nextList.forEach((b) => knownBookingIds.add(b.id));
    initialFetchDone = true;
    bookings = nextList;
    renderDesk();
  }

  function startPollingSync() {
    if (pollTimer) clearInterval(pollTimer);
    wsDot.className = 'live-dot';
    wsLabel.textContent = 'Live sync active (3s)';
    pollTimer = setInterval(() => {
      if (authToken) fetchBookings(true);
    }, 3000);
  }

  function connectReceptionSocket() {
    if (!authToken) return;
    if (realtimeMode === 'polling') {
      startPollingSync();
      return;
    }
    if (ws) {
      try { ws.close(); } catch { /* ignore */ }
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(`${proto}//${window.location.host}/ws`);
    ws = socket;

    wsDot.className = 'live-dot live-dot--warn';
    wsLabel.textContent = 'Connecting live sync...';

    socket.addEventListener('open', () => {
      socket.send(JSON.stringify({ type: 'auth', token: authToken }));
    });

    socket.addEventListener('message', (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'auth:ok') {
          cebuToday = msg.cebuToday || cebuToday;
          wsDot.className = 'live-dot';
          wsLabel.textContent = 'Live sync active';
          fetchBookings(false);
        } else if (msg.type === 'auth:error') {
          logoutBtn.click();
        } else if (msg.type === 'booking:created' && msg.booking) {
          cebuToday = msg.cebuToday || cebuToday;
          const b = msg.booking;
          knownBookingIds.add(b.id);
          if (!bookings.some((item) => item.id === b.id)) {
            const matchesScope =
              currentScope === 'all' ||
              (currentScope === 'today' && b.bookingDate === cebuToday) ||
              (currentScope === 'upcoming' && b.bookingDate >= cebuToday);
            if (matchesScope) {
              bookings.unshift(b);
            }
          }
          playChime();
          toastText.textContent = `New booking ${b.reference}: ${b.customerName} · ${b.treatmentName} (${b.bookingDate} ${b.bookingTime})`;
          toastEl.hidden = false;
          renderDesk();
        } else if (msg.type === 'booking:updated' && msg.booking) {
          const updated = msg.booking;
          const idx = bookings.findIndex((item) => item.id === updated.id);
          if (idx !== -1) {
            bookings[idx] = updated;
          }
          renderDesk();
        }
      } catch {
        // Ignore malformed messages
      }
    });

    socket.addEventListener('close', () => {
      if (!authToken) return;
      wsDot.className = 'live-dot live-dot--warn';
      wsLabel.textContent = 'Reconnecting live sync...';
      reconnectTimer = setTimeout(connectReceptionSocket, 3000);
    });
  }

  function showDesk() {
    authWrap.hidden = true;
    deskWrap.hidden = false;
    todayHeading.textContent = `Cebu date: ${cebuToday}`;
    fetchBookings(false);
    connectReceptionSocket();
  }

  async function updateBooking(id, patch) {
    if (!authToken) return;
    const res = await fetch(`/api/bookings/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(patch),
    });
    if (res.status === 401) {
      logoutBtn.click();
      return;
    }
    const data = await res.json();
    if (res.ok && data.booking) {
      const idx = bookings.findIndex((b) => b.id === id);
      if (idx !== -1) bookings[idx] = data.booking;
      renderDesk();
    }
  }

  function renderDesk() {
    todayHeading.textContent = `Cebu date: ${cebuToday}`;

    // KPIs reflect current view scope
    const activeRows = bookings.filter((b) => b.status !== 'cancelled');
    const pendingCount = bookings.filter((b) => b.status === 'pending').length;
    const inSessionCount = bookings.filter((b) => b.status === 'in_session').length;
    const estRev = activeRows.reduce((sum, b) => {
      const fee = b.confirmedTravelFee !== null && b.confirmedTravelFee !== undefined
        ? Number(b.confirmedTravelFee)
        : (b.estimate?.travelFeeMin || 0);
      return sum + (b.estimate?.serviceTotal || 0) + fee;
    }, 0);

    kpiTotal.textContent = String(bookings.length);
    kpiPending.textContent = String(pendingCount);
    kpiSession.textContent = String(inSessionCount);
    kpiRevenue.textContent = formatPeso(estRev);

    const query = searchInput.value.trim().toLowerCase();
    const statusVal = statusFilter.value;
    const modeVal = modeFilter.value;

    const visible = bookings.filter((b) => {
      if (statusVal !== 'all' && b.status !== statusVal) return false;
      if (modeVal !== 'all' && b.mode !== modeVal) return false;
      if (query) {
        const hay = `${b.reference} ${b.customerName} ${b.phone} ${b.treatmentName} ${b.address}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    listWrap.innerHTML = '';

    if (visible.length === 0) {
      const empty = el('div', 'card-surface');
      empty.appendChild(el('h3', '', currentScope === 'today' ? 'No bookings for today yet' : 'No matching bookings'));
      empty.appendChild(el('p', 'field-hint', 'New bookings submitted by customers appear here immediately in real time.'));
      listWrap.appendChild(empty);
      return;
    }

    visible.forEach((b) => {
      const row = el('article', 'desk-row');

      const top = el('div', 'desk-row-top');
      const left = el('div');
      const title = el('h3', '', `${b.customerName} · ${b.treatmentName}`);
      left.appendChild(title);

      const meta = el('div', 'desk-row-meta tabular');
      meta.appendChild(el('span', '', b.reference));
      meta.appendChild(el('span', '', `${b.bookingDate} at ${b.bookingTime}`));
      meta.appendChild(el('span', '', `${b.durationMins} mins · ${b.guests} ${b.guests === 1 ? 'guest' : 'guests'}`));
      meta.appendChild(el('span', '', b.phone));
      if (b.email) meta.appendChild(el('span', '', b.email));
      left.appendChild(meta);

      const right = el('div');
      right.style.textAlign = 'right';
      const statusBadge = el('div', `status-label status-label--${b.status}`, STATUS_LABELS[b.status] || b.status);
      const priceText = el(
        'div',
        'tabular',
        `${formatPeso(b.estimate?.serviceTotal || 0)} + ${b.confirmedTravelFee !== null ? formatPeso(b.confirmedTravelFee) : (b.mode === 'spa' ? '₱0' : '₱150–₱300 travel')}`
      );
      priceText.style.fontWeight = '600';
      priceText.style.color = 'var(--forest)';
      right.appendChild(statusBadge);
      right.appendChild(priceText);

      top.appendChild(left);
      top.appendChild(right);
      row.appendChild(top);

      const locLine = el(
        'div',
        'desk-row-meta',
        `${b.mode === 'spa' ? 'At Spa' : (b.mode === 'home' ? 'Home Service' : 'Hotel Service')} (${ZONE_LABELS[b.zone] || b.zone}) — ${b.address} · Payment: ${b.paymentMethod}${b.addon ? ` · Offer: ${b.addon}` : ''}${b.notes ? ` · Note: ${b.notes}` : ''}`
      );
      row.appendChild(locLine);

      const controls = el('div', 'desk-row-controls');

      const therapistInput = el('input');
      therapistInput.type = 'text';
      therapistInput.placeholder = 'Assigned therapist';
      therapistInput.value = b.assignedTherapist || '';
      therapistInput.setAttribute('aria-label', `Assigned therapist for ${b.reference}`);

      const travelInput = el('input');
      travelInput.type = 'number';
      travelInput.min = '0';
      travelInput.max = '5000';
      travelInput.placeholder = b.mode === 'spa' ? 'Travel ₱0' : 'Travel fee (₱)';
      travelInput.value = b.confirmedTravelFee !== null && b.confirmedTravelFee !== undefined ? String(b.confirmedTravelFee) : '';
      travelInput.setAttribute('aria-label', `Confirmed travel fee for ${b.reference}`);
      travelInput.style.width = '140px';

      const statusSelect = el('select');
      statusSelect.setAttribute('aria-label', `Booking status for ${b.reference}`);
      Object.entries(STATUS_LABELS).forEach(([val, label]) => {
        const opt = el('option', '', label);
        opt.value = val;
        if (val === b.status) opt.selected = true;
        statusSelect.appendChild(opt);
      });

      const saveBtn = el('button', 'btn btn--solid btn--sm', 'Save update');
      saveBtn.type = 'button';
      saveBtn.addEventListener('click', () => {
        updateBooking(b.id, {
          status: statusSelect.value,
          assignedTherapist: therapistInput.value,
          confirmedTravelFee: travelInput.value === '' ? null : Number(travelInput.value),
        });
      });

      controls.appendChild(therapistInput);
      controls.appendChild(travelInput);
      controls.appendChild(statusSelect);
      controls.appendChild(saveBtn);

      if (b.status === 'pending') {
        const quickConfirm = el('button', 'btn btn--ghost-dark btn--sm', 'Confirm now');
        quickConfirm.type = 'button';
        quickConfirm.addEventListener('click', () => {
          updateBooking(b.id, {
            status: 'confirmed',
            assignedTherapist: therapistInput.value,
            confirmedTravelFee: travelInput.value === '' ? null : Number(travelInput.value),
          });
        });
        controls.appendChild(quickConfirm);
      }

      row.appendChild(controls);
      listWrap.appendChild(row);
    });
  }

  scopeTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      currentScope = tab.getAttribute('data-scope') || 'today';
      scopeTabs.forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
      fetchBookings();
    });
  });

  [searchInput, statusFilter, modeFilter].forEach((node) => {
    node.addEventListener('input', renderDesk);
    node.addEventListener('change', renderDesk);
  });

  return {
    openPortal() {
      checkAuthStatus();
    },
  };
}
