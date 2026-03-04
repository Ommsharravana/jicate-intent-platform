import { Metadata } from 'next';
import { getServerSession } from '@/lib/auth';
import { SignOutButton } from './SignOutButton';

export const metadata: Metadata = {
  title: 'Admin Dashboard - Intent Interview Platform',
  description: 'Manage solutions and view interview progress',
};

// Force dynamic rendering for auth-protected routes
export const dynamic = 'force-dynamic';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession();

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center">
              <a href="/admin" className="text-xl font-bold text-gray-900">
                Intent Interview Admin
              </a>
            </div>
            <div className="flex items-center space-x-4">
              <a
                href="/admin/whatsapp"
                className="text-sm text-gray-600 hover:text-gray-900"
              >
                WhatsApp
              </a>
              <a
                href="/"
                className="text-sm text-gray-600 hover:text-gray-900"
              >
                &larr; Back to Site
              </a>
              {session && (
                <>
                  <span className="text-sm text-gray-500">
                    {session.user.email}
                  </span>
                  <SignOutButton />
                </>
              )}
            </div>
          </div>
        </div>
      </nav>
      <main className="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
        {children}
      </main>
    </div>
  );
}
