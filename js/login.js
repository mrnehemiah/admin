(() => {
  'use strict';

  const form = document.getElementById('adminLoginForm');
  const msg = document.getElementById('loginMessage');
  const btn = document.getElementById('loginButton');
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

  async function finishAdminSignIn(user) {
    await getAdminProfile(user);
    // Admin access uses the verified account role and active account state.
    // Two-factor authentication remains disabled across ZUNE until explicitly re-enabled.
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