import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Search, Download, Mail, Phone, MapPin, Loader2, Flag } from 'lucide-react';

const STATUS_COLORS = {
  new: 'bg-blue-500',
  contacted: 'bg-yellow-500',
  converted: 'bg-green-500',
  not_interested: 'bg-gray-500',
};

export default function CanadaWaitlistAdmin() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedLead, setSelectedLead] = useState(null);
  const [editNotes, setEditNotes] = useState('');
  const [editStatus, setEditStatus] = useState('');
  const queryClient = useQueryClient();

  const { data: leads = [], isLoading } = useQuery({
    queryKey: ['canada-waitlist'],
    queryFn: () => base44.entities.CanadaWaitlist.list('-created_date', 500),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.CanadaWaitlist.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['canada-waitlist'] });
      setSelectedLead(null);
    },
  });

  const filtered = leads.filter(l => {
    const matchSearch = !search ||
      l.email?.toLowerCase().includes(search.toLowerCase()) ||
      l.restaurant_name?.toLowerCase().includes(search.toLowerCase()) ||
      l.city?.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === 'all' || l.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const handleExportCSV = () => {
    const headers = ['Email', 'Restaurant Name', 'Phone', 'City', 'Current Platform', 'Status', 'Date Joined', 'Notes'];
    const rows = filtered.map(l => [
      l.email, l.restaurant_name || '', l.phone || '', l.city || '',
      l.current_platform || '', l.status, new Date(l.created_date).toLocaleDateString(), l.notes || ''
    ]);
    const csv = [headers, ...rows].map(r => r.map(v => `"${v}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'canada_waitlist.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  const openEdit = (lead) => {
    setSelectedLead(lead);
    setEditNotes(lead.notes || '');
    setEditStatus(lead.status || 'new');
  };

  const handleSave = () => {
    updateMutation.mutate({ id: selectedLead.id, data: { status: editStatus, notes: editNotes } });
  };

  const counts = {
    total: leads.length,
    new: leads.filter(l => l.status === 'new').length,
    contacted: leads.filter(l => l.status === 'contacted').length,
    converted: leads.filter(l => l.status === 'converted').length,
  };

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Total Signups', value: counts.total, color: 'text-blue-400' },
          { label: 'New Leads', value: counts.new, color: 'text-blue-400' },
          { label: 'Contacted', value: counts.contacted, color: 'text-yellow-400' },
          { label: 'Converted', value: counts.converted, color: 'text-green-400' },
        ].map((stat, i) => (
          <Card key={i} className="bg-gray-800 border-gray-700">
            <CardContent className="pt-4">
              <div className={`text-3xl font-bold ${stat.color}`}>{stat.value}</div>
              <div className="text-sm text-gray-400 mt-1">{stat.label}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="bg-gray-800 border-gray-700">
        <CardHeader>
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <CardTitle className="text-white flex items-center gap-2">
                <Flag className="w-5 h-5 text-red-500" />
                🇨🇦 Canada Waitlist
              </CardTitle>
              <CardDescription className="text-gray-400">Restaurant signups from orderz.online/canada</CardDescription>
            </div>
            <Button onClick={handleExportCSV} variant="outline" size="sm" className="border-gray-600 text-gray-300">
              <Download className="w-4 h-4 mr-2" />
              Export CSV
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {/* Filters */}
          <div className="flex flex-col md:flex-row gap-3 mb-6">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                placeholder="Search by email, restaurant, city..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="pl-10 bg-gray-700 border-gray-600 text-white placeholder-gray-400"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full md:w-44 bg-gray-700 border-gray-600 text-white">
                <SelectValue placeholder="Filter status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="new">New</SelectItem>
                <SelectItem value="contacted">Contacted</SelectItem>
                <SelectItem value="converted">Converted</SelectItem>
                <SelectItem value="not_interested">Not Interested</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-blue-400" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <Flag className="w-12 h-12 mx-auto mb-3 opacity-20" />
              <p>No signups yet</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map(lead => (
                <div
                  key={lead.id}
                  className="bg-gray-700/50 border border-gray-600 rounded-lg p-4 hover:border-blue-500/40 transition cursor-pointer"
                  onClick={() => openEdit(lead)}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3 flex-wrap mb-2">
                        <span className="font-semibold text-white">{lead.restaurant_name || '(No name)'}</span>
                        <Badge className={`${STATUS_COLORS[lead.status || 'new']} text-xs`}>
                          {(lead.status || 'new').replace('_', ' ').toUpperCase()}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-400">
                        <span className="flex items-center gap-1"><Mail className="w-3 h-3" />{lead.email}</span>
                        {lead.phone && <span className="flex items-center gap-1"><Phone className="w-3 h-3" />{lead.phone}</span>}
                        {lead.city && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{lead.city}</span>}
                        {lead.current_platform && <span className="text-gray-500">From: {lead.current_platform}</span>}
                      </div>
                      {lead.notes && <p className="text-xs text-gray-500 mt-1 truncate">{lead.notes}</p>}
                    </div>
                    <div className="text-xs text-gray-500 shrink-0">{new Date(lead.created_date).toLocaleDateString()}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Edit Dialog */}
      <Dialog open={!!selectedLead} onOpenChange={() => setSelectedLead(null)}>
        <DialogContent className="bg-gray-800 border-gray-700 text-white">
          <DialogHeader>
            <DialogTitle>Manage Lead — {selectedLead?.restaurant_name || selectedLead?.email}</DialogTitle>
          </DialogHeader>
          {selectedLead && (
            <div className="space-y-4 mt-2">
              <div className="bg-gray-700/50 rounded-lg p-4 space-y-1 text-sm">
                <p><span className="text-gray-400">Email:</span> {selectedLead.email}</p>
                {selectedLead.phone && <p><span className="text-gray-400">Phone:</span> {selectedLead.phone}</p>}
                {selectedLead.city && <p><span className="text-gray-400">City:</span> {selectedLead.city}</p>}
                {selectedLead.current_platform && <p><span className="text-gray-400">Current platform:</span> {selectedLead.current_platform}</p>}
                <p><span className="text-gray-400">Signed up:</span> {new Date(selectedLead.created_date).toLocaleString()}</p>
              </div>
              <div className="space-y-2">
                <Label className="text-gray-300">Status</Label>
                <Select value={editStatus} onValueChange={setEditStatus}>
                  <SelectTrigger className="bg-gray-700 border-gray-600 text-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="new">New</SelectItem>
                    <SelectItem value="contacted">Contacted</SelectItem>
                    <SelectItem value="converted">Converted</SelectItem>
                    <SelectItem value="not_interested">Not Interested</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-gray-300">Notes</Label>
                <Textarea
                  value={editNotes}
                  onChange={e => setEditNotes(e.target.value)}
                  placeholder="Add notes about this lead..."
                  rows={3}
                  className="bg-gray-700 border-gray-600 text-white placeholder-gray-400"
                />
              </div>
              <div className="flex justify-end gap-3">
                <Button variant="outline" onClick={() => setSelectedLead(null)} className="border-gray-600 text-gray-300">Cancel</Button>
                <Button
                  onClick={handleSave}
                  disabled={updateMutation.isPending}
                  className="bg-blue-600 hover:bg-blue-700"
                >
                  {updateMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                  Save Changes
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}