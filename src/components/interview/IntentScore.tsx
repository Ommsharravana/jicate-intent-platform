'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import type { IntentScore as IntentScoreType } from '@/lib/intent-score';

interface IntentScoreProps {
  score: IntentScoreType;
  showDetails?: boolean;
}

export function IntentScore({ score, showDetails = false }: IntentScoreProps) {
  const getScoreColor = (value: number) => {
    if (value >= 80) return 'text-green-600';
    if (value >= 60) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getProgressColor = (value: number) => {
    if (value >= 80) return 'bg-green-500';
    if (value >= 60) return 'bg-yellow-500';
    return 'bg-red-500';
  };

  const getGradeColor = (grade: string) => {
    if (grade === 'A') return 'bg-green-100 text-green-800 border-green-300';
    if (grade === 'B') return 'bg-blue-100 text-blue-800 border-blue-300';
    if (grade === 'C') return 'bg-yellow-100 text-yellow-800 border-yellow-300';
    if (grade === 'D') return 'bg-orange-100 text-orange-800 border-orange-300';
    return 'bg-red-100 text-red-800 border-red-300';
  };

  const getReadinessLabel = (readiness: string) => {
    if (readiness === 'ready') return { label: 'Ready to Build', color: 'text-green-600' };
    if (readiness === 'needs_work') return { label: 'Needs More Detail', color: 'text-yellow-600' };
    return { label: 'Not Ready', color: 'text-red-600' };
  };

  const readiness = getReadinessLabel(score.readiness);

  return (
    <div className="space-y-4">
      {/* Main Score Card */}
      <Card className="border-2">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg">Intent-to-Action Score</CardTitle>
            <div className={`px-3 py-1 rounded-full border-2 font-bold text-2xl ${getGradeColor(score.grade)}`}>
              {score.grade}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Overall Score */}
          <div className="text-center py-4">
            <div className={`text-5xl font-bold ${getScoreColor(score.overallScore)}`}>
              {score.overallScore}%
            </div>
            <p className={`text-sm font-medium mt-1 ${readiness.color}`}>
              {readiness.label}
            </p>
            <p className="text-xs text-muted-foreground mt-2">
              {score.summary}
            </p>
          </div>

          {/* Three Levels */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <ScoreLevel
              label="Capture"
              score={score.captureScore}
              description="Territory coverage"
            />
            <ScoreLevel
              label="Validation"
              score={score.validationScore}
              description="Confirmation steps"
            />
            <ScoreLevel
              label="Buildability"
              score={score.buildabilityScore}
              description="Developer ready"
            />
          </div>
        </CardContent>
      </Card>

      {/* Detailed Breakdown */}
      {showDetails && (
        <>
          {/* Level 1: Territory Coverage */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-800 flex items-center justify-center text-xs font-bold">1</span>
                Capture Completeness
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {score.territories.map((territory) => (
                <div key={territory.territory} className="space-y-1">
                  <div className="flex justify-between text-sm">
                    <span className="flex items-center gap-2">
                      {territory.status === 'complete' && <CheckIcon className="w-4 h-4 text-green-600" />}
                      {territory.status === 'partial' && <PartialIcon className="w-4 h-4 text-yellow-600" />}
                      {territory.status === 'missing' && <MissingIcon className="w-4 h-4 text-red-600" />}
                      {territory.label}
                    </span>
                    <span className="text-muted-foreground">
                      {territory.answered}/{territory.total}
                    </span>
                  </div>
                  <Progress
                    value={territory.score}
                    className="h-1.5"
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Level 2: Validation Checkpoints */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-purple-100 text-purple-800 flex items-center justify-center text-xs font-bold">2</span>
                Validation Quality
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {score.checkpoints.map((checkpoint) => (
                  <div key={checkpoint.id} className="flex items-center gap-2 text-sm">
                    {checkpoint.passed ? (
                      <CheckIcon className="w-4 h-4 text-green-600" />
                    ) : (
                      <MissingIcon className="w-4 h-4 text-gray-300" />
                    )}
                    <span className={checkpoint.passed ? '' : 'text-muted-foreground'}>
                      {checkpoint.label}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Level 3: Buildability */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-green-100 text-green-800 flex items-center justify-center text-xs font-bold">3</span>
                Buildability
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {score.factors.map((factor) => (
                <div key={factor.id} className="space-y-1">
                  <div className="flex justify-between text-sm">
                    <span className="flex items-center gap-2">
                      {factor.score === 100 && <CheckIcon className="w-4 h-4 text-green-600" />}
                      {factor.score > 0 && factor.score < 100 && <PartialIcon className="w-4 h-4 text-yellow-600" />}
                      {factor.score === 0 && <MissingIcon className="w-4 h-4 text-red-600" />}
                      {factor.label}
                    </span>
                    <span className={`font-medium ${getScoreColor(factor.score)}`}>
                      {Math.round(factor.score)}%
                    </span>
                  </div>
                  <Progress
                    value={factor.score}
                    className="h-1.5"
                  />
                </div>
              ))}

              {/* Remaining Questions */}
              {score.remainingQuestions.length > 0 && (
                <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                  <p className="text-sm font-medium text-amber-800 mb-2">
                    To reach 100%, answer:
                  </p>
                  <ul className="text-sm text-amber-700 space-y-1">
                    {score.remainingQuestions.map((q, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="text-amber-500">•</span>
                        {q}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function ScoreLevel({
  label,
  score,
  description,
}: {
  label: string;
  score: number;
  description: string;
}) {
  const getColor = (value: number) => {
    if (value >= 80) return 'text-green-600';
    if (value >= 60) return 'text-yellow-600';
    return 'text-red-600';
  };

  return (
    <div className="p-2 rounded-lg bg-muted/50">
      <div className={`text-xl font-bold ${getColor(score)}`}>{score}%</div>
      <div className="text-xs font-medium">{label}</div>
      <div className="text-[10px] text-muted-foreground">{description}</div>
    </div>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  );
}

function PartialIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}

function MissingIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="12" cy="12" r="10" />
    </svg>
  );
}
