'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const excluded = new Set(['.git', 'node_modules', 'android-app']);
const files = [];

function collect(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!excluded.has(entry.name)) collect(path.join(directory, entry.name));
      continue;
    }
    if (entry.isFile() && entry.name.endsWith('.js') && path.resolve(directory, entry.name) !== __filename) {
      files.push(path.join(directory, entry.name));
    }
  }
}

collect(root);
let failed = 0;
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) {
    failed += 1;
    process.stderr.write('\nSyntax error: ' + path.relative(root, file) + '\n');
    process.stderr.write(result.stderr || result.stdout || 'Node syntax check failed.\n');
  }
}

const sourceSpecs = [
  {
    path: 'js/danger-zone.js',
    required: ['ensureAdminSession', 'ZUNE_AUTH_READY']
  },
  {
    path: 'js/notification-campaigns.js',
    required: ['client.auth.getUser()', "profile?.role !== 'admin'", 'ZUNE_AUTH_READY']
  },
  {
    path: 'supabase/functions/zune-danger-zone-admin/index.ts',
    required: ['authClient.auth.getUser(token)', 'adminProfile.role !== "admin"', 'account_status', 'removed_at']
  },
  {
    path: 'supabase/functions/zune-notification-worker/index.ts',
    required: ['auth.auth.getUser(token)', 'profile?.role!=="admin"', 'account_status', 'removed_at', 'verify_zune_notification_cron_token']
  },
  {
    path: 'supabase/functions/zune-send-email/index.ts',
    required: ['auth.auth.getUser(token)', 'profile.role !== "admin"', 'account_status', 'removed_at']
  },
  {
    path: 'supabase/migrations/20261206172912_disable_danger_zone_no2fa_gate.sql',
    required: ['public.zune_current_session_valid()', 'public.zune_is_admin()']
  },
  {
    path: 'js/zune-payment-center.js',
    required: ['zune_admin_payment_finance_summary', 'zune_admin_confirm_cod_collection', 'admin_review_wallet_refund', 'zune_admin_review_dispute', "p_status:'all'", 'readAll']
  },
  {
    path: 'supabase/migrations/20261206160000_enterprise_payment_operations.sql',
    required: ['zune_cash_collection_confirmations', 'zune_admin_confirm_cod_collection', 'net_collected_tzs', 'zune_admin_review_dispute', 'zune_admin_payment_audit_feed']
  },
  {
    path: 'supabase/functions/zune-supabase-management/index.ts',
    required: ['authClient.auth.getUser(bearer)', 'profile.role !== "admin"', 'ZUNE_SUPABASE_MANAGEMENT_TOKEN', 'database/query/read-only', 'adminClient.auth.admin.listUsers', 'adminClient.storage.listBuckets']
  }
];
const forbiddenMfaMarkers = ['getAuthenticatorAssuranceLevel', 'MFA_REQUIRED', 'ensureAal2', 'auth.mfa', 'aal2'];

for (const spec of sourceSpecs) {
  const fullPath = path.join(root, spec.path);
  if (!fs.existsSync(fullPath)) {
    failed += 1;
    process.stderr.write('\nRequired security source missing: ' + spec.path + '\n');
    continue;
  }
  const source = fs.readFileSync(fullPath, 'utf8');
  for (const marker of forbiddenMfaMarkers) {
    if (source.toLowerCase().includes(marker.toLowerCase())) {
      failed += 1;
      process.stderr.write('\nUnexpected MFA gate marker "' + marker + '" remains in ' + spec.path + '.\n');
    }
  }
  for (const marker of spec.required) {
    if (!source.includes(marker)) {
      failed += 1;
      process.stderr.write('\nRequired Admin authorization marker "' + marker + '" missing from ' + spec.path + '.\n');
    }
  }
}

const adminHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const emailTest = fs.readFileSync(path.join(root, 'js/email-test.js'), 'utf8');
if (adminHtml.includes('\\n')) {
  failed += 1;
  process.stderr.write('Literal newline escape artifact found in index.html.\\n');
}
for (const marker of ['zpmCodForm', 'zpmCodPendingRows', 'zpmRefunds', 'zpmDisputes', 'zpmProviderRows', 'zpmManualRows', 'zpmExport', 'zpmPagination', 'zpmFeeIndividual', 'zpmFeeStore']) {
  if (!adminHtml.includes(marker)) {
    failed += 1;
    process.stderr.write('Payment operations UI marker missing: ' + marker + '.\\n');
  }
}

for (const [name, source] of [['index.html', adminHtml], ['js/email-test.js', emailTest]]) {
  if (source.includes('AAL2')) {
    failed += 1;
    process.stderr.write('\nStale AAL2 copy remains in ' + name + '.\n');
  }
}

if (failed) {
  process.stderr.write('\nValidation failed: ' + failed + ' issue(s) across ' + files.length + ' JavaScript files.\n');
  process.exitCode = 1;
} else {
  process.stdout.write('Validated ' + files.length + ' JavaScript files and ZUNE no-2FA Admin authorization policy successfully.\n');
}
