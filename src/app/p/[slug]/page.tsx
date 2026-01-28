import { notFound } from 'next/navigation';
import { getProjectBySlug, getOrCreateSession } from '@/lib/db';
import { InterviewFlow } from '@/components/interview/InterviewFlow';

export default async function InterviewPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const project = await getProjectBySlug(slug);

  if (!project || project.status !== 'active') {
    notFound();
  }

  const session = await getOrCreateSession(project.id);

  return (
    <InterviewFlow
      project={project}
      initialSession={session}
      agencyBranding={{
        name: project.agency?.name || 'Agency',
        logo: project.agency?.logo_url || null,
        primaryColor: project.agency?.primary_color || '#0b6d41',
      }}
    />
  );
}
