import React from 'react';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CheckCircle, X, ArrowRight, ArrowLeft } from 'lucide-react';
import ComparisonTable from '../components/comparison/ComparisonTable';
import FoodpandaComparison from '../components/comparison/FoodpandaComparison';

export default function ComparisonPage() {
  const navigate = useNavigate();

  const handleGetStarted = () => {
    navigate(createPageUrl('Home'));
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      {/* Back Button */}
      <div className="px-6 pt-8 max-w-7xl mx-auto">
        <Button
          variant="ghost"
          onClick={() => navigate(createPageUrl('Home'))}
          className="text-gray-300 hover:text-white mb-6"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Home
        </Button>
      </div>

      <ComparisonTable onGetStarted={handleGetStarted} />
      <FoodpandaComparison onGetStarted={handleGetStarted} />
    </div>
  );
}