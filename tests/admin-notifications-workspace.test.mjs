import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const js = readFileSync(new URL('../js/notifications.js', import.meta.url), 'utf8');

test('Admin notifications inbox has useful filters and readable event details', () => {
  for (const marker of [
    'adminNotifSearch','adminNotifFilter','adminNotifPriority','adminNotifCategory',
    'adminNotifTotal','adminNotifUnread','adminNotifHigh','adminNotifToday',
    'notification-detail-grid','Maelezo ya ziada','Fungua sehemu husika',
    'zune-admin-inbox','ADMIN ONLY'
  ]) assert.ok(js.includes(marker), marker + ' missing');
});

test('Admin inbox is explicitly authorized and isolated to admin_notifications', () => {
  assert.ok(js.includes('await authorizeAdmin(db)'));
  assert.ok(js.includes("profile?.role!=='admin'"));
  assert.ok(js.includes("core().cfg.TABLES.notifications||'admin_notifications'"));
  assert.ok(!js.includes("from('notifications')"), 'Admin inbox must not query Marketplace notifications');
  assert.ok(!js.includes("from('notification_outbox')"), 'Delivery outbox belongs to communication intelligence');
});

test('Admin inbox supports read-state actions and realtime updates', () => {
  assert.ok(js.includes("update({is_read:true,read_at:new Date().toISOString()})"));
  assert.ok(js.includes('markAllRead'));
  assert.ok(js.includes("event:'*'"));
  assert.ok(js.includes("payload.eventType==='INSERT'"));
  assert.ok(js.includes("payload.eventType==='UPDATE'"));
});
