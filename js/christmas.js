(function () {
  'use strict';

  // Strict Trusted Types policy (non-passthrough text escaping)
  if (window.trustedTypes && typeof window.trustedTypes.createPolicy === 'function' && !window.trustedTypes.defaultPolicy) {
    try {
      window.trustedTypes.createPolicy('default', {
        createHTML: function (input) {
          return String(input == null ? '' : input)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
        },
        createScriptURL: function (u) {
          const urlStr = String(u || '');
          if (urlStr.startsWith('/') || urlStr.startsWith(window.location.origin + '/')) return urlStr;
          throw new TypeError('Blocked untrusted script URL');
        },
        createScript: function () {
          throw new TypeError('Inline script execution is blocked');
        }
      });
    } catch {}
  }

  const STRINGS = {
    mm: {
      brandTitle: 'Htet Official · Christmas Gift',
      statusChecking: 'လုံခြုံရေးစနစ် ချိတ်ဆက်စစ်ဆေးနေပါသည်...',
      statusOpen: 'လက်ဆောင်စာရင်း လက်ခံနေပါသည် (Secure Active)',
      statusClosed: 'ယာယီပိတ်ထားပါသည် (Closed)',
      statusExpired: 'အစီအစဉ် ပြီးဆုံးသွားပါပြီ (Ended)',
      statusFull: 'လက်ဆောင်အရေအတွက် ပြည့်သွားပါပြီ (Limit Reached)',
      langBtn: '🌐 EN / MM',
      themeBtnDark: '🌙 Dark',
      themeBtnLight: '☀️ Light',
      nameLabel: 'သင့်နာမည်',
      nameHint: 'မုန့်ဖိုးပေးပို့ရာတွင် မှတ်သားနိုင်ရန် သင့်နာမည်အပြည့်အစုံ သို့မဟုတ် ခေါ်ဝေါ်သည့်နာမည်',
      nameErr: 'ကျေးဇူးပြု၍ နာမည် (အနည်းဆုံး စာလုံး ၂ လုံး) ဖြည့်သွင်းပါ။',
      genderLegend: 'Gender ရွေးချယ်ပါ',
      genderHint: 'သင်နှင့်ကိုက်ညီသော Gender ကို ရွေးချယ်ပေးပါ။',
      genderErr: 'ကျေးဇူးပြု၍ Gender တစ်ခုခုကို ရွေးချယ်ပါ။',
      genderCustomLabel: 'သင့် Gender ကို ဖော်ပြပါ',
      genderCustomErr: 'ကျေးဇူးပြု၍ Gender အမည်ကို ဖြည့်သွင်းပါ။',
      payLegend: 'မုန့်ဖိုးယူမည့် Pay အမျိုးအစား',
      payPlaceholder: 'Pay အမျိုးအစား ရွေးချယ်ပါ...',
      payHint: 'KBZPay, WavePay, AYA Pay, CB Pay သို့မဟုတ် အခြား Pay ကို ရွေးချယ်ပါ။',
      payErr: 'ကျေးဇူးပြု၍ Pay အမျိုးအစား တစ်ခုကို ရွေးချယ်ပါ။',
      payCustomLabel: 'အခြား Pay / Bank အမည်',
      payCustomErr: 'ကျေးဇူးပြု၍ Pay / Bank အမည်ကို ဖြည့်သွင်းပါ။',
      acctLabel: 'Pay ဖုန်းနံပါတ် / အကောင့် ID',
      acctHintDefault: 'ဥပမာ — 09xxxxxxxxx (သို့) PromptPay / PayPal ID',
      acctHintMobile: 'Pay လက်ခံမည့် ဖုန်းနံပါတ် (ဥပမာ 09xxxxxxxxx) ကို မှန်ကန်စွာ ထည့်ပါ။',
      acctHintPaypal: 'PayPal Email သို့မဟုတ် @username / Wise tag ထည့်ပါ။',
      acctErr: 'ကျေးဇူးပြု၍ Pay ဖုန်းနံပါတ် သို့မဟုတ် အကောင့် (အနည်းဆုံး ၆ လုံး) ဖြည့်သွင်းပါ။',
      acctHolderLabel: 'Pay အကောင့်ပိုင်ရှင် နာမည် (စစ်ဆေးရန်)',
      acctHolderHint: 'ငွေလွှဲရာတွင် မမှားယွင်းစေရန် KPay/WavePay တွင် ပေါ်နေသည့် နာမည် (Optional)',
      inviteLabel: 'ခရစ်စမတ် ဖိတ်ကြားစာ လျှို့ဝှက်ကုဒ်',
      inviteHint: 'စာရေးသူ မျှဝေပေးထားသည့် Invite Code ကို ဖြည့်ပါ။',
      inviteErr: 'ဖိတ်ကြားစာ လျှို့ဝှက်ကုဒ် ထည့်သွင်းပါ။',
      noteLabel: 'ခရစ်စမတ် ဆုတောင်းစကား / မှတ်ချက် (Optional)',
      noteHint: 'မိမိပြောချင်သည့် ခရစ်စမတ်ဆုတောင်း သို့မဟုတ် မှတ်ချက်ရေးနိုင်ပါသည် (အများဆုံး စာလုံး ၄၀၀)။',
      submitBtn: '🎁 ခရစ်စမတ်မုန့်ဖိုး စာရင်းသွင်းမည်',
      submittingBtn: '🔒 လုံခြုံစွာ ပေးပို့နေပါသည်...',
      receiptTitle: 'ခရစ်စမတ်မုန့်ဖိုး စာရင်းသွင်းပြီးပါပြီ!',
      receiptSub: 'Merry Christmas! သင်၏ အချက်အလက်များကို လုံခြုံစွာ သိမ်းဆည်းပြီး စာရေးသူထံ တိုက်ရိုက် အကြောင်းကြားပြီး ဖြစ်ပါသည်။ အောက်ပါ Reference Code ကို သိမ်းထားနိုင်ပါသည်။',
      copyBtn: '📋 Code ကူးယူမည်',
      copiedBtn: '✓ ကူးယူပြီးပါပြီ',
      footerNote: '🔐 ယာယီ ခရစ်စမတ်အစီအစဉ် စာမျက်နှာ · HTTPS + HMAC Anti-Replay + Strict CSP · ပွဲပြီးဆုံးပါက အချက်အလက်များ ဖျက်သိမ်းပါမည်။'
    },
    en: {
      brandTitle: 'Htet Official · Christmas Gift',
      statusChecking: 'Verifying secure holiday session...',
      statusOpen: 'Accepting Christmas Gift Claims (Secure Active)',
      statusClosed: 'Temporarily Closed',
      statusExpired: 'Holiday Window Ended',
      statusFull: 'Gift Limit Reached',
      langBtn: '🌐 MM / EN',
      themeBtnDark: '🌙 Dark',
      themeBtnLight: '☀️ Light',
      nameLabel: 'Your Name',
      nameHint: 'Your full name or preferred name so Htet can address your gift',
      nameErr: 'Please enter your name (at least 2 characters).',
      genderLegend: 'Select Gender',
      genderHint: 'Choose the gender option that best represents you.',
      genderErr: 'Please select a gender option.',
      genderCustomLabel: 'Please describe your gender',
      genderCustomErr: 'Please enter your gender description.',
      payLegend: 'Pay Method to Receive Pocket Money',
      payPlaceholder: 'Select your Pay method...',
      payHint: 'Choose KBZPay, WavePay, AYA Pay, CB Pay, PromptPay, PayPal, or Other.',
      payErr: 'Please select a Pay method.',
      payCustomLabel: 'Specify Other Pay / Bank Name',
      payCustomErr: 'Please enter your Pay or Bank method name.',
      acctLabel: 'Pay Phone Number / Account ID',
      acctHintDefault: 'e.g., 09xxxxxxxxx, PromptPay ID, or PayPal email',
      acctHintMobile: 'Enter your registered wallet phone number (e.g., 09xxxxxxxxx).',
      acctHintPaypal: 'Enter your PayPal email or @handle / Wise tag.',
      acctErr: 'Please enter a valid Pay phone number or account (min 6 characters).',
      acctHolderLabel: 'Registered Pay Account Name (Verification)',
      acctHolderHint: 'Account holder name shown in your Pay app to prevent transfer mistakes (Optional)',
      inviteLabel: 'Christmas Invite Passcode',
      inviteHint: 'Enter the secret invite code shared with you.',
      inviteErr: 'Please enter the invite passcode.',
      noteLabel: 'Christmas Wish / Note (Optional)',
      noteHint: 'Share a warm holiday greeting or note (max 400 characters).',
      submitBtn: '🎁 Submit Christmas Gift Claim',
      submittingBtn: '🔒 Encrypting & Submitting...',
      receiptTitle: 'Christmas Gift Claim Recorded!',
      receiptSub: 'Merry Christmas! Your details have been securely saved and sent privately to Htet. Please keep this reference code.',
      copyBtn: '📋 Copy Code',
      copiedBtn: '✓ Copied',
      footerNote: '🔐 Temporary Holiday Page · HTTPS + HMAC Anti-Replay + Strict CSP · Records are purged after the holiday event.'
    }
  };

  let curLang = 'mm';
  let curChallengeToken = '';
  let requiresInvite = false;
  let campaignOpen = false;
  let campaignInfo = null;

  const $ = (id) => document.getElementById(id);

  // Polite live region for screen reader validation announcements (Modern Web Guidance)
  const announcer = document.createElement('div');
  announcer.setAttribute('aria-live', 'polite');
  announcer.className = 'visually-hidden';
  document.body.appendChild(announcer);
  let announceTimer = null;
  let announcedField = null;

  function linkError(el, shown) {
    const errorId = el?.dataset?.error;
    if (!errorId) return;
    const ids = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
    else el.removeAttribute('aria-describedby');
  }

  function announceError(el) {
    const errEl = el?.dataset?.error ? $(el.dataset.error) : null;
    if (!errEl) return;
    clearTimeout(announceTimer);
    announcer.textContent = '';
    announcedField = el;
    announceTimer = setTimeout(() => {
      announcer.textContent = (errEl.textContent || '').trim();
    }, 450);
  }

  const flagged = new WeakSet();
  const announced = new WeakSet();
  function syncAria(el, shouldAnnounce) {
    if (!el || !el.matches?.('input, select, textarea')) return;
    let invalid = false;
    try {
      invalid = CSS.supports('selector(:user-invalid)') ? el.matches(':user-invalid') : el.classList.contains('user-invalid-fallback');
    } catch {
      invalid = el.classList.contains('user-invalid-fallback');
    }
    if (invalid) {
      if (shouldAnnounce && !announced.has(el)) {
        announceError(el);
        announced.add(el);
      }
      el.setAttribute('aria-invalid', 'true');
      linkError(el, true);
      flagged.add(el);
    } else if (flagged.has(el) || el.getAttribute('aria-invalid') !== 'true') {
      el.setAttribute('aria-invalid', 'false');
      linkError(el, false);
      flagged.delete(el);
      announced.delete(el);
      if (announcedField === el) {
        clearTimeout(announceTimer);
        announcer.textContent = '';
      }
    }
  }

  // Fallback for browsers without :user-invalid
  const dirtyState = new WeakMap();
  function initValidationEvents(form) {
    const controls = form.querySelectorAll('input, select, textarea');
    controls.forEach((el) => {
      if (el.type === 'hidden' || el.name === 'website_url') return;
      el.setAttribute('aria-invalid', 'false');
    });

    const supportsUserInvalid = typeof CSS !== 'undefined' && CSS.supports && CSS.supports('selector(:user-invalid)');
    form.addEventListener('blur', (e) => {
      const el = e.target;
      if (!el?.checkValidity || el.type === 'hidden' || el.name === 'website_url') return;
      if (!supportsUserInvalid) {
        const st = dirtyState.get(el) || { hasInteracted: false, hasBlurred: false };
        st.hasBlurred = true;
        dirtyState.set(el, st);
        if (st.hasInteracted) {
          const ok = el.validity.valid;
          el.classList.toggle('user-invalid-fallback', !ok);
          el.classList.toggle('user-valid-fallback', ok);
        }
      }
      syncAria(el, true);
    }, true);

    form.addEventListener('input', (e) => {
      const el = e.target;
      if (!el?.checkValidity || el.type === 'hidden' || el.name === 'website_url') return;
      el.setCustomValidity('');
      if (!supportsUserInvalid) {
        const st = dirtyState.get(el) || { hasInteracted: false, hasBlurred: false };
        st.hasInteracted = true;
        dirtyState.set(el, st);
        if (st.hasBlurred) {
          const ok = el.validity.valid;
          el.classList.toggle('user-invalid-fallback', !ok);
          el.classList.toggle('user-valid-fallback', ok);
        }
      }
      if (el.hasAttribute('aria-invalid')) syncAria(el, false);
    });

    form.addEventListener('change', (e) => {
      const el = e.target;
      if (!el?.checkValidity || el.type === 'hidden' || el.name === 'website_url') return;
      if (el.name === 'gender') {
        const genderFs = $('gender-fieldset');
        if (genderFs) genderFs.classList.remove('is-invalid');
      }
      if (!supportsUserInvalid) {
        const ok = el.validity.valid;
        el.classList.toggle('user-invalid-fallback', !ok);
        el.classList.toggle('user-valid-fallback', ok);
      }
      syncAria(el, true);
    }, true);

    form.addEventListener('invalid', (e) => {
      const el = e.target;
      if (!supportsUserInvalid && el.classList) {
        el.classList.add('user-invalid-fallback');
        el.classList.remove('user-valid-fallback');
      }
      announced.add(el);
      syncAria(el, false);
    }, true);
  }

  function applyTexts() {
    const t = STRINGS[curLang] || STRINGS.mm;
    document.documentElement.lang = curLang === 'mm' ? 'my' : 'en';
    const setTxt = (id, val) => { const el = $(id); if (el) el.textContent = val; };

    setTxt('xmas-brand-title', t.brandTitle);
    setTxt('xmas-lang-btn', t.langBtn);
    setTxt('lbl-recipient-name', t.nameLabel);
    setTxt('hint-recipient-name', t.nameHint);
    setTxt('err-recipient-name-text', t.nameErr);
    setTxt('legend-gender', t.genderLegend);
    setTxt('hint-gender', t.genderHint);
    setTxt('err-gender-text', t.genderErr);
    setTxt('lbl-gender-custom', t.genderCustomLabel);
    setTxt('err-gender-custom-text', t.genderCustomErr);
    setTxt('legend-pay-type', t.payLegend);
    setTxt('opt-pay-default', t.payPlaceholder);
    setTxt('hint-pay-type', t.payHint);
    setTxt('err-pay-type-text', t.payErr);
    setTxt('lbl-pay-custom', t.payCustomLabel);
    setTxt('err-pay-custom-text', t.payCustomErr);
    setTxt('lbl-pay-account', t.acctLabel);
    setTxt('err-pay-account-text', t.acctErr);
    setTxt('lbl-pay-holder', t.acctHolderLabel);
    setTxt('hint-pay-holder', t.acctHolderHint);
    setTxt('lbl-invite-code', t.inviteLabel);
    setTxt('hint-invite-code', t.inviteHint);
    setTxt('err-invite-code-text', t.inviteErr);
    setTxt('lbl-note', t.noteLabel);
    setTxt('hint-note', t.noteHint);
    setTxt('xmas-submit-text', t.submitBtn);
    setTxt('xmas-receipt-title', t.receiptTitle);
    setTxt('xmas-receipt-sub', t.receiptSub);
    setTxt('xmas-copy-code-btn', t.copyBtn);
    setTxt('xmas-footer-note', t.footerNote);

    updatePayAccountHint();

    if (campaignInfo) {
      setTxt('xmas-hero-title', curLang === 'mm' ? (campaignInfo.title_mm || campaignInfo.title_en) : (campaignInfo.title_en || campaignInfo.title_mm));
      setTxt('xmas-hero-desc', curLang === 'mm' ? (campaignInfo.message_mm || campaignInfo.message_en) : (campaignInfo.message_en || campaignInfo.message_mm));
      updateStatusBadge(campaignInfo);
    }

    const isDark = document.documentElement.getAttribute('data-xmas-theme') === 'dark';
    setTxt('xmas-theme-btn', isDark ? t.themeBtnLight : t.themeBtnDark);
  }

  function updateStatusBadge(info) {
    const t = STRINGS[curLang] || STRINGS.mm;
    const chip = $('xmas-status-chip');
    const txt = $('xmas-status-text');
    if (!chip || !txt) return;
    if (info.open) {
      chip.classList.remove('is-closed');
      let label = t.statusOpen;
      if (typeof info.remainingSlots === 'number') {
        label += curLang === 'mm' ? ` · ကျန် ${info.remainingSlots} နေရာ` : ` · ${info.remainingSlots} left`;
      }
      txt.textContent = label;
    } else {
      chip.classList.add('is-closed');
      if (info.reason === 'expired') txt.textContent = t.statusExpired;
      else if (info.reason === 'limit_reached') txt.textContent = t.statusFull;
      else txt.textContent = t.statusClosed;
    }
  }

  function updatePayAccountHint() {
    const t = STRINGS[curLang] || STRINGS.mm;
    const pt = ($('pay-type')?.value || '').toLowerCase();
    const acctInput = $('pay-account');
    const hintEl = $('hint-pay-account');
    if (!acctInput || !hintEl) return;
    if (pt === 'paypal') {
      hintEl.textContent = t.acctHintPaypal;
      acctInput.setAttribute('inputmode', 'email');
    } else if (['kpay', 'wavepay', 'ayapay', 'cbpay', 'uabpay', 'mytelpay', 'mptmoney'].includes(pt)) {
      hintEl.textContent = t.acctHintMobile;
      acctInput.setAttribute('inputmode', 'tel');
    } else {
      hintEl.textContent = t.acctHintDefault;
      acctInput.setAttribute('inputmode', 'text');
    }
  }

  function toggleTheme(nextTheme) {
    const current = document.documentElement.getAttribute('data-xmas-theme') || 'light';
    const target = nextTheme || (current === 'dark' ? 'light' : 'dark');
    document.documentElement.setAttribute('data-xmas-theme', target);
    try { localStorage.setItem('xmas_theme', target); } catch {}
    const t = STRINGS[curLang] || STRINGS.mm;
    const btn = $('xmas-theme-btn');
    if (btn) btn.textContent = target === 'dark' ? t.themeBtnLight : t.themeBtnDark;
  }

  function showFormError(msg) {
    const box = $('xmas-form-error');
    if (!box) return;
    if (!msg) {
      box.classList.add('is-hidden');
      box.textContent = '';
      return;
    }
    box.textContent = msg;
    box.classList.remove('is-hidden');
  }

  async function loadChallenge() {
    try {
      const res = await fetch('/api/christmas/challenge', {
        method: 'GET',
        headers: { 'Accept': 'application/json' },
        cache: 'no-store'
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        campaignOpen = false;
        showFormError(data?.error || 'Could not initialize secure Christmas form. Please refresh.');
        return;
      }
      campaignInfo = data;
      campaignOpen = Boolean(data.open);
      curChallengeToken = String(data.challengeToken || '');
      requiresInvite = Boolean(data.requiresInviteCode);

      const inviteWrap = $('invite-code-wrap');
      const inviteInput = $('invite-code');
      if (inviteWrap && inviteInput) {
        inviteWrap.classList.toggle('is-hidden', !requiresInvite);
        inviteInput.required = requiresInvite;
      }

      const closedBanner = $('xmas-closed-banner');
      const formWrap = $('xmas-form-section');
      if (!campaignOpen) {
        if (closedBanner) closedBanner.classList.remove('is-hidden');
        if (formWrap) formWrap.classList.add('is-hidden');
      } else {
        if (closedBanner) closedBanner.classList.add('is-hidden');
        if (formWrap) formWrap.classList.remove('is-hidden');
      }
      applyTexts();
    } catch {
      showFormError('Network error while connecting to Htet Official security endpoint.');
    }
  }

  function init() {
    // Restore saved theme & lang safely
    try {
      const savedTheme = localStorage.getItem('xmas_theme');
      if (savedTheme === 'dark' || savedTheme === 'light') {
        document.documentElement.setAttribute('data-xmas-theme', savedTheme);
      }
      const savedLang = localStorage.getItem('site_lang');
      if (savedLang === 'en' || savedLang === 'mm') curLang = savedLang;
    } catch {}

    const form = $('xmas-form');
    if (form) initValidationEvents(form);

    $('xmas-lang-btn')?.addEventListener('click', () => {
      curLang = curLang === 'mm' ? 'en' : 'mm';
      applyTexts();
    });

    $('xmas-theme-btn')?.addEventListener('click', () => toggleTheme());

    // Toggle conditional "Other" gender input
    document.querySelectorAll('input[name="gender"]').forEach((radio) => {
      radio.addEventListener('change', () => {
        const isOther = radio.value === 'other' && radio.checked;
        const wrap = $('gender-custom-wrap');
        const inp = $('gender-custom');
        if (wrap && inp) {
          wrap.classList.toggle('is-hidden', !isOther);
          inp.required = isOther;
          if (!isOther) {
            inp.value = '';
            inp.classList.remove('user-invalid-fallback', 'user-valid-fallback');
            inp.setAttribute('aria-invalid', 'false');
          }
        }
      });
    });

    // Toggle conditional "Other" pay type input & dynamic hints
    $('pay-type')?.addEventListener('change', () => {
      const val = $('pay-type').value;
      const isOther = val === 'other';
      const wrap = $('pay-custom-wrap');
      const inp = $('pay-custom');
      if (wrap && inp) {
        wrap.classList.toggle('is-hidden', !isOther);
        inp.required = isOther;
        if (!isOther) {
          inp.value = '';
          inp.classList.remove('user-invalid-fallback', 'user-valid-fallback');
          inp.setAttribute('aria-invalid', 'false');
        }
      }
      updatePayAccountHint();
    });

    // Live character counter on optional note
    $('xmas-note')?.addEventListener('input', () => {
      const len = ($('xmas-note').value || '').length;
      const cnt = $('xmas-note-count');
      if (cnt) cnt.textContent = `${len} / 400`;
    });

    // Copy claim reference button
    $('xmas-copy-code-btn')?.addEventListener('click', async () => {
      const code = ($('xmas-receipt-code')?.textContent || '').trim();
      if (!code) return;
      try {
        await navigator.clipboard.writeText(code);
        const t = STRINGS[curLang] || STRINGS.mm;
        $('xmas-copy-code-btn').textContent = t.copiedBtn;
        setTimeout(() => { $('xmas-copy-code-btn').textContent = t.copyBtn; }, 2200);
      } catch {}
    });

    // Secure Form Submission (Prevent IME premature submit & double-post)
    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (e.isComposing) return;
      showFormError('');

      // Validate radio fieldset explicitly
      const checkedGender = form.querySelector('input[name="gender"]:checked');
      const genderFs = $('gender-fieldset');
      if (!checkedGender) {
        if (genderFs) genderFs.classList.add('is-invalid');
      } else if (genderFs) {
        genderFs.classList.remove('is-invalid');
      }

      if (!form.checkValidity() || !checkedGender) {
        const firstInvalid = form.querySelector(':invalid');
        if (firstInvalid) {
          firstInvalid.focus();
          announceError(firstInvalid);
        } else if (!checkedGender) {
          const firstRadio = form.querySelector('input[name="gender"]');
          firstRadio?.focus();
        }
        return;
      }

      if (!campaignOpen || !curChallengeToken) {
        showFormError('Security session missing — refreshing page status...');
        await loadChallenge();
        return;
      }

      const submitBtn = $('xmas-submit-btn');
      const submitTxt = $('xmas-submit-text');
      const t = STRINGS[curLang] || STRINGS.mm;
      if (submitBtn) submitBtn.disabled = true;
      if (submitTxt) submitTxt.textContent = t.submittingBtn;

      const payload = {
        recipient_name: ($('recipient-name')?.value || '').trim(),
        gender: checkedGender.value,
        gender_custom: checkedGender.value === 'other' ? ($('gender-custom')?.value || '').trim() : '',
        pay_type: $('pay-type')?.value || '',
        pay_type_custom: ($('pay-type')?.value === 'other') ? ($('pay-custom')?.value || '').trim() : '',
        pay_account: ($('pay-account')?.value || '').trim(),
        pay_account_name: ($('pay-holder')?.value || '').trim(),
        invite_code: requiresInvite ? ($('invite-code')?.value || '').trim() : '',
        note: ($('xmas-note')?.value || '').trim(),
        website_url: ($('xmas-hp-url')?.value || '').trim(),
        challenge_token: curChallengeToken
      };

      try {
        const res = await fetch('/api/christmas/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) {
          showFormError(data?.error || 'တင်သွင်းမှု မအောင်မြင်ပါ။ ထပ်မံကြိုးစားကြည့်ပါ။');
          if (res.status === 403 && !data?.closed) {
            await loadChallenge();
          }
          if (submitBtn) submitBtn.disabled = false;
          if (submitTxt) submitTxt.textContent = t.submitBtn;
          return;
        }

        // Render safe receipt view via textContent only
        $('xmas-form-section')?.classList.add('is-hidden');
        $('xmas-receipt-section')?.classList.remove('is-hidden');
        if ($('xmas-receipt-code')) $('xmas-receipt-code').textContent = String(data.claimCode || '');
        if ($('xmas-receipt-name')) {
          $('xmas-receipt-name').textContent = `${payload.recipient_name} · ${payload.pay_type.toUpperCase()}`;
        }
        announcer.textContent = t.receiptTitle;
      } catch {
        showFormError('ကွန်ရက်ချိတ်ဆက်မှု ပြတ်တောက်နေပါသည်။ ထပ်မံကြိုးစားကြည့်ပါ။');
        if (submitBtn) submitBtn.disabled = false;
        if (submitTxt) submitTxt.textContent = t.submitBtn;
      }
    });

    applyTexts();
    loadChallenge();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
