import { describe, expect, it } from 'vitest';
import {
  validateTrip, validateLogSheet, logWorkingHours, partyPending, ownerPayables, demoBillSummary,
} from '../../src/lib/demoMoney';
import type { LogSheet, SiteDeployment } from '../../src/lib/earthmover';

const marketTrip = {
  kind: 'market' as const, party: 'Shree Construction', freight: 65000, cost: 52000,
  advance: 15000, ownerName: 'Raju Transport', ownerAdvance: 20000,
};

describe('demo trip validation', () => {
  it('blocks hire above freight (negative margin)', () => {
    expect(validateTrip({ kind: 'market', freight: 30000, cost: 35000, advance: 0 })).toBe('hireExceedsFreight');
  });
  it('blocks party advance above freight', () => {
    expect(validateTrip({ kind: 'own', freight: 30000, cost: 10000, advance: 40000 })).toBe('advanceExceedsFreight');
  });
  it('blocks owner advance above hire', () => {
    expect(validateTrip({ kind: 'market', freight: 65000, cost: 52000, advance: 0, ownerAdvance: 60000 }))
      .toBe('ownerAdvanceExceedsHire');
  });
  it('accepts a normal market trip', () => {
    expect(validateTrip(marketTrip)).toBeNull();
  });
});

describe('demo log sheet validation', () => {
  it('working hours are meter movement minus idle and breakdown', () => {
    expect(logWorkingHours(4528, 4535, 0.5, 1)).toBe(5.5);
  });
  it('blocks idle plus breakdown above meter movement', () => {
    expect(validateLogSheet({ hmrStart: 4535, hmrEnd: 4540, idle: 4, breakdown: 3 }))
      .toBe('idleBreakdownExceedsMovement');
  });
  it('blocks reversed HMR', () => {
    expect(validateLogSheet({ hmrStart: 4535, hmrEnd: 4520, idle: 0, breakdown: 0 })).toBe('hmrOrder');
  });
});

describe('demo ledgers reconcile', () => {
  it('party pending is opening balance plus trip balances minus payments', () => {
    // ABC sample: opening 253000 + own trip balance 32000 = 285000
    const trips = [{ kind: 'own' as const, party: 'ABC Infra Projects', freight: 42000, cost: 18500, advance: 10000 }];
    expect(partyPending(253000, trips, 'ABC Infra Projects', 0)).toBe(285000);
    expect(partyPending(253000, trips, 'ABC Infra Projects', 100000)).toBe(185000);
  });
  it('owner payable is hire minus owner advance minus owner payments', () => {
    expect(ownerPayables([marketTrip], [])).toEqual([{ owner: 'Raju Transport', payable: 32000 }]);
    expect(ownerPayables([marketTrip], [{ owner: 'Raju Transport', amount: 32000 }])).toEqual([]);
  });
});

const deployment = (over: Partial<SiteDeployment> = {}): SiteDeployment => ({
  id: 'd1', deployment_number: 'DEP-1', machine_type: 'jcb', machine_reg: 'MH-43-EF-9012',
  ownership: 'own', customer_name: 'ABC Infra Projects', site_name: 'Kamothe Site',
  start_date: '2026-12-15', rate_type: 'hourly', rate: 1200, minimum_guarantee: 6,
  diesel_by: 'owner', shifting_charge: 8000, advance_received: 30000,
  retention_percent: 5, status: 'active', ...over,
});
const sheet = (over: Partial<LogSheet> = {}): LogSheet => ({
  id: 'l1', deployment_id: 'd1', log_date: '2026-12-18', hmr_start: 4520, hmr_end: 4528,
  working_hours: 7, idle_hours: 1, breakdown_hours: 0, diesel_litres: 45,
  diesel_amount: 4200, status: 'approved', ...over,
});

describe('demo bill summary transparency', () => {
  it('shows actual vs billable with guarantee top-up labelled in figures', () => {
    const bill = demoBillSummary(deployment(), [
      sheet(),
      sheet({ id: 'l2', log_date: '2026-12-19', working_hours: 5.5, diesel_amount: 3750 }),
    ]);
    expect(bill.actualUnits).toBe(12.5);
    expect(bill.billableUnits).toBe(13);
    expect(bill.guaranteeTopUp).toBe(0.5);
    expect(bill.guarantee).toBe(6);
  });
  it('displayed figures add up exactly in whole rupees', () => {
    const bill = demoBillSummary(deployment(), [
      sheet(),
      sheet({ id: 'l2', log_date: '2026-12-19', working_hours: 5.5, diesel_amount: 3750 }),
    ]);
    expect(bill.grossAmount).toBe(bill.baseAmount + bill.shiftingCharge + bill.dieselChargeable);
    expect(bill.amountDue).toBe(bill.grossAmount - bill.retentionAmount - bill.advanceAdjusted);
    expect(bill.excessAdvance).toBe(bill.advanceReceived - bill.advanceAdjusted);
    expect(bill.retentionPercent).toBe(5);
  });
  it('per-day deployment shows days and shifting even before approval', () => {
    const bill = demoBillSummary(
      deployment({ rate_type: 'daily', rate: 12000, minimum_guarantee: 0, shifting_charge: 6000, advance_received: 10000, retention_percent: 10 }),
      [sheet({ status: 'submitted' })],
    );
    expect(bill.unitLabel).toBe('days');
    expect(bill.billableUnits).toBe(0);
    expect(bill.shiftingCharge).toBe(6000);
    expect(bill.amountDue).toBe(6000 - 600 - 5400);
    expect(bill.excessAdvance).toBe(4600);
  });
  it('disputed sheet approved with accepted hours bills accepted hours', () => {
    const bill = demoBillSummary(deployment({ minimum_guarantee: 0 }), [
      sheet({ working_hours: 7, accepted_hours: 6, status: 'approved' }),
    ]);
    expect(bill.actualUnits).toBe(6);
    expect(bill.billableUnits).toBe(6);
  });
});
