import { useEffect, useState } from 'react';
import { DashboardLayout } from '@/components/DashboardLayout';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Truck, CheckCircle2, Clock, ClipboardList, MapPin } from 'lucide-react';
import { StatusBadge } from '@/components/StatusBadge';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

type VolunteerDeliveryRow = {
  id: string;
  status: string;
  requested_at: string;
  food_listing_id: string;
  ngo_profile_id?: string;
  food_listings?: {
    id: string;
    title: string;
    quantity: string | null;
    meals_count: number | null;
    address: string | null;
    best_before: string;
    pickup_start: string;
    pickup_end: string;
    status: string;
    restaurant_profile_id?: string;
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

type VolunteerTaskPayload = {
  requestId?: string;
  foodListingId?: string;
  title?: string;
  quantity?: string | null;
  mealsCount?: number | null;
  pickupAddress?: string | null;
  pickupStart?: string | null;
  pickupEnd?: string | null;
  orphanageAddress?: string | null;
  orphanageCity?: string | null;
  orphanageState?: string | null;
  orphanagePincode?: string | null;
};

export default function VolunteerDashboard() {
  const { profile } = useAuth();
  const [stats, setStats] = useState({ open: 0, inProgress: 0, completed: 0 });
  const [approvedRequests, setApprovedRequests] = useState<VolunteerDeliveryRow[]>([]);
  const [actionState, setActionState] = useState<Record<string, 'accepted' | 'declined' | undefined>>({});
  const [deliveredState, setDeliveredState] = useState<Record<string, boolean>>({});
  const [actingId, setActingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const ACCEPT_MARKERS = ['VOLUNTEER_ACCEPT:', 'VOLUNTEER_ASSIGNMENT_ACCEPTED:'];
  const DECLINE_MARKERS = ['VOLUNTEER_DECLINED:', 'VOLUNTEER_ASSIGNMENT_DECLINED:'];
  const DELIVERED_MARKERS = ['VOLUNTEER_DELIVERED:'];

  const hydrateActionState = async (rows: VolunteerDeliveryRow[]) => {
    if (!profile?.id) return;
    const requestIds = rows.map((r) => r.id).filter(Boolean);
    if (requestIds.length === 0) {
      setActionState({});
      return;
    }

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
      if (DELIVERED_MARKERS.some((marker) => (m.content || '').startsWith(marker))) {
        nextDeliveredState[requestId] = true;
      }
      if (!nextState[requestId] && ACCEPT_MARKERS.some((marker) => (m.content || '').startsWith(marker))) {
        nextState[requestId] = 'accepted';
      }
      if (!nextState[requestId] && DECLINE_MARKERS.some((marker) => (m.content || '').startsWith(marker))) {
        nextState[requestId] = 'declined';
      }
    });

    setActionState(nextState);
    setDeliveredState(nextDeliveredState);
  };

  const handleVolunteerDecision = async (request: VolunteerDeliveryRow, decision: 'accepted' | 'declined') => {
    if (!profile) return;

    setActingId(request.id);
    try {
      let restaurantProfileId: string | null = null;
      let listingTitle = request.food_listings?.title || 'Food Listing';

      const { data: listingRow } = await supabase
        .from('food_listings')
        .select('restaurant_profile_id, title')
        .eq('id', request.food_listing_id)
        .maybeSingle();

      if (listingRow?.restaurant_profile_id) {
        restaurantProfileId = listingRow.restaurant_profile_id;
      }
      if (listingRow?.title) {
        listingTitle = listingRow.title;
      }

      if (!restaurantProfileId) throw new Error('Restaurant profile not found for this listing.');

      const { data: restaurantProfile } = await supabase
        .from('restaurant_profiles')
        .select('profile_id')
        .eq('id', restaurantProfileId)
        .single();

      if (!restaurantProfile?.profile_id) throw new Error('Restaurant user not found.');

      const marker = decision === 'accepted' ? 'VOLUNTEER_ACCEPT:' : 'VOLUNTEER_DECLINED:';
      const content = decision === 'accepted'
        ? `${marker} ${profile.full_name || 'Volunteer'} accepted delivery for "${listingTitle}".`
        : `${marker} ${profile.full_name || 'Volunteer'} declined delivery for "${listingTitle}".`;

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
      toast.success(decision === 'accepted' ? 'Accepted. Restaurant has been notified.' : 'Rejected. Restaurant has been notified.');
    } catch (err: any) {
      toast.error(err.message || 'Failed to update task.');
    } finally {
      setActingId(null);
    }
  };

  const handleMarkDelivered = async (request: VolunteerDeliveryRow) => {
    if (!profile) return;

    setActingId(request.id);
    try {
      let restaurantProfileId: string | null = null;
      let listingTitle = request.food_listings?.title || 'Food Listing';

      const { data: listingRow } = await supabase
        .from('food_listings')
        .select('restaurant_profile_id, title')
        .eq('id', request.food_listing_id)
        .maybeSingle();

      if (listingRow?.restaurant_profile_id) {
        restaurantProfileId = listingRow.restaurant_profile_id;
      }
      if (listingRow?.title) {
        listingTitle = listingRow.title;
      }

      if (!restaurantProfileId) throw new Error('Restaurant profile not found for this listing.');

      const { data: restaurantProfile } = await supabase
        .from('restaurant_profiles')
        .select('profile_id')
        .eq('id', restaurantProfileId)
        .single();

      if (!restaurantProfile?.profile_id) throw new Error('Restaurant user not found.');

      const { error: messageError } = await supabase.from('messages').insert({
        sender_profile_id: profile.id,
        receiver_profile_id: restaurantProfile.profile_id,
        donation_request_id: request.id,
        food_listing_id: request.food_listing_id,
        content: `VOLUNTEER_DELIVERED: ${profile.full_name || 'Volunteer'} marked "${listingTitle}" as delivered.`,
      });
      if (messageError) throw messageError;

      await supabase
        .from('food_listings')
        .update({ status: 'delivered' })
        .eq('id', request.food_listing_id);

      setDeliveredState((prev) => ({ ...prev, [request.id]: true }));
      setApprovedRequests((prev) =>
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

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);

      const { data: requestRows, error: requestError } = await supabase
        .from('donation_requests')
        .select('id, status, requested_at, food_listing_id, ngo_profile_id')
        .eq('status', 'approved')
        .order('requested_at', { ascending: false });

      if (requestError) {
        toast.error(requestError.message || 'Failed to load approved requests. Showing fallback tasks.');
      }

      const baseRows = (requestRows as unknown as VolunteerDeliveryRow[]) || [];
      const listingIds = Array.from(new Set(baseRows.map((r) => r.food_listing_id).filter(Boolean)));
      const ngoProfileIds = Array.from(new Set(baseRows.map((r) => r.ngo_profile_id).filter(Boolean))) as string[];

      let listingMap: Record<string, VolunteerDeliveryRow['food_listings']> = {};
      if (listingIds.length > 0) {
        const { data: listingsData } = await supabase
          .from('food_listings')
          .select('id, title, quantity, meals_count, address, best_before, pickup_start, pickup_end, status, restaurant_profile_id')
          .in('id', listingIds);

        listingMap = Object.fromEntries((listingsData || []).map((l: any) => [l.id, l]));
      }

      const restaurantProfileIds = Array.from(
        new Set(Object.values(listingMap).map((listing: any) => listing?.restaurant_profile_id).filter(Boolean))
      );

      let restaurantMap: Record<string, VolunteerDeliveryRow['restaurant_profiles']> = {};
      if (restaurantProfileIds.length > 0) {
        const { data: restaurantData } = await supabase
          .from('restaurant_profiles')
          .select('id, business_name, address, city, state, pincode')
          .in('id', restaurantProfileIds as string[]);

        restaurantMap = Object.fromEntries((restaurantData || []).map((row: any) => [row.id, row]));
      }

      let ngoMap: Record<string, VolunteerDeliveryRow['ngo_profiles']> = {};
      if (ngoProfileIds.length > 0) {
        const { data: ngoData } = await supabase
          .from('ngo_profiles')
          .select('id, organization_name, address, city, state, pincode')
          .in('id', ngoProfileIds);

        ngoMap = Object.fromEntries((ngoData || []).map((n: any) => [n.id, n]));
      }

      const rows = baseRows.map((r) => ({
        ...r,
        food_listings: listingMap[r.food_listing_id] || null,
        ngo_profiles: r.ngo_profile_id ? ngoMap[r.ngo_profile_id] || null : null,
        restaurant_profiles: listingMap[r.food_listing_id]?.restaurant_profile_id
          ? restaurantMap[listingMap[r.food_listing_id].restaurant_profile_id] || null
          : null,
      }));

      if (rows.length === 0 && profile?.id) {
        const { data: volunteerMsgs } = await supabase
          .from('messages')
          .select('id, donation_request_id, food_listing_id, content, created_at')
          .eq('receiver_profile_id', profile.id)
          .like('content', 'VOLUNTEER_TASK_APPROVED:%')
          .order('created_at', { ascending: false })
          .limit(100);

        const fallbackRows: VolunteerDeliveryRow[] = (volunteerMsgs || []).map((m: any) => {
          let payload: VolunteerTaskPayload = {};
          try {
            const raw = String(m.content || '').replace('VOLUNTEER_TASK_APPROVED:', '');
            payload = JSON.parse(raw) as VolunteerTaskPayload;
          } catch {
            payload = {};
          }

          return {
            id: m.donation_request_id || m.id,
            status: 'approved',
            requested_at: m.created_at,
            food_listing_id: payload.foodListingId || m.food_listing_id,
            food_listings: {
              id: payload.foodListingId || m.food_listing_id,
              title: payload.title || 'Food Listing',
              quantity: payload.quantity || null,
              meals_count: payload.mealsCount ?? null,
              address: payload.pickupAddress || null,
              best_before: m.created_at,
              pickup_start: payload.pickupStart || m.created_at,
              pickup_end: payload.pickupEnd || m.created_at,
              status: 'approved',
            },
            ngo_profiles: {
              organization_name: 'NGO',
              address: payload.orphanageAddress || null,
              city: payload.orphanageCity || null,
              state: payload.orphanageState || null,
              pincode: payload.orphanagePincode || null,
            },
          };
        });

        const fallbackListingIds = Array.from(new Set(fallbackRows.map((r) => r.food_listing_id).filter(Boolean)));
        if (fallbackListingIds.length > 0) {
          const { data: fallbackListings } = await supabase
            .from('food_listings')
            .select('id, title, quantity, meals_count, address, best_before, pickup_start, pickup_end, status, restaurant_profile_id')
            .in('id', fallbackListingIds);

          const fallbackListingMap = Object.fromEntries((fallbackListings || []).map((l: any) => [l.id, l]));
          const fallbackRestaurantProfileIds = Array.from(
            new Set((fallbackListings || []).map((listing: any) => listing.restaurant_profile_id).filter(Boolean))
          );
          let fallbackRestaurantMap: Record<string, VolunteerDeliveryRow['restaurant_profiles']> = {};
          if (fallbackRestaurantProfileIds.length > 0) {
            const { data: fallbackRestaurants } = await supabase
              .from('restaurant_profiles')
              .select('id, business_name, address, city, state, pincode')
              .in('id', fallbackRestaurantProfileIds as string[]);

            fallbackRestaurantMap = Object.fromEntries((fallbackRestaurants || []).map((row: any) => [row.id, row]));
          }
          fallbackRows.forEach((r) => {
            if (fallbackListingMap[r.food_listing_id]) {
              r.food_listings = fallbackListingMap[r.food_listing_id];
              const restaurantProfileId = fallbackListingMap[r.food_listing_id].restaurant_profile_id;
              r.restaurant_profiles = restaurantProfileId ? fallbackRestaurantMap[restaurantProfileId] || null : null;
            }
          });
        }

        setApprovedRequests(fallbackRows);
        await hydrateActionState(fallbackRows);

        const openFallback = fallbackRows.filter((r) => r.food_listings?.status === 'approved').length;
        const inProgressFallback = fallbackRows.filter((r) =>
          ['pickup_scheduled', 'picked_up', 'delivered'].includes(r.food_listings?.status || '')
        ).length;
        const completedFallback = fallbackRows.filter((r) => r.food_listings?.status === 'completed').length;

        setStats({ open: openFallback, inProgress: inProgressFallback, completed: completedFallback });
        setLoading(false);
        return;
      }

      setApprovedRequests(rows);
      await hydrateActionState(rows);

      const open = rows.filter((r) => r.food_listings?.status === 'approved').length;
      const inProgress = rows.filter((r) =>
        ['pickup_scheduled', 'picked_up', 'delivered'].includes(r.food_listings?.status || '')
      ).length;
      const completed = rows.filter((r) => r.food_listings?.status === 'completed').length;

      setStats({ open, inProgress, completed });
      setLoading(false);
    };

    void loadData();

    const channel = supabase
      .channel('volunteer-dashboard-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'donation_requests' },
        () => void loadData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'food_listings' },
        () => void loadData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages' },
        () => void loadData()
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [profile?.id]);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-heading font-bold text-foreground">Welcome, {profile?.full_name}</h2>
          <p className="text-sm text-muted-foreground">Delivery tasks appear only after NGO requests are approved by restaurants.</p>
        </div>

        <div className="grid grid-cols-3 gap-4">
          {[
            { label: 'Open Tasks', value: loading ? '-' : stats.open, icon: Truck, color: 'text-info' },
            { label: 'In Progress', value: loading ? '-' : stats.inProgress, icon: Clock, color: 'text-warning' },
            { label: 'Completed', value: loading ? '-' : stats.completed, icon: CheckCircle2, color: 'text-success' },
          ].map((s) => (
            <div key={s.label} className="bg-card rounded-xl p-4 shadow-card">
              <s.icon className={`w-5 h-5 ${s.color} mb-2`} />
              <div className="text-2xl font-heading font-bold text-foreground">{s.value}</div>
              <div className="text-xs text-muted-foreground">{s.label}</div>
            </div>
          ))}
        </div>

        <div className="bg-card rounded-xl shadow-card">
          <div className="p-4 border-b border-border flex items-center justify-between">
            <h3 className="font-heading font-semibold text-foreground">Approved NGO Requests for Delivery</h3>
            <Button size="sm" variant="outline" asChild>
              <Link to="/volunteer/assignments">Manage Tasks</Link>
            </Button>
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Loading approved requests...</div>
          ) : approvedRequests.length === 0 ? (
            <div className="p-10 text-center">
              <ClipboardList className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">No approved requests yet.</p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {approvedRequests.map((req) => (
                <div key={req.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-foreground">{req.food_listings?.title || 'Food Listing'}</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {req.food_listings?.meals_count ?? '-'} meals · {req.food_listings?.quantity || '-'}
                      </p>
                          {req.restaurant_profiles?.business_name && (
                            <p className="text-xs text-muted-foreground">Restaurant: {req.restaurant_profiles.business_name}</p>
                          )}
                    </div>
                    <StatusBadge status={req.food_listings?.status || req.status} />
                  </div>

                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> Pickup: {[req.restaurant_profiles?.address || req.food_listings?.address, req.restaurant_profiles?.city, req.restaurant_profiles?.state, req.restaurant_profiles?.pincode].filter(Boolean).join(', ') || '-'}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Orphanage: {req.ngo_profiles?.address || '-'}
                    {req.ngo_profiles?.city ? `, ${req.ngo_profiles.city}` : ''}
                    {req.ngo_profiles?.state ? `, ${req.ngo_profiles.state}` : ''}
                    {req.ngo_profiles?.pincode ? ` - ${req.ngo_profiles.pincode}` : ''}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Pickup window: {req.food_listings?.pickup_start ? new Date(req.food_listings.pickup_start).toLocaleString() : '-'} - {req.food_listings?.pickup_end ? new Date(req.food_listings.pickup_end).toLocaleString() : '-'}
                  </p>

                  <div className="flex gap-2 pt-1">
                    <Button
                      size="sm"
                      onClick={() => handleVolunteerDecision(req, 'accepted')}
                      disabled={actingId === req.id || actionState[req.id] === 'accepted'}
                    >
                      {actionState[req.id] === 'accepted' ? 'Accepted' : actingId === req.id ? 'Updating...' : 'Accept'}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleVolunteerDecision(req, 'declined')}
                      disabled={actingId === req.id || actionState[req.id] === 'declined' || actionState[req.id] === 'accepted'}
                    >
                      {actionState[req.id] === 'declined' ? 'Rejected' : actingId === req.id ? 'Updating...' : 'Reject'}
                    </Button>
                    {actionState[req.id] === 'accepted' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleMarkDelivered(req)}
                        disabled={actingId === req.id || deliveredState[req.id]}
                      >
                        {deliveredState[req.id] ? 'Delivered' : actingId === req.id ? 'Updating...' : 'Product Delivered'}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
