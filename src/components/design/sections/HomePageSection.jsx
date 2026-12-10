import React from 'react';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import { GripVertical, Lock } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DRILLIN_BLOCK_LABELS, resolveDrillinHomeBlocks } from '@/lib/drillinHomeBlocks';
import { resolveLayoutVariant } from '@/lib/layoutResolver';
import DrillInScopeNotice from '../DrillInScopeNotice';

// "Home Page" Design Studio section — Drill-In only. A short ordered list of
// home blocks with enable toggles and drag-to-reorder. Deliberately NOT a
// free canvas builder: an ordered block list covers what a restaurant needs.
// The Hero card is pinned first — always shown, not reorderable, not
// removable. Writes straight into the shared draft config (drillin_home_blocks,
// drillin_about_text, drillin_banner_display), so undo / revert / preview /
// publish all work unchanged. Gated to the resolved Drill-In variant of the
// active preview surface; Classic and Foodgo vendors never see the section.
export default function HomePageSection({ config, setConfig, surface = 'mobile' }) {
  const sc = (patch) => setConfig({ ...config, ...patch });
  const isDrillin = resolveLayoutVariant(config, surface) === 'drillin';
  const blocks = resolveDrillinHomeBlocks(config);
  const setBlocks = (next) => sc({ drillin_home_blocks: next });
  const toggle = (block, enabled) => setBlocks(blocks.map((b) => (b.block === block ? { ...b, enabled } : b)));
  const onDragEnd = ({ source, destination }) => {
    if (!destination || source.index === destination.index) return;
    const next = [...blocks];
    const [moved] = next.splice(source.index, 1);
    next.splice(destination.index, 0, moved);
    setBlocks(next);
  };
  const switchToClassic = () => sc({ layout_variant: 'classic', web_layout_variant: 'classic', mobile_layout_variant: 'classic' });

  if (!isDrillin) {
    return (
      <Card>
        <CardHeader><CardTitle>Home Page</CardTitle><CardDescription>Only available with the Drill-In layout.</CardDescription></CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Switch the Layout Template to Drill-In for this surface to arrange the Drill-In home page.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <DrillInScopeNotice onSwitchToClassic={switchToClassic} />

      <Card>
        <CardHeader><CardTitle>Drill-In Home Page</CardTitle><CardDescription>Choose what appears on your Drill-In home screen, and in which order.</CardDescription></CardHeader>
        <CardContent className="text-xs text-muted-foreground">
          Drag the grip handle to reorder. Blocks with nothing to show (e.g. no banners yet) hide themselves on the live page. Preview updates live; publish to make it visible to customers.
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Home Blocks</CardTitle><CardDescription>Enabled blocks render top to bottom, after the Hero</CardDescription></CardHeader>
        <CardContent>
          <div className="flex items-center gap-2 p-3 border rounded-lg bg-muted/30">
            <Lock className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
            <div className="flex-1">
              <Label>Hero</Label>
              <p className="text-sm text-gray-500">Your header image or video, with the order button — always first</p>
            </div>
          </div>
          <DragDropContext onDragEnd={onDragEnd}>
            <Droppable droppableId="drillin-home-blocks">
              {(provided) => (
                <div {...provided.droppableProps} ref={provided.innerRef} className="mt-2 space-y-2">
                  {blocks.map((b, i) => {
                    const meta = DRILLIN_BLOCK_LABELS[b.block] || { label: b.block, desc: '' };
                    return (
                      <Draggable key={b.block} draggableId={b.block} index={i}>
                        {(p) => (
                          <div ref={p.innerRef} {...p.draggableProps} className="flex items-center gap-2 p-3 border rounded-lg bg-background">
                            <span {...p.dragHandleProps} className="cursor-grab text-muted-foreground shrink-0"><GripVertical className="w-4 h-4" /></span>
                            <div className="flex-1 min-w-0">
                              <Label>{meta.label}</Label>
                              <p className="text-sm text-gray-500">{meta.desc}</p>
                            </div>
                            <Switch checked={b.enabled} onCheckedChange={(v) => toggle(b.block, v)} />
                          </div>
                        )}
                      </Draggable>
                    );
                  })}
                  {provided.placeholder}
                </div>
              )}
            </Droppable>
          </DragDropContext>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Banners Display</CardTitle><CardDescription>How your banner images appear on the Drill-In home</CardDescription></CardHeader>
        <CardContent className="space-y-2">
          <Select value={config.drillin_banner_display || 'carousel'} onValueChange={(v) => sc({ drillin_banner_display: v })}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="carousel">Carousel — one at a time, auto-advancing</SelectItem>
              <SelectItem value="stacked">Stacked — all banners in a list</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">Uses the same banners and autoplay interval you manage in the Menu section — one banner system, not a second one.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>About Text</CardTitle><CardDescription>Shown in the About block when it is enabled</CardDescription></CardHeader>
        <CardContent>
          <Textarea
            value={config.drillin_about_text || ''}
            onChange={(e) => sc({ drillin_about_text: e.target.value })}
            rows={3}
            placeholder="A short note about your restaurant — family-run since 1998, halal certified…"
          />
        </CardContent>
      </Card>
    </div>
  );
}