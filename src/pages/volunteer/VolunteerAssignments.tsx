import { useEffect, useState } from 'react';
import { DashboardLayout } from '@/components/DashboardLayout';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Truck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/StatusBadge';
import { toast } from 'sonner';

type VolunteerRequest = {
  id: string;
  status: string;
  food_listing_id: string;
  ngo_profile_id: string;
  food_listings?: {
    id: string;
    title: string;
    quantity: string | null;
    meals_count: number | null;
    address: string | null;
    best_before: string;
    pickup_start: string;
    pickup_end: string;
    special_instructions: string | null;
    restaurant_profile_id: string;
  } | null;
  ngo_profiles?: {
    organization_name: string;
    address: string | null;
    city: string | null;
    state: string | null;
    pincode: string | null;
  } | null;
  restaurant_profiles?: {
    business_name: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    pincode: string | null;
  } | null;
};

export default function VolunteerAssignments() {
  const { profile } = useAuth();
  const [requests, setRequests] = useState<VolunteerRequest[]>([]);
  const [actionState, setActionState] = useState<Record<string, 'accepted' | 'declined' | undefined>>({});
  const [deliveredState, setDeliveredState] = useState<Record<string, boolean>>({});
  const [actingId, setActingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadRequests = async () => {
    if (!profile) return;

    setLoading(true);

    const { data, error } = await supabase
      .from('donation_requests')
      .select(`
        id,
        status,
        food_listing_id,
        ngo_profile_id,
        food_listings(id, title, quantity, meals_count, address, best_before, pickup_start, pickup_end, special_instructions, restaurant_profile_id),
        ngo_profiles(organization_name, address, city, state, pincode)
      `)
      .eq('status', 'approved')
      .order('requested_at', { ascending: false });

    if (error) {
      toast.error(error.message || 'Failed to load assignments.');
      setLoading(false);
      return;
    }

    const rows = (data as unknown as VolunteerRequest[]) || [];

    const restaurantProfileIds = Array.from(
      new Set(rows.map((row) => row.food_listings?.restaurant_profile_id).filter(Boolean))
    ) as string[];

    let restaurantMap: Record<string, VolunteerRequest['restaurant_profiles']> = {};
    if (restaurantProfileIds.length > 0) {
      const { data: restaurantData } = await supabase
        .from('restaurant_profiles')
        .select('id, business_name, address, city, state, pincode')
        .in('id', restaurantProfileIds);

      restaurantMap = Object.fromEntries((restaurantData || []).map((row: any) => [row.id, row]));
    }

    const enrichedRows = rows.map((row) => ({
      ...row,
      restaurant_profiles: row.food_listings?.restaurant_profile_id
        ? restaurantMap[row.food_listings.restaurant_profile_id] || null
        : null,
    }));

    setRequests(enrichedRows);

    const requestIds = enrichedRows.map((r) => r.id);
    if (requestIds.length > 0) {
      const { data: sentMessages } = await supabase
        .from('messages')
        .select('donation_request_id, content')
        .eq('sender_profile_id', profile.id)
        .in('donation_request_id', requestIds)
        .order('created_at', { ascending: false });

      const nextState: Record<string, 'accepted' | 'declined' | undefined> = {};
      const nextDeliveredState: Record<string, boolean> = {};
      (sentMessages || []).forEach((m) => {
        const requestId = m.donation_request_id;
        if (!requestId) return;

        if ((m.content || '').startsWith('VOLUNTEER_DELIVERED:')) {
          nextDeliveredState[requestId] = true;
        }

        if (!nextState[requestId] && (m.content || '').startsWith('VOLUNTEER_ASSIGNMENT_ACCEPTED:')) {
          nextState[requestId] = 'accepted';
        }
        if (!nextState[requestId] && (m.content || '').startsWith('VOLUNTEER_ASSIGNMENT_DECLINED:')) {
          nextState[requestId] = 'declined';
        }
      });

      setActionState(nextState);
      setDeliveredState(nextDeliveredState);
    }

    setLoading(false);
  };

  useEffect(() => {
    void loadRequests();
  }, [profile?.id]);

  const handleVolunteerDecision = async (request: VolunteerRequest, decision: 'accepted' | 'declined') => {
    if (!profile || !request.food_listings?.restaurant_profile_id) return;

    setActingId(request.id);
    try {
      const { data: restaurantProfile } = await supabase
        .from('restaurant_profiles')
        .select('profile_id')
        .eq('id', request.food_listings.restaurant_profile_id)
        .single();

      if (!restaurantProfile?.profile_id) throw new Error('Restaurant profile not found.');

      const marker = decision === 'accepted'
        ? 'VOLUNTEER_ASSIGNMENT_ACCEPTED:'
        : 'VOLUNTEER_ASSIGNMENT_DECLINED:';

      const content = decision === 'accepted'
        ? `${marker} ${profile.full_name || 'Volunteer'} accepted delivery for "${request.food_listings.title}".`
        : `${marker} ${profile.full_name || 'Volunteer'} declined delivery for "${request.food_listings.title}".`;

      const { error } = await supabase.from('messages').insert({
        sender_profile_id: profile.id,
        receiver_profile_id: restaurantProfile.profile_id,
        donation_request_id: request.id,
        food_listing_id: request.food_listing_id,
        content,
      });

      if (error) throw error;

      if (decision === 'accepted') {
        await supabase
          .from('food_listings')
          .update({ status: 'pickup_scheduled' })
          .eq('id', request.food_listing_id);
      }

      setActionState((prev) => ({ ...prev, [request.id]: decision }));
      toast.success(decision === 'accepted' ? 'Assignment accepted.' : 'Assignment declined.');
    } catch (err: any) {
      toast.error(err.message || 'Failed to update assignment.');
    } finally {
      setActingId(null);
    }
  };

  const handleMarkDelivered = async (request: VolunteerRequest) => {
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
        content: `VOLUNTEER_DELIVERED: ${profile.full_name || 'Volunteer'} marked "${request.food_listings.title}" as delivered.`,
      });

      if (messageError) throw messageError;

      await supabase
        .from('food_listings')
        .update({ status: 'delivered' })
        .eq('id', request.food_listing_id);

      setDeliveredState((prev) => ({ ...prev, [request.id]: true }));
      setRequests((prev) =>
        prev.map((r) =>
          r.id === request.id && r.food_listings
            ? { ...r, food_listings: { ...r.food_listings, status: 'delivered' } }
            : r
        )
      );
      toast.success('Marked as delivered. Restaurant has been notified.');
    } catch (err: any) {
      toast.error(err.message || 'Failed to mark delivered.');
    } finally {
      setActingId(null);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-4">
        <h2 className="text-xl font-heading font-bold text-foreground">My Assignments</h2>

        {loading ? (
          <div className="bg-card rounded-xl shadow-card p-8 text-center text-sm text-muted-foreground">Loading assignments...</div>
        ) : requests.length === 0 ? (
          <div className="bg-card rounded-xl shadow-card p-12 text-center">
            <Truck className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
            <p className="text-muted-foreground text-sm">Available delivery tasks will show here after restaurants approve NGO requests.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {requests.map((request) => {
              const decision = actionState[request.id];
              return (
                <div key={request.id} className="bg-card rounded-xl shadow-card p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium text-foreground">{request.food_listings?.title || 'Food Listing'}</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {request.food_listings?.meals_count ?? '-'} meals · {request.food_listings?.quantity || '-'}
                      </p>
                      {request.restaurant_profiles?.business_name && (
                        <p className="text-xs text-muted-foreground">Restaurant: {request.restaurant_profiles.business_name}</p>
                      )}
                    </div>
                    <StatusBadge status={request.status} />
                  </div>

                  <div className="text-sm text-foreground space-y-1">
                    <p className="text-xs text-muted-foreground">Pickup Address</p>
                    <p>{[request.restaurant_profiles?.address || request.food_listings?.address, request.restaurant_profiles?.city, request.restaurant_profiles?.state, request.restaurant_profiles?.pincode].filter(Boolean).join(', ') || '-'}</p>
                  </div>

                  <div className="text-sm text-foreground space-y-1">
                    <p className="text-xs text-muted-foreground">Orphanage Address</p>
                    <p>
                      {request.ngo_profiles?.address || '-'}
                      {request.ngo_profiles?.city ? `, ${request.ngo_profiles.city}` : ''}
                      {request.ngo_profiles?.state ? `, ${request.ngo_profiles.state}` : ''}
                      {request.ngo_profiles?.pincode ? ` - ${request.ngo_profiles.pincode}` : ''}
                    </p>
                  </div>

                  <div className="text-sm text-foreground space-y-1">
                    <p className="text-xs text-muted-foreground">Pickup Window</p>
                    <p>
                      {request.food_listings?.pickup_start ? new Date(request.food_listings.pickup_start).toLocaleString() : '-'} - {request.food_listings?.pickup_end ? new Date(request.food_listings.pickup_end).toLocaleString() : '-'}
                    </p>
                  </div>

                  {request.food_listings?.special_instructions && (
                    <div className="text-sm text-foreground space-y-1">
                      <p className="text-xs text-muted-foreground">Special Instructions</p>
                      <p>{request.food_listings.special_instructions}</p>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => handleVolunteerDecision(request, 'accepted')}
                      disabled={actingId === request.id || decision === 'accepted'}
                    >
                      {decision === 'accepted' ? 'Accepted' : actingId === request.id ? 'Updating...' : 'Accept'}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleVolunteerDecision(request, 'declined')}
                      disabled={actingId === request.id || decision === 'declined' || decision === 'accepted'}
                    >
                      {decision === 'declined' ? 'Declined' : actingId === request.id ? 'Updating...' : 'Decline'}
                    </Button>
                    {decision === 'accepted' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleMarkDelivered(request)}
                        disabled={actingId === request.id || deliveredState[request.id]}
                      >
                        {deliveredState[request.id] ? 'Delivered' : actingId === request.id ? 'Updating...' : 'Product Delivered'}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
