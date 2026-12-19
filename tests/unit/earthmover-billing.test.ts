// Tests for earthmover deployment / log-sheet billing math.
// Money rules: only approved sheets bill, minimum guarantee is a
// floor, retention is separate, advance never makes due negative.
import { describe, it, expect } from 'vitest';
import {
  workingHoursFromHmr,
  billableHoursForSheet,
  summarizeDeploymentBilling,
  hmrGapHours,
  type SiteDeployment,
  type LogSheet,
} from '../../src/lib/earthmover';

const deployment = (overrides: Partial<SiteDeployment> = {}): SiteDeployment => ({
  id: 'dep-1',
  deployment_number: 'DEP-0001',
  machine_type: 'jcb',
  machine_reg: 'MH12AB1234',
  ownership: 'own',
  customer_name: 'ABC Constructions',
  site_name: 'Wakad Site',
  start_date: '2026-12-01',
  rate_type: 'hourly',
  rate: 1200,
  minimum_guarantee: 0,
  diesel_by: 'customer',
  shifting_charge: 0,
  advance_received: 0,
  retention_percent: 0,
  status: 'active',
  ...overrides,
});

const sheet = (overrides: Partial<LogSheet> = {}): LogSheet => ({
  id: `sheet-${Math.random()}`,
  deployment_id: 'dep-1',
  log_date: '2026-12-02',
  hmr_start: 1000,
  hmr_end: 1008,
  working_hours: 8,
  idle_hours: 0,
  breakdown_hours: 0,
  diesel_litres: 0,
  diesel_amount: 0,
  status: 'approved',
  ...overrides,
});

describe('workingHoursFromHmr', () => {
  it('end minus start', () => {
    expect(workingHoursFromHmr(1000, 1008.5)).toBe(8.5);
  });
  it('never negative on wrong entry', () => {
    expect(workingHoursFromHmr(1008, 1000)).toBe(0);
  });
});

describe('billableHoursForSheet', () => {
  it('draft/submitted/disputed bill zero', () => {
    expect(billableHoursForSheet(sheet({ status: 'draft' }))).toBe(0);
    expect(billableHoursForSheet(sheet({ status: 'submitted' }))).toBe(0);
    expect(billableHoursForSheet(sheet({ status: 'disputed' }))).toBe(0);
  });
  it('accepted hours win after dispute resolution', () => {
    expect(billableHoursForSheet(sheet({ working_hours: 9, accepted_hours: 7.5 }))).toBe(7.5);
  });
});

describe('summarizeDeploymentBilling — hourly', () => {
  it('bills approved hours only', () => {
    const summary = summarizeDeploymentBilling(deployment(), [
      sheet({ working_hours: 8 }),
      sheet({ log_date: '2026-12-03', working_hours: 6 }),
      sheet({ log_date: '2026-12-04', working_hours: 10, status: 'draft' }),
      sheet({ log_date: '2026-12-05', working_hours: 10, status: 'disputed' }),
    ]);
    expect(summary.approvedDays).toBe(2);
    expect(summary.billableUnits).toBe(14);
    expect(summary.baseAmount).toBe(14 * 1200);
    expect(summary.amountDue).toBe(16800);
    expect(summary.pendingDays).toBe(1);
    expect(summary.disputedDays).toBe(1);
  });

  it('minimum guarantee floors each approved day', () => {
    const summary = summarizeDeploymentBilling(
      deployment({ minimum_guarantee: 8 }),
      [
        sheet({ working_hours: 5 }), // billed 8
        sheet({ log_date: '2026-12-03', working_hours: 10 }), // billed 10
      ],
    );
    expect(summary.billableUnits).toBe(18);
    expect(summary.totalWorkingHours).toBe(15);
    expect(summary.baseAmount).toBe(18 * 1200);
  });

  it('no approved sheets = zero bill, shifting not charged', () => {
    const summary = summarizeDeploymentBilling(
      deployment({ shifting_charge: 15000 }),
      [sheet({ status: 'submitted' })],
    );
    expect(summary.billableUnits).toBe(0);
    expect(summary.grossAmount).toBe(0);
    expect(summary.amountDue).toBe(0);
  });
});

describe('summarizeDeploymentBilling — daily and monthly', () => {
  it('daily bills approved days with guarantee floor', () => {
    const summary = summarizeDeploymentBilling(
      deployment({ rate_type: 'daily', rate: 9000, minimum_guarantee: 10 }),
      [sheet(), sheet({ log_date: '2026-12-03' }), sheet({ log_date: '2026-12-04' })],
    );
    expect(summary.unitLabel).toBe('days');
    expect(summary.billableUnits).toBe(10);
    expect(summary.baseAmount).toBe(90000);
  });

  it('monthly bills whole months in deployment period', () => {
    const summary = summarizeDeploymentBilling(
      deployment({
        rate_type: 'monthly',
        rate: 180000,
        start_date: '2026-11-15',
        expected_end_date: '2027-01-20',
      }),
      [sheet()],
    );
    expect(summary.unitLabel).toBe('months');
    expect(summary.billableUnits).toBe(3);
    expect(summary.baseAmount).toBe(540000);
  });
});

describe('summarizeDeploymentBilling — diesel, retention, advance', () => {
  it('customer-supplied diesel is information only', () => {
    const summary = summarizeDeploymentBilling(deployment({ diesel_by: 'customer' }), [
      sheet({ diesel_litres: 40, diesel_amount: 3800 }),
    ]);
    expect(summary.dieselLitres).toBe(40);
    expect(summary.dieselChargeable).toBe(0);
    expect(summary.grossAmount).toBe(8 * 1200);
  });

  it('owner-supplied diesel is added to the bill', () => {
    const summary = summarizeDeploymentBilling(deployment({ diesel_by: 'owner' }), [
      sheet({ diesel_litres: 40, diesel_amount: 3800 }),
    ]);
    expect(summary.dieselChargeable).toBe(3800);
    expect(summary.grossAmount).toBe(8 * 1200 + 3800);
  });

  it('retention deducted separately, advance adjusted after', () => {
    const summary = summarizeDeploymentBilling(
      deployment({ shifting_charge: 10000, retention_percent: 5, advance_received: 20000 }),
      [sheet({ working_hours: 10 })], // base 12000 + shifting 10000 = 22000
    );
    expect(summary.grossAmount).toBe(22000);
    expect(summary.retentionAmount).toBe(1100);
    expect(summary.advanceAdjusted).toBe(20000);
    expect(summary.amountDue).toBe(900);
    expect(summary.excessAdvance).toBe(0);
  });

  it('excess advance is reported, due never negative', () => {
    const summary = summarizeDeploymentBilling(
      deployment({ advance_received: 50000 }),
      [sheet({ working_hours: 8 })], // gross 9600
    );
    expect(summary.amountDue).toBe(0);
    expect(summary.advanceAdjusted).toBe(9600);
    expect(summary.excessAdvance).toBe(40400);
  });

  it('ignores sheets of other deployments', () => {
    const summary = summarizeDeploymentBilling(deployment(), [
      sheet(),
      sheet({ deployment_id: 'dep-2', working_hours: 20 }),
    ]);
    expect(summary.approvedDays).toBe(1);
    expect(summary.billableUnits).toBe(8);
  });
});

describe('hmrGapHours', () => {
  it('null when no previous sheet', () => {
    expect(hmrGapHours([], { deployment_id: 'dep-1', log_date: '2026-12-02', hmr_start: 1000 })).toBeNull();
  });
  it('zero when continuous, positive gap flagged', () => {
    const sheets = [sheet({ log_date: '2026-12-02', hmr_end: 1008 })];
    expect(hmrGapHours(sheets, { deployment_id: 'dep-1', log_date: '2026-12-03', hmr_start: 1008 })).toBe(0);
    expect(hmrGapHours(sheets, { deployment_id: 'dep-1', log_date: '2026-12-03', hmr_start: 1010 })).toBe(2);
  });
});
