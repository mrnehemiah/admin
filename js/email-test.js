(() => {
  'use strict';

  const button = () => document.getElementById('sendSmtpTestEmailBtn');
  const status = () => document.getElementById('smtpTestEmailStatus');
  const client = () => window.zuneSupabase;

  function show(message, kind = 'info') {
    const node = status();
    if (!node) return;
    node.textContent = message;
    node.dataset.state = kind;
  }

  async function sendTestEmail() {
    const btn = button();
    const supabase = client();
    if (!btn || btn.disabled) return;

    if (!supabase?.functions?.invoke) {
      show('Supabase client haijaunganishwa. Fungua upya Admin Panel kisha ujaribu tena.', 'error');
      return;
    }

    btn.disabled = true;
    const original = btn.textContent;
    btn.textContent = 'Inatuma email ya majaribio…';
    show('Inathibitisha session ya Admin na kutuma email ya majaribio…');

    try {
      if (window.ZUNE_AUTH_READY) await window.ZUNE_AUTH_READY;

      const { data, error } = await supabase.functions.invoke('zune-send-email', {
        body: { action: 'send_test' }
      });

      if (error) {
        let detail = error.message || 'Ombi la email limeshindwa.';
        try {
          const response = error.context;
          if (response && typeof response.json === 'function') {
            const payload = await response.json();
            detail = payload.error || payload.message || detail;
          }
        } catch (_) { /* Keep the safe generic error message. */ }
        throw new Error(detail);
      }
      if (!data?.success) throw new Error(data?.error || 'SMTP haikuthibitisha kutuma email.');

      const recipient = data.sent_to ? ' kwenda ' + data.sent_to : '';
      show('Mafanikio: Gmail SMTP imekubali email ya majaribio' + recipient + '. Angalia Inbox na Spam kuthibitisha imepokelewa.', 'success');
      if (window.ZUNE_LAYOUT?.toast) {
        window.ZUNE_LAYOUT.toast('Email ya majaribio imekubaliwa na Gmail SMTP.', 'success');
      }
    } catch (error) {
      const message = String(error?.message || error);
      show('Imeshindikana kutuma email: ' + message + '. Hakikisha Admin amekamilisha MFA (AAL2) na SMTP Secrets zipo sahihi Supabase Edge Functions.', 'error');
      console.error('ZUNE SMTP test failed:', message);
      if (window.ZUNE_LAYOUT?.toast) window.ZUNE_LAYOUT.toast('Jaribio la SMTP limeshindwa.', 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = original;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    button()?.addEventListener('click', sendTestEmail);
  });
})();
