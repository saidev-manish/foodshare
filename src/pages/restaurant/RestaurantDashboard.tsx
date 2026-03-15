import { useEffect, useState } from 'react';
import { DashboardLayout } from '@/components/DashboardLayout';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { UtensilsCrossed, ClipboardList, CheckCircle2, Users, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/StatusBadge';
import { SafetyBanner } from '@/components/SafetyBanner';
import { Link } from 'react-router-dom';
import { FoodListing, Message } from '@/types/database';

export default function RestaurantDashboard() {
  const { profile } = useAuth();
  const [listings, setListings] = useState<FoodListing[]>([]);
  const [acceptMessages, setAcceptMessages] = useState<Message[]>([]);
  const [stats, setStats] = useState({ total: 0, active: 0, completed: 0, meals: 0 });
  const [confirmingListingId, setConfirmingListingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const ACCEPT_MARKERS = ['VOLUNTEER_ACCEPT:', '[VOLUNTEER_ACCEPT]', 'VOLUNTEER_ASSIGNMENT_ACCEPTED:'];
  const DELIVERED_MARKERS = ['VOLUNTEER_DELIVERED:', 'NGO_CONFIRMED_DELIVERED:'];

  const calculateStats = (rows: FoodListing[]) => ({
    total: rows.length,
    active: rows.filter((l) => l.status !== 'completed' && l.status !== 'cancelled').length,
    completed: rows.filter((l) => l.status === 'completed').length,
    meals: rows
      .filter((l) => l.status === 'completed')
      .reduce((sum, l) => sum + (l.meals_count ?? 0), 0),
  });

  const handleConfirmDelivery = async (listingId: string) => {
    setConfirmingListingId(listingId);
    try {
      const { error } = await supabase
        .from('food_listings')
        .update({ status: 'completed' })
        .eq('id', listingId);

      if (error) throw error;

      setListings((prev) => {
        const updated = prev.map((l) => (l.id === listingId ? { ...l, status: 'completed' as const } : l));
        setStats(calculateStats(updated));
        return updated;
      });
    } catch (err) {
      console.error('Failed to confirm delivery:', err);
    } finally {
      setConfirmingListingId(null);
    }
  };

  useEffect(() => {
    if (!profile) return;
    const load = async () => {
      setLoading(true);
      const { data: restProfiles } = await supabase
        .from('restaurant_profiles')
        .select('id')
        .eq('profile_id', profile.id);

      const restaurantIds = (restProfiles ?? []).map((p) => p.id);
      if (restaurantIds.length === 0) {
        setListings([]);
        setStats({ total: 0, active: 0, completed: 0, meals: 0 });
        setLoading(false);
        return;
      }

      const { data } = await supabase
        .from('food_listings')
        .select('*')
        .in('restaurant_profile_id', restaurantIds)
        .order('created_at', { ascending: false });

      const { data: messages } = await supabase
        .from('messages')
        .select('*')
        .eq('receiver_profile_id', profile.id)
        .order('created_at', { ascending: false })
        .limit(30);

      const all = (data as FoodListing[]) ?? [];
      const acceptOrDelivered = ((messages as Message[]) ?? []).filter((msg) =>
        ACCEPT_MARKERS.some((marker) => (msg.content || '').startsWith(marker)) ||
        DELIVERED_MARKERS.some((marker) => (msg.content || '').startsWith(marker))
      );

      setListings(all.slice(0, 10));
      setAcceptMessages(acceptOrDelivered);
      setStats(calculateStats(all));
      setLoading(false);
    };
    void load();

    const channel = supabase
      .channel('restaurant-dashboard-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages' },
        () => void load()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'food_listings' },
        () => void load()
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [profile]);

  const listingById = Object.fromEntries(listings.map((l) => [l.id, l]));

  const updatesByListing: Record<string, { accepted?: Message; delivered?: Message }> = {};
  acceptMessages.forEach((msg) => {
    if (!msg.food_listing_id) return;
    if (!updatesByListing[msg.food_listing_id]) updatesByListing[msg.food_listing_id] = {};

    if (ACCEPT_MARKERS.some((marker) => (msg.content || '').startsWith(marker))) {
      if (!updatesByListing[msg.food_listing_id].accepted) updatesByListing[msg.food_listing_id].accepted = msg;
    }

    if (DELIVERED_MARKERS.some((marker) => (msg.content || '').startsWith(marker))) {
      if (!updatesByListing[msg.food_listing_id].delivered) updatesByListing[msg.food_listing_id].delivered = msg;
    }
  });

  const actionableUpdates = Object.entries(updatesByListing)
    .map(([listingId, update]) => ({ listingId, ...update, listing: listingById[listingId] }))
    .filter((u) => u.listing)
    .slice(0, 6);

  const statCards = [
    { label: 'Total Donations', value: stats.total, icon: UtensilsCrossed, color: 'text-primary' },
    { label: 'Active Listings', value: stats.active, icon: ClipboardList, color: 'text-info' },
    { label: 'Completed', value: stats.completed, icon: CheckCircle2, color: 'text-success' },
    { label: 'Meals Donated', value: stats.meals, icon: Users, color: 'text-warning' },
  ];

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-heading font-bold text-foreground">Welcome back, {profile?.full_name}</h2>
            <p className="text-sm text-muted-foreground">Manage your food donations</p>
          </div>
          <Button asChild>
            <Link to="/restaurant/listings/new"><Plus className="w-4 h-4 mr-2" /> List Food</Link>
          </Button>
        </div>

        <SafetyBanner />

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {statCards.map(s => (
            <div key={s.label} className="bg-card rounded-xl p-4 shadow-card">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-lg bg-muted flex items-center justify-center ${s.color}`}>
                  <s.icon className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-2xl font-heading font-bold text-foreground">{loading ? '-' : s.value}</div>
                  <div className="text-xs text-muted-foreground">{s.label}</div>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="bg-card rounded-xl shadow-card">
          <div className="p-4 border-b border-border">
            <h3 className="font-heading font-semibold text-foreground">Volunteer Acceptances</h3>
          </div>
          {actionableUpdates.length === 0 ? (
            <div className="p-4 text-sm text-muted-foreground">No volunteer has accepted an order yet.</div>
          ) : (
            <div className="divide-y divide-border">
              {actionableUpdates.map((u) => (
                <div key={u.listingId} className="p-4 space-y-2">
                  <p className="text-sm font-medium text-foreground">{u.listing?.title}</p>

                  {u.accepted && (
                    <p className="text-sm text-foreground">
                      {u.accepted.content
                        .replace('VOLUNTEER_ACCEPT:', '')
                        .replace('[VOLUNTEER_ACCEPT]', '')
                        .trim()}
                    </p>
                  )}

                  {u.delivered && (
                    <p className="text-sm text-foreground">
                      {u.delivered.content
                        .replace('VOLUNTEER_DELIVERED:', '')
                        .replace('NGO_CONFIRMED_DELIVERED:', '')
                        .trim()}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground">
                      {u.delivered
                        ? `Delivered update: ${new Date(u.delivered.created_at).toLocaleString()}`
                        : `Accepted update: ${new Date((u.accepted || u.delivered)!.created_at).toLocaleString()}`}
                    </p>

                    <Button
                      size="sm"
                      onClick={() => handleConfirmDelivery(u.listingId)}
                      disabled={
                        confirmingListingId === u.listingId ||
                        !u.delivered ||
                        u.listing?.status === 'completed'
                      }
                    >
                      {u.listing?.status === 'completed'
                        ? 'Delivery Confirmed'
                        : confirmingListingId === u.listingId
                        ? 'Confirming...'
                        : 'Confirm Delivery'}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Listings */}
        <div className="bg-card rounded-xl shadow-card">
          <div className="p-4 border-b border-border">
            <h3 className="font-heading font-semibold text-foreground">Recent Listings</h3>
          </div>
          {loading ? (
            <div className="p-8 text-center">
              <div className="w-8 h-8 animate-spin rounded-full border-2 border-primary border-t-transparent mx-auto mb-4"></div>
              <p className="text-muted-foreground text-sm">Loading listings...</p>
            </div>
          ) : listings.length === 0 ? (
            <div className="p-8 text-center">
              <UtensilsCrossed className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
              <p className="text-muted-foreground text-sm">No food listings yet.</p>
              <Button size="sm" className="mt-3" asChild>
                <Link to="/restaurant/listings/new">Create Your First Listing</Link>
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {listings.map(listing => (
                <div key={listing.id} className="p-4 flex items-center justify-between hover:bg-muted/30 transition-colors">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-foreground text-sm">{listing.title}</div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {listing.meals_count} meals · {listing.food_type} · Best before: {new Date(listing.best_before).toLocaleDateString()}
                    </div>
                  </div>
                  <StatusBadge status={listing.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
