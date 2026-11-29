drop policy if exists zune_danger_delivery_driver_audit_logs_guard on public.delivery_driver_audit_logs;
create policy zune_danger_delivery_driver_audit_logs_guard on public.delivery_driver_audit_logs as restrictive
for all to authenticated
using(zune_access.system_module_enabled('delivery') or zune_access.is_current_admin())
with check(zune_access.system_module_enabled('delivery') or zune_access.is_current_admin());

drop policy if exists zune_danger_delivery_driver_invitations_guard on public.delivery_driver_invitations;
create policy zune_danger_delivery_driver_invitations_guard on public.delivery_driver_invitations as restrictive
for all to authenticated
using(zune_access.system_module_enabled('delivery') or zune_access.is_current_admin())
with check(zune_access.system_module_enabled('delivery') or zune_access.is_current_admin());

drop policy if exists zune_danger_delivery_driver_vehicle_changes_guard on public.delivery_driver_vehicle_change_requests;
create policy zune_danger_delivery_driver_vehicle_changes_guard on public.delivery_driver_vehicle_change_requests as restrictive
for all to authenticated
using(zune_access.system_module_enabled('delivery') or zune_access.is_current_admin())
with check(zune_access.system_module_enabled('delivery') or zune_access.is_current_admin());
