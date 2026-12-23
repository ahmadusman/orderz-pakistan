import React from 'react';
import { Button } from '@/components/ui/button';
import { Copy, Cable } from 'lucide-react';
import { toast } from '@/lib/dialogs';

// The URL the vendor registers in their own WhatsApp bridge (a phone app, a
// Baileys/whatsapp-web.js service, whatever they run). It is NOT derived from
// the store's own domain on purpose: functions are served from the app host.
const ENDPOINT = 'https://orderzpk.base44.app/functions/whatsappAutoReply';

function CopyField({ label, value }) {
  const copy = () => {
    navigator.clipboard?.writeText(value);
    toast.success(`${label} copied`);
  };
  return (
    <div className="flex items-center justify-between gap-2 rounded border bg-white px-2 py-1">
      <span className="text-xs text-gray-500 shrink-0">{label}</span>
      <span className="font-mono text-[11px] break-all">{value || '—'}</span>
      <Button type="button" variant="ghost" size="icon" onClick={copy} disabled={!value}>
        <Copy className="w-4 h-4" />
      </Button>
    </div>
  );
}

function Step({ n, title, children }) {
  return (
    <li className="flex gap-2">
      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-green-600 text-[11px] font-semibold text-white">
        {n}
      </span>
      <div className="space-y-1 min-w-0">
        <p className="text-sm font-medium text-gray-800">{title}</p>
        <div className="text-xs text-gray-600 space-y-1">{children}</div>
      </div>
    </li>
  );
}

// Connection instructions for the WhatsApp bridge — the service that holds the
// store's WhatsApp session, forwards customer messages here and delivers the
// replies and queued order updates back into the chat. Everything it needs is
// this endpoint, the vendor id and the API key above.
export default function WhatsAppBridgeInstructions({ vendorId, apiKey }) {
  const key = apiKey || '<your API key>';
  const sample = `curl -X POST ${ENDPOINT} \\
  -H "x-api-key: ${key}" \\
  -H "Content-Type: application/json" \\
  -d '{"vendor":"${vendorId || '<vendor id>'}","sender":"923001234567","message":"menu"}'`;

  return (
    <div className="rounded-lg border bg-gray-50 p-3 space-y-3">
      <div>
        <p className="text-sm font-semibold flex items-center gap-2">
          <Cable className="w-4 h-4 text-green-600" />
          Connect your WhatsApp bridge
        </p>
        <p className="text-xs text-gray-600 mt-1">
          Your bridge is the phone or server that stays logged in to your WhatsApp number. It
          forwards each customer message here, sends the answer back, and delivers the order
          updates you switch on below. No WhatsApp window ever opens on the till.
        </p>
      </div>

      <div className="space-y-1">
        <CopyField label="Endpoint" value={ENDPOINT} />
        <CopyField label="Vendor ID" value={vendorId} />
        <CopyField label="API key" value={apiKey} />
      </div>

      <ol className="space-y-2">
        <Step n={1} title="Send the API key as the x-api-key header">
          <p>Every request needs it. Change the key above and the bridge must be updated too.</p>
        </Step>

        <Step n={2} title="Forward each incoming message and send the answer back">
          <p>
            POST <code>{'{ "vendor", "sender", "message" }'}</code> →{' '}
            <code>{'{ "reply" }'}</code>. <code>sender</code> is the customer&rsquo;s chat id;
            send <code>reply</code> into that same chat. An empty reply means say nothing.
          </p>
        </Step>

        <Step n={3} title="Deliver order-status updates">
          <p>
            Every ~25 seconds POST <code>{'{ "vendor", "action": "outbox_fetch" }'}</code> →{' '}
            <code>{'{ "messages": [{ "id", "to", "text" }] }'}</code>. Send each{' '}
            <code>text</code> to its <code>to</code>, then close it with{' '}
            <code>
              {'{ "vendor", "action": "outbox_ack", "id", "status": "sent" }'}
            </code>{' '}
            (or <code>"failed"</code> with a <code>failed_reason</code>). Anything unacknowledged
            is retried, so ack only after it really went out.
          </p>
        </Step>

        <Step n={4} title="Stay silent on order messages">
          <p>
            When a customer sends the app&rsquo;s &ldquo;Order #…&rdquo; message, it is only used
            to link that chat to the order — the reply is empty. Don&rsquo;t send a greeting back.
          </p>
        </Step>
      </ol>

      <div>
        <p className="text-xs font-semibold text-gray-500 mb-1">Test it</p>
        <pre className="overflow-x-auto rounded bg-gray-900 p-2 text-[11px] leading-relaxed text-gray-100">
{sample}
        </pre>
        <p className="text-xs text-gray-500 mt-1">
          A 200 with a reply means the key and vendor id are right; 401 means the key does not
          match the one saved here.
        </p>
      </div>
    </div>
  );
}