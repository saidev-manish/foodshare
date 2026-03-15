import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { UserRole } from '@/types/database';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Heart, Building2, HandHeart, Truck, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';

const roles: { value: UserRole; label: string; icon: any; desc: string }[] = [
  { value: 'restaurant', label: 'Restaurant', icon: Building2, desc: 'Donate surplus food' },
  { value: 'ngo', label: 'NGO / Orphanage', icon: HandHeart, desc: 'Request food donations' },
  { value: 'volunteer', label: 'Volunteer', icon: Truck, desc: 'Help with deliveries' },
];

export default function AuthPage() {
  const [tab, setTab] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<UserRole>('restaurant');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { signIn, signUp } = useAuth();

  const formatError = (error: any, fallback: string) => {
    if (!error) return fallback;
    const parts = [error.message, error.details, error.hint, error.code].filter(Boolean);
    return parts.length > 0 ? parts.join(' | ') : fallback;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (tab === 'signin') {
        const { error, role: signedInRole } = await signIn(email, password);
        if (error) {
          toast.error(formatError(error, 'Invalid email or password'));
        } else {
          navigate(`/${signedInRole || 'restaurant'}/dashboard`, { replace: true });
        }
      } else {
        if (!fullName.trim()) {
          toast.error('Please enter your name');
          return;
        }
        const { error, role: signedUpRole } = await signUp(email, password, role, fullName);
        if (error) {
          toast.error(formatError(error, 'Failed to create account'));
        } else {
          toast.success('Account created! You are now signed in.');
          navigate(`/${signedUpRole || role}/dashboard`, { replace: true });
        }
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen gradient-hero flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-2 justify-center mb-8">
          <div className="w-10 h-10 rounded-xl gradient-primary flex items-center justify-center">
            <Heart className="w-5 h-5 text-primary-foreground" />
          </div>
          <span className="font-heading font-bold text-xl text-foreground">FoodShare Rescue</span>
        </div>

        <div className="bg-card rounded-2xl shadow-elevated p-6 md:p-8">
          {/* Tab toggle */}
          <div className="flex rounded-lg bg-muted p-1 mb-6">
            <button
              onClick={() => setTab('signin')}
              className={`flex-1 text-sm font-medium py-2 rounded-md transition-colors ${tab === 'signin' ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground'}`}
            >
              Sign In
            </button>
            <button
              onClick={() => setTab('signup')}
              className={`flex-1 text-sm font-medium py-2 rounded-md transition-colors ${tab === 'signup' ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground'}`}
            >
              Sign Up
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {tab === 'signup' && (
              <>
                <div>
                  <Label htmlFor="name">Full Name</Label>
                  <Input id="name" value={fullName} onChange={e => setFullName(e.target.value)} required placeholder="Your name" />
                </div>
                <div>
                  <Label>I am a...</Label>
                  <div className="grid grid-cols-3 gap-2 mt-1.5">
                    {roles.map(r => (
                      <button
                        key={r.value}
                        type="button"
                        onClick={() => setRole(r.value)}
                        className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border-2 transition-all text-center ${
                          role === r.value
                            ? 'border-primary bg-primary/5'
                            : 'border-border hover:border-primary/30'
                        }`}
                      >
                        <r.icon className={`w-5 h-5 ${role === r.value ? 'text-primary' : 'text-muted-foreground'}`} />
                        <span className="text-xs font-medium">{r.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div>
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" value={email} onChange={e => setEmail(e.target.value)} required placeholder="you@example.com" />
            </div>

            <div>
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" value={password} onChange={e => setPassword(e.target.value)} required placeholder="••••••••" minLength={6} />
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : tab === 'signin' ? 'Sign In' : 'Create Account'}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
