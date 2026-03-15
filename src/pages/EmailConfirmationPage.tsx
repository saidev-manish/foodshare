import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Heart, CheckCircle2, Mail, Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function EmailConfirmationPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);

  useEffect(() => {
    const emailParam = searchParams.get('email');
    if (emailParam) {
      setEmail(emailParam);
    }
  }, [searchParams]);

  const handleContinue = () => {
    navigate('/auth');
  };

  return (
    <div className="min-h-screen gradient-hero flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <Link to="/" className="flex items-center gap-2 justify-center mb-8">
          <div className="w-10 h-10 rounded-xl gradient-primary flex items-center justify-center">
            <Heart className="w-5 h-5 text-primary-foreground" />
          </div>
          <span className="font-heading font-bold text-xl text-foreground">FoodShare Rescue</span>
        </Link>

        <div className="bg-card rounded-2xl shadow-elevated p-6 md:p-8 text-center space-y-6">
          <div className="flex justify-center">
            <div className="w-16 h-16 rounded-full bg-success/10 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8 text-success" />
            </div>
          </div>

          <div>
            <h2 className="font-heading font-bold text-2xl text-foreground mb-2">Email Confirmation Sent</h2>
            <p className="text-sm text-muted-foreground">
              We've sent a confirmation email to:
            </p>
            <p className="font-medium text-foreground mt-2 flex items-center justify-center gap-2">
              <Mail className="w-4 h-4" />
              {email || 'your email'}
            </p>
          </div>

          <div className="bg-info/10 border border-info/20 rounded-lg p-4">
            <p className="text-sm text-foreground">
              Please check your email and click the confirmation link to verify your account. This helps us ensure your email is valid and secure.
            </p>
          </div>

          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Didn't receive the email? Check your spam folder or try signing up again.
            </p>
            <Button onClick={handleContinue} className="w-full">
              Back to Sign In
            </Button>
          </div>

          <div className="pt-4 border-t border-border">
            <p className="text-xs text-muted-foreground">
              Once you verify your email, you'll be able to access your dashboard and start using FoodShare Rescue.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
