import { ArrowRight, Lock } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PlaceholderNotice } from '@/components/common/PlaceholderNotice'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'

export function LoginPage() {
  return (
    <div className="mx-auto flex min-h-[calc(100vh-9rem)] max-w-md flex-col justify-center px-4 py-12">
      <Card className="shadow-[var(--shadow-card-hover)]">
        <CardHeader className="space-y-1.5 text-center">
          <div className="mx-auto mb-1 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Lock className="h-5 w-5" />
          </div>
          <CardTitle className="text-xl font-bold">Sign in to CivicConnect</CardTitle>
          <CardDescription>
            Access your reported complaints, notifications, and ward updates.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="text-xs font-medium text-slate-700">
              Email address
            </label>
            <Input
              id="login-email"
              type="email"
              placeholder="citizen@example.com"
              disabled
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="login-password" className="text-xs font-medium text-slate-700">
              Password
            </label>
            <Input
              id="login-password"
              type="password"
              placeholder="••••••••"
              disabled
            />
          </div>

          <Button type="button" className="w-full" disabled>
            Sign in (Coming in later phase)
          </Button>

          <PlaceholderNotice
            title="Authentication Not Implemented"
            description="This is a UI placeholder only. Login logic and token handling will be connected in the Database & Auth phase."
            ownerHint="Branch: feature/database-auth"
          />
        </CardContent>

        <CardFooter className="flex flex-col gap-3 border-t border-border pt-4 text-center text-sm">
          <p className="text-muted-foreground">
            New to CivicConnect?{' '}
            <Link to="/register" className="font-semibold text-primary hover:underline">
              Create an account
            </Link>
          </p>
          <Button asChild variant="ghost" size="sm" className="text-xs">
            <Link to="/dashboard">
              Continue to Citizen Portal preview
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  )
}
