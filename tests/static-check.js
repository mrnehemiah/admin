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
    process.stderr.write(`\nSyntax error: ${path.relative(root, file)}\n`);
    process.stderr.write(result.stderr || result.stdout || 'Node syntax check failed.\n');
  }
}

const dangerUi = fs.readFileSync(path.join(root, 'js/danger-zone.js'), 'utf8');
const dangerFunction = fs.readFileSync(path.join(root, 'supabase/functions/zune-danger-zone-admin/index.ts'), 'utf8');
const systemControlMigration = fs.readFileSync(path.join(root, 'supabase/migrations/20261201055000_disable_danger_zone_aal2_gate.sql'), 'utf8');
const dangerSources = [
  ['js/danger-zone.js', dangerUi],
  ['supabase/functions/zune-danger-zone-admin/index.ts', dangerFunction],
  ['supabase/migrations/20261201055000_disable_danger_zone_aal2_gate.sql', systemControlMigration]
];
const forbiddenMfaMarkers = ['getAuthenticatorAssuranceLevel', 'MFA_REQUIRED', 'ensureAal2', 'auth.mfa', 'aal2'];

for (const [name, source] of dangerSources) {
  const executableSource = source.replace(/^\\s*--.*$/gm, '');
  for (const marker of forbiddenMfaMarkers) {
    if (executableSource.toLowerCase().includes(marker.toLowerCase())) {
      failed += 1;
      process.stderr.write(`\nUnexpected MFA gate marker "${marker}" remains in ${name}.\n`);
    }
  }
}

const requiredAdminGuards = [
  ['js/danger-zone.js', dangerUi, 'ensureAdminSession'],
  ['js/danger-zone.js', dangerUi, 'ZUNE_AUTH_READY'],
  ['supabase/functions/zune-danger-zone-admin/index.ts', dangerFunction, 'authClient.auth.getUser(token)'],
  ['supabase/functions/zune-danger-zone-admin/index.ts', dangerFunction, 'adminProfile.role !== "admin"'],
  ['supabase/functions/zune-danger-zone-admin/index.ts', dangerFunction, 'account_status'],
  ['supabase/functions/zune-danger-zone-admin/index.ts', dangerFunction, 'removed_at'],
  ['supabase/migrations/20261201055000_disable_danger_zone_aal2_gate.sql', systemControlMigration, 'public.zune_current_session_valid()'],
  ['supabase/migrations/20261201055000_disable_danger_zone_aal2_gate.sql', systemControlMigration, 'public.zune_is_admin()']
];

for (const [name, source, marker] of requiredAdminGuards) {
  if (!source.includes(marker)) {
    failed += 1;
    process.stderr.write(`\nRequired Admin authorization guard "${marker}" missing from ${name}.\n`);
  }
}

if (failed) {
  process.stderr.write(`\nValidation failed: ${failed} issue(s) across ${files.length} JavaScript files.\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`Validated ${files.length} JavaScript files and Danger Zone MFA-off authorization policy successfully.\n`);
}
