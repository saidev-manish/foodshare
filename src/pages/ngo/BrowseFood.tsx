import { useEffect, useState } from 'react';
import { DashboardLayout } from '@/components/DashboardLayout';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { FoodListing } from '@/types/database';
import { StatusBadge } from '@/components/StatusBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { UtensilsCrossed, Clock, MapPin, Search, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

type BrowseListing = FoodListing & {
  restaurant_profile?: {
    business_name: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    pincode: string | null;
  } | null;
};

export default function BrowseFood() {
  const { profile } = useAuth();
  const [listings, setListings] = useState<BrowseListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [foodTypeFilter, setFoodTypeFilter] = useState('all');
  const [requesting, setRequesting] = useState<string | null>(null);
  const [ngoProfileId, setNgoProfileId] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      if (!profile?.id) {
        setListings([]);
        setLoading(false);
        return;
      }

      setLoading(true);

      const { data: ngoProfile } = await supabase
        .from('ngo_profiles')
        .select('id')
        .eq('profile_id', profile.id)
        .maybeSingle();

      const currentNgoProfileId = ngoProfile?.id || null;
      setNgoProfileId(currentNgoProfileId);

      const { data } = await supabase
        .from('food_listings')
        .select('*')
        .eq('status', 'available')
        .order('created_at', { ascending: false });

      const baseListings = (data as FoodListing[] | null) ?? [];
      const restaurantProfileIds = Array.from(
        new Set(baseListings.map((listing: any) => listing.restaurant_profile_id).filter(Boolean))
      );

      let restaurantMap: Record<string, BrowseListing['restaurant_profile']> = {};
      if (restaurantProfileIds.length > 0) {
        const { data: restaurantProfiles } = await supabase
          .from('restaurant_profiles')
          .select('id, business_name, address, city, state, pincode')
          .in('id', restaurantProfileIds);

        restaurantMap = Object.fromEntries((restaurantProfiles || []).map((row: any) => [row.id, row]));
      }

      const enrichedListings: BrowseListing[] = baseListings.map((listing: any) => ({
        ...listing,
        restaurant_profile: restaurantMap[listing.restaurant_profile_id] || null,
      }));

      if (!currentNgoProfileId) {
        setListings(enrichedListings);
        setLoading(false);
        return;
      }

      const { data: requestData } = await supabase
        .from('donation_requests')
        .select('food_listing_id, status')
        .eq('ngo_profile_id', currentNgoProfileId)
        .in('status', ['pending', 'approved', 'completed']);

      const blockedListingIds = new Set((requestData || []).map((r) => r.food_listing_id));
      setListings(enrichedListings.filter((l) => !blockedListingIds.has(l.id)));
      setLoading(false);
    };

    void load();

    const channel = supabase
      .channel('ngo-browse-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'food_listings' },
        () => void load()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'donation_requests' },
        () => void load()
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [profile?.id]);

  const handleRequest = async (listingId: string) => {
    setRequesting(listingId);
    try {
      let activeNgoProfileId = ngoProfileId;
      let ngoAddress: string | null = null;

      if (activeNgoProfileId) {
        const { data: ngoProfile } = await supabase
          .from('ngo_profiles')
          .select('address')
          .eq('id', activeNgoProfileId)
          .maybeSingle();
        ngoAddress = ngoProfile?.address || null;
      } else {
        const { data: ngoProfile, error: ngoError } = await supabase
          .from('ngo_profiles')
          .select('id, address')
          .eq('profile_id', profile.id)
          .single();
        if (ngoError || !ngoProfile) throw new Error('NGO profile not found');
        activeNgoProfileId = ngoProfile.id;
        ngoAddress = ngoProfile.address;
        setNgoProfileId(ngoProfile.id);
      }

      if (!ngoAddress) {
        throw new Error('Please save orphanage address in NGO Dashboard before requesting food.');
      }

      const { error } = await supabase.from('donation_requests').insert({
        food_listing_id: listingId,
        ngo_profile_id: activeNgoProfileId,
        status: 'pending',
      });
      if (error) throw error;

      setListings((prev) => prev.filter((l) => l.id !== listingId));
      toast.success('Request sent! The restaurant will be notified.');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setRequesting(null);
    }
  };

  const filtered = listings.filter(l => {
    if (search && !l.title.toLowerCase().includes(search.toLowerCase())) return false;
    if (foodTypeFilter !== 'all' && l.food_type !== foodTypeFilter) return false;
    return true;
  });

  return (
    <DashboardLayout>
      <div className="space-y-4">
        <h2 className="text-xl font-heading font-bold text-foreground">Browse Available Food</h2>

        <div className="flex gap-3 flex-col sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input placeholder="Search food..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
          </div>
          <Select value={foodTypeFilter} onValueChange={setFoodTypeFilter}>
            <SelectTrigger className="w-full sm:w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="veg">Vegetarian</SelectItem>
              <SelectItem value="non-veg">Non-Veg</SelectItem>
              <SelectItem value="vegan">Vegan</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {loading ? (
          <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
        ) : filtered.length === 0 ? (
          <div className="bg-card rounded-xl shadow-card p-12 text-center">
            <UtensilsCrossed className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
            <p className="text-muted-foreground text-sm">No available food listings right now.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map(listing => (
              <div key={listing.id} className="bg-card rounded-xl shadow-card p-5 hover:shadow-card-hover transition-shadow space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-heading font-semibold text-foreground">{listing.title}</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">{listing.quantity} · {listing.meals_count} meals</p>
                  </div>
                  <StatusBadge status={listing.food_type} />
                </div>
                {listing.description && <p className="text-sm text-muted-foreground">{listing.description}</p>}
                {listing.restaurant_profile?.business_name && (
                  <p className="text-xs text-muted-foreground">Restaurant: {listing.restaurant_profile.business_name}</p>
                )}
                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> Best before: {new Date(listing.best_before).toLocaleString()}</span>
                </div>
                {(listing.restaurant_profile?.address || listing.address) && (
                  <div className="flex items-center gap-1 text-xs text-muted-foreground">
                    <MapPin className="w-3.5 h-3.5" />
                    {[listing.restaurant_profile?.address || listing.address, listing.restaurant_profile?.city, listing.restaurant_profile?.state, listing.restaurant_profile?.pincode]
                      .filter(Boolean)
                      .join(', ')}
                  </div>
                )}
                <Button size="sm" className="w-full" onClick={() => handleRequest(listing.id)} disabled={requesting === listing.id}>
                  {requesting === listing.id ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Request This Food'}
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
