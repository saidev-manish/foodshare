import { useEffect, useState } from 'react';
import { DashboardLayout } from '@/components/DashboardLayout';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { ClipboardList } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/StatusBadge';
import { toast } from 'sonner';

type RequestRow = {
  id: string;
  status: string;
  requested_at: string;
  message: string | null;
  food_listing_id: string;
  ngo_profile_id: string;
  food_listings?: {
    id: string;
    title: string;
    meals_count: number | null;
    quantity: string | null;
    address: string | null;
    pickup_start: string;
    pickup_end: string;
  } | null;
  ngo_profiles?: {
    organization_name: string;
    address: string | null;
    city: string | null;
    state: string | null;
    pincode: string | null;
    profile_id: string;
  } | null;
};

export default function RestaurantRequests() {
  const { profile } = useAuth();
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [actingId, setActingId] = useState<string | null>(null);

  const loadRequests = async () => {
    if (!profile) return;

    setLoading(true);
    const { data: restProfiles } = await supabase
      .from('restaurant_profiles')
      .select('id')
      .eq('profile_id', profile.id);

    const restaurantIds = (restProfiles ?? []).map((r) => r.id);
    if (restaurantIds.length === 0) {
      setRequests([]);
      setLoading(false);
      return;
    }

    const { data: listings } = await supabase
      .from('food_listings')
      .select('id')
      .in('restaurant_profile_id', restaurantIds);

    const listingIds = (listings ?? []).map((l) => l.id);
    if (listingIds.length === 0) {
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
        message,
        food_listing_id,
        ngo_profile_id,
        food_listings(id, title, meals_count, quantity, address, pickup_start, pickup_end),
        ngo_profiles(organization_name, address, city, state, pincode, profile_id)
      `)
      .in('food_listing_id', listingIds)
      .order('requested_at', { ascending: false });

    if (error) {
      toast.error(error.message || 'Failed to load requests.');
      setLoading(false);
      return;
    }

    setRequests((data as unknown as RequestRow[]) || []);
    setLoading(false);
  };

  useEffect(() => {
    void loadRequests();
  }, [profile?.id]);

  const handleDecision = async (request: RequestRow, decision: 'approved' | 'cancelled') => {
    setActingId(request.id);
    try {
      const { error } = await supabase
        .from('donation_requests')
        .update({ status: decision })
        .eq('id', request.id);
      if (error) throw error;

      const listingStatus = decision === 'approved' ? 'approved' : 'available';
      const { error: listingError } = await supabase
        .from('food_listings')
        .update({ status: listingStatus })
        .eq('id', request.food_listing_id);
      if (listingError) throw listingError;

      if (decision === 'approved' && request.ngo_profiles?.profile_id) {
        await supabase.from('messages').insert({
          sender_profile_id: profile?.id,
          receiver_profile_id: request.ngo_profiles.profile_id,
          food_listing_id: request.food_listing_id,
          donation_request_id: request.id,
          content: `REQUEST_APPROVED: Restaurant approved your request for "${request.food_listings?.title || 'listing'}".`,
        });

        // Broadcast approved task details to volunteers so dashboard can show task cards
        // even in environments where donation_requests select policy is restrictive.
        const { data: volunteerProfiles } = await supabase
          .from('profiles')
          .select('id')
          .eq('role', 'volunteer');

        const volunteers = (volunteerProfiles || []).map((v) => v.id).filter(Boolean);
        if (volunteers.length > 0) {
          const payload = {
            requestId: request.id,
            foodListingId: request.food_listing_id,
            title: request.food_listings?.title || 'Food Listing',
            quantity: request.food_listings?.quantity || null,
            mealsCount: request.food_listings?.meals_count || null,
            pickupAddress: request.food_listings?.address || null,
            pickupStart: request.food_listings?.pickup_start || null,
            pickupEnd: request.food_listings?.pickup_end || null,
            orphanageAddress: request.ngo_profiles?.address || null,
            orphanageCity: request.ngo_profiles?.city || null,
            orphanageState: request.ngo_profiles?.state || null,
            orphanagePincode: request.ngo_profiles?.pincode || null,
          };

          const messageRows = volunteers.map((volunteerId) => ({
            sender_profile_id: profile?.id,
            receiver_profile_id: volunteerId,
            food_listing_id: request.food_listing_id,
            donation_request_id: request.id,
            content: `VOLUNTEER_TASK_APPROVED:${JSON.stringify(payload)}`,
          }));

          await supabase.from('messages').insert(messageRows);
        }
      }

      toast.success(decision === 'approved' ? 'Request approved.' : 'Request declined.');
      await loadRequests();
    } catch (err: any) {
      toast.error(err.message || 'Failed to update request.');
    } finally {
      setActingId(null);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-4">
        <h2 className="text-xl font-heading font-bold text-foreground">Incoming Requests</h2>

        {loading ? (
          <div className="bg-card rounded-xl shadow-card p-8 text-center text-sm text-muted-foreground">Loading requests...</div>
        ) : requests.length === 0 ? (
          <div className="bg-card rounded-xl shadow-card p-12 text-center">
            <ClipboardList className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
            <p className="text-muted-foreground text-sm">No requests yet. They will appear here when NGOs request your listings.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {requests.map((request) => (
              <div key={request.id} className="bg-card rounded-xl shadow-card p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-foreground">{request.food_listings?.title || 'Food Listing'}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      NGO: {request.ngo_profiles?.organization_name || 'Unknown NGO'}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {request.food_listings?.meals_count ?? '-'} meals · {request.food_listings?.quantity || '-'}
                    </p>
                  </div>
                  <StatusBadge status={request.status} />
                </div>

                <div className="text-sm text-foreground">
                  <p className="text-xs text-muted-foreground mb-1">Orphanage Address</p>
                  <p>
                    {request.ngo_profiles?.address || '-'}
                    {request.ngo_profiles?.city ? `, ${request.ngo_profiles.city}` : ''}
                    {request.ngo_profiles?.state ? `, ${request.ngo_profiles.state}` : ''}
                    {request.ngo_profiles?.pincode ? ` - ${request.ngo_profiles.pincode}` : ''}
                  </p>
                </div>

                {request.message && (
                  <div className="text-sm text-foreground">
                    <p className="text-xs text-muted-foreground mb-1">NGO Message</p>
                    <p>{request.message}</p>
                  </div>
                )}

                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={() => handleDecision(request, 'approved')}
                    disabled={actingId === request.id || request.status === 'approved'}
                  >
                    {request.status === 'approved' ? 'Accepted' : actingId === request.id ? 'Updating...' : 'Accept'}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleDecision(request, 'cancelled')}
                    disabled={actingId === request.id || request.status === 'cancelled'}
                  >
                    {request.status === 'cancelled' ? 'Declined' : actingId === request.id ? 'Updating...' : 'Decline'}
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
