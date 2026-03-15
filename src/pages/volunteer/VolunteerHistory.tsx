import { useEffect, useState } from 'react';
import { DashboardLayout } from '@/components/DashboardLayout';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { ClipboardList, MapPin } from 'lucide-react';
import { StatusBadge } from '@/components/StatusBadge';

type HistoryItem = {
  id: string;
  listingTitle: string;
  meals: number | null;
  quantity: string | null;
  pickupAddress: string | null;
  orphanageAddress: string;
  deliveredAt: string;
  listingStatus: string;
};

export default function VolunteerHistory() {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [history, setHistory] = useState<HistoryItem[]>([]);

  useEffect(() => {
    const loadHistory = async () => {
      if (!profile) return;
      setLoading(true);

      const { data: messages } = await supabase
        .from('messages')
        .select('id, food_listing_id, donation_request_id, content, created_at')
        .eq('sender_profile_id', profile.id)
        .order('created_at', { ascending: false })
        .limit(300);

      const deliveredMessages = (messages || []).filter((m) =>
        (m.content || '').startsWith('VOLUNTEER_DELIVERED:')
      );

      const listingIds = Array.from(
        new Set(deliveredMessages.map((m) => m.food_listing_id).filter(Boolean))
      ) as string[];
      const requestIds = Array.from(
        new Set(deliveredMessages.map((m) => m.donation_request_id).filter(Boolean))
      ) as string[];

      let listingsById: Record<string, any> = {};
      if (listingIds.length > 0) {
        const { data: listings } = await supabase
          .from('food_listings')
          .select('id, title, meals_count, quantity, address, status')
          .in('id', listingIds);
        listingsById = Object.fromEntries((listings || []).map((l) => [l.id, l]));
      }

      let requestsById: Record<string, any> = {};
      if (requestIds.length > 0) {
        const { data: requests } = await supabase
          .from('donation_requests')
          .select('id, ngo_profile_id')
          .in('id', requestIds);
        requestsById = Object.fromEntries((requests || []).map((r) => [r.id, r]));
      }

      const ngoIds = Array.from(
        new Set(
          Object.values(requestsById)
            .map((r: any) => r?.ngo_profile_id)
            .filter(Boolean)
        )
      ) as string[];

      let ngoById: Record<string, any> = {};
      if (ngoIds.length > 0) {
        const { data: ngos } = await supabase
          .from('ngo_profiles')
          .select('id, address, city, state, pincode')
          .in('id', ngoIds);
        ngoById = Object.fromEntries((ngos || []).map((n) => [n.id, n]));
      }

      const rows: HistoryItem[] = deliveredMessages.map((msg) => {
        const listing = msg.food_listing_id ? listingsById[msg.food_listing_id] : null;
        const req = msg.donation_request_id ? requestsById[msg.donation_request_id] : null;
        const ngo = req?.ngo_profile_id ? ngoById[req.ngo_profile_id] : null;

        const orphanageAddress = ngo
          ? `${ngo.address || '-'}${ngo.city ? `, ${ngo.city}` : ''}${ngo.state ? `, ${ngo.state}` : ''}${ngo.pincode ? ` - ${ngo.pincode}` : ''}`
          : '-';

        return {
          id: msg.id,
          listingTitle: listing?.title || 'Food Listing',
          meals: listing?.meals_count ?? null,
          quantity: listing?.quantity ?? null,
          pickupAddress: listing?.address ?? null,
          orphanageAddress,
          deliveredAt: msg.created_at,
          listingStatus: listing?.status || 'delivered',
        };
      });

      setHistory(rows);
      setLoading(false);
    };

    void loadHistory();
  }, [profile?.id]);

  return (
    <DashboardLayout>
      <div className="space-y-4">
        <h2 className="text-xl font-heading font-bold text-foreground">Delivery History</h2>

        {loading ? (
          <div className="bg-card rounded-xl shadow-card p-8 text-center text-sm text-muted-foreground">Loading history...</div>
        ) : history.length === 0 ? (
          <div className="bg-card rounded-xl shadow-card p-12 text-center">
            <ClipboardList className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
            <p className="text-muted-foreground text-sm">Your completed deliveries will appear here.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {history.map((item) => (
              <div key={item.id} className="bg-card rounded-xl shadow-card p-4 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-foreground">{item.listingTitle}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {item.meals ?? '-'} meals · {item.quantity || '-'}
                    </p>
                  </div>
                  <StatusBadge status={item.listingStatus} />
                </div>

                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <MapPin className="w-3 h-3" /> Pickup: {item.pickupAddress || '-'}
                </p>
                <p className="text-xs text-muted-foreground">Orphanage: {item.orphanageAddress}</p>
                <p className="text-xs text-muted-foreground">Delivered at: {new Date(item.deliveredAt).toLocaleString()}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
