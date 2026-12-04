(() => {
  'use strict';

  const form = document.getElementById('adminLoginForm');
  const msg = document.getElementById('loginMessage');
  const btn = document.getElementById('loginButton');
  const card = document.querySelector('.login-card');
  const sw = (navigator.language || '').toLowerCase().startsWith('sw');

  const say = (en, swText) => sw ? swText : en;
  const setMessage = (value, isError = true) => {
    if (!msg) return;
    msg.className = isError ? 'login-error' : '';
    msg.textContent = value || '';
  };
  const setBusy = (busy, label) => {
    if (btn) {
      btn.disabled = !!busy;
      if (label) btn.textContent = label;
    }
  };

  async function getAdminProfile(user) {
    const { data: profile, error } = await window.zuneSupabase
      .from('profiles')
      .select('id,role,account_status')
      .eq('id', user.id)
      .maybeSingle();
    if (error) throw error;
    if (!profile || String(profile.role || '').toLowerCase() !== 'admin' ||
        /blocked|suspend|disabled|removed/i.test(String(profile.account_status || ''))) {
      await window.zuneSupabase.auth.signOut();
      throw new Error(say('This account is not authorized for Admin access.', 'Akaunti hii haina ruhusa ya Admin Mkuu.'));
    }
    return profile;
  }

  function safeDestination() {
    const requested = new URLSearchParams(location.search).get('redirect') || 'index.html';
    try {
      const url = new URL(requested, location.origin);
      if (url.origin === location.origin && url.pathname !== '/login.html') return url.href;
    } catch (_) {}
    return new URL('index.html', location.href).href;
  }

  function makeGate() {
    if (form) form.hidden = true;
    if (msg) msg.textContent = '';
    let gate = document.getElementById('adminMfaGate');
    if (!gate) {
      gate = document.createElement('section');
      gate.id = 'adminMfaGate';
      gate.style.cssText = 'margin-top:18px;padding:16px;border:1px solid rgba(225,190,110,.28);border-radius:14px;background:#081e18';
      card.appendChild(gate);
    }
    gate.hidden = false;
    return gate;
  }

  async function collectCode({ title, description, qrCode, secret, factorId, challengeId }) {
    const gate = makeGate();
    gate.replaceChildren();
    const heading = document.createElement('h2');
    heading.textContent = title;
    heading.style.cssText = 'font-size:18px;color:#f0d99c;margin:0 0 8px';
    const intro = document.createElement('p');
    intro.textContent = description;
    gate.append(heading, intro);

    if (qrCode) {
      const image = document.createElement('img');
      image.alt = 'ZUNE Admin authenticator QR code';
      image.src = qrCode;
      image.style.cssText = 'display:block;width:min(220px,100%);margin:14px auto;background:white;padding:10px;border-radius:12px';
      gate.appendChild(image);
    }
    if (secret) {
      const secretLabel = document.createElement('p');
      secretLabel.textContent = say('Manual setup key:', 'Secret key ya kuingiza mwenyewe:');
      const secretCode = document.createElement('code');
      secretCode.textContent = secret;
      secretCode.style.cssText = 'display:block;overflow-wrap:anywhere;text-align:center;color:#fff;padding:10px;background:#0004;border-radius:8px';
      gate.append(secretLabel, secretCode);
    }

    const fieldLabel = document.createElement('label');
    fieldLabel.textContent = say('6-digit authenticator code', 'Msimbo wa tarakimu 6');
    fieldLabel.style.cssText = 'display:block;margin:14px 0 7px;color:#f0d99c;font-size:11px';
    const input = document.createElement('input');
    input.type = 'text';
    input.inputMode = 'numeric';
    input.autocomplete = 'one-time-code';
    input.pattern = '[0-9]{6}';
    input.maxLength = 6;
    input.required = true;
    input.placeholder = '000000';
    input.style.cssText = 'width:100%;padding:13px;border-radius:10px;border:1px solid rgba(225,190,110,.2);background:#102c24;color:white;letter-spacing:5px;text-align:center';
    const error = document.createElement('p');
    error.className = 'login-error';
    error.setAttribute('role', 'alert');
    const submit = document.createElement('button');
    submit.type = 'button';
    submit.textContent = say('Verify and continue', 'Thibitisha na endelea');
    submit.style.cssText = 'width:100%;margin-top:14px;padding:13px;border:0;border-radius:10px;background:linear-gradient(135deg,#e9d18f,#bd9147);font-weight:800;color:#14251d';
    const exit = document.createElement('button');
    exit.type = 'button';
    exit.textContent = say('Sign out', 'Toka kwenye akaunti');
    exit.style.cssText = 'width:100%;margin-top:8px;padding:10px;border:1px solid rgba(225,190,110,.2);border-radius:10px;background:transparent;color:#f0d99c';
    gate.append(fieldLabel, input, error, submit, exit);
    input.focus();

    return new Promise((resolve, reject) => {
      submit.addEventListener('click', async () => {
        const code = input.value.trim();
        if (!/^\d{6}$/.test(code)) {
          error.textContent = say('Enter a valid 6-digit code.', 'Weka msimbo sahihi wa tarakimu 6.');
          return;
        }
        submit.disabled = true;
        error.textContent = '';
        try {
          const { error: verifyError } = await window.zuneSupabase.auth.mfa.verify({ factorId, challengeId, code });
          if (verifyError) throw verifyError;
          const { data: aal, error: aalError } = await window.zuneSupabase.auth.mfa.getAuthenticatorAssuranceLevel();
          if (aalError) throw aalError;
          if (aal?.currentLevel !== 'aal2') throw new Error(say('MFA verification did not establish AAL2. Try again.', 'Uthibitishaji haujakamilisha AAL2. Jaribu tena.'));
          resolve(true);
        } catch (err) {
          error.textContent = err.message || say('Verification failed.', 'Uthibitishaji umeshindikana.');
          submit.disabled = false;
          input.value = '';
          input.focus();
        }
      });
      exit.addEventListener('click', async () => {
        try { await window.zuneSupabase.auth.signOut(); } finally { location.replace('login.html'); }
      });
    });
  }

  async function enforceAdminMfa() {
    const { data: factorData, error: factorsError } = await window.zuneSupabase.auth.mfa.listFactors();
    if (factorsError) throw factorsError;
    let verified = (factorData?.totp || []).filter(factor => factor.status === 'verified');

    if (!verified.length) {
      for (const pending of (factorData?.totp || []).filter(factor => factor.status !== 'verified')) {
        const { error } = await window.zuneSupabase.auth.mfa.unenroll({ factorId: pending.id });
        if (error) throw error;
      }
      const { data, error } = await window.zuneSupabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'ZUNE Admin Authenticator'
      });
      if (error) throw error;
      const { data: challenge, error: challengeError } = await window.zuneSupabase.auth.mfa.challenge({ factorId: data.id });
      if (challengeError) throw challengeError;
      return collectCode({
        title: say('Protect your Admin account with 2FA', 'Linda akaunti ya Admin kwa 2FA'),
        description: say('Scan this QR code using an authenticator app, then enter the 6-digit code. Admin access stays locked until verification succeeds.', 'Scan QR code hii kwa Authenticator, kisha weka msimbo wa tarakimu 6. Mfumo wa Admin utafunguliwa baada ya uthibitisho kufanikiwa.'),
        qrCode: data.totp.qr_code,
        secret: data.totp.secret,
        factorId: data.id,
        challengeId: challenge.id
      });
    }

    const { data: aal, error: aalError } = await window.zuneSupabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aalError) throw aalError;
    if (aal?.currentLevel === 'aal2') return true;

    const factor = verified[0];
    const { data: challenge, error: challengeError } = await window.zuneSupabase.auth.mfa.challenge({ factorId: factor.id });
    if (challengeError) throw challengeError;
    return collectCode({
      title: say('Verify your Admin sign-in', 'Thibitisha kuingia kwa Admin'),
      description: say('Enter the current 6-digit code from your authenticator app to continue.', 'Weka msimbo wa sasa wa tarakimu 6 kutoka kwenye Authenticator ili kuendelea.'),
      factorId: factor.id,
      challengeId: challenge.id
    });
  }

  async function finishAdminSignIn(user) {
    await getAdminProfile(user);
    const passed = await enforceAdminMfa();
    if (!passed) return;
    location.replace(safeDestination());
  }

  async function resumeExistingSession() {
    const { data: { session }, error } = await window.zuneSupabase.auth.getSession();
    if (error) throw error;
    if (session?.user) {
      setBusy(true, say('Checking secure session…', 'Inakagua session salama...'));
      await finishAdminSignIn(session.user);
    }
  }

  if (!window.zuneSupabase) {
    setMessage('Supabase haijaunganishwa.');
    return;
  }

  resumeExistingSession().catch(error => {
    setMessage(error.message || say('Unable to verify Admin session.', 'Imeshindikana kuthibitisha session ya Admin.'));
    setBusy(false, say('Ingia kwenye mfumo', 'Ingia kwenye mfumo'));
  });

  form?.addEventListener('submit', async event => {
    event.preventDefault();
    setMessage('');
    setBusy(true, say('Signing in…', 'Inaingia...'));
    try {
      const { data, error } = await window.zuneSupabase.auth.signInWithPassword({
        email: document.getElementById('email').value.trim(),
        password: document.getElementById('password').value
      });
      if (error) throw error;
      await finishAdminSignIn(data.user);
    } catch (err) {
      setMessage(err.message || say('Unable to sign in.', 'Imeshindikana kuingia.'));
      setBusy(false, say('Ingia kwenye mfumo', 'Ingia kwenye mfumo'));
    }
  });
})();