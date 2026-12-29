import { Link } from 'react-router-dom'
import { useState } from 'react'
import {
  ArrowRight,
  Camera,
  UsersRound,
  CircleCheckBig,
  Construction,
  Trash2,
  Waves,
  Droplets,
  Lightbulb,
  Trees,
} from 'lucide-react'
import { City } from '@/components/layout/City'
import { BrandLogo } from '@/components/layout/BrandLogo'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'

const steps = [
  [
    Camera,
    'Report',
    'Photograph a problem, describe it and add a nearby landmark.',
  ],
  [
    UsersRound,
    'Connect',
    'Find reports near you, join the discussion or mark yourself as affected.',
  ],
  [
    CircleCheckBig,
    'Resolve',
    'Follow a report as municipal teams review the details and share progress.',
  ],
] as const
const categories = [
  [Construction, 'Road Damage', 'Potholes and broken road surfaces'],
  [Trash2, 'Garbage Management', 'Overflowing bins and missed pickups'],
  [Waves, 'Drainage Problems', 'Clogged drains and flooded streets'],
  [Droplets, 'Water Leakage', 'Burst pipes and leaking public taps'],
  [Lightbulb, 'Streetlight Issues', 'Dark streets and faulty lamps'],
  [Trees, 'Public Infrastructure', 'Damaged footpaths and park equipment'],
] as const
const policies = {
  Contact:
    'To reach the team running this demo, contact the person who shared it with you. For urgent hazards, contact your local municipal office or emergency services directly.',
  'Privacy Policy':
    'Use synthetic IDs only. We store a keyed ID token, a password hash, your profile and activity on the demo server. Your reports, photos, comments and profile are visible to other members. A session cookie keeps you signed in. Contact the demo operator to request deletion.',
  'Terms and Conditions':
    'Share only accurate local reports and photographs you have permission to publish. Keep personal details out of reports. This demo is not an emergency service or an official municipal filing system.',
}
export function LandingPage() {
  const [info, setInfo] = useState<keyof typeof policies>()
  return (
    <>
      <section className="hero">
        <City />
        <div className="intro">
          <h1>
            Your City. Your Voice.
            <br />
            <span>Your Responsibility.</span>
          </h1>
          <p>
            Connect with your community, report civic issues, and work together
            to make your neighbourhood a better place.
          </p>
          <div className="actions">
            <Link className="pill" to="/login">
              Login <ArrowRight size={19} />
            </Link>
            <Link className="pill outline-pill" to="/register">
              Sign Up
            </Link>
          </div>
        </div>
      </section>
      <div className="story">
        <section id="about">
          <h2>What is Civic Connect?</h2>
          <p>
            One shared space for the streets you live on. Turn a problem you
            spot on your walk home into a public report, compare notes with
            neighbours and track what happens next.
          </p>
        </section>
        <section id="how">
          <h2>How It Works</h2>
          <div className="story-grid">
            {steps.map(([Icon, title, copy]) => (
              <div key={title}>
                <Icon />
                <h3>{title}</h3>
                <p>{copy}</p>
              </div>
            ))}
          </div>
        </section>
        <section id="issues">
          <h2>Explore Civic Issues</h2>
          <div className="story-grid">
            {categories.map(([Icon, title, copy]) => (
              <div key={title}>
                <Icon />
                <h3>{title}</h3>
                <p>{copy}</p>
              </div>
            ))}
          </div>
        </section>
        <section id="impact">
          <h2>Community Impact</h2>
          <p>
            A single photo can flag a broken streetlight. Neighbours can
            pinpoint the pole, explain who walks that route after dark and
            confirm when the light is back on.
          </p>
          <Link className="pill" to="/register">
            Join Civic Connect <ArrowRight size={18} />
          </Link>
        </section>
        <footer>
          <BrandLogo />
          <a href="#about">About</a>
          {Object.keys(policies).map((key) => (
            <button
              key={key}
              onClick={() => setInfo(key as keyof typeof policies)}
            >
              {key}
            </button>
          ))}
        </footer>
      </div>
      <Dialog open={!!info} onOpenChange={() => setInfo(undefined)}>
        <DialogContent className="p-6 gap-3 pr-12">
          <DialogTitle>{info}</DialogTitle>
          <DialogDescription>{info && policies[info]}</DialogDescription>
        </DialogContent>
      </Dialog>
    </>
  )
}
