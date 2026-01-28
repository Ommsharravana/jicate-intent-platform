import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Session, Question, Capability, QuestionOption } from '@/types/database';

interface Progress {
  overall_percent: number;
  capability: string;
  question_number: number;
  total_in_capability: number;
}

interface InterviewState {
  // State
  projectSlug: string | null;
  session: Session | null;
  currentQuestion: Question | null;
  capabilities: Capability[];
  progress: Progress;
  isLoading: boolean;
  error: string | null;

  // Actions
  setProjectSlug: (slug: string) => void;
  initSession: (session: Session) => void;
  setCurrentQuestion: (question: Question | null) => void;
  setCapabilities: (capabilities: Capability[]) => void;
  setProgress: (progress: Progress) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  updateSessionStatus: (status: Session['status']) => void;
  reset: () => void;
}

const initialProgress: Progress = {
  overall_percent: 0,
  capability: '',
  question_number: 1,
  total_in_capability: 0,
};

export const useInterviewStore = create<InterviewState>()(
  persist(
    (set, get) => ({
      projectSlug: null,
      session: null,
      currentQuestion: null,
      capabilities: [],
      progress: initialProgress,
      isLoading: false,
      error: null,

      setProjectSlug: (slug) => set({ projectSlug: slug }),

      initSession: (session) => set({
        session,
        capabilities: session.capabilities || [],
      }),

      setCurrentQuestion: (question) => set({ currentQuestion: question }),

      setCapabilities: (capabilities) => set({ capabilities }),

      setProgress: (progress) => set({ progress }),

      setLoading: (loading) => set({ isLoading: loading }),

      setError: (error) => set({ error }),

      updateSessionStatus: (status) => set((state) => ({
        session: state.session ? { ...state.session, status } : null,
      })),

      reset: () => set({
        projectSlug: null,
        session: null,
        currentQuestion: null,
        capabilities: [],
        progress: initialProgress,
        isLoading: false,
        error: null,
      }),
    }),
    {
      name: 'interview-storage',
      partialize: (state) => ({
        projectSlug: state.projectSlug,
        session: state.session,
      }),
    }
  )
);

// API helper functions
export async function submitBrief(projectSlug: string, brief: string) {
  const response = await fetch(`/api/projects/${projectSlug}/session/brief`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ brief }),
  });

  if (!response.ok) {
    throw new Error('Failed to submit brief');
  }

  return response.json();
}

export async function confirmCapabilities(
  projectSlug: string,
  capabilities: Array<{ id?: string; name: string; included: boolean }>
) {
  const response = await fetch(`/api/projects/${projectSlug}/session/capabilities`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ capabilities }),
  });

  if (!response.ok) {
    throw new Error('Failed to confirm capabilities');
  }

  return response.json();
}

export async function submitAnswer(
  projectSlug: string,
  questionId: string,
  answer: string,
  answerType: string,
  customText?: string
) {
  const response = await fetch(`/api/projects/${projectSlug}/session/questions/answer`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question_id: questionId,
      answer,
      answer_type: answerType,
      custom_text: customText,
    }),
  });

  if (!response.ok) {
    throw new Error('Failed to submit answer');
  }

  return response.json();
}

export async function generatePRD(projectSlug: string) {
  const response = await fetch(`/api/projects/${projectSlug}/session/prd`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });

  if (!response.ok) {
    throw new Error('Failed to generate PRD');
  }

  return response.json();
}

export async function submitToAgency(projectSlug: string) {
  const response = await fetch(`/api/projects/${projectSlug}/session/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });

  if (!response.ok) {
    throw new Error('Failed to submit to agency');
  }

  return response.json();
}
