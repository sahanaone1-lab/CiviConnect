import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { Eye, EyeOff, LoaderCircle, ArrowRight } from 'lucide-react'
import { City } from '@/components/layout/City'
import { api } from '@/utils/api'
import { useCivicFeed } from '@/hooks/useCivicFeed'

function Secret({ confirm = false, login = false }) {
  const [visible, set] = useState(false)
  const label = confirm ? 'Confirm Password' : 'Password'
  return (
    <label>
      {label}
      <span className="relative block">
        <input
          name={confirm ? 'confirm' : 'password'}
          required
          minLength={login ? 1 : 12}
          maxLength={128}
          type={visible ? 'text' : 'password'}
          autoComplete={login ? 'current-password' : 'new-password'}
          placeholder={login ? 'Enter your password' : 'At least 12 characters'}
        />
        <button
          type="button"
          aria-label={(visible ? 'Hide ' : 'Show ') + label}
          onClick={() => set(!visible)}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </span>
    </label>
  )
}

export function LoginPage({ register = false }: { register?: boolean }) {
  const [reset, setReset] = useState(false)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const { refresh } = useCivicFeed()
  const navigate = useNavigate()
  const location = useLocation()
  const login = !reset && !register
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const values = Object.fromEntries(new FormData(e.currentTarget))
    setError('')
    if (
      login &&
      /^\d/.test(String(values.username).trim()) &&
      !/^0000 ?[0-9]{4} ?[0-9]{4}$/.test(String(values.username).trim())
    )
      return setError(
        'Enter a username or a 12-digit test ID starting with 0000.',
      )
    if (!login && values.password !== values.confirm)
      return setError('Passwords must match.')
    setPending(true)
    try {
      const result = await api<{ recovery: string; authority?: boolean }>(
        register ? 'register' : reset ? 'reset' : 'login',
        { ...values, remember: !!values.remember },
      )
      if (login) {
        await refresh()
        navigate(
          location.state?.from ||
            (result.authority ? '/municipal/dashboard' : '/dashboard'),
          { replace: true },
        )
      } else setCode(result.recovery)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setPending(false)
    }
  }
  return (
    <section className="auth">
      <City />
      {code ? (
        <div className="form">
          <h1>{register ? 'Account created' : 'Password changed'}</h1>
          <p>
            Save your private recovery code now. You’ll need it to reset your
            password. It won’t be shown again.
          </p>
          <code className="block break-all select-all bg-muted p-3">
            {code}
          </code>
          <Link
            className="pill"
            to="/login"
            state={location.state}
            onClick={() => {
              setCode('')
              setReset(false)
            }}
          >
            Continue to Login
          </Link>
        </div>
      ) : (
        <form key={String(reset)} className="form" onSubmit={submit}>
          <h1>
            {register
              ? 'Create your account'
              : reset
                ? 'Reset password'
                : 'Welcome Back!'}
          </h1>
          <p>
            {register
              ? 'Join your neighbourhood on Civic Connect.'
              : reset
                ? 'Enter the recovery code saved at registration.'
                : 'Sign in to connect with your community.'}
          </p>
          {register && (
            <>
              <label>
                Full Name
                <input
                  name="name"
                  required
                  maxLength={80}
                  autoComplete="name"
                  placeholder="Full name"
                />
              </label>
              <label>
                Aadhaar ID (test only)
                <input
                  name="aadhaar"
                  inputMode="numeric"
                  pattern="0000 ?[0-9]{4} ?[0-9]{4}"
                  title="Use 12 digits starting with 0000"
                  required
                  placeholder="0000 1234 5678"
                />
              </label>
              <small>
                Use 12 synthetic digits starting with 0000. Never enter a real
                Aadhaar number.
              </small>
            </>
          )}
          <label>
            {login ? 'Aadhaar ID or Username' : 'Username'}
            <input
              name="username"
              autoComplete="username"
              required
              maxLength={24}
              placeholder={
                login
                  ? 'Username or 0000 test ID'
                  : reset
                    ? 'Enter your username'
                    : 'Choose a username'
              }
            />
          </label>
          {login && (
            <small>Only synthetic IDs starting with 0000 are supported.</small>
          )}
          {reset && (
            <label>
              Recovery code
              <input name="code" required />
            </label>
          )}
          <Secret login={login} />
          {!login && <Secret confirm />}
          {login && (
            <div className="flex justify-between text-sm">
              <label>
                <input type="checkbox" name="remember" /> Remember Me
              </label>
              <button
                type="button"
                onClick={() => {
                  setReset(true)
                  setError('')
                }}
              >
                Forgot Password?
              </button>
            </div>
          )}
          {error && <strong role="alert">{error}</strong>}
          <button disabled={pending} className="pill">
            {register ? 'Sign Up' : reset ? 'Reset password' : 'Login'}
            {pending ? (
              <LoaderCircle className="animate-spin" />
            ) : (
              <ArrowRight size={18} />
            )}
          </button>
          <div className="text-sm">
            {login ? 'New to Civic Connect? ' : 'Already registered? '}
            <Link
              state={location.state}
              to={login ? '/register' : '/login'}
              onClick={() => {
                setReset(false)
                setError('')
              }}
            >
              {login ? 'Sign Up' : 'Login'}
            </Link>
          </div>
        </form>
      )}
    </section>
  )
}
