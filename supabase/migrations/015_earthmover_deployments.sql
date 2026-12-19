-- ============================================================
-- GARUD AI ERP — Migration 015: Earthmover Site Deployments
--                + Daily Log Sheets + Retention Receivables
--
-- PURPOSE: JCB / excavator / loader / crane and construction
-- fleet owners do not run "trips". A machine is deployed to a
-- site and billed hourly / daily / monthly from a daily log
-- sheet (HMR meter readings). See docs/EARTHMOVER_LOG_SHEET_PLAN.md.
--
-- TABLES:
--   deployments            — one machine on one site (work order)
--   log_sheets             — one row per machine per day
--   retention_receivables  — retention deducted, tracked to release
--
-- SAFETY: file only in this PR. Apply to production only after
-- backup + dry-run on staging. All tables tenant-scoped with
-- RLS following migration 002 patterns.
-- ============================================================

-- ------------------------------------------------------------
-- Deployments (site work order)
-- Rate / guarantee / diesel / retention are frozen at creation;
-- the UI does not rewrite them after log sheets exist.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.deployments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  deployment_number TEXT NOT NULL,
  machine_type TEXT NOT NULL DEFAULT 'jcb'
    CHECK (machine_type IN ('jcb','excavator','loader','crane','tipper','dumper','mixer','tanker','other')),
  vehicle_id UUID REFERENCES public.vehicles(id) ON DELETE SET NULL,
  machine_reg TEXT NOT NULL,
  machine_name TEXT,
  ownership TEXT NOT NULL DEFAULT 'own'
    CHECK (ownership IN ('own','market_hired')),
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  site_name TEXT NOT NULL,
  site_location TEXT,
  operator_id UUID REFERENCES public.drivers(id) ON DELETE SET NULL,
  operator_name TEXT,
  start_date DATE NOT NULL,
  expected_end_date DATE,
  end_date DATE,
  rate_type TEXT NOT NULL DEFAULT 'hourly'
    CHECK (rate_type IN ('hourly','daily','monthly')),
  rate NUMERIC NOT NULL DEFAULT 0 CHECK (rate >= 0),
  -- hourly: min hours/day, daily: min days, monthly: min months
  minimum_guarantee NUMERIC NOT NULL DEFAULT 0 CHECK (minimum_guarantee >= 0),
  diesel_by TEXT NOT NULL DEFAULT 'customer'
    CHECK (diesel_by IN ('owner','customer')),
  shifting_charge NUMERIC NOT NULL DEFAULT 0 CHECK (shifting_charge >= 0),
  advance_received NUMERIC NOT NULL DEFAULT 0 CHECK (advance_received >= 0),
  retention_percent NUMERIC NOT NULL DEFAULT 0
    CHECK (retention_percent >= 0 AND retention_percent <= 100),
  status TEXT NOT NULL DEFAULT 'planned'
    CHECK (status IN ('planned','active','completed','cancelled')),
  remarks TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CHECK (expected_end_date IS NULL OR expected_end_date >= start_date),
  CHECK (end_date IS NULL OR end_date >= start_date)
);

-- ------------------------------------------------------------
-- Daily log sheets. Only status='approved' rows are billable.
-- accepted_hours preserves the dispute outcome without
-- overwriting the originally claimed working_hours.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.log_sheets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  deployment_id UUID NOT NULL REFERENCES public.deployments(id) ON DELETE CASCADE,
  log_date DATE NOT NULL,
  hmr_start NUMERIC NOT NULL DEFAULT 0 CHECK (hmr_start >= 0),
  hmr_end NUMERIC NOT NULL DEFAULT 0 CHECK (hmr_end >= hmr_start),
  working_hours NUMERIC NOT NULL DEFAULT 0 CHECK (working_hours >= 0),
  idle_hours NUMERIC NOT NULL DEFAULT 0 CHECK (idle_hours >= 0),
  breakdown_hours NUMERIC NOT NULL DEFAULT 0 CHECK (breakdown_hours >= 0),
  diesel_litres NUMERIC NOT NULL DEFAULT 0 CHECK (diesel_litres >= 0),
  diesel_amount NUMERIC NOT NULL DEFAULT 0 CHECK (diesel_amount >= 0),
  operator_name TEXT,
  site_supervisor TEXT,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','submitted','approved','disputed')),
  accepted_hours NUMERIC CHECK (accepted_hours IS NULL OR accepted_hours >= 0),
  dispute_reason TEXT,
  remarks TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (deployment_id, log_date)
);

-- ------------------------------------------------------------
-- Retention deducted from deployment bills, tracked until the
-- customer releases it. Separate receivable, never netted away.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.retention_receivables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  deployment_id UUID NOT NULL REFERENCES public.deployments(id) ON DELETE CASCADE,
  customer_name TEXT,
  amount NUMERIC NOT NULL DEFAULT 0 CHECK (amount >= 0),
  retention_percent NUMERIC NOT NULL DEFAULT 0,
  bill_reference TEXT,
  expected_release_date DATE,
  released_date DATE,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','released','written_off')),
  remarks TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ------------------------------------------------------------
-- RLS — same org-member pattern as migration 002
-- ------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOR tbl IN SELECT unnest(ARRAY['deployments','log_sheets','retention_receivables'])
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "org_select_%1$s" ON public.%1$I', tbl);
    EXECUTE format(
      'CREATE POLICY "org_select_%1$s" ON public.%1$I FOR SELECT TO authenticated USING (public.is_organization_member(organization_id) OR public.is_platform_admin())',
      tbl
    );
    EXECUTE format('DROP POLICY IF EXISTS "org_insert_%1$s" ON public.%1$I', tbl);
    EXECUTE format(
      'CREATE POLICY "org_insert_%1$s" ON public.%1$I FOR INSERT TO authenticated WITH CHECK (public.is_organization_member(organization_id))',
      tbl
    );
    EXECUTE format('DROP POLICY IF EXISTS "org_update_%1$s" ON public.%1$I', tbl);
    EXECUTE format(
      'CREATE POLICY "org_update_%1$s" ON public.%1$I FOR UPDATE TO authenticated USING (public.is_organization_member(organization_id)) WITH CHECK (public.is_organization_member(organization_id))',
      tbl
    );
    EXECUTE format('DROP POLICY IF EXISTS "org_delete_%1$s" ON public.%1$I', tbl);
    EXECUTE format(
      'CREATE POLICY "org_delete_%1$s" ON public.%1$I FOR DELETE TO authenticated USING (public.is_organization_member(organization_id))',
      tbl
    );
  END LOOP;
END $$;

-- ------------------------------------------------------------
-- Indexes
-- ------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_deployments_org ON public.deployments(organization_id);
CREATE INDEX IF NOT EXISTS idx_deployments_org_status ON public.deployments(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_deployments_vehicle ON public.deployments(vehicle_id);
CREATE INDEX IF NOT EXISTS idx_log_sheets_org ON public.log_sheets(organization_id);
CREATE INDEX IF NOT EXISTS idx_log_sheets_deployment_date ON public.log_sheets(deployment_id, log_date);
CREATE INDEX IF NOT EXISTS idx_log_sheets_org_status ON public.log_sheets(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_retention_org ON public.retention_receivables(organization_id);
CREATE INDEX IF NOT EXISTS idx_retention_deployment ON public.retention_receivables(deployment_id);

-- ------------------------------------------------------------
-- Audit triggers (migration 014 function, if present)
-- ------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'audit_trigger_fn'
  ) THEN
    FOR tbl IN SELECT unnest(ARRAY['deployments','log_sheets','retention_receivables'])
    LOOP
      EXECUTE format('DROP TRIGGER IF EXISTS audit_%1$s ON public.%1$I', tbl);
      EXECUTE format(
        'CREATE TRIGGER audit_%1$s AFTER INSERT OR UPDATE OR DELETE ON public.%1$I FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn()',
        tbl
      );
    END LOOP;
  END IF;
END $$;

-- ============================================================
-- DONE — Migration 015
-- deployments + log_sheets + retention_receivables, RLS on.
-- NOT applied to production by this file's PR.
-- ============================================================
