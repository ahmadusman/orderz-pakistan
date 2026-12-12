import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CheckCircle, X, ArrowLeft, ArrowRight, Sparkles } from 'lucide-react';
import { comparisonFeatures, getCompetitorBySlug, competitors } from '@/components/comparison/competitorData';

export default function CompetitorComparison() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const competitor = getCompetitorBySlug(slug);

  if (!competitor) {
    return (
      <div className="min-h-screen bg-gray-900 text-white flex flex-col items-center justify-center px-6 text-center">
        <h1 className="text-3xl font-bold mb-4">Comparison not found</h1>
        <p className="text-gray-400 mb-6">The comparison you're looking for doesn't exist.</p>
        <Button onClick={() => navigate(createPageUrl('Home'))} className="bg-rose-500 hover:bg-rose-600">
          Back to Home
        </Button>
      </div>
    );
  }

  const handleGetStarted = () => navigate(createPageUrl('Home'));

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      {/* Back Button */}
      <div className="px-6 pt-8 max-w-6xl mx-auto">
        <Button variant="ghost" onClick={() => navigate(createPageUrl('Home'))} className="text-gray-300 hover:text-white mb-6">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Home
        </Button>
      </div>

      {/* Hero */}
      <section className="px-6 pb-12 max-w-6xl mx-auto text-center">
        <Badge className="mb-4 bg-rose-500/20 text-rose-300 border border-rose-500/30">
          <Sparkles className="w-3.5 h-3.5 mr-1" />
          Comparison
        </Badge>
        <h1 className="text-4xl md:text-5xl font-bold mb-4">
          OrderFlow <span className="text-gray-500">vs</span>{' '}
          <span className="bg-gradient-to-r from-rose-400 to-orange-400 bg-clip-text text-transparent">{competitor.name}</span>
        </h1>
        <p className="text-lg text-gray-400 max-w-3xl mx-auto mb-2">{competitor.tagline}</p>
        <p className="text-gray-300 max-w-3xl mx-auto">{competitor.summary}</p>
      </section>

      {/* Comparison Table */}
      <section className="px-6 pb-16 max-w-6xl mx-auto">
        <div className="overflow-x-auto rounded-2xl border border-gray-800 bg-gray-900/60">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-gray-800">
                <th className="p-5 text-gray-400 font-medium text-sm uppercase tracking-wide w-1/3">Feature</th>
                <th className="p-5 bg-rose-500/10">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white">OrderFlow</span>
                    <Badge className="bg-rose-500 text-white border-0 text-xs">All-in-one</Badge>
                  </div>
                </th>
                <th className="p-5">
                  <span className="font-bold text-gray-200">{competitor.name}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {comparisonFeatures.map((feat) => {
                const competitorValue = competitor.values[feat.key] || '—';
                const orderflowWins = !/not available|no installable|limited/i.test(competitorValue) || /included|strong/i.test(competitorValue);
                return (
                  <tr key={feat.key} className="border-b border-gray-800/60 last:border-0">
                    <td className="p-5 text-gray-300 font-medium align-top">{feat.label}</td>
                    <td className="p-5 bg-rose-500/5 align-top">
                      <div className="flex items-start gap-2">
                        <CheckCircle className="w-4 h-4 text-rose-400 mt-0.5 flex-shrink-0" />
                        <span className="text-gray-100 text-sm">{feat.orderflow}</span>
                      </div>
                    </td>
                    <td className="p-5 align-top">
                      <div className="flex items-start gap-2">
                        {orderflowWins ? (
                          <X className="w-4 h-4 text-gray-600 mt-0.5 flex-shrink-0" />
                        ) : (
                          <CheckCircle className="w-4 h-4 text-green-500 mt-0.5 flex-shrink-0" />
                        )}
                        <span className="text-gray-400 text-sm">{competitorValue}</span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pricing highlight */}
        <div className="mt-8 rounded-2xl bg-gradient-to-r from-rose-500/10 to-orange-500/10 border border-rose-500/20 p-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <div>
            <h3 className="text-xl font-bold mb-1">One Unified Price</h3>
            <p className="text-gray-400 text-sm">OrderFlow includes every module — no add-ons, no hidden fees. {competitor.name} uses {competitor.competitor_pricing.toLowerCase()}.</p>
          </div>
          <div className="text-center">
            <div className="text-3xl font-bold">Rs 5,000<span className="text-lg font-normal text-gray-400">/mo</span></div>
            <div className="text-gray-400 text-sm">or Rs 36,000/year</div>
          </div>
        </div>

        {/* CTA */}
        <div className="mt-10 text-center">
          <Button size="lg" onClick={handleGetStarted} className="bg-gradient-to-r from-rose-500 to-orange-500 hover:from-rose-600 hover:to-orange-600 text-white">
            Get Started with OrderFlow
            <ArrowRight className="w-4 h-4 ml-2" />
          </Button>
        </div>
      </section>

      {/* Other comparisons */}
      <section className="px-6 pb-16 max-w-6xl mx-auto">
        <h3 className="text-lg font-semibold mb-4 text-gray-300">Other comparisons</h3>
        <div className="flex flex-wrap gap-3">
          {competitors.filter((c) => c.slug !== slug).map((c) => (
            <button
              key={c.slug}
              onClick={() => navigate(`/compare/${c.slug}`)}
              className="px-4 py-2 rounded-full bg-gray-800 hover:bg-rose-500/20 border border-gray-700 hover:border-rose-500/40 text-gray-300 hover:text-white text-sm transition"
            >
              OrderFlow vs {c.name}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}