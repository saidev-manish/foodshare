import { useEffect, useState } from 'react';
import { DashboardLayout } from '@/components/DashboardLayout';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { HandHeart, ClipboardList, CheckCircle2, UtensilsCrossed } from 'lucide-react';
import { SafetyBanner } from '@/components/SafetyBanner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

export default function NgoDashboard() {
  const { profile } = useAuth();
  const [stats, setStats] = useState({ requested: 0, approved: 0, completed: 0 });
  const [ngoProfileId, setNgoProfileId] = useState<string | null>(null);
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pincode, setPincode] = useState('');
  const [savingAddress, setSavingAddress] = useState(false);
  const [loading, setLoading] = useState(true);

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;

    setSavingAddress(true);
    try {
      if (ngoProfileId) {
        const { error } = await supabase
          .from('ngo_profiles')
          .update({ address, city, state: stateName, pincode })
          .eq('id', ngoProfileId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from('ngo_profiles')
          .insert({
            profile_id: profile.id,
            organization_name: profile.full_name || 'NGO',
            address,
            city,
            state: stateName,
            pincode,
          })
          .select('id')
          .single();
        if (error) throw error;
        setNgoProfileId(data.id);
      }

      toast.success('Orphanage address saved.');
      window.dispatchEvent(new Event('profile-address-updated'));
    } catch (err: any) {
      toast.error(err.message || 'Failed to save address.');
    } finally {
      setSavingAddress(false);
    }
  };

  useEffect(() => {
    if (!profile) return;
    const load = async () => {
      setLoading(true);
      const { data: ngoProfile } = await supabase
        .from('ngo_profiles')
        .select('id, address, city, state, pincode')
        .eq('profile_id', profile.id)
        .single();
      if (!ngoProfile) { setLoading(false); return; }

      setNgoProfileId(ngoProfile.id);
      setAddress(ngoProfile.address || '');
      setCity(ngoProfile.city || '');
      setStateName(ngoProfile.state || '');
      setPincode(ngoProfile.pincode || '');

      const { data } = await supabase
        .from('donation_requests')
        .select('status')
        .eq('ngo_profile_id', ngoProfile.id);
      const all = data ?? [];
      setStats({
        requested: all.filter(r => r.status === 'pending').length,
        approved: all.filter(r => r.status === 'approved').length,
        completed: all.filter(r => r.status === 'completed').length,
      });
      setLoading(false);
    };
    load();
  }, [profile]);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-heading font-bold text-foreground">Welcome, {profile?.full_name}</h2>
          <p className="text-sm text-muted-foreground">
            {profile?.verified ? 'Your account is verified. Browse available food donations.' : 'Your account is pending verification by admin.'}
          </p>
        </div>

        {!profile?.verified && (
          <div className="bg-warning/10 border-l-4 border-warning p-4 rounded-r-lg">
            <p className="text-sm text-foreground font-medium">⏳ Verification Pending</p>
            <p className="text-xs text-muted-foreground mt-1">Your organization needs to be verified before you can request donations. This usually takes 24-48 hours.</p>
          </div>
        )}

        <SafetyBanner />

        <div className="bg-card rounded-xl shadow-card p-4">
          <h3 className="font-heading font-semibold text-foreground mb-3">Orphanage Address</h3>
          <form onSubmit={handleSaveAddress} className="space-y-3">
            <div>
              <Label>Address</Label>
              <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Enter orphanage address" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <Label>City</Label>
                <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" />
              </div>
              <div>
                <Label>State</Label>
                <Input value={stateName} onChange={(e) => setStateName(e.target.value)} placeholder="State" />
              </div>
              <div>
                <Label>Pincode</Label>
                <Input value={pincode} onChange={(e) => setPincode(e.target.value)} placeholder="Pincode" />
              </div>
            </div>
            <Button type="submit" disabled={savingAddress}>{savingAddress ? 'Saving...' : 'Save Address'}</Button>
          </form>
        </div>

        <div className="grid grid-cols-3 gap-4">
          {[
            { label: 'Pending', value: loading ? '-' : stats.requested, icon: ClipboardList, color: 'text-warning' },
            { label: 'Approved', value: loading ? '-' : stats.approved, icon: HandHeart, color: 'text-info' },
            { label: 'Completed', value: loading ? '-' : stats.completed, icon: CheckCircle2, color: 'text-success' },
          ].map(s => (
            <div key={s.label} className="bg-card rounded-xl p-4 shadow-card">
              <s.icon className={`w-5 h-5 ${s.color} mb-2`} />
              <div className="text-2xl font-heading font-bold text-foreground">{s.value}</div>
              <div className="text-xs text-muted-foreground">{s.label}</div>
            </div>
          ))}
        </div>

        <Button asChild className="w-full md:w-auto">
          <Link to="/ngo/browse"><UtensilsCrossed className="w-4 h-4 mr-2" /> Browse Available Food</Link>
        </Button>
      </div>
    </DashboardLayout>
  );
}

