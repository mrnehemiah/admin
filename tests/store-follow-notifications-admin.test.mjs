import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../js/store-follow-notifications-admin.js', import.meta.url), 'utf8');
const page = readFileSync(new URL('../pages/notifications.html', import.meta.url), 'utf8');
const shell = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('Store follower notification controls use an authenticated Admin session and protected overview RPC', () => {
  for (const marker of ['auth.getUser()', "profile?.role!=='admin'", "client.rpc('zune_admin_store_notification_overview')", "from('notification_types').update"]) {
    assert.ok(source.includes(marker), marker + ' missing');
  }
});

test('Store follower event types and channels are manageable from Admin notifications surfaces', () => {
  for (const marker of ['store_new_product','store_price_drop','store_offer','store_restock','store_reel','store_live','store_announcement','store_service_update','store_profile_update','in_app','push','email']) {
    assert.ok(source.includes(marker), marker + ' missing');
  }
  assert.ok(page.includes('store-follow-notifications-admin.js'));
  assert.ok(shell.includes('store-follow-notifications-admin.js'));
});
