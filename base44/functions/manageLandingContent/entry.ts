import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { sanitizeBlocks } from '../../shared/landingBlocks.ts';

// The ONLY writer of LandingContent. Admin-only (server-enforced), and every
// payload is validated + sanitised before it is stored, so the public page can
// never render script injection, javascript: links or broken block shapes.
//
// actions:
//   save_draft    { blocks }  -> validates, writes draft_blocks
//   publish       {}          -> copies draft_blocks -> blocks (goes live)
//   discard_draft {}          -> draft_blocks := blocks
const KEY = 'home';

async function findRecord(base44) {
  const { items } = await base44.asServiceRole.entities.LandingContent.filter({ key: KEY }, { limit: 1 });
  return items[0] || null;
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '');
    const record = await findRecord(base44);
    const now = new Date().toISOString();
    const actor = user.email || user.id;

    if (action === 'save_draft') {
      const draft = sanitizeBlocks(body.blocks);
      if (record) {
        await base44.asServiceRole.entities.LandingContent.update(record.id, {
          draft_blocks: draft,
          updated_at: now,
          updated_by: actor,
        });
      } else {
        await base44.asServiceRole.entities.LandingContent.create({
          key: KEY,
          blocks: draft,
          draft_blocks: draft,
          updated_at: now,
          updated_by: actor,
        });
      }
      return Response.json({ success: true, draft_blocks: draft });
    }

    if (action === 'publish') {
      if (!record) return Response.json({ error: 'Nothing to publish' }, { status: 404 });
      const live = sanitizeBlocks(record.draft_blocks);
      await base44.asServiceRole.entities.LandingContent.update(record.id, {
        blocks: live,
        updated_at: now,
        updated_by: actor,
      });
      return Response.json({ success: true, blocks: live });
    }

    if (action === 'discard_draft') {
      if (!record) return Response.json({ error: 'Nothing to discard' }, { status: 404 });
      const live = sanitizeBlocks(record.blocks);
      await base44.asServiceRole.entities.LandingContent.update(record.id, {
        draft_blocks: live,
        updated_at: now,
        updated_by: actor,
      });
      return Response.json({ success: true, draft_blocks: live });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}