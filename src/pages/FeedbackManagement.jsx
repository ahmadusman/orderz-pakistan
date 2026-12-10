import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
  ThumbsUp, ThumbsDown, Star, MessageCircle, ArrowLeft, Search,
  TrendingUp, AlertCircle, CheckCircle, Package, Truck, ChefHat
} from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

export default function FeedbackManagement() {
  const [user, setUser] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [selectedFeedback, setSelectedFeedback] = useState(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { effectiveUser, isLoading: resolvingVendor } = useEffectiveVendor();
  useEffect(() => {
    if (resolvingVendor) return;
    if (!effectiveUser) { base44.auth.redirectToLogin(); return; }
    setUser(effectiveUser);
  }, [effectiveUser, resolvingVendor]);

  const { data: feedbacks = [] } = useQuery({
    queryKey: ['feedbacks', user?.id],
    queryFn: () => base44.entities.Feedback.filter({ vendor_id: user?.id }, '-created_date'),
    enabled: !!user?.id
  });

  const updateFeedbackMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Feedback.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['feedbacks'] });
      setIsDialogOpen(false);
    }
  });

  const deleteFeedbackMutation = useMutation({
    mutationFn: (id) => base44.entities.Feedback.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['feedbacks'] });
    }
  });

  const handleUpdateStatus = (feedback, newStatus) => {
    updateFeedbackMutation.mutate({
      id: feedback.id,
      data: { ...feedback, status: newStatus }
    });
  };

  const handleViewDetails = (feedback) => {
    setSelectedFeedback(feedback);
    setIsDialogOpen(true);
  };

  const handleSaveNotes = () => {
    if (selectedFeedback) {
      updateFeedbackMutation.mutate({
        id: selectedFeedback.id,
        data: selectedFeedback
      });
    }
  };

  if (resolvingVendor || !user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  const filteredFeedbacks = feedbacks.filter(f => {
    const matchesSearch = f.customer_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         f.message?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = filterType === 'all' || f.feedback_type === filterType;
    const matchesStatus = filterStatus === 'all' || f.status === filterStatus;
    return matchesSearch && matchesType && matchesStatus;
  });

  const stats = {
    total: feedbacks.length,
    new: feedbacks.filter(f => f.status === 'new').length,
    avgRating: feedbacks.length > 0 ? (feedbacks.reduce((sum, f) => sum + (f.rating || 0), 0) / feedbacks.filter(f => f.rating).length).toFixed(1) : 0,
    positive: feedbacks.filter(f => f.rating >= 4).length,
    negative: feedbacks.filter(f => f.rating <= 2).length
  };

  const getTypeIcon = (type) => {
    switch (type) {
      case 'food_quality': return <ChefHat className="w-4 h-4" />;
      case 'service': return <MessageCircle className="w-4 h-4" />;
      case 'delivery': return <Truck className="w-4 h-4" />;
      case 'complaint': return <AlertCircle className="w-4 h-4" />;
      case 'suggestion': return <TrendingUp className="w-4 h-4" />;
      default: return <MessageCircle className="w-4 h-4" />;
    }
  };

  const renderStars = (rating) => {
    return (
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map(star => (
          <Star
            key={star}
            className={`w-4 h-4 ${star <= rating ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300'}`}
          />
        ))}
      </div>
    );
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Customer Feedback</h1>
          <p className="text-gray-600">View and manage customer feedback</p>
        </div>
        <Button variant="outline" onClick={() => navigate(createPageUrl('VendorDashboard'))}>
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back
        </Button>
      </div>

      <div className="grid md:grid-cols-4 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-blue-600" />
              Total Feedback
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{stats.total}</div>
            <p className="text-sm text-gray-600">{stats.new} new</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Star className="w-5 h-5 text-yellow-600" />
              Avg Rating
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{stats.avgRating}</div>
            <p className="text-sm text-gray-600">Out of 5</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ThumbsUp className="w-5 h-5 text-green-600" />
              Positive
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-green-600">{stats.positive}</div>
            <p className="text-sm text-gray-600">4-5 stars</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ThumbsDown className="w-5 h-5 text-red-600" />
              Needs Attention
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-red-600">{stats.negative}</div>
            <p className="text-sm text-gray-600">1-2 stars</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid md:grid-cols-3 gap-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                placeholder="Search by customer or message..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>

            <Select value={filterType} onValueChange={setFilterType}>
              <SelectTrigger>
                <SelectValue placeholder="Filter by type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="general">General</SelectItem>
                <SelectItem value="food_quality">Food Quality</SelectItem>
                <SelectItem value="service">Service</SelectItem>
                <SelectItem value="delivery">Delivery</SelectItem>
                <SelectItem value="complaint">Complaint</SelectItem>
                <SelectItem value="suggestion">Suggestion</SelectItem>
              </SelectContent>
            </Select>

            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger>
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="new">New</SelectItem>
                <SelectItem value="reviewed">Reviewed</SelectItem>
                <SelectItem value="resolved">Resolved</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-4">
        {filteredFeedbacks.length === 0 ? (
          <Card>
            <CardContent className="p-12 text-center">
              <MessageCircle className="w-12 h-12 mx-auto mb-4 text-gray-400" />
              <p className="text-gray-600">No feedback received yet</p>
            </CardContent>
          </Card>
        ) : (
          filteredFeedbacks.map((feedback) => (
            <Card key={feedback.id} className={
              feedback.status === 'new' ? 'border-blue-300 bg-blue-50/30' : ''
            }>
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <h3 className="font-semibold text-lg">{feedback.customer_name}</h3>
                      <Badge className={
                        feedback.status === 'new' ? 'bg-blue-500' :
                        feedback.status === 'reviewed' ? 'bg-yellow-500' :
                        'bg-green-500'
                      }>
                        {feedback.status}
                      </Badge>
                      {feedback.rating && renderStars(feedback.rating)}
                    </div>
                    <div className="flex items-center gap-3 text-sm text-gray-600">
                      <span className="flex items-center gap-1">
                        {getTypeIcon(feedback.feedback_type)}
                        {feedback.feedback_type.replace('_', ' ')}
                      </span>
                      <span>{new Date(feedback.created_date).toLocaleString()}</span>
                      {feedback.customer_phone && (
                        <span>📱 {feedback.customer_phone}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleViewDetails(feedback)}
                    >
                      View Details
                    </Button>
                    {feedback.status === 'new' && (
                      <Button
                        size="sm"
                        onClick={() => handleUpdateStatus(feedback, 'reviewed')}
                        className="bg-yellow-600 hover:bg-yellow-700"
                      >
                        Mark Reviewed
                      </Button>
                    )}
                    {feedback.status === 'reviewed' && (
                      <Button
                        size="sm"
                        onClick={() => handleUpdateStatus(feedback, 'resolved')}
                        className="bg-green-600 hover:bg-green-700"
                      >
                        Resolve
                      </Button>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-gray-700">{feedback.message}</p>
                {feedback.admin_notes && (
                  <div className="mt-3 p-3 bg-gray-100 rounded-lg">
                    <p className="text-sm font-semibold mb-1">Internal Notes:</p>
                    <p className="text-sm text-gray-700">{feedback.admin_notes}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          ))
        )}
      </div>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Feedback Details</DialogTitle>
            <DialogDescription>
              View and manage customer feedback
            </DialogDescription>
          </DialogHeader>

          {selectedFeedback && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Customer Name</Label>
                  <p className="font-semibold">{selectedFeedback.customer_name}</p>
                </div>
                <div>
                  <Label>Phone</Label>
                  <p className="font-semibold">{selectedFeedback.customer_phone || 'N/A'}</p>
                </div>
                <div>
                  <Label>Rating</Label>
                  <div>{renderStars(selectedFeedback.rating || 0)}</div>
                </div>
                <div>
                  <Label>Type</Label>
                  <p className="font-semibold capitalize">{selectedFeedback.feedback_type?.replace('_', ' ')}</p>
                </div>
                <div className="col-span-2">
                  <Label>Date</Label>
                  <p className="font-semibold">{new Date(selectedFeedback.created_date).toLocaleString()}</p>
                </div>
              </div>

              <div>
                <Label>Message</Label>
                <p className="p-3 bg-gray-50 rounded-lg mt-2">{selectedFeedback.message}</p>
              </div>

              <div>
                <Label>Status</Label>
                <Select
                  value={selectedFeedback.status}
                  onValueChange={(value) => setSelectedFeedback({ ...selectedFeedback, status: value })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="new">New</SelectItem>
                    <SelectItem value="reviewed">Reviewed</SelectItem>
                    <SelectItem value="resolved">Resolved</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label>Internal Notes</Label>
                <Textarea
                  value={selectedFeedback.admin_notes || ''}
                  onChange={(e) => setSelectedFeedback({ ...selectedFeedback, admin_notes: e.target.value })}
                  placeholder="Add internal notes (not visible to customer)"
                  rows={4}
                  className="mt-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t">
                <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleSaveNotes}>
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