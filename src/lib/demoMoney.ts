// Pure money/validation rules for the public /demo page.
// Kept separate from React so the transporter maths is unit-testable.
import { summarizeDeploymentBilling, type LogSheet, type SiteDeployment } from './earthmover';

export interface DemoTripLike {
  kind: 'own' | 'market';
  party: string;
  freight: number;
  cost: number; // own: diesel+toll+loading; market: hire amount payable to vehicle owner
  advance: number; // advance received from party
  ownerName?: string;
  ownerAdvance?: number; // advance paid to vehicle owner (market trips)
}

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const rupee = (n: number) => Math.round(n);

/** Balance the party still owes for one trip. */
export const tripBalance = (t: DemoTripLike) => r2(t.freight - t.advance);

/** Balance still payable to the vehicle owner for one market trip. */
export const tripOwnerPayable = (t: DemoTripLike) =>
  t.kind === 'market' ? r2(t.cost - (t.ownerAdvance || 0)) : 0;

/** Party pending = opening balance + trip balances - payments received. */
export function partyPending(openingBalance: number, trips: DemoTripLike[], party: string, paymentsReceived: number): number {
  const tripSum = trips.filter(t => t.party === party).reduce((s, t) => s + tripBalance(t), 0);
  return r2(openingBalance + tripSum - paymentsReceived);
}

/** Owner-wise payable ledger: hire - owner advances - payments made to owner. */
export function ownerPayables(
  trips: DemoTripLike[],
  ownerPayments: { owner: string; amount: number }[],
): { owner: string; payable: number }[] {
  const map = new Map<string, number>();
  for (const t of trips) {
    if (t.kind !== 'market' || !t.ownerName) continue;
    map.set(t.ownerName, r2((map.get(t.ownerName) || 0) + tripOwnerPayable(t)));
  }
  for (const p of ownerPayments) {
    map.set(p.owner, r2((map.get(p.owner) || 0) - p.amount));
  }
  return [...map.entries()]
    .map(([owner, payable]) => ({ owner, payable }))
    .filter(x => x.payable !== 0)
    .sort((a, b) => b.payable - a.payable);
}

export type TripValidationError = 'required' | 'hireExceedsFreight' | 'advanceExceedsFreight' | 'ownerAdvanceExceedsHire';

export function validateTrip(input: {
  kind: 'own' | 'market'; freight: number; cost: number; advance: number; ownerAdvance?: number;
}): TripValidationError | null {
  const { kind, freight, cost, advance } = input;
  const ownerAdvance = input.ownerAdvance || 0;
  if (!(freight > 0) || !(cost >= 0) || advance < 0 || ownerAdvance < 0) return 'required';
  if (kind === 'market' && cost > freight) return 'hireExceedsFreight';
  if (advance > freight) return 'advanceExceedsFreight';
  if (kind === 'market' && ownerAdvance > cost) return 'ownerAdvanceExceedsHire';
  return null;
}

export type LogValidationError = 'required' | 'hmrOrder' | 'idleBreakdownExceedsMovement';

/** Working hours are what remains of meter movement after idle + breakdown. */
export function logWorkingHours(hmrStart: number, hmrEnd: number, idle: number, breakdown: number): number {
  return r2(Math.max(0, hmrEnd - hmrStart - idle - breakdown));
}

export function validateLogSheet(input: {
  hmrStart: number; hmrEnd: number; idle: number; breakdown: number;
}): LogValidationError | null {
  const { hmrStart, hmrEnd, idle, breakdown } = input;
  if (![hmrStart, hmrEnd, idle, breakdown].every(Number.isFinite) || idle < 0 || breakdown < 0) return 'required';
  if (hmrEnd < hmrStart) return 'hmrOrder';
  if (idle + breakdown > hmrEnd - hmrStart) return 'idleBreakdownExceedsMovement';
  return null;
}

export interface DemoBillSummary {
  actualUnits: number;
  billableUnits: number;
  unitLabel: 'hours' | 'days' | 'months';
  guarantee: number;
  guaranteeTopUp: number;
  baseAmount: number;
  shiftingCharge: number;
  dieselChargeable: number;
  grossAmount: number;
  retentionPercent: number;
  retentionAmount: number;
  advanceReceived: number;
  advanceAdjusted: number;
  excessAdvance: number;
  amountDue: number;
  approvedDays: number;
}

/**
 * Bill summary for the demo with every figure rounded to whole rupees and
 * recomputed from the rounded parts, so the displayed lines add up exactly.
 * Shifting is shown (and billed) from day one, even before the first
 * approved log sheet, so a per-day deployment never hides it.
 */
export function demoBillSummary(deployment: SiteDeployment, sheets: LogSheet[]): DemoBillSummary {
  const bill = summarizeDeploymentBilling(deployment, sheets);
  const actualUnits = deployment.rate_type === 'hourly'
    ? bill.totalWorkingHours
    : deployment.rate_type === 'daily' ? bill.approvedDays : bill.billableUnits;
  const baseAmount = rupee(bill.baseAmount);
  const shiftingCharge = rupee(Math.max(0, deployment.shifting_charge || 0));
  const dieselChargeable = rupee(bill.dieselChargeable);
  const grossAmount = baseAmount + shiftingCharge + dieselChargeable;
  const retentionPercent = Math.min(100, Math.max(0, deployment.retention_percent || 0));
  const retentionAmount = rupee((grossAmount * retentionPercent) / 100);
  const afterRetention = grossAmount - retentionAmount;
  const advanceReceived = rupee(Math.max(0, deployment.advance_received || 0));
  const advanceAdjusted = Math.min(advanceReceived, afterRetention);
  return {
    actualUnits: r2(actualUnits),
    billableUnits: bill.billableUnits,
    unitLabel: deployment.rate_type === 'hourly' ? 'hours' : deployment.rate_type === 'daily' ? 'days' : 'months',
    guarantee: Math.max(0, deployment.minimum_guarantee || 0),
    guaranteeTopUp: r2(Math.max(0, bill.billableUnits - actualUnits)),
    baseAmount,
    shiftingCharge,
    dieselChargeable,
    grossAmount,
    retentionPercent,
    retentionAmount,
    advanceReceived,
    advanceAdjusted,
    excessAdvance: advanceReceived - advanceAdjusted,
    amountDue: afterRetention - advanceAdjusted,
    approvedDays: bill.approvedDays,
  };
}
