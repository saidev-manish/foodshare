import { useEffect, useState } from 'react';
import { DashboardLayout } from '@/components/DashboardLayout';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { ClipboardList } from 'lucide-react';
import { StatusBadge } from '@/components/StatusBadge';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';

type NgoRequestRow = {
  id: string;
  status: string;
  requested_at: string;
  food_listing_id: string;
  food_listings?: {
    id: string;
    title: string;
    meals_count: number | null;
    quantity: string | null;
    address: string | null;
    best_before: string;
    restaurant_profile_id: string;
    status: string;
  } | null;
};

export default function NgoRequests() {
  const { profile } = useAuth();
  const [requests, setRequests] = useState<NgoRequestRow[]>([]);
  const [receivedState, setReceivedState] = useState<Record<string, boolean>>({});
  const [actingId, setActingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      if (!profile) return;
      setLoading(true);

      const { data: ngoProfile } = await supabase
        .from('ngo_profiles')
        .select('id')
        .eq('profile_id', profile.id)
        .single();

      if (!ngoProfile) {
        setRequests([]);
        setLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from('donation_requests')
        .select(`
          id,
          status,
          requested_at,
          food_listing_id,
          food_listings(id, title, meals_count, quantity, address, best_before, restaurant_profile_id, status)
        `)
        .eq('ngo_profile_id', ngoProfile.id)
        .order('requested_at', { ascending: false });

      if (error) {
        toast.error(error.message || 'Failed to load your requests.');
        setLoading(false);
        return;
      }

      const rows = (data as unknown as NgoRequestRow[]) || [];
      setRequests(rows);

      const requestIds = rows.map((r) => r.id);
      if (requestIds.length > 0) {
        const { data: sentMessages } = await supabase
          .from('messages')
          .select('donation_request_id, content')
          .eq('sender_profile_id', profile.id)
          .in('donation_request_id', requestIds)
          .order('created_at', { ascending: false });

        const nextReceived: Record<string, boolean> = {};
        (sentMessages || []).forEach((m) => {
          const requestId = m.donation_request_id;
          if (!requestId) return;
          if ((m.content || '').startsWith('NGO_CONFIRMED_DELIVERED:')) {
            nextReceived[requestId] = true;
          }
        });

        setReceivedState(nextReceived);
      }
      setLoading(false);
    };

    void load();
  }, [profile?.id]);

  const handleConfirmVolunteerDelivered = async (request: NgoRequestRow) => {
    if (!profile || !request.food_listings?.restaurant_profile_id) return;

    setActingId(request.id);
    try {
      const { data: restaurantProfile } = await supabase
        .from('restaurant_profiles')
        .select('profile_id')
        .eq('id', request.food_listings.restaurant_profile_id)
        .single();

      if (!restaurantProfile?.profile_id) throw new Error('Restaurant profile not found.');

      const { error: messageError } = await supabase.from('messages').insert({
        sender_profile_id: profile.id,
        receiver_profile_id: restaurantProfile.profile_id,
        donation_request_id: request.id,
        food_listing_id: request.food_listing_id,
        content: `NGO_CONFIRMED_DELIVERED: ${profile.full_name || 'NGO'} confirmed delivery received for "${request.food_listings.title}" from volunteer.`,
      });

      if (messageError) throw messageError;

      await supabase
        .from('food_listings')
        .update({ status: 'delivered' })
        .eq('id', request.food_listing_id);

      setReceivedState((prev) => ({ ...prev, [request.id]: true }));
      setRequests((prev) =>
        prev.map((r) =>
          r.id === request.id && r.food_listings
            ? { ...r, food_listings: { ...r.food_listings, status: 'delivered' } }
            : r
        )
      );

      toast.success('Restaurant has been notified that product was delivered by volunteer.');
    } catch (err: any) {
      toast.error(err.message || 'Failed to notify restaurant.');
    } finally {
      setActingId(null);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-4">
        <h2 className="text-xl font-heading font-bold text-foreground">My Requests</h2>

        {loading ? (
          <div className="bg-card rounded-xl shadow-card p-8 text-center text-sm text-muted-foreground">Loading requests...</div>
        ) : requests.length === 0 ? (
          <div className="bg-card rounded-xl shadow-card p-12 text-center">
            <ClipboardList className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
            <p className="text-muted-foreground text-sm">Your donation requests will appear here.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {requests.map((request) => (
              <div key={request.id} className="bg-card rounded-xl shadow-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-foreground">{request.food_listings?.title || 'Food Listing'}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {request.food_listings?.meals_count ?? '-'} meals · {request.food_listings?.quantity || '-'}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Pickup Address: {request.food_listings?.address || '-'}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Best before: {request.food_listings?.best_before ? new Date(request.food_listings.best_before).toLocaleString() : '-'}
                    </p>
                  </div>
                  <StatusBadge status={request.status} />
                </div>

                <div className="pt-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleConfirmVolunteerDelivered(request)}
                    disabled={
                      actingId === request.id ||
                      receivedState[request.id] ||
                      !['approved', 'pickup_scheduled', 'delivered'].includes(request.food_listings?.status || request.status)
                    }
                  >
                    {receivedState[request.id]
                      ? 'Delivered Confirmed'
                      : actingId === request.id
                      ? 'Updating...'
                      : 'Product Delivered by Volunteer'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
