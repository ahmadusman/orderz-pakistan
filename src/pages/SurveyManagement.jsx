import { toast, confirmDialog } from '@/lib/dialogs';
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
  Plus, Trash2, Edit2, Send, BarChart3, ArrowLeft, MessageCircle, 
  Star, ThumbsUp, Type, CheckSquare
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export default function SurveyManagement() {
  const [user, setUser] = useState(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingSurvey, setEditingSurvey] = useState(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [surveyData, setSurveyData] = useState({
    title: '',
    description: '',
    questions: [],
    status: 'draft'
  });

  const [newQuestion, setNewQuestion] = useState({
    question_text: '',
    question_type: 'multiple_choice',
    options: ['', ''],
    is_required: false
  });

  const { effectiveUser, isLoading: resolvingVendor } = useEffectiveVendor();
  useEffect(() => {
    if (resolvingVendor) return;
    if (!effectiveUser) { base44.auth.redirectToLogin(); return; }
    setUser(effectiveUser);
  }, [effectiveUser, resolvingVendor]);

  const { data: surveys = [] } = useQuery({
    queryKey: ['surveys', user?.id],
    queryFn: () => base44.entities.Survey.filter({ vendor_id: user?.id }, '-created_date'),
    enabled: !!user?.id
  });

  const { data: allResponses = [] } = useQuery({
    queryKey: ['survey-responses', user?.id],
    queryFn: () => base44.entities.SurveyResponse.filter({ vendor_id: user?.id }),
    enabled: !!user?.id
  });

  const createSurveyMutation = useMutation({
    mutationFn: (data) => base44.entities.Survey.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['surveys'] });
      resetForm();
      setIsDialogOpen(false);
    }
  });

  const updateSurveyMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Survey.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['surveys'] });
      resetForm();
      setIsDialogOpen(false);
    }
  });

  const deleteSurveyMutation = useMutation({
    mutationFn: (id) => base44.entities.Survey.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['surveys'] });
    }
  });

  const resetForm = () => {
    setSurveyData({ title: '', description: '', questions: [], status: 'draft' });
    setEditingSurvey(null);
    setNewQuestion({ question_text: '', question_type: 'multiple_choice', options: ['', ''], is_required: false });
  };

  const handleAddQuestion = () => {
    if (!newQuestion.question_text.trim()) return;
    
    const question = {
      id: Date.now().toString(),
      question_text: newQuestion.question_text,
      question_type: newQuestion.question_type,
      options: newQuestion.question_type === 'multiple_choice' ? newQuestion.options.filter(o => o.trim()) : [],
      is_required: newQuestion.is_required
    };

    setSurveyData(prev => ({
      ...prev,
      questions: [...prev.questions, question]
    }));

    setNewQuestion({ question_text: '', question_type: 'multiple_choice', options: ['', ''], is_required: false });
  };

  const handleRemoveQuestion = (questionId) => {
    setSurveyData(prev => ({
      ...prev,
      questions: prev.questions.filter(q => q.id !== questionId)
    }));
  };

  const handleSaveSurvey = () => {
    if (!surveyData.title.trim() || surveyData.questions.length === 0) {
      toast.error('Please add a title and at least one question');
      return;
    }

    const data = {
      ...surveyData,
      vendor_id: user.id
    };

    if (editingSurvey) {
      updateSurveyMutation.mutate({ id: editingSurvey.id, data });
    } else {
      createSurveyMutation.mutate(data);
    }
  };

  const handleEdit = (survey) => {
    setEditingSurvey(survey);
    setSurveyData({
      title: survey.title,
      description: survey.description || '',
      questions: survey.questions || [],
      status: survey.status
    });
    setIsDialogOpen(true);
  };

  const getQuestionTypeIcon = (type) => {
    switch (type) {
      case 'multiple_choice': return <CheckSquare className="w-4 h-4" />;
      case 'rating': return <Star className="w-4 h-4" />;
      case 'yes_no': return <ThumbsUp className="w-4 h-4" />;
      case 'text': return <Type className="w-4 h-4" />;
      default: return <CheckSquare className="w-4 h-4" />;
    }
  };

  if (resolvingVendor || !user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  const activeSurveys = surveys.filter(s => s.status === 'active').length;
  const totalResponses = allResponses.length;

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Survey Management</h1>
          <p className="text-gray-600">Create and manage customer surveys</p>
        </div>
        <div className="flex gap-2">
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={() => resetForm()}>
                <Plus className="w-4 h-4 mr-2" />
                Create Survey
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>{editingSurvey ? 'Edit Survey' : 'Create New Survey'}</DialogTitle>
                <DialogDescription>
                  Design your customer survey with multiple question types
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <div>
                  <Label>Survey Title *</Label>
                  <Input
                    value={surveyData.title}
                    onChange={(e) => setSurveyData({ ...surveyData, title: e.target.value })}
                    placeholder="e.g., Customer Satisfaction Survey"
                  />
                </div>

                <div>
                  <Label>Description</Label>
                  <Textarea
                    value={surveyData.description}
                    onChange={(e) => setSurveyData({ ...surveyData, description: e.target.value })}
                    placeholder="Brief description of the survey"
                    rows={2}
                  />
                </div>

                <div className="border-t pt-4">
                  <h3 className="font-semibold mb-3">Questions ({surveyData.questions.length})</h3>
                  
                  {surveyData.questions.map((question, index) => (
                    <Card key={question.id} className="mb-3">
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-2">
                              {getQuestionTypeIcon(question.question_type)}
                              <span className="font-medium">Q{index + 1}. {question.question_text}</span>
                              {question.is_required && <Badge variant="outline">Required</Badge>}
                            </div>
                            {question.question_type === 'multiple_choice' && (
                              <div className="text-sm text-gray-600 ml-6">
                                Options: {question.options.join(', ')}
                              </div>
                            )}
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleRemoveQuestion(question.id)}
                          >
                            <Trash2 className="w-4 h-4 text-red-600" />
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}

                  <Card className="border-dashed">
                    <CardContent className="p-4 space-y-3">
                      <div>
                        <Label>Question Text *</Label>
                        <Input
                          value={newQuestion.question_text}
                          onChange={(e) => setNewQuestion({ ...newQuestion, question_text: e.target.value })}
                          placeholder="Enter your question"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <Label>Question Type</Label>
                          <Select
                            value={newQuestion.question_type}
                            onValueChange={(value) => setNewQuestion({ ...newQuestion, question_type: value })}
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="multiple_choice">Multiple Choice</SelectItem>
                              <SelectItem value="rating">Rating (1-5)</SelectItem>
                              <SelectItem value="yes_no">Yes/No</SelectItem>
                              <SelectItem value="text">Text Response</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      {newQuestion.question_type === 'multiple_choice' && (
                        <div>
                          <Label>Options</Label>
                          {newQuestion.options.map((option, i) => (
                            <div key={i} className="flex gap-2 mb-2">
                              <Input
                                value={option}
                                onChange={(e) => {
                                  const newOptions = [...newQuestion.options];
                                  newOptions[i] = e.target.value;
                                  setNewQuestion({ ...newQuestion, options: newOptions });
                                }}
                                placeholder={`Option ${i + 1}`}
                              />
                              {i > 1 && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    const newOptions = newQuestion.options.filter((_, idx) => idx !== i);
                                    setNewQuestion({ ...newQuestion, options: newOptions });
                                  }}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              )}
                            </div>
                          ))}
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setNewQuestion({ ...newQuestion, options: [...newQuestion.options, ''] })}
                          >
                            <Plus className="w-4 h-4 mr-2" />
                            Add Option
                          </Button>
                        </div>
                      )}

                      <Button onClick={handleAddQuestion} variant="secondary" className="w-full">
                        <Plus className="w-4 h-4 mr-2" />
                        Add Question
                      </Button>
                    </CardContent>
                  </Card>
                </div>

                <div className="flex justify-end gap-2 pt-4 border-t">
                  <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button onClick={handleSaveSurvey}>
                    {editingSurvey ? 'Update Survey' : 'Create Survey'}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
          <Button variant="outline" onClick={() => navigate(createPageUrl('VendorDashboard'))}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back
          </Button>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-blue-600" />
              Total Surveys
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{surveys.length}</div>
            <p className="text-sm text-gray-600">{activeSurveys} active</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-green-600" />
              Total Responses
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{totalResponses}</div>
            <p className="text-sm text-gray-600">From all surveys</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Send className="w-5 h-5 text-purple-600" />
              Sent Count
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{surveys.reduce((sum, s) => sum + (s.sent_count || 0), 0)}</div>
            <p className="text-sm text-gray-600">Total sent</p>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4">
        <h2 className="text-xl font-semibold">Your Surveys</h2>
        {surveys.length === 0 ? (
          <Card>
            <CardContent className="p-12 text-center">
              <MessageCircle className="w-12 h-12 mx-auto mb-4 text-gray-400" />
              <p className="text-gray-600 mb-4">No surveys created yet</p>
              <Button onClick={() => setIsDialogOpen(true)}>
                <Plus className="w-4 h-4 mr-2" />
                Create Your First Survey
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4">
            {surveys.map((survey) => {
              const responses = allResponses.filter(r => r.survey_id === survey.id);
              return (
                <Card key={survey.id}>
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle className="flex items-center gap-2">
                          {survey.title}
                          <Badge className={
                            survey.status === 'active' ? 'bg-green-500' :
                            survey.status === 'draft' ? 'bg-gray-500' : 'bg-red-500'
                          }>
                            {survey.status}
                          </Badge>
                        </CardTitle>
                        <CardDescription>{survey.description}</CardDescription>
                      </div>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={() => handleEdit(survey)}>
                          <Edit2 className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={async () => {
                            if (await confirmDialog({ title: 'Delete?', body: 'Delete this survey?', tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) {
                              deleteSurveyMutation.mutate(survey.id);
                            }
                          }}
                        >
                          <Trash2 className="w-4 h-4 text-red-600" />
                        </Button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-4 gap-4 text-sm">
                      <div>
                        <p className="text-gray-600">Questions</p>
                        <p className="font-semibold">{survey.questions?.length || 0}</p>
                      </div>
                      <div>
                        <p className="text-gray-600">Responses</p>
                        <p className="font-semibold">{responses.length}</p>
                      </div>
                      <div>
                        <p className="text-gray-600">Sent Count</p>
                        <p className="font-semibold">{survey.sent_count || 0}</p>
                      </div>
                      <div>
                        <p className="text-gray-600">Created</p>
                        <p className="font-semibold">{new Date(survey.created_date).toLocaleDateString()}</p>
                      </div>
                    </div>

                    {responses.length > 0 && (
                      <div className="mt-4">
                        <Button variant="outline" size="sm">
                          <BarChart3 className="w-4 h-4 mr-2" />
                          View Results
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}