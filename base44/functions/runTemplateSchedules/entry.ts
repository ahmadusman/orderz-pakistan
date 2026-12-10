import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { addYearsInZone, isValidTimeZone, parseScheduleInstant } from '../../shared/vendorTime.ts';
import { applyTemplateToGroup, rowsOf } from '../../shared/vendorTemplates.ts';

// SCHEDULED TEMPLATE RUNNER — applies TemplateSchedule rows with nobody logged in.
//
// Called every 10 minutes by the "Apply Template Schedules" workflow. The design
// write is group-wide and therefore touches stores the caller could never write
// through RLS, so it runs with the service role; the endpoint itself is
// admin-only (the workflow calls it as an admin) so a stranger cannot trigger it.
//
// Timezones: apply_at / revert_at are resolved in each schedule's own store
// vendor_timezone, and a yearly recurrence advances on the store's WALL CLOCK,
// so a 9:00 AM seasonal look stays 9:00 AM next year through DST.
//
// Idempotency: only status="pending" rows are applied, and a row whose
// last_run_at is already at/after its apply_at is skipped, so a re-run in the
// same window can never apply the same schedule twice.

const MAX_ROWS = 500;

/** The group's representative store profile + its timezone. */
async function groupContext(base44: any, scope: string) {
  const grouped = rowsOf(
    await base44.asServiceRole.entities.PublicVendorProfile.filter({ group_id: scope }, null, 1)
  );
  const profile = grouped[0] || rowsOf(
    await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: scope }, null, 1)
  )[0] || null;
  const tz = profile?.vendor_timezone && isValidTimeZone(profile.vendor_timezone)
    ? profile.vendor_timezone
    : 'UTC';
  return { profile, tz };
}

async function loadTemplate(base44: any, id: string) {
  if (!id) return null;
  return base44.asServiceRole.entities.VendorTemplate
    .get(id)
    .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const now = new Date();
    const outcomes: any[] = [];

    const pending = rowsOf(
      await base44.asServiceRole.entities.TemplateSchedule.filter({ status: 'pending' }, '-apply_at', MAX_ROWS)
    );
    const applied = rowsOf(
      await base44.asServiceRole.entities.TemplateSchedule.filter({ status: 'applied' }, '-apply_at', MAX_ROWS)
    );

    // ── APPLY ────────────────────────────────────────────────────────────
    for (const schedule of pending) {
      const scope = String(schedule.group_id || '').trim();
      try {
        if (!scope) throw new Error('schedule has no group_id');

        const { profile, tz } = await groupContext(base44, scope);
        if (!profile) throw new Error(`no store profile for group ${scope}`);

        const applyAt = parseScheduleInstant(schedule.apply_at, tz);
        if (!applyAt || applyAt.getTime() > now.getTime()) continue;

        const lastRun = parseScheduleInstant(schedule.last_run_at, tz);
        if (lastRun && lastRun.getTime() >= applyAt.getTime()) continue;

        const template = await loadTemplate(base44, String(schedule.template_id || ''));
        if (!template) {
          await base44.asServiceRole.entities.TemplateSchedule.update(schedule.id, {
            status: 'cancelled',
            last_run_at: now.toISOString(),
          });
          outcomes.push({ schedule_id: schedule.id, group_id: scope, result: 'failed', reason: 'template deleted' });
          continue;
        }
        if (String(template.group_id || '') !== scope) {
          throw new Error('template belongs to another group');
        }

        const run = await applyTemplateToGroup(base44, template, profile);
        const yearly = schedule.recurrence === 'yearly';

        // Yearly looks repeat: park the row back to pending on next year's date.
        const patch: any = {
          status: 'pending',
          last_run_at: now.toISOString(),
        };
        if (yearly) patch.apply_at = addYearsInZone(applyAt, 1, tz).toISOString();
        else patch.status = 'applied';

        await base44.asServiceRole.entities.TemplateSchedule.update(schedule.id, patch);

        outcomes.push({
          schedule_id: schedule.id,
          group_id: scope,
          result: 'applied',
          template: template.name,
          stores: run.members,
          timezone: tz,
          next_apply_at: yearly ? patch.apply_at : null,
        });
      } catch (e: any) {
        outcomes.push({ schedule_id: schedule.id, group_id: scope, result: 'failed', reason: e?.message || String(e) });
      }
    }

    // ── REVERT ───────────────────────────────────────────────────────────
    // One-off schedules that are live, plus a repeating one already applied this
    // cycle (its row is back to pending for next year).
    const revertCandidates = [
      ...applied,
      ...pending.filter((s: any) => s.recurrence === 'yearly' && s.last_run_at),
    ];

    for (const schedule of revertCandidates) {
      const scope = String(schedule.group_id || '').trim();
      try {
        const revertId = String(schedule.revert_template_id || '').trim();
        const revertRaw = String(schedule.revert_at || '').trim();
        if (!revertId || !revertRaw) continue;

        const { profile, tz } = await groupContext(base44, scope);
        if (!profile) throw new Error(`no store profile for group ${scope}`);

        const revertAt = parseScheduleInstant(revertRaw, tz);
        if (!revertAt || revertAt.getTime() > now.getTime()) continue;

        const template = await loadTemplate(base44, revertId);
        if (!template) {
          await base44.asServiceRole.entities.TemplateSchedule.update(schedule.id, {
            status: 'cancelled',
            last_run_at: now.toISOString(),
          });
          outcomes.push({ schedule_id: schedule.id, group_id: scope, result: 'failed', reason: 'revert template deleted' });
          continue;
        }
        if (String(template.group_id || '') !== scope) {
          throw new Error('revert template belongs to another group');
        }

        const run = await applyTemplateToGroup(base44, template, profile);
        const yearly = schedule.recurrence === 'yearly';

        const patch: any = { last_run_at: now.toISOString() };
        if (yearly) {
          // Repeat next year: keep pending and move the revert window forward.
          patch.status = 'pending';
          patch.revert_at = addYearsInZone(revertAt, 1, tz).toISOString();
        } else {
          patch.status = 'reverted';
        }

        await base44.asServiceRole.entities.TemplateSchedule.update(schedule.id, patch);

        outcomes.push({
          schedule_id: schedule.id,
          group_id: scope,
          result: 'reverted',
          template: template.name,
          stores: run.members,
          timezone: tz,
        });
      } catch (e: any) {
        outcomes.push({ schedule_id: schedule.id, group_id: scope, result: 'failed', reason: e?.message || String(e) });
      }
    }

    return Response.json({ ok: true, ran_at: now.toISOString(), outcomes });
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}