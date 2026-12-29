import { ArrowRight, UserPlus } from 'lucide-react'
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

export function RegisterPage() {
  return (
    <div className="mx-auto flex min-h-[calc(100vh-9rem)] max-w-md flex-col justify-center px-4 py-12">
      <Card className="shadow-[var(--shadow-card-hover)]">
        <CardHeader className="space-y-1.5 text-center">
          <div className="mx-auto mb-1 flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
            <UserPlus className="h-5 w-5" />
          </div>
          <CardTitle className="text-xl font-bold">Create your account</CardTitle>
          <CardDescription>
            Join CivicConnect to report local civic issues and track resolutions.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="register-name" className="text-xs font-medium text-slate-700">
              Full name
            </label>
            <Input id="register-name" type="text" placeholder="Your full name" disabled />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="register-email" className="text-xs font-medium text-slate-700">
              Email address
            </label>
            <Input
              id="register-email"
              type="email"
              placeholder="citizen@example.com"
              disabled
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="register-password" className="text-xs font-medium text-slate-700">
              Password
            </label>
            <Input
              id="register-password"
              type="password"
              placeholder="Create a strong password"
              disabled
            />
          </div>

          <Button type="button" className="w-full" disabled>
            Create account (Coming in later phase)
          </Button>

          <PlaceholderNotice
            title="Registration Not Implemented"
            description="No accounts are stored yet. User registration and verification will be added in a later phase."
            ownerHint="Branch: feature/database-auth"
          />
        </CardContent>

        <CardFooter className="flex flex-col gap-3 border-t border-border pt-4 text-center text-sm">
          <p className="text-muted-foreground">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-primary hover:underline">
              Sign in
            </Link>
          </p>
          <Button asChild variant="ghost" size="sm" className="text-xs">
            <Link to="/dashboard">
              Preview Citizen Portal
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  )
}
