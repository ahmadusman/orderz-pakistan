import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/use-toast";
import { Loader2, Download, ChevronDown, ChevronRight } from "lucide-react";

const errText = (e) => e?.response?.data?.error || e.message || "Something went wrong";

function CountRow({ label, value, tone }) {
  const tones = {
    green: "bg-green-50 text-green-700 border-green-200",
    blue: "bg-blue-50 text-blue-700 border-blue-200",
    gray: "bg-gray-50 text-gray-600 border-gray-200",
    amber: "bg-amber-50 text-amber-700 border-amber-200",
  };
  return (
    <div className={`flex items-center justify-between rounded-lg border p-3 ${tones[tone]}`}>
      <span className="text-sm font-medium">{label}</span>
      <span className="text-lg font-bold">{value}</span>
    </div>
  );
}

function Bucket({ title, items, tone, expanded, onToggle, renderSub }) {
  if (!items?.length) return null;
  return (
    <div className="border rounded-lg overflow-hidden">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between px-3 py-2 text-sm font-medium hover:bg-gray-50"
      >
        <span className="flex items-center gap-2">
          {expanded ? <ChevronDown className="w-4 h-4 text-gray-400" /> : <ChevronRight className="w-4 h-4 text-gray-400" />}
          {title}
          <Badge variant="secondary">{items.length}</Badge>
        </span>
      </button>
      {expanded && (
        <div className="max-h-56 overflow-y-auto border-t text-sm">
          {items.slice(0, 100).map((it, i) => (
            <div key={i} className="flex items-center justify-between px-3 py-1.5 border-b last:border-0">
              <span className="truncate text-gray-700">{it.name}</span>
              <span className="text-xs text-gray-400 whitespace-nowrap ml-2">{renderSub ? renderSub(it) : ""}</span>
            </div>
          ))}
          {items.length > 100 && (
            <p className="px-3 py-2 text-xs text-gray-400">…and {items.length - 100} more</p>
          )}
        </div>
      )}
    </div>
  );
}

export default function SquareMenuImport() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [result, setResult] = useState(null);
  const [expanded, setExpanded] = useState(null);

  const runPreview = async () => {
    setLoading(true);
    setResult(null);
    setPreview(null);
    try {
      const res = await base44.functions.invoke("manageSquareIntegration", { action: "import_preview" });
      setPreview(res.data);
    } catch (e) {
      toast({ title: "Could not read your Square menu", description: errText(e), variant: "destructive" });
    }
    setLoading(false);
  };

  const apply = async () => {
    setApplying(true);
    try {
      const res = await base44.functions.invoke("manageSquareIntegration", { action: "import_apply" });
      setResult(res.data);
      toast({
        title: "Menu import complete",
        description: `${res.data.created_items} items added, ${res.data.updated_items} updated from Square.`,
      });
      queryClient.invalidateQueries();
    } catch (e) {
      toast({ title: "Import failed", description: errText(e), variant: "destructive" });
    }
    setApplying(false);
  };

  const counts = preview?.counts;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Download className="w-5 h-5 text-blue-600" /> Import your Square menu
        </CardTitle>
        <CardDescription>
          One-time import from your Square catalog: categories, items, sizes, and modifiers. You'll see exactly
          what will be created, updated, and skipped before anything is written. Existing OrderFlow items with
          the same name get their prices and options updated from Square; your availability and images are kept.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!preview && !result && (
          <Button onClick={runPreview} disabled={loading} className="w-full bg-blue-600 hover:bg-blue-700">
            {loading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Reading your Square catalog…</> : "Preview import"}
          </Button>
        )}

        {preview && !result && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <CountRow label="New categories" value={counts.categories_create} tone="green" />
              <CountRow label="Existing categories reused" value={counts.categories_reuse} tone="gray" />
              <CountRow label="New items" value={counts.items_create} tone="green" />
              <CountRow label="Items updated" value={counts.items_update} tone="blue" />
              <CountRow label="Items skipped" value={counts.items_skip} tone="amber" />
            </div>

            <div className="space-y-2">
              <Bucket
                title="Will be created"
                items={preview.items_create}
                tone="green"
                expanded={expanded === "create"}
                onToggle={() => setExpanded(expanded === "create" ? null : "create")}
                renderSub={(it) => it.base_price != null ? `${Number(it.base_price).toFixed(2)}` : ""}
              />
              <Bucket
                title="Will be updated (same name as an existing item)"
                items={preview.items_update}
                tone="blue"
                expanded={expanded === "update"}
                onToggle={() => setExpanded(expanded === "update" ? null : "update")}
                renderSub={(it) => it.base_price != null ? `→ ${Number(it.base_price).toFixed(2)}` : ""}
              />
              <Bucket
                title="Skipped"
                items={preview.items_skip}
                tone="gray"
                expanded={expanded === "skip"}
                onToggle={() => setExpanded(expanded === "skip" ? null : "skip")}
                renderSub={(it) => it.reason || ""}
              />
            </div>

            <div className="flex gap-2">
              <Button variant="outline" onClick={runPreview} disabled={loading || applying} className="flex-1">
                Refresh preview
              </Button>
              <Button onClick={apply} disabled={applying} className="flex-1 bg-blue-600 hover:bg-blue-700">
                {applying ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Importing…</> : "Apply import"}
              </Button>
            </div>
          </>
        )}

        {result && (
          <div className="rounded-lg bg-green-50 border border-green-200 p-4 text-sm text-green-800 space-y-1">
            <p className="font-semibold">Import complete</p>
            <p>{result.created_categories} categories created · {result.created_items} items added · {result.updated_items} items updated</p>
            <p className="text-xs text-green-600">
              Your menu now lives in OrderFlow — prices going forward are managed here and pushed nowhere.
            </p>
            <Button variant="outline" size="sm" onClick={() => { setResult(null); setPreview(null); }}>
              Import again
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}