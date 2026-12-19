// ============================================================
// EARTHMOVER / SITE DEPLOYMENT — billing math
//
// Pure functions, no Supabase/React imports, so the money rules
// are unit-testable in isolation (tests/unit/earthmover-billing.test.ts).
//
// Rules (docs/EARTHMOVER_LOG_SHEET_PLAN.md):
// - Only APPROVED log sheets are billable. Draft/submitted/disputed
//   hours never enter a bill.
// - Hourly: billable hours per approved day =
//   max(working hours, minimum guaranteed hours per day).
// - Daily: each approved day with any working/idle presence bills
//   one day; minimum guarantee is a floor on billed days.
// - Monthly: rate covers the deployment period; minimum guarantee
//   is a floor on billed months (whole months, min 1 when any
//   approved log sheet exists).
// - Retention is deducted and shown separately; advance is
//   adjusted after retention. Amount due never goes below 0 —
//   excess advance is reported, not hidden.
// - Diesel is totalled for the summary. It is only added to the
//   bill when the deployment says diesel is owner-supplied and
//   chargeable (diesel_by = 'owner'); customer-supplied diesel
//   is information only.
// ============================================================

export type MachineType =
  | 'jcb'
  | 'excavator'
  | 'loader'
  | 'crane'
  | 'tipper'
  | 'dumper'
  | 'mixer'
  | 'tanker'
  | 'other';

export type DeploymentRateType = 'hourly' | 'daily' | 'monthly';
export type DeploymentStatus = 'planned' | 'active' | 'completed' | 'cancelled';
export type LogSheetStatus = 'draft' | 'submitted' | 'approved' | 'disputed';

export interface SiteDeployment {
  id: string;
  organization_id?: string;
  deployment_number: string;
  machine_type: MachineType;
  vehicle_id?: string | null;
  machine_reg: string;
  machine_name?: string;
  ownership: 'own' | 'market_hired';
  customer_id?: string | null;
  customer_name: string;
  site_name: string;
  site_location?: string;
  operator_id?: string | null;
  operator_name?: string;
  start_date: string;
  expected_end_date?: string | null;
  end_date?: string | null;
  rate_type: DeploymentRateType;
  rate: number;
  /** Hourly: min hours/day. Daily: min days. Monthly: min months. 0 = none. */
  minimum_guarantee: number;
  diesel_by: 'owner' | 'customer';
  shifting_charge: number;
  advance_received: number;
  retention_percent: number;
  status: DeploymentStatus;
  remarks?: string;
  created_at?: string;
}

export interface LogSheet {
  id: string;
  organization_id?: string;
  deployment_id: string;
  log_date: string;
  hmr_start: number;
  hmr_end: number;
  working_hours: number;
  idle_hours: number;
  breakdown_hours: number;
  diesel_litres: number;
  diesel_amount: number;
  operator_name?: string;
  site_supervisor?: string;
  status: LogSheetStatus;
  /** Hours accepted after a dispute; billable instead of working_hours when set. */
  accepted_hours?: number | null;
  dispute_reason?: string;
  remarks?: string;
  created_at?: string;
}

export interface DeploymentBillingSummary {
  approvedDays: number;
  totalWorkingHours: number;
  totalIdleHours: number;
  totalBreakdownHours: number;
  /** Units actually billed: hours (hourly), days (daily), months (monthly). */
  billableUnits: number;
  unitLabel: 'hours' | 'days' | 'months';
  baseAmount: number;
  shiftingCharge: number;
  dieselLitres: number;
  dieselAmount: number;
  /** Diesel added to the bill (owner-supplied only), else 0. */
  dieselChargeable: number;
  grossAmount: number;
  retentionAmount: number;
  advanceAdjusted: number;
  /** Advance left over after covering the bill (never negative due). */
  excessAdvance: number;
  amountDue: number;
  disputedDays: number;
  pendingDays: number;
}

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

/** Working hours from meter readings. Invalid readings bill 0, never negative. */
export function workingHoursFromHmr(hmrStart: number, hmrEnd: number): number {
  if (!Number.isFinite(hmrStart) || !Number.isFinite(hmrEnd)) return 0;
  return round2(Math.max(0, hmrEnd - hmrStart));
}

/** Hours that count for one approved log sheet (accepted hours win after a dispute). */
export function billableHoursForSheet(sheet: LogSheet): number {
  if (sheet.status !== 'approved') return 0;
  if (sheet.accepted_hours != null && Number.isFinite(sheet.accepted_hours)) {
    return round2(Math.max(0, sheet.accepted_hours));
  }
  return round2(Math.max(0, sheet.working_hours || 0));
}

function wholeMonthsBetween(startDate: string, endDate: string): number {
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return 1;
  let months =
    (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
  if (end.getDate() >= start.getDate()) months += 1;
  return Math.max(1, months);
}

export function summarizeDeploymentBilling(
  deployment: SiteDeployment,
  sheets: LogSheet[],
): DeploymentBillingSummary {
  const own = sheets.filter(s => s.deployment_id === deployment.id);
  const approved = own.filter(s => s.status === 'approved');
  const disputedDays = own.filter(s => s.status === 'disputed').length;
  const pendingDays = own.filter(s => s.status === 'draft' || s.status === 'submitted').length;

  const totalWorkingHours = round2(approved.reduce((sum, s) => sum + billableHoursForSheet(s), 0));
  const totalIdleHours = round2(approved.reduce((sum, s) => sum + Math.max(0, s.idle_hours || 0), 0));
  const totalBreakdownHours = round2(
    approved.reduce((sum, s) => sum + Math.max(0, s.breakdown_hours || 0), 0),
  );
  const dieselLitres = round2(approved.reduce((sum, s) => sum + Math.max(0, s.diesel_litres || 0), 0));
  const dieselAmount = round2(approved.reduce((sum, s) => sum + Math.max(0, s.diesel_amount || 0), 0));

  const guarantee = Math.max(0, deployment.minimum_guarantee || 0);
  let billableUnits = 0;
  let unitLabel: DeploymentBillingSummary['unitLabel'] = 'hours';

  if (approved.length > 0) {
    if (deployment.rate_type === 'hourly') {
      unitLabel = 'hours';
      billableUnits = round2(
        approved.reduce((sum, s) => sum + Math.max(billableHoursForSheet(s), guarantee), 0),
      );
    } else if (deployment.rate_type === 'daily') {
      unitLabel = 'days';
      billableUnits = Math.max(approved.length, guarantee);
    } else {
      unitLabel = 'months';
      const periodEnd =
        deployment.end_date ||
        deployment.expected_end_date ||
        approved.map(s => s.log_date).sort().at(-1) ||
        deployment.start_date;
      billableUnits = Math.max(wholeMonthsBetween(deployment.start_date, periodEnd), guarantee);
    }
  }

  const baseAmount = round2(billableUnits * Math.max(0, deployment.rate || 0));
  const shiftingCharge = approved.length > 0 ? round2(Math.max(0, deployment.shifting_charge || 0)) : 0;
  const dieselChargeable = deployment.diesel_by === 'owner' ? dieselAmount : 0;
  const grossAmount = round2(baseAmount + shiftingCharge + dieselChargeable);

  const retentionPercent = Math.min(100, Math.max(0, deployment.retention_percent || 0));
  const retentionAmount = round2((grossAmount * retentionPercent) / 100);
  const afterRetention = round2(grossAmount - retentionAmount);

  const advance = round2(Math.max(0, deployment.advance_received || 0));
  const advanceAdjusted = round2(Math.min(advance, afterRetention));
  const excessAdvance = round2(advance - advanceAdjusted);
  const amountDue = round2(Math.max(0, afterRetention - advanceAdjusted));

  return {
    approvedDays: approved.length,
    totalWorkingHours,
    totalIdleHours,
    totalBreakdownHours,
    billableUnits,
    unitLabel,
    baseAmount,
    shiftingCharge,
    dieselLitres,
    dieselAmount,
    dieselChargeable,
    grossAmount,
    retentionAmount,
    advanceAdjusted,
    excessAdvance,
    amountDue,
    disputedDays,
    pendingDays,
  };
}

/**
 * HMR continuity check: today's start should equal the previous
 * sheet's end for the same deployment. Returns the gap in hours
 * (0 = continuous, null = no previous sheet).
 */
export function hmrGapHours(sheets: LogSheet[], candidate: Pick<LogSheet, 'deployment_id' | 'log_date' | 'hmr_start'>): number | null {
  const previous = sheets
    .filter(s => s.deployment_id === candidate.deployment_id && s.log_date < candidate.log_date)
    .sort((a, b) => b.log_date.localeCompare(a.log_date))[0];
  if (!previous) return null;
  return round2(candidate.hmr_start - previous.hmr_end);
}
