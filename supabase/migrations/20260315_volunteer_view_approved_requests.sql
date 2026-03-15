-- Allow volunteers to see only approved donation requests.
-- This is required for Volunteer Dashboard/Assignments to show accepted NGO requests
-- with listing and orphanage details after restaurant approval.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'donation_requests'
      AND policyname = 'Volunteers can view approved requests'
  ) THEN
    CREATE POLICY "Volunteers can view approved requests"
      ON public.donation_requests
      FOR SELECT
      USING (
        status = 'approved'
        AND EXISTS (
          SELECT 1
          FROM public.profiles p
          WHERE p.id = auth.uid()
            AND p.role = 'volunteer'
        )
      );
  END IF;
END
$$;
