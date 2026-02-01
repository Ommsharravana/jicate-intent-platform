'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Code, GraduationCap, Video, CheckCircle2 } from 'lucide-react';
import type { ServiceType } from '@/types/database';

interface ServiceTypeOption {
  type: ServiceType;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  questionsRange: string;
  duration: string;
  color: string;
}

const SERVICE_OPTIONS: ServiceTypeOption[] = [
  {
    type: 'software',
    title: 'Software Solution',
    description: 'Build a custom app, automation, or AI tool for your business',
    icon: Code,
    questionsRange: '60-100 questions',
    duration: '45-90 min',
    color: 'bg-blue-500',
  },
  {
    type: 'training',
    title: 'AI Training Program',
    description: 'Upskill your team with AI capabilities and transformation',
    icon: GraduationCap,
    questionsRange: '20-30 questions',
    duration: '15-25 min',
    color: 'bg-green-500',
  },
  {
    type: 'content',
    title: 'Content & Media',
    description: 'Videos, graphics, presentations, writing, branding',
    icon: Video,
    questionsRange: '10-15 questions',
    duration: '8-15 min',
    color: 'bg-purple-500',
  },
];

interface ServiceTypeSelectorProps {
  agencyName: string;
  agencyLogo?: string | null;
  selectedType?: ServiceType | null;
  onSelect: (type: ServiceType) => void;
}

export function ServiceTypeSelector({
  agencyName,
  agencyLogo,
  selectedType,
  onSelect,
}: ServiceTypeSelectorProps) {
  return (
    <div className="w-full max-w-3xl mx-auto space-y-6">
      <div className="text-center space-y-2">
        {agencyLogo && (
          <img
            src={agencyLogo}
            alt={agencyName}
            className="h-12 mx-auto mb-4 object-contain"
          />
        )}
        <h1 className="text-2xl font-bold">What would you like help with?</h1>
        <p className="text-muted-foreground">
          Select the type of service you need. This helps us ask the right questions.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {SERVICE_OPTIONS.map((option) => {
          const Icon = option.icon;
          const isSelected = selectedType === option.type;

          return (
            <Card
              key={option.type}
              className={`cursor-pointer transition-all hover:shadow-lg ${
                isSelected
                  ? 'ring-2 ring-primary shadow-lg'
                  : 'hover:ring-1 hover:ring-muted-foreground/20'
              }`}
              onClick={() => onSelect(option.type)}
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <div
                    className={`p-2 rounded-lg ${option.color} text-white`}
                  >
                    <Icon className="h-6 w-6" />
                  </div>
                  {isSelected && (
                    <CheckCircle2 className="h-5 w-5 text-primary" />
                  )}
                </div>
                <CardTitle className="text-lg mt-3">{option.title}</CardTitle>
                <CardDescription className="text-sm">
                  {option.description}
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="flex flex-col gap-1 text-xs text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{option.questionsRange}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span>~{option.duration}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {selectedType && (
        <div className="text-center pt-4">
          <p className="text-sm text-muted-foreground mb-4">
            You selected: <strong>{SERVICE_OPTIONS.find(o => o.type === selectedType)?.title}</strong>
          </p>
          <p className="text-xs text-muted-foreground">
            Click &quot;Continue&quot; to start the interview
          </p>
        </div>
      )}
    </div>
  );
}
