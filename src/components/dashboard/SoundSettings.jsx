import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Volume2, Bell, Play } from 'lucide-react';
import {
  getSettings, setSettings, testSound, PRESET_LIST, subscribeSettings,
} from '@/lib/orderAlarm';

// Order-sound preferences. Shared by the Dashboard and Kitchen Display via the
// global orderAlarm engine. Vendors can verify audio works here before service
// (Test sound) instead of discovering a silent failure mid-service.
export default function SoundSettings() {
  const [s, setS] = useState(getSettings());

  useEffect(() => subscribeSettings(() => setS(getSettings())), []);

  const update = (patch) => {
    setS((prev) => ({ ...prev, ...patch }));
    setSettings(patch);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Bell className="w-4 h-4" /> Order Alert Sounds</CardTitle>
        <CardDescription>
          Configure how new-order alerts sound on your dashboard. These settings also apply to the Kitchen Display.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">Enable order sounds</p>
            <p className="text-xs text-vd-meta">Master switch for audible new-order alerts.</p>
          </div>
          <Switch checked={s.enabled} onCheckedChange={(v) => update({ enabled: v })} />
        </div>

        <div className="space-y-2">
          <Label className="flex items-center gap-2"><Volume2 className="w-4 h-4" /> Volume</Label>
          <Slider
            value={[s.volume]}
            onValueChange={([v]) => update({ volume: v })}
            min={0} max={1} step={0.05}
          />
          <p className="text-xs text-vd-meta">{Math.round(s.volume * 100)}%</p>
        </div>

        <div className="space-y-2">
          <Label>Alert sound</Label>
          <Select value={s.sound} onValueChange={(v) => update({ sound: v })}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              {PRESET_LIST.map((p) => (
                <SelectItem key={p.id} value={p.id}>{p.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label>Repeat interval</Label>
          <Select value={String(s.repeatInterval)} onValueChange={(v) => update({ repeatInterval: Number(v) })}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="2">Every 2 seconds</SelectItem>
              <SelectItem value="4">Every 4 seconds</SelectItem>
              <SelectItem value="6">Every 6 seconds</SelectItem>
              <SelectItem value="10">Every 10 seconds</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">Repeat until acknowledged</p>
            <p className="text-xs text-vd-meta">Loop the alert until a staff member acknowledges it.</p>
          </div>
          <Switch checked={s.repeatUntilAck} onCheckedChange={(v) => update({ repeatUntilAck: v })} />
        </div>

        <div className="pt-1">
          <Button
            variant="outline"
            onClick={() => { const ok = testSound(); if (!ok) { /* blocked — UI warns elsewhere */ } }}
            className="flex items-center gap-2"
          >
            <Play className="w-4 h-4" /> Test sound
          </Button>
          <p className="text-xs text-vd-meta mt-2">
            Tip: if no sound plays, click the Test button again — browsers block audio until you interact with the page.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}