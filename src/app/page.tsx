import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function Home() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
      <div className="container mx-auto px-4 py-16">
        <div className="text-center max-w-3xl mx-auto">
          <h1 className="text-4xl font-bold tracking-tight text-gray-900 sm:text-6xl">
            IntentCapture
          </h1>
          <p className="mt-4 text-xl text-gray-600">
            AI-Powered Requirements Gathering
          </p>
          <p className="mt-6 text-lg text-gray-500">
            Transform fuzzy ideas into precise specifications through intelligent interviews.
            Answer questions at your own pace, get a complete PRD.
          </p>
        </div>

        <div className="mt-16 grid gap-8 md:grid-cols-3 max-w-5xl mx-auto">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">1. Describe Your Idea</CardTitle>
            </CardHeader>
            <CardContent>
              <CardDescription>
                Paste your brief or describe what you want to build in plain language.
                Our AI identifies all the capabilities you need.
              </CardDescription>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">2. Answer Questions</CardTitle>
            </CardHeader>
            <CardContent>
              <CardDescription>
                Adaptive questions cover all aspects: happy paths, edge cases,
                permissions, and more. Answer at your own pace.
              </CardDescription>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">3. Get Your PRD</CardTitle>
            </CardHeader>
            <CardContent>
              <CardDescription>
                Receive a complete, AI-ready specification that developers
                can use to build exactly what you need.
              </CardDescription>
            </CardContent>
          </Card>
        </div>

        <div className="mt-16 text-center">
          <Card className="max-w-md mx-auto">
            <CardHeader>
              <CardTitle>Demo Solution</CardTitle>
              <CardDescription>
                Try the interview flow with a sample solution
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/s/papama">
                <Button size="lg" className="w-full">
                  Start Demo Interview
                </Button>
              </Link>
              <p className="mt-4 text-sm text-gray-500">
                pApAmA - Food Token Platform by JICATE
              </p>
            </CardContent>
          </Card>
        </div>

        <footer className="mt-24 text-center text-sm text-gray-500">
          <p>Built by JICATE Solutions • JKKN Institutions</p>
          <p className="mt-2">
            &quot;Humans are Principals, AI are Agents&quot;
          </p>
        </footer>
      </div>
    </main>
  );
}
