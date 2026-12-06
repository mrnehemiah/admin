(() => {
  'use strict';
  const root = () => document.getElementById('settingsPage');
  const activate = (name) => {
    const page = root();
    if (!page) return;
    const tabs = [...page.querySelectorAll('[data-settings-tab]')];
    const panels = [...page.querySelectorAll('[data-settings-panel]')];
    if (!panels.some(panel => panel.dataset.settingsPanel === name)) name = 'overview';
    tabs.forEach(tab => {
      const active = tab.dataset.settingsTab === name;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    panels.forEach(panel => {
      const active = panel.dataset.settingsPanel === name;
      panel.classList.toggle('active', active);
      panel.setAttribute('aria-hidden', active ? 'false' : 'true');
    });
    page.dataset.activeSettingsTab = name;
  };
  document.addEventListener('click', event => {
    const tab = event.target.closest('#settingsPage [data-settings-tab]');
    if (!tab) return;
    event.preventDefault();
    activate(tab.dataset.settingsTab);
  });
  document.addEventListener('zune:page-changed', event => {
    if (event.detail?.page === 'settings') activate(root()?.dataset.activeSettingsTab || 'overview');
  });
  document.addEventListener('DOMContentLoaded', () => activate('overview'));
  window.ZUNE_SETTINGS_WORKSPACE = { activate };
})();
