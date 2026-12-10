import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Printer, CheckCircle, RefreshCw, Usb } from 'lucide-react';

export default function PrinterSettings({ open, onOpenChange, user, onSaved }) {
  const existing = user?.printer_config || {};
  const [config, setConfig] = useState({
    printer_name: existing.printer_name || '',
    paper_width: existing.paper_width || '80mm',
    receipt_footer: existing.receipt_footer || 'Thank you for your visit!',
    auto_print: existing.auto_print ?? false,
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [detectedPrinters, setDetectedPrinters] = useState([]);
  const [detecting, setDetecting] = useState(false);
  const [testPrinting, setTestPrinting] = useState(false);

  const detectPrinters = async () => {
    setDetecting(true);
    try {
      // Use navigator.printing API if available (Chrome with flag), otherwise open print dialog to detect
      if (window.navigator?.userAgentData) {
        // Trigger a silent iframe print to populate system printer list
      }
      // Most browsers don't expose printer list directly for security.
      // We open a tiny print dialog so the user can see and pick their printer.
      const iframe = document.createElement('iframe');
      iframe.style.display = 'none';
      iframe.srcdoc = `<html><body><p style="font-family:monospace;font-size:12px">Printer Detection Test - OrderFlow POS</p></body></html>`;
      document.body.appendChild(iframe);
      iframe.onload = () => {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
        setTimeout(() => document.body.removeChild(iframe), 2000);
        setDetecting(false);
      };
    } catch {
      setDetecting(false);
    }
  };

  const printTestReceipt = () => {
    setTestPrinting(true);
    const w = window.open('', '_blank', `width=${config.paper_width === '58mm' ? 250 : 350},height=500`);
    if (!w) { setTestPrinting(false); return; }
    w.document.write(`
      <html><head><title>Test Receipt</title>
      <style>
        body { font-family: monospace; font-size: 12px; margin: 0; padding: 10px;
               width: ${config.paper_width === '58mm' ? '58mm' : config.paper_width === 'A4' ? '210mm' : '80mm'}; }
        .center { text-align: center; } .line { border-top: 1px dashed #000; margin: 6px 0; }
        .bold { font-weight: bold; }
      </style></head><body>
      <div class="center bold">${user?.vendor_store_name || 'My Restaurant'}</div>
      <div class="center">TEST RECEIPT</div>
      <div class="line"></div>
      <div>Printer: ${config.printer_name || 'Default Printer'}</div>
      <div>Paper: ${config.paper_width}</div>
      <div class="line"></div>
      <div>Item 1 x1 ............. 100.00</div>
      <div>Item 2 x2 ............. 200.00</div>
      <div class="line"></div>
      <div class="bold">TOTAL: 300.00</div>
      <div class="line"></div>
      <div class="center">${config.receipt_footer || 'Thank you!'}</div>
      </body></html>
    `);
    w.document.close();
    w.focus();
    w.print();
    w.onafterprint = () => { w.close(); setTestPrinting(false); };
    setTimeout(() => setTestPrinting(false), 5000);
  };

  const handleSave = async () => {
    setSaving(true);
    await base44.auth.updateMe({ printer_config: config });
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    onSaved?.(config);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Printer className="w-5 h-5 text-blue-600" />
            Thermal Printer Settings
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Detect & Test Buttons */}
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="flex-1 text-sm"
              onClick={detectPrinters}
              disabled={detecting}
            >
              <Usb className="w-4 h-4 mr-2" />
              {detecting ? 'Opening...' : 'Detect Printer'}
            </Button>
            <Button
              variant="outline"
              className="flex-1 text-sm"
              onClick={printTestReceipt}
              disabled={testPrinting}
            >
              <Printer className="w-4 h-4 mr-2" />
              {testPrinting ? 'Printing...' : 'Print Test'}
            </Button>
          </div>

          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-800">
            <p className="font-semibold mb-1">📟 How to connect a thermal printer:</p>
            <ol className="list-decimal list-inside space-y-1 text-xs">
              <li>Connect printer via USB or Network to your device</li>
              <li>Install the printer driver from manufacturer's website</li>
              <li>Click <strong>Detect Printer</strong> above — your OS print dialog will open</li>
              <li>Select your thermal printer and set it as default</li>
              <li>Click <strong>Print Test</strong> to verify it works correctly</li>
            </ol>
          </div>

          <div className="space-y-2">
            <Label>Printer Name / Label</Label>
            <Input
              placeholder="e.g., Epson TM-T88V, Xprinter 80mm"
              value={config.printer_name}
              onChange={(e) => setConfig(prev => ({ ...prev, printer_name: e.target.value }))}
            />
            <p className="text-xs text-gray-500">For your reference only</p>
          </div>

          <div className="space-y-2">
            <Label>Paper Width</Label>
            <Select
              value={config.paper_width}
              onValueChange={(v) => setConfig(prev => ({ ...prev, paper_width: v }))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="58mm">58mm (Small thermal)</SelectItem>
                <SelectItem value="80mm">80mm (Standard thermal)</SelectItem>
                <SelectItem value="A4">A4 (Full page)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Receipt Footer Message</Label>
            <Input
              placeholder="Thank you for your visit!"
              value={config.receipt_footer}
              onChange={(e) => setConfig(prev => ({ ...prev, receipt_footer: e.target.value }))}
            />
          </div>

          <div className="flex items-center gap-3 border rounded-lg p-3">
            <input
              type="checkbox"
              id="auto_print"
              checked={config.auto_print}
              onChange={(e) => setConfig(prev => ({ ...prev, auto_print: e.target.checked }))}
              className="w-4 h-4"
            />
            <div>
              <Label htmlFor="auto_print" className="cursor-pointer">Auto-print after payment</Label>
              <p className="text-xs text-gray-500">Automatically open print dialog when order is completed</p>
            </div>
          </div>

          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button
              className="flex-1 bg-blue-600 hover:bg-blue-700"
              onClick={handleSave}
              disabled={saving}
            >
              {saved ? (
                <><CheckCircle className="w-4 h-4 mr-2" /> Saved!</>
              ) : saving ? 'Saving...' : (
                <><Printer className="w-4 h-4 mr-2" /> Save Settings</>
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}