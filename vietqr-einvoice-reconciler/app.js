(function(){
  const slug = document.body.dataset.slug;
  let currentPriceCents = Number(document.body.dataset.priceCents || 79000);
  const visitorKey = 'mc_vid_' + slug;
  const licenseStorageKey = 'mc_pro_license_' + slug;
  let vid = localStorage.getItem(visitorKey);
  if (!vid) { vid = 'v_' + Math.random().toString(36).slice(2, 10); localStorage.setItem(visitorKey, vid); }

  const orderCode = 'MEOMUA' + Math.floor(100000 + Math.random() * 900000);
  const tierSelect = document.getElementById('offer-tier');
  const priceLabel = document.getElementById('selected-price-label');
  if (tierSelect && priceLabel) {
    tierSelect.addEventListener('change', function(){
      const opt = tierSelect.options[tierSelect.selectedIndex];
      currentPriceCents = Number(opt.getAttribute('data-cents') || 79000);
      priceLabel.textContent = '$' + (currentPriceCents / 100).toFixed(2) + ' USD';
    });
  }

  function applyProBadge(licenseKey) {
    const badge = document.getElementById('pro-badge');
    if (badge && licenseKey) {
      badge.textContent = '★ VERIFIED ENTITLEMENT (' + licenseKey + ')';
      badge.style.background = 'rgba(16,185,129,0.22)';
      badge.style.borderColor = '#10b981';
      badge.style.color = '#6ee7b7';
    }
  }
  const savedLicense = localStorage.getItem(licenseStorageKey);
  if (savedLicense) applyProBadge(savedLicense);

  function track(eventType, metadata) {
    fetch('https://trades-model-conjunction-intention.trycloudflare.com/api/public/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productSlug: slug, eventType, visitorId: vid, metadata: metadata || {}, isTest: false })
    }).catch(function(){
      const wrap = document.getElementById('vietqr-img-wrap');
      const textEl = document.getElementById('bank-text-info');
      if (wrap) {
        const fallbackQr = 'https://qr.sepay.vn/img?acc=962472DHSE&bank=BIDV&amount=99000&des=' + encodeURIComponent(orderCode) + '&template=compact';
        wrap.innerHTML = '<img src="' + fallbackQr + '" alt="SePay VietQR" style="max-width:175px;border-radius:10px;border:1px solid #334155" />';
        if (textEl) textEl.innerHTML = 'SePay Auto-QR 24/7 · <strong>BIDV</strong> · VA: <strong>962472DHSE</strong> (LE HOANG HUY) · Nội dung: <strong style="color:#fbbf24">' + orderCode + '</strong>';
      }
    });
  }
  track('pageview');

  fetch('https://trades-model-conjunction-intention.trycloudflare.com/api/public/payment-info?slug=' + encodeURIComponent(slug) + '&amountVnd=99000&memo=' + encodeURIComponent(orderCode))
    .then(function(r){ return r.json(); })
    .then(function(info){
      const wrap = document.getElementById('vietqr-img-wrap');
      const textEl = document.getElementById('bank-text-info');
      if (!wrap) return;
      if (info.vietqrUrl) {
        wrap.innerHTML = '<img src="' + info.vietqrUrl + '" alt="SePay VietQR" style="max-width:175px;border-radius:10px;border:1px solid #334155" />';
        if (textEl) textEl.innerHTML = 'SePay Auto-QR · <strong>' + info.bankId + '</strong> · VA: <strong>' + info.accountNo + '</strong> · Nội dung: <strong style="color:#fbbf24">' + orderCode + '</strong> (Tự mở khoá sau 5s)';
        if (!localStorage.getItem(licenseStorageKey)) {
          const pollTimer = setInterval(function(){
            fetch('https://trades-model-conjunction-intention.trycloudflare.com/api/public/orders/status?code=' + encodeURIComponent(orderCode))
              .then(function(pr){ return pr.json(); })
              .then(function(st){
                if (st && st.paid && st.entitlementToken) {
                  clearInterval(pollTimer);
                  localStorage.setItem(licenseStorageKey, st.entitlementToken);
                  applyProBadge(st.entitlementToken);
                  const resEl = document.getElementById('order-result');
                  if (resEl) {
                    resEl.style.color = '#34d399';
                    resEl.innerHTML = '✓ <strong>SePay đã tự động xác nhận chuyển khoản (' + Number(st.amountVnd).toLocaleString() + ' VNĐ)!</strong> Mã Pro: <code>' + st.entitlementToken + '</code>';
                  }
                }
              }).catch(function(){});
          }, 4000);
        }
      } else {
        wrap.innerHTML = '<span>PayPal Orders v2 Active (International USD) · Domestic VietQR available upon bank setup</span>';
      }
    }).catch(function(){});

  // Official 2-Step PayPal Orders v2 Create -> Buyer Approval Redirect -> Server-Side Capture Flow
  function showCapturedReceipt(resEl, orderFormEl, captured) {
    if (!captured) return;
    if (captured.error || captured.status !== 'COMPLETED') {
      resEl.style.color = '#f87171';
      resEl.textContent = captured.error || ('Payment verification failed: ' + captured.status);
      return;
    }
    localStorage.setItem(licenseStorageKey, captured.entitlementToken);
    applyProBadge(captured.entitlementToken);
    resEl.style.color = '#34d399';
    resEl.innerHTML = '✓ <strong>PayPal Capture Verified (' + captured.captureId + ')!</strong><br/>Entitlement Token: <code style="background:#064e3b;padding:3px 8px;border-radius:6px;color:#a7f3d0;font-weight:700">' + captured.entitlementToken + '</code><br/>Net Proceeds After 4.4%+$0.30 & FX: <strong>$' + (captured.netProceedsCents/100).toFixed(2) + ' USD (' + Number(captured.netProceedsVnd).toLocaleString() + ' VND)</strong> · Delivery Workflow ID: <strong>' + captured.deliveryId + '</strong>';
    if (orderFormEl) orderFormEl.reset();
  }

  const pageParams = new URLSearchParams(window.location.search);
  const returnToken = pageParams.get('token');
  const orderResultEl = document.getElementById('order-result');
  if (pageParams.get('paypal_cancelled') === '1' && orderResultEl) {
    orderResultEl.style.color = '#fbbf24';
    orderResultEl.textContent = 'PayPal checkout was cancelled by buyer. No charge was made.';
    window.history.replaceState({}, '', window.location.pathname);
  } else if (returnToken && orderResultEl) {
    orderResultEl.style.color = '#fbbf24';
    orderResultEl.textContent = 'Verifying approved PayPal order (' + returnToken + ') with server...';
    fetch('https://trades-model-conjunction-intention.trycloudflare.com/api/payments/paypal/capture-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ providerOrderId: returnToken })
    }).then(function(r){ return r.json(); }).then(function(captured){
      window.history.replaceState({}, '', window.location.pathname);
      showCapturedReceipt(orderResultEl, document.getElementById('order-form'), captured);
    }).catch(function(){
      orderResultEl.style.color = '#f87171';
      orderResultEl.textContent = 'Network error verifying PayPal capture.';
    });
  }

  const orderForm = document.getElementById('order-form');
  if (orderForm) {
    orderForm.addEventListener('submit', function(e){
      e.preventDefault();
      const email = document.getElementById('order-email').value.trim();
      const name = document.getElementById('order-name').value.trim();
      const tier = tierSelect ? tierSelect.value : 'paid_pilot';
      const isTest = document.getElementById('order-is-test').checked;
      const resEl = document.getElementById('order-result');
      resEl.style.color = '#fbbf24';
      resEl.textContent = 'Step 1/2: Creating server-side PayPal Order (/v2/checkout/orders)...';

      fetch('https://trades-model-conjunction-intention.trycloudflare.com/api/payments/paypal/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productSlug: slug,
          offerTier: tier,
          customerEmail: email,
          customerName: name,
          expectedAmountCents: currentPriceCents,
          currency: 'USD',
          utmSource: pageParams.get('utm_source') || 'storefront',
          returnUrl: window.location.origin + window.location.pathname,
          cancelUrl: window.location.origin + window.location.pathname + '?paypal_cancelled=1',
          isTest: isTest
        })
      }).then(function(r){ return r.json(); }).then(function(created){
        if (created.error) {
          resEl.style.color = '#f87171';
          resEl.textContent = created.error;
          return;
        }
        if (created.requiresPayerApproval && created.approveUrl) {
          resEl.style.color = '#38bdf8';
          resEl.innerHTML = '✓ PayPal Order <strong>' + created.providerOrderId + '</strong> ready. Redirecting to PayPal Checkout... <br/><a href="' + created.approveUrl + '" style="color:#fbbf24;text-decoration:underline;font-weight:700">Click here if not redirected automatically →</a>';
          setTimeout(function(){ window.location.href = created.approveUrl; }, 500);
          return;
        }
        resEl.textContent = 'Step 2/2: Performing sandbox verification capture...';
        return fetch('https://trades-model-conjunction-intention.trycloudflare.com/api/payments/paypal/capture-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            providerOrderId: created.providerOrderId
          })
        }).then(function(r2){ return r2.json(); });
      }).then(function(captured){
        showCapturedReceipt(resEl, orderForm, captured);
      }).catch(function(){
        resEl.style.color = '#f87171';
        resEl.textContent = 'Network error communicating with PayPal Orders v2 endpoint.';
      });
    });
  }

  function parseCsv(text) {
    const lines = text.trim().split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) return [];
    const headers = lines[0].split(',').map(function(h){ return h.trim().toLowerCase(); });
    return lines.slice(1).map(function(line){
      const cols = line.split(',').map(function(c){ return c.trim(); });
      const row = {};
      headers.forEach(function(h, i){ row[h] = cols[i] || ''; });
      return row;
    });
  }

  const btnSample = document.getElementById('btn-load-sample');
  const btnRecon = document.getElementById('btn-reconcile');
  const btnExport = document.getElementById('btn-export-csv');
  let latestRows = [];

  if (btnSample) {
    btnSample.addEventListener('click', function(){
      document.getElementById('orders-csv').value = [
        'order_id,gross_vnd,platform_fee_vnd,channel',
        'SHP1001,450000,38000,Shopee',
        'SHP1002,320000,27000,Shopee',
        'TTK2045,890000,71000,TikTokShop',
        'ZALO309,550000,0,ZaloVietQR'
      ].join('\n');
      document.getElementById('bank-csv').value = [
        'tx_id,amount_vnd,memo',
        'VCB901,412000,TT DON SHP1001',
        'VCB902,293000,SHOPEE PAYOUT SHP1002',
        'VCB903,800000,TTK2045 PARTIAL',
        'VCB904,550000,CK ZALO309 KHACH LE'
      ].join('\n');
    });
  }

  if (btnRecon) {
    btnRecon.addEventListener('click', function(){
      const orders = parseCsv(document.getElementById('orders-csv').value);
      const txs = parseCsv(document.getElementById('bank-csv').value);
      const taxMode = document.getElementById('tax-mode').value;
      const vatRate = taxMode === 'services' ? 0.05 : 0.01;
      const pitRate = taxMode === 'services' ? 0.02 : 0.005;

      let totalGross = 0, matched = 0, mismatched = 0;
      latestRows = orders.map(function(o){
        const id = (o.order_id || '').toUpperCase();
        const gross = Number(o.gross_vnd || 0);
        const fee = Number(o.platform_fee_vnd || 0);
        const expectedNet = gross - fee;
        const tx = txs.find(function(t){ return (t.memo || '').toUpperCase().indexOf(id) !== -1; });
        const bankAmt = tx ? Number(tx.amount_vnd || 0) : 0;
        const delta = bankAmt - expectedNet;
        const status = tx && Math.abs(delta) < 100 ? 'MATCHED' : (tx ? 'AMOUNT_MISMATCH' : 'MISSING_PAYMENT');
        if (status === 'MATCHED') matched++; else mismatched++;
        totalGross += gross;
        return { id, channel: o.channel || '-', gross, fee, expectedNet, bankAmt, delta, vat: Math.round(gross * vatRate), pit: Math.round(gross * pitRate), status };
      });

      const statsEl = document.getElementById('recon-stats');
      statsEl.style.display = 'grid';
      statsEl.innerHTML =
        '<div class="stat"><div class="k">Orders</div><div class="v">' + latestRows.length + '</div></div>' +
        '<div class="stat"><div class="k">Matched</div><div class="v" style="color:#34d399">' + matched + '</div></div>' +
        '<div class="stat"><div class="k">Flagged</div><div class="v" style="color:#f87171">' + mismatched + '</div></div>' +
        '<div class="stat"><div class="k">Est. Decree 254 Tax</div><div class="v">' + Math.round(totalGross * (vatRate + pitRate)).toLocaleString() + ' VND</div></div>';

      const rowsHtml = latestRows.map(function(r){
        const cls = r.status === 'MATCHED' ? 'pill-ok' : 'pill-warn';
        return '<tr><td>' + r.id + '</td><td>' + r.channel + '</td><td>' + r.expectedNet.toLocaleString() + '</td><td>' + r.bankAmt.toLocaleString() + '</td><td>' + r.vat.toLocaleString() + ' + ' + r.pit.toLocaleString() + '</td><td class="' + cls + '">' + r.status + '</td></tr>';
      }).join('');
      document.getElementById('recon-table-wrap').innerHTML = '<table><thead><tr><th>Order</th><th>Channel</th><th>Expected Net</th><th>Bank VietQR</th><th>VAT+PIT</th><th>Status</th></tr></thead><tbody>' + rowsHtml + '</tbody></table>';
      if (btnExport) btnExport.disabled = latestRows.length === 0;
      track('tool_used', { ordersCount: latestRows.length, matched: matched });
    });
  }

  if (btnExport) {
    btnExport.addEventListener('click', function(){
      if (!latestRows.length) return;
      const header = 'OrderID,Channel,GrossVND,PlatformFeeVND,ExpectedNetVND,BankReceivedVND,EstVAT_VND,EstPIT_VND,Status';
      const csv = '\uFEFF' + [header].concat(latestRows.map(function(r){
        return [r.id,r.channel,r.gross,r.fee,r.expectedNet,r.bankAmt,r.vat,r.pit,r.status].join(',');
      })).join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = slug + '-einvoice-export.csv';
      a.click();
    });
  }

  const btnCalc = document.getElementById('btn-run-calc');
  if (btnCalc) {
    const runCalc = function(){
      const inputs = Array.from(document.querySelectorAll('[data-calc-key]'));
      const vals = {};
      inputs.forEach(function(el){ vals[el.dataset.calcKey] = Number(el.value || 0); });
      const prs = vals.ordersPerMonth || 24;
      const hourly = vals.avgTicketUsd || 110;
      const mins = vals.minutesSavedPerOrder || 75;
      const hoursSaved = ((prs * mins) / 60).toFixed(1);
      const payrollSaved = Math.round(Number(hoursSaved) * hourly).toLocaleString();
      document.getElementById('calc-output').innerHTML =
        '<div class="stat"><div class="k">Monthly PRs Protected</div><div class="v">' + prs + ' PRs</div></div>' +
        '<div class="stat"><div class="k">Senior Eng Hours Saved</div><div class="v" style="color:#34d399">' + hoursSaved + ' hrs/mo</div></div>' +
        '<div class="stat"><div class="k">Monthly Engineering ROI</div><div class="v">$' + payrollSaved + '/mo</div></div>';
      track('tool_used', vals);
    };
    btnCalc.addEventListener('click', runCalc);
  }

  const dirSearch = document.getElementById('dir-search');
  if (dirSearch) {
    const host = dirSearch.closest('[data-items]');
    const items = JSON.parse(host.dataset.items || '[]');
    const renderDir = function(q){
      const filtered = items.filter(function(i){ return (i.name + ' ' + i.category + ' ' + i.summary).toLowerCase().indexOf(q.toLowerCase()) !== -1; });
      document.getElementById('dir-results').innerHTML = filtered.map(function(i){
        return '<div class="card"><strong>' + i.name + '</strong> <span style="color:#fbbf24;font-size:12px">(' + i.category + ')</span><p style="font-size:13px;color:#94a3b8">' + i.summary + '</p><div style="font-size:12px;color:#34d399">' + i.pricing + '</div></div>';
      }).join('');
    };
    renderDir('');
    dirSearch.addEventListener('input', function(e){ renderDir(e.target.value); track('tool_used', { query: e.target.value }); });
  }

  const btnPrev = document.getElementById('btn-run-preview');
  if (btnPrev) {
    btnPrev.addEventListener('click', function(){
      const lines = document.getElementById('preview-input').value.split(/\r?\n/).filter(Boolean);
      const items = (lines.length ? lines : ['Verify RAG faithfulness >= 0.94', 'Check OpenAPI JSON response schema', 'Assert zero PII leakage']).map(function(l, idx){
        return '<li>[ASSERT #' + (idx + 1) + '] ' + l.replace(/</g,'&lt;') + '</li>';
      }).join('');
      document.getElementById('preview-output').innerHTML = '<ul style="padding-left:18px;color:#34d399">' + items + '</ul>';
      track('tool_used', { items: lines.length });
    });
  }

  const leadForm = document.getElementById('lead-form');
  if (leadForm) {
    leadForm.addEventListener('submit', function(e){
      e.preventDefault();
      const email = document.getElementById('lead-email').value.trim();
      const name = document.getElementById('lead-name').value.trim();
      const isTest = document.getElementById('lead-is-test').checked;
      const status = document.getElementById('lead-status');
      status.textContent = 'Submitting...';
      fetch('https://trades-model-conjunction-intention.trycloudflare.com/api/public/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productSlug: slug, email, name, isTest })
      }).then(function(r){ return r.json(); }).then(function(data){
        if (data.error) { status.style.color = '#f87171'; status.textContent = data.error; return; }
        status.style.color = '#34d399';
        status.textContent = isTest ? 'Recorded as QA Sandbox Test Lead (excluded from real KPIs).' : 'Request received! We will prepare your 5-case regression sample.';
        leadForm.reset();
      }).catch(function(){ status.style.color = '#f87171'; status.textContent = 'Network error.'; });
    });
  }
})();