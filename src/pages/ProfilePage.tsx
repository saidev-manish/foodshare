import { useEffect, useState } from 'react';
import { DashboardLayout } from '@/components/DashboardLayout';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

export default function ProfilePage() {
  const { profile, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [restaurantName, setRestaurantName] = useState('');
  const [restaurantProfileId, setRestaurantProfileId] = useState<string | null>(null);
  const [restaurantAddress, setRestaurantAddress] = useState('');
  const [restaurantCity, setRestaurantCity] = useState('');
  const [restaurantState, setRestaurantState] = useState('');
  const [restaurantPincode, setRestaurantPincode] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setFullName(profile?.full_name || '');
    setPhone(profile?.phone || '');
  }, [profile]);

  useEffect(() => {
    const loadRestaurantProfile = async () => {
      if (!profile?.id || profile.role !== 'restaurant') {
        setRestaurantName('');
        setRestaurantProfileId(null);
        return;
      }

      const { data } = await supabase
        .from('restaurant_profiles')
        .select('id, business_name, address, city, state, pincode')
        .eq('profile_id', profile.id);

      const row = (data || [])[0];

      if (row) {
        setRestaurantProfileId(row.id);
        setRestaurantName(row.business_name || '');
        setRestaurantAddress(row.address || '');
        setRestaurantCity(row.city || '');
        setRestaurantState(row.state || '');
        setRestaurantPincode(row.pincode || '');
      } else {
        setRestaurantProfileId(null);
        setRestaurantName('');
        setRestaurantAddress('');
        setRestaurantCity('');
        setRestaurantState('');
        setRestaurantPincode('');
      }
    };

    void loadRestaurantProfile();
  }, [profile?.id, profile?.role]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!profile?.id) {
      toast.error('Profile not loaded. Please try again.');
      return;
    }

    setSaving(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: fullName.trim() || null,
          phone: phone.trim() || null,
        })
        .eq('id', profile.id);

      if (error) throw error;

      if (profile.role === 'restaurant') {
        if (!restaurantName.trim()) {
          throw new Error('Please enter restaurant name.');
        }

        const { data: existingRows, error: findError } = await supabase
          .from('restaurant_profiles')
          .select('id')
          .eq('profile_id', profile.id);

        if (findError) throw findError;

        const existing = (existingRows || [])[0];

        if (existing) {
          const { error: restError } = await supabase
            .from('restaurant_profiles')
            .update({
              business_name: restaurantName.trim(),
              address: restaurantAddress.trim() || null,
              city: restaurantCity.trim() || null,
              state: restaurantState.trim() || null,
              pincode: restaurantPincode.trim() || null,
            })
            .eq('profile_id', profile.id);
          if (restError) throw restError;
          setRestaurantProfileId(existing.id);
        } else {
          const { data: created, error: insertError } = await supabase
            .from('restaurant_profiles')
            .insert({
              profile_id: profile.id,
              business_name: restaurantName.trim(),
              address: restaurantAddress.trim() || null,
              city: restaurantCity.trim() || null,
              state: restaurantState.trim() || null,
              pincode: restaurantPincode.trim() || null,
            })
            .select('id')
            .single();
          if (insertError) throw insertError;
          setRestaurantProfileId(created.id);
        }
      }

      await refreshProfile();
      window.dispatchEvent(new Event('profile-header-updated'));
      toast.success('Profile updated successfully.');
    } catch (err: any) {
      toast.error(err.message || 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="max-w-2xl mx-auto">
        <Card>
          <CardHeader>
            <CardTitle>My Profile</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-5">
              <div>
                <Label htmlFor="profile-full-name">Username</Label>
                <Input
                  id="profile-full-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your name"
                />
              </div>

              <div>
                <Label htmlFor="profile-phone">Phone Number</Label>
                <Input
                  id="profile-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Enter your phone number"
                />
              </div>

              {profile?.role === 'restaurant' && (
                <>
                  <div>
                    <Label htmlFor="restaurant-name">Restaurant Name</Label>
                    <Input
                      id="restaurant-name"
                      value={restaurantName}
                      onChange={(e) => setRestaurantName(e.target.value)}
                      placeholder="Enter restaurant name"
                    />
                  </div>

                  <div>
                    <Label htmlFor="restaurant-address">Restaurant Address</Label>
                    <Input
                      id="restaurant-address"
                      value={restaurantAddress}
                      onChange={(e) => setRestaurantAddress(e.target.value)}
                      placeholder="Enter restaurant address"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <Label htmlFor="restaurant-city">City</Label>
                      <Input
                        id="restaurant-city"
                        value={restaurantCity}
                        onChange={(e) => setRestaurantCity(e.target.value)}
                        placeholder="City"
                      />
                    </div>
                    <div>
                      <Label htmlFor="restaurant-state">State</Label>
                      <Input
                        id="restaurant-state"
                        value={restaurantState}
                        onChange={(e) => setRestaurantState(e.target.value)}
                        placeholder="State"
                      />
                    </div>
                    <div>
                      <Label htmlFor="restaurant-pincode">Pincode</Label>
                      <Input
                        id="restaurant-pincode"
                        value={restaurantPincode}
                        onChange={(e) => setRestaurantPincode(e.target.value)}
                        placeholder="Pincode"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="text-xs text-muted-foreground capitalize">
                Role: {profile?.role || '-'}
              </div>

              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save Changes'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
