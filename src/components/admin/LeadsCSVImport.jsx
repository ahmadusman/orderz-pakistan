import React, { useState, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { useQueryClient } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { Upload, FileSpreadsheet, CheckCircle, XCircle, Download } from 'lucide-react';

export default function LeadsCSVImport({ open, onOpenChange }) {
  const [parsedRows, setParsedRows] = useState([]);
  const [fileName, setFileName] = useState('');
  const [importing, setImporting] = useState(false);
  const [results, setResults] = useState(null);
  const fileRef = useRef(null);
  const queryClient = useQueryClient();

  const reset = () => {
    setParsedRows([]);
    setFileName('');
    setResults(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const parseCSV = (text) => {
    const lines = text.split(/\r?\n/).filter(l => l.trim() !== '');
    if (lines.length === 0) return [];
    // Use a simple CSV parser that handles quoted fields
    const splitLine = (line) => {
      const out = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
          else inQuotes = !inQuotes;
        } else if (ch === ',' && !inQuotes) {
          out.push(cur); cur = '';
        } else {
          cur += ch;
        }
      }
      out.push(cur);
      return out.map(s => s.trim());
    };

    const headers = splitLine(lines[0]).map(h => h.toLowerCase().replace(/\s+/g, '_'));
    const nameIdx = headers.findIndex(h => ['name', 'vendor_name', 'restaurant_name', 'business_name', 'contact_name'].includes(h));
    const emailIdx = headers.findIndex(h => h === 'email' || h.includes('email'));
    const websiteIdx = headers.findIndex(h => ['website', 'web_address', 'web', 'url', 'website_url', 'web_url'].includes(h));
    const companyIdx = headers.findIndex(h => ['company_name', 'company', 'restaurant', 'business'].includes(h));
    const phoneIdx = headers.findIndex(h => h === 'phone' || h.includes('phone'));

    const rows = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = splitLine(lines[i]);
      rows.push({
        name: nameIdx >= 0 ? cols[nameIdx] : '',
        email: emailIdx >= 0 ? cols[emailIdx] : '',
        website: websiteIdx >= 0 ? cols[websiteIdx] : '',
        company_name: companyIdx >= 0 ? cols[companyIdx] : '',
        phone: phoneIdx >= 0 ? cols[phoneIdx] : '',
      });
    }
    return rows;
  };

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setResults(null);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const rows = parseCSV(ev.target.result);
      setParsedRows(rows);
    };
    reader.readAsText(file);
  };

  const handleImport = async () => {
    setImporting(true);
    setResults(null);
    let success = 0;
    let failed = 0;
    const errors = [];
    for (const row of parsedRows) {
      // Use name or company or domain of website/email as the lead name (name is required)
      let name = row.name || row.company_name;
      if (!name) {
        const domain = (row.website || row.email || '').replace(/^https?:\/\//, '').split('/')[0].split('@').pop();
        name = domain || `Lead ${Date.now()}`;
      }
      try {
        await base44.entities.SalesLead.create({
          name,
          email: row.email || '',
          website: row.website || '',
          company_name: row.company_name || '',
          phone: row.phone || '',
          source: 'website',
          status: 'new',
          priority: 'medium',
          interested_package: 'undecided',
          estimated_value: 0,
          activities: [{
            date: new Date().toISOString(),
            type: 'note',
            description: 'Imported via CSV',
            by: 'Admin'
          }]
        });
        success++;
      } catch (err) {
        failed++;
        errors.push(`${name}: ${err.message || 'failed'}`);
      }
    }
    setImporting(false);
    setResults({ success, failed, errors });
    queryClient.invalidateQueries({ queryKey: ['sales-leads'] });
  };

  const downloadTemplate = () => {
    const csv = 'name,email,website,company_name,phone\nJohn Doe,john@pizzapalace.com,https://pizzapalace.com,Pizza Palace,+1 555 1234567\n,,https://burgerjoint.com,Burger Joint,';
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'leads_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const validRows = parsedRows.filter(r => r.email || r.website);
  const skippedRows = parsedRows.length - validRows.length;

  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) reset(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Import Leads from CSV</DialogTitle>
          <DialogDescription>
            Upload a CSV file with vendor web addresses and email addresses. Columns: <b>name, email, website, company_name, phone</b> (name & phone optional).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
            <div className="text-sm text-gray-600">
              <FileSpreadsheet className="w-5 h-5 inline mr-2 text-gray-400" />
              Need a template?
            </div>
            <Button variant="outline" size="sm" onClick={downloadTemplate}>
              <Download className="w-4 h-4 mr-2" />
              Download CSV Template
            </Button>
          </div>

          <div className="space-y-2">
            <Label>CSV File</Label>
            <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-blue-400 transition">
              <input
                ref={fileRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleFile}
                className="hidden"
                id="leads-csv-input"
              />
              <label htmlFor="leads-csv-input" className="cursor-pointer">
                <Upload className="w-10 h-10 mx-auto text-gray-400 mb-2" />
                <p className="text-sm font-medium text-gray-700">
                  {fileName || 'Click to select a CSV file'}
                </p>
                <p className="text-xs text-gray-400 mt-1">.csv files only</p>
              </label>
            </div>
          </div>

          {parsedRows.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm">
                <Badge className="bg-blue-500">{parsedRows.length} rows parsed</Badge>
                {skippedRows > 0 && (
                  <Badge variant="outline" className="text-orange-600 border-orange-300">
                    {skippedRows} without email/website (will be skipped)
                  </Badge>
                )}
              </div>
              <div className="border rounded-lg max-h-60 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="bg-gray-50 sticky top-0">
                    <tr>
                      <th className="text-left p-2 font-medium">Name</th>
                      <th className="text-left p-2 font-medium">Email</th>
                      <th className="text-left p-2 font-medium">Website</th>
                      <th className="text-left p-2 font-medium">Company</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {parsedRows.slice(0, 100).map((row, i) => (
                      <tr key={i} className={(!row.email && !row.website) ? 'bg-orange-50' : ''}>
                        <td className="p-2 truncate max-w-[120px]">{row.name || '—'}</td>
                        <td className="p-2 truncate max-w-[140px]">{row.email || '—'}</td>
                        <td className="p-2 truncate max-w-[140px]">{row.website || '—'}</td>
                        <td className="p-2 truncate max-w-[120px]">{row.company_name || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {parsedRows.length > 100 && (
                  <p className="text-xs text-gray-400 p-2 text-center">Showing first 100 of {parsedRows.length} rows</p>
                )}
              </div>
            </div>
          )}

          {results && (
            <Alert className={results.failed > 0 ? 'border-orange-300 bg-orange-50' : 'border-green-300 bg-green-50'}>
              <div className="flex items-start gap-2">
                {results.failed === 0 ? <CheckCircle className="w-5 h-5 text-green-600 mt-0.5" /> : <XCircle className="w-5 h-5 text-orange-600 mt-0.5" />}
                <div className="text-sm">
                  <p className="font-medium">
                    Imported {results.success} lead{results.success !== 1 ? 's' : ''} successfully{results.failed > 0 ? `, ${results.failed} failed` : ''}.
                  </p>
                  {results.errors.length > 0 && (
                    <ul className="mt-2 text-xs text-gray-600 list-disc list-inside max-h-24 overflow-y-auto">
                      {results.errors.slice(0, 10).map((e, i) => <li key={i}>{e}</li>)}
                    </ul>
                  )}
                </div>
              </div>
            </Alert>
          )}
        </div>

        <DialogFooter className="flex justify-between">
          <Button variant="outline" onClick={() => { onOpenChange(false); reset(); }}>
            Close
          </Button>
          <Button
            onClick={handleImport}
            disabled={validRows.length === 0 || importing}
          >
            {importing ? `Importing ${parsedRows.length}...` : `Import ${validRows.length} Lead${validRows.length !== 1 ? 's' : ''}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}