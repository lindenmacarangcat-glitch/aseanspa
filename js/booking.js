import { TREATMENTS, ZONE_LABELS, getCebuTodayString, formatPeso } from './catalog.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

export function initRecommender(onSelectTreatment) {
  const controls = document.getElementById('recControls');
  const results = document.getElementById('recResults');
  if (!controls || !results) return;

  let activeGoal = 'all';

  function render() {
    results.innerHTML = '';
    const filtered = activeGoal === 'all'
      ? TREATMENTS.slice(0, 6)
      : TREATMENTS.filter((t) => t.goal === activeGoal).slice(0, 6);

    filtered.forEach((t) => {
      const card = el('article', 'rec-card');
      const top = el('div');
      top.appendChild(el('h4', '', t.name));
      const metaText = `${t.baseMins} mins · From ${formatPeso(t.spaPrice)} at spa${t.addon ? ` · ${t.addon}` : ''}${t.walkInOnly ? ' · Walk-in only' : ''}`;
      top.appendChild(el('div', 'rec-meta tabular', metaText));
      card.appendChild(top);

      card.appendChild(el('p', '', t.summary));

      const btn = el('button', 'btn btn--ghost-dark btn--sm', t.walkInOnly ? 'Book at the spa' : 'Select for booking');
      btn.type = 'button';
      btn.addEventListener('click', () => {
        onSelectTreatment(t.id, t.walkInOnly ? 'spa' : null);
      });
      card.appendChild(btn);
      results.appendChild(card);
    });
  }

  controls.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeGoal = btn.getAttribute('data-goal') || 'all';
      controls.querySelectorAll('.seg-btn').forEach((b) => {
        b.setAttribute('aria-pressed', String(b === btn));
      });
      render();
    });
  });

  render();
}

export function initBookingSystem() {
  const form = document.getElementById('bookingForm');
  const formWrapper = document.getElementById('bookingFormWrap');
  const receiptCard = document.getElementById('receiptCard');
  if (!form || !formWrapper || !receiptCard) return;

  const modeButtons = Array.from(form.querySelectorAll('.mode-tab'));
  const modeInput = document.getElementById('bkMode');
  const zoneField = document.getElementById('bkZoneField');
  const zoneSelect = document.getElementById('bkZone');
  const addressField = document.getElementById('bkAddressField');
  const addressInput = document.getElementById('bkAddress');
  const addressLabel = document.getElementById('bkAddressLabel');
  const treatmentSelect = document.getElementById('bkTreatment');
  const durationSelect = document.getElementById('bkDuration');
  const guestsSelect = document.getElementById('bkGuests');
  const dateInput = document.getElementById('bkDate');
  const timeSelect = document.getElementById('bkTime');
  const paymentSelect = document.getElementById('bkPayment');
  const therapistInput = document.getElementById('bkTherapist');
  const nameInput = document.getElementById('bkName');
  const phoneInput = document.getElementById('bkPhone');
  const emailInput = document.getElementById('bkEmail');
  const notesInput = document.getElementById('bkNotes');
  const ruleNotice = document.getElementById('bkRuleNotice');
  const errorBox = document.getElementById('bkError');
  const submitBtn = document.getElementById('bkSubmit');

  // Summary elements
  const sumTreatment = document.getElementById('sumTreatment');
  const sumSetting = document.getElementById('sumSetting');
  const sumDuration = document.getElementById('sumDuration');
  const sumGuests = document.getElementById('sumGuests');
  const sumSubtotal = document.getElementById('sumSubtotal');
  const sumDiscountRow = document.getElementById('sumDiscountRow');
  const sumDiscount = document.getElementById('sumDiscount');
  const sumAddonRow = document.getElementById('sumAddonRow');
  const sumAddon = document.getElementById('sumAddon');
  const sumTravel = document.getElementById('sumTravel');
  const sumTotal = document.getElementById('sumTotal');
  const mobileLiveTotal = document.getElementById('mobileLiveTotal');
  const mobileLiveBreakdown = document.getElementById('mobileLiveBreakdown');

  // Populate treatments dropdown
  TREATMENTS.forEach((t) => {
    const opt = document.createElement('option');
    opt.value = t.id;
    opt.textContent = `${t.name} (${t.baseMins} mins · Spa ${formatPeso(t.spaPrice)})`;
    treatmentSelect.appendChild(opt);
  });

  // Set default date to Cebu today
  const todayStr = getCebuTodayString();
  dateInput.min = todayStr;
  dateInput.value = todayStr;

  function getSelectedTreatment() {
    return TREATMENTS.find((t) => t.id === treatmentSelect.value) || TREATMENTS[0];
  }

  function syncModeConstraints() {
    const mode = modeInput.value;
    const treatment = getSelectedTreatment();

    modeButtons.forEach((b) => {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === mode));
    });

    const isOutcall = mode === 'home' || mode === 'hotel';
    const zone = isOutcall ? zoneSelect.value : 'spa';
    const needsAddress = isOutcall && zone !== 'deca';

    zoneField.hidden = !isOutcall;
    addressField.hidden = !needsAddress;
    addressInput.required = needsAddress;

    if (!needsAddress && isOutcall) {
      addressInput.value = '';
    }

    if (mode === 'home') {
      addressLabel.textContent = 'Home street address & barangay';
      addressInput.placeholder = 'e.g. Street & Barangay, Cebu';
    } else if (mode === 'hotel') {
      addressLabel.textContent = 'Hotel name & room number';
      addressInput.placeholder = 'e.g. NUSTAR Resort, Room 1208';
    }

    // Enforce 2-hour minimum for home/hotel
    Array.from(durationSelect.options).forEach((opt) => {
      const mins = Number(opt.value);
      opt.disabled = isOutcall && mins < 120;
    });
    if (isOutcall && Number(durationSelect.value) < 120) {
      durationSelect.value = '120';
    }

    // Credit card only at spa
    const ccOpt = Array.from(paymentSelect.options).find((o) => o.value === 'Credit card');
    if (ccOpt) {
      ccOpt.disabled = isOutcall;
      if (isOutcall && paymentSelect.value === 'Credit card') {
        paymentSelect.value = 'GCash';
      }
    }

    // Walk-in only check for Foot Reflexology
    if (treatment.walkInOnly && isOutcall) {
      ruleNotice.textContent = `${treatment.name} is walk-in only at our M. C. Briones St. spa. Switch setting to At the Spa or pick another treatment.`;
      ruleNotice.hidden = false;
    } else if (isOutcall && zone === 'deca') {
      ruleNotice.textContent = 'Deca is where our massage spa is located — no street address needed. 2-hour minimum and 2 hours notice apply for home/hotel service.';
      ruleNotice.hidden = false;
    } else if (isOutcall) {
      ruleNotice.textContent = 'Home and hotel bookings require a 2-hour minimum and at least 2 hours notice. Travel fee of ₱150–₱300 applies based on location.';
      ruleNotice.hidden = false;
    } else {
      ruleNotice.textContent = 'Walk-ins welcome at Unit 2, Wellness Plaza, M. C. Briones St., Cebu City. Booking ahead secures your preferred time.';
      ruleNotice.hidden = false;
    }
  }

  function updateSummary() {
    syncModeConstraints();
    const mode = modeInput.value;
    const zone = mode === 'spa' ? 'spa' : zoneSelect.value;
    const treatment = getSelectedTreatment();
    const durationMins = Number(durationSelect.value);
    const guests = Number(guestsSelect.value);

    const unitRate = mode === 'spa' || !treatment.homeHotel
      ? treatment.spaPrice
      : treatment.homeHotel[zone];
    const multiplier = durationMins / treatment.baseMins;
    const subtotal = Math.round(unitRate * multiplier * guests);
    const groupDiscount = guests >= 2 ? 50 * guests : 0;
    const serviceTotal = Math.max(0, subtotal - groupDiscount);

    sumTreatment.textContent = treatment.name;
    sumSetting.textContent = mode === 'spa'
      ? 'At the Spa (Cebu City)'
      : `${mode === 'home' ? 'Home' : 'Hotel'} · ${ZONE_LABELS[zone] || zone}`;
    sumDuration.textContent = `${durationMins} mins`;
    sumGuests.textContent = guests === 1 ? '1 guest' : `${guests} guests`;
    sumSubtotal.textContent = formatPeso(subtotal);

    if (groupDiscount > 0) {
      sumDiscountRow.hidden = false;
      sumDiscount.textContent = `-${formatPeso(groupDiscount)}`;
    } else {
      sumDiscountRow.hidden = true;
    }

    if (treatment.addon) {
      sumAddonRow.hidden = false;
      sumAddon.textContent = treatment.addon;
    } else {
      sumAddonRow.hidden = true;
    }

    if (mode === 'spa') {
      sumTravel.textContent = '₱0 (At Spa)';
      sumTotal.textContent = formatPeso(serviceTotal);
      if (mobileLiveTotal) mobileLiveTotal.textContent = formatPeso(serviceTotal);
      if (mobileLiveBreakdown) mobileLiveBreakdown.textContent = `${treatment.name} · ${durationMins} mins · No travel fee`;
    } else {
      sumTravel.textContent = '₱150–₱300';
      const rangeStr = `${formatPeso(serviceTotal + 150)}–${formatPeso(serviceTotal + 300)}`;
      sumTotal.textContent = rangeStr;
      if (mobileLiveTotal) mobileLiveTotal.textContent = rangeStr;
      if (mobileLiveBreakdown) mobileLiveBreakdown.textContent = `${treatment.name} · ${durationMins} mins · incl. ₱150–₱300 travel`;
    }
  }

  modeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      modeInput.value = btn.getAttribute('data-mode') || 'spa';
      updateSummary();
    });
  });

  [zoneSelect, treatmentSelect, durationSelect, guestsSelect, paymentSelect].forEach((node) => {
    node.addEventListener('change', updateSummary);
  });

  updateSummary();

  let guestSocket = null;
  let guestPollTimer = null;

  function applyGuestStatusUpdate(msg) {
    const statusEl = document.getElementById('rcStatusText');
    const therapistEl = document.getElementById('rcTherapist');
    const travelEl = document.getElementById('rcTravel');
    if (statusEl) statusEl.textContent = formatStatusLabel(msg.status);
    if (therapistEl && msg.assignedTherapist) {
      therapistEl.textContent = msg.assignedTherapist;
    }
    if (travelEl && msg.confirmedTravelFee !== null && msg.confirmedTravelFee !== undefined) {
      travelEl.textContent = formatPeso(msg.confirmedTravelFee);
    }
  }

  function startGuestPolling(reference, guestToken) {
    if (guestPollTimer) clearInterval(guestPollTimer);
    guestPollTimer = setInterval(async () => {
      try {
        const res = await fetch(`/api/bookings/status?reference=${encodeURIComponent(reference)}&token=${encodeURIComponent(guestToken)}`);
        if (!res.ok) return;
        const msg = await res.json();
        applyGuestStatusUpdate(msg);
      } catch {
        // Ignore transient network errors
      }
    }, 3000);
  }

  async function connectGuestStatusSocket(reference, guestToken) {
    if (guestSocket) {
      try { guestSocket.close(); } catch { /* ignore */ }
      guestSocket = null;
    }
    if (guestPollTimer) {
      clearInterval(guestPollTimer);
      guestPollTimer = null;
    }

    let realtimeMode = 'websocket';
    try {
      const hRes = await fetch('/api/health');
      if (hRes.ok) {
        const hData = await hRes.json();
        if (hData.realtime === 'polling') realtimeMode = 'polling';
      }
    } catch {
      // Fallback to websocket attempt
    }

    if (realtimeMode === 'polling') {
      startGuestPolling(reference, guestToken);
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    guestSocket = ws;

    ws.addEventListener('open', () => {
      ws.send(JSON.stringify({ type: 'subscribe_guest', reference, guestToken }));
    });

    ws.addEventListener('message', (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'guest:booking_updated' && msg.reference === reference) {
          applyGuestStatusUpdate(msg);
        }
      } catch {
        // Ignore malformed frame
      }
    });

    ws.addEventListener('error', () => {
      startGuestPolling(reference, guestToken);
    });
  }

  function formatStatusLabel(status) {
    const map = {
      pending: 'Pending reception confirmation',
      confirmed: 'Confirmed by reception',
      in_session: 'Therapist in session / dispatched',
      completed: 'Completed',
      cancelled: 'Cancelled',
    };
    return map[status] || status;
  }

  function renderReceipt(booking) {
    receiptCard.innerHTML = '';

    const kicker = el('div', 'kicker', 'Official booking confirmation');
    const ref = el('div', 'receipt-ref', booking.reference);

    const statusWrap = el('div', 'status-line');
    const dot = el('span', 'live-dot');
    const statusText = el('span', '', formatStatusLabel(booking.status));
    statusText.id = 'rcStatusText';
    statusWrap.appendChild(dot);
    statusWrap.appendChild(statusText);

    const details = el('div', 'summary-lines');
    const rows = [
      ['Guest', booking.customerName],
      ['Treatment', `${booking.treatmentName} (${booking.durationMins} mins · ${booking.guests} ${booking.guests === 1 ? 'guest' : 'guests'})`],
      ['Location', booking.mode === 'spa' ? 'At the Spa (M. C. Briones St.)' : `${booking.mode === 'home' ? 'Home' : 'Hotel'} · ${ZONE_LABELS[booking.zone] || booking.zone}`],
      ['Address / Room', booking.address],
      ['Schedule', `${booking.bookingDate} at ${booking.bookingTime}`],
      ['Payment', booking.paymentMethod],
      ['Service subtotal', formatPeso(booking.estimate.serviceTotal)],
    ];

    rows.forEach(([label, val]) => {
      const line = el('div', 'summary-line');
      line.appendChild(el('span', '', label));
      line.appendChild(el('strong', '', val));
      details.appendChild(line);
    });

    const travelLine = el('div', 'summary-line');
    travelLine.appendChild(el('span', '', 'Travel fee'));
    const travelVal = el('strong', '', booking.confirmedTravelFee !== null ? formatPeso(booking.confirmedTravelFee) : booking.estimate.travelFeeRange);
    travelVal.id = 'rcTravel';
    travelLine.appendChild(travelVal);
    details.appendChild(travelLine);

    const therapistLine = el('div', 'summary-line');
    therapistLine.appendChild(el('span', '', 'Assigned therapist'));
    const therapistVal = el('strong', '', booking.assignedTherapist || 'Assigning at reception');
    therapistVal.id = 'rcTherapist';
    therapistLine.appendChild(therapistVal);
    details.appendChild(therapistLine);

    const actions = el('div', 'hero-cta');
    actions.style.marginBottom = '0';

    const waText = encodeURIComponent(
      `Hello ASEAN Spa, I just booked online (${booking.reference}). Name: ${booking.customerName}, ${booking.treatmentName} (${booking.durationMins}m) on ${booking.bookingDate} at ${booking.bookingTime}.`
    );
    const waLink = el('a', 'btn btn--solid btn--sm', 'Send ref on WhatsApp');
    waLink.href = `https://wa.me/639934379293?text=${waText}`;
    waLink.target = '_blank';
    waLink.rel = 'noopener noreferrer';

    const printBtn = el('button', 'btn btn--ghost-dark btn--sm', 'Print confirmation');
    printBtn.type = 'button';
    printBtn.addEventListener('click', () => window.print());

    const newBtn = el('button', 'btn btn--ghost-dark btn--sm', 'Make another booking');
    newBtn.type = 'button';
    newBtn.addEventListener('click', () => {
      receiptCard.hidden = true;
      formWrapper.hidden = false;
      form.reset();
      dateInput.value = getCebuTodayString();
      modeInput.value = 'spa';
      updateSummary();
    });

    actions.appendChild(waLink);
    actions.appendChild(printBtn);
    actions.appendChild(newBtn);

    receiptCard.appendChild(kicker);
    receiptCard.appendChild(ref);
    receiptCard.appendChild(statusWrap);
    receiptCard.appendChild(el('p', 'field-hint', 'Your reservation has been transmitted live to the ASEAN Spa reception desk. Keep this page open to watch live confirmation updates.'));
    receiptCard.appendChild(details);
    receiptCard.appendChild(actions);

    formWrapper.hidden = true;
    receiptCard.hidden = false;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBox.hidden = true;
    errorBox.textContent = '';

    const treatment = getSelectedTreatment();
    if (treatment.walkInOnly && modeInput.value !== 'spa') {
      errorBox.textContent = `${treatment.name} is walk-in only at the spa. Please switch setting to "At the spa" or choose another treatment.`;
      errorBox.hidden = false;
      return;
    }

    submitBtn.disabled = true;
    const origText = submitBtn.textContent;
    submitBtn.textContent = 'Submitting booking...';

    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: nameInput.value,
          phone: phoneInput.value,
          email: emailInput.value,
          mode: modeInput.value,
          zone: modeInput.value === 'spa' ? 'spa' : zoneSelect.value,
          address: addressInput.value,
          treatmentId: treatmentSelect.value,
          durationMins: Number(durationSelect.value),
          guests: Number(guestsSelect.value),
          bookingDate: dateInput.value,
          bookingTime: timeSelect.value,
          paymentMethod: paymentSelect.value,
          preferredTherapist: therapistInput.value,
          notes: notesInput.value,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not complete booking. Please review your details.');
      }
      renderReceipt(data.booking);
      connectGuestStatusSocket(data.booking.reference, data.guestToken);
    } catch (err) {
      errorBox.textContent = err.message || 'Network error while submitting booking.';
      errorBox.hidden = false;
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = origText;
    }
  });

  // Expose helper for recommender & mode cards
  return {
    prefillBooking(treatmentId, forcedMode) {
      if (forcedMode) {
        modeInput.value = forcedMode;
      }
      if (treatmentId) {
        treatmentSelect.value = treatmentId;
      }
      receiptCard.hidden = true;
      formWrapper.hidden = false;
      updateSummary();
      const bookEl = document.getElementById('book');
      if (bookEl) bookEl.scrollIntoView({ behavior: 'smooth' });
    },
    selectMode(mode) {
      modeInput.value = mode;
      receiptCard.hidden = true;
      formWrapper.hidden = false;
      updateSummary();
      const bookEl = document.getElementById('book');
      if (bookEl) bookEl.scrollIntoView({ behavior: 'smooth' });
    },
  };
}
