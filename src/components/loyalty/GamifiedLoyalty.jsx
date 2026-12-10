import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Trophy, Target, Zap, Star, Gift, TrendingUp } from 'lucide-react';

export default function GamifiedLoyalty({ customerData, loyaltyProgram, currency }) {
  if (!customerData || !loyaltyProgram) return null;

  const points = customerData.total_points || 0;
  const lifetimePoints = customerData.lifetime_points || 0;
  const currentTier = customerData.current_tier || 'Bronze';

  // Calculate achievements
  const achievements = [
    {
      id: 'first_order',
      name: 'First Order',
      description: 'Placed your first order',
      icon: Star,
      unlocked: customerData.total_orders >= 1,
      progress: Math.min((customerData.total_orders / 1) * 100, 100)
    },
    {
      id: 'regular',
      name: 'Regular Customer',
      description: 'Made 5 orders',
      icon: TrendingUp,
      unlocked: customerData.total_orders >= 5,
      progress: Math.min((customerData.total_orders / 5) * 100, 100)
    },
    {
      id: 'vip',
      name: 'VIP Member',
      description: 'Made 20 orders',
      icon: Trophy,
      unlocked: customerData.total_orders >= 20,
      progress: Math.min((customerData.total_orders / 20) * 100, 100)
    },
    {
      id: 'big_spender',
      name: 'Big Spender',
      description: `Spent ${currency} 10,000+`,
      icon: Zap,
      unlocked: customerData.total_spent >= 10000,
      progress: Math.min((customerData.total_spent / 10000) * 100, 100)
    }
  ];

  const unlockedAchievements = achievements.filter(a => a.unlocked).length;

  // Calculate next tier
  let nextTier = null;
  let progressToNextTier = 0;
  if (loyaltyProgram.tier_system_enabled && loyaltyProgram.tiers) {
    const currentTierIndex = loyaltyProgram.tiers.findIndex(t => t.name === currentTier);
    if (currentTierIndex < loyaltyProgram.tiers.length - 1) {
      nextTier = loyaltyProgram.tiers[currentTierIndex + 1];
      const currentTierMinPoints = loyaltyProgram.tiers[currentTierIndex]?.min_points || 0;
      const pointsInCurrentTier = lifetimePoints - currentTierMinPoints;
      const pointsNeededForNextTier = nextTier.min_points - currentTierMinPoints;
      progressToNextTier = (pointsInCurrentTier / pointsNeededForNextTier) * 100;
    }
  }

  return (
    <div className="space-y-4">
      {/* Tier Progress */}
      {loyaltyProgram.tier_system_enabled && nextTier && (
        <Card className="border-2 border-purple-300 bg-gradient-to-br from-purple-50 to-pink-50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Trophy className="w-5 h-5 text-purple-600" />
              Tier Progress
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Badge className={
                  currentTier === 'Gold' ? 'bg-yellow-500' :
                  currentTier === 'Silver' ? 'bg-gray-400' :
                  'bg-orange-600'
                }>
                  Current: {currentTier}
                </Badge>
                <Badge variant="outline">
                  Next: {nextTier.name}
                </Badge>
              </div>
              <Progress value={progressToNextTier} className="h-3" />
              <p className="text-sm text-center text-gray-600">
                {nextTier.min_points - lifetimePoints} more points to {nextTier.name}
              </p>
              <div className="bg-yellow-50 rounded-lg p-3 border border-yellow-200">
                <p className="text-sm font-semibold text-yellow-900">🎁 {nextTier.name} Benefits:</p>
                <p className="text-xs text-yellow-800 mt-1">{nextTier.benefits}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Achievements */}
      <Card className="border-2 border-blue-300 bg-gradient-to-br from-blue-50 to-cyan-50">
        <CardHeader>
          <CardTitle className="flex items-center justify-between text-lg">
            <div className="flex items-center gap-2">
              <Target className="w-5 h-5 text-blue-600" />
              Achievements
            </div>
            <Badge className="bg-blue-600">
              {unlockedAchievements}/{achievements.length}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3">
            {achievements.map((achievement) => {
              const Icon = achievement.icon;
              return (
                <div
                  key={achievement.id}
                  className={`p-3 rounded-lg border-2 transition ${
                    achievement.unlocked
                      ? 'bg-gradient-to-br from-yellow-50 to-amber-50 border-yellow-400'
                      : 'bg-gray-50 border-gray-200 opacity-60'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-2">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                      achievement.unlocked
                        ? 'bg-gradient-to-r from-yellow-400 to-orange-400'
                        : 'bg-gray-300'
                    }`}>
                      <Icon className={`w-5 h-5 ${achievement.unlocked ? 'text-white' : 'text-gray-500'}`} />
                    </div>
                    {achievement.unlocked && (
                      <Badge className="bg-green-500 text-xs">✓</Badge>
                    )}
                  </div>
                  <p className={`text-sm font-semibold ${achievement.unlocked ? 'text-yellow-900' : 'text-gray-600'}`}>
                    {achievement.name}
                  </p>
                  <p className="text-xs text-gray-500 mb-2">{achievement.description}</p>
                  {!achievement.unlocked && (
                    <Progress value={achievement.progress} className="h-1.5" />
                  )}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Streak Bonus */}
      {customerData.total_orders >= 2 && (
        <Card className="border-2 border-green-300 bg-gradient-to-br from-green-50 to-teal-50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-gradient-to-r from-green-500 to-teal-500 rounded-full flex items-center justify-center">
                <Zap className="w-6 h-6 text-white" />
              </div>
              <div className="flex-1">
                <p className="font-bold text-green-900">🔥 You're on a roll!</p>
                <p className="text-sm text-green-700">
                  {customerData.total_orders} orders completed - Keep it up!
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}