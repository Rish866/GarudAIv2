import React, { useMemo, useState } from 'react';
import { useModuleData } from '../../../hooks/useModuleData';
import { useReferenceData } from '../../../hooks/useReferenceData';
import { formatCurrency, formatDate, classNames } from '../../../lib/utils';
import {
  summarizeDeploymentBilling,
  workingHoursFromHmr,
  hmrGapHours,
  type SiteDeployment,
  type LogSheet,
  type MachineType,
  type DeploymentRateType,
  type DeploymentStatus,
} from '../../../lib/earthmover';
import type { Vehicle, Customer, Driver } from '../../../types';
import { Plus, X, HardHat, ClipboardList, Receipt, AlertTriangle, Download } from 'lucide-react';

// Earthmover / construction site deployments + daily log sheets.
// Machines are billed hourly/daily/monthly from APPROVED log sheets
// only — see src/lib/earthmover.ts for the money rules.

const MACHINE_TYPES: { value: MachineType; label: string }[] = [
  { value: 'jcb', label: 'JCB / Backhoe' },
  { value: 'excavator', label: 'Excavator' },
  { value: 'loader', label: 'Loader' },
  { value: 'crane', label: 'Crane' },
  { value: 'tipper', label: 'Tipper' },
  { value: 'dumper', label: 'Dumper' },
  { value: 'mixer', label: 'Mixer' },
  { value: 'tanker', label: 'Tanker' },
  { value: 'other', label: 'Other machine' },
];

const machineLabel = (t: string) => MACHINE_TYPES.find(m => m.value === t)?.label || t;

const statusBadge = (status: string) => {
  const colors: Record<string, string> = {
    planned: 'bg-gray-100 text-gray-800',
    active: 'bg-green-100 text-green-800',
    completed: 'bg-blue-100 text-blue-800',
    cancelled: 'bg-red-100 text-red-800',
    draft: 'bg-gray-100 text-gray-800',
    submitted: 'bg-yellow-100 text-yellow-800',
    approved: 'bg-green-100 text-green-800',
    disputed: 'bg-red-100 text-red-800',
  };
  return colors[status] || 'bg-gray-100 text-gray-800';
};

const inputCls =
  'w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-[var(--bg-primary)] text-[var(--text-primary)]';
const labelCls = 'block text-sm font-medium text-[var(--text-secondary)] mb-1';

type Tab = 'deployments' | 'logsheet' | 'billing';

export default function EarthmoverModule() {
  const { data: deployments, create: createDeployment, update: updateDeployment, error: depError } =
    useModuleData<SiteDeployment>('deployments');
  const { data: logSheets, create: createLogSheet, update: updateLogSheet, error: logError } =
    useModuleData<LogSheet>('log_sheets');
  const { data: vehicles = [] } = useReferenceData<Vehicle>('vehicles');
  const { data: customers = [] } = useReferenceData<Customer>('customers');
  const { data: drivers = [] } = useReferenceData<Driver>('drivers');

  const [tab, setTab] = useState<Tab>('deployments');
  const [showDeploymentModal, setShowDeploymentModal] = useState(false);
  const [selectedDeploymentId, setSelectedDeploymentId] = useState<string>('');
  const [acceptedInputs, setAcceptedInputs] = useState<Record<string, string>>({});

  const today = new Date().toISOString().slice(0, 10);
  const [depForm, setDepForm] = useState({
    machine_type: 'jcb' as MachineType,
    vehicle_id: '',
    machine_reg: '',
    ownership: 'own' as 'own' | 'market_hired',
    customer_id: '',
    customer_name: '',
    site_name: '',
    site_location: '',
    operator_id: '',
    operator_name: '',
    start_date: today,
    expected_end_date: '',
    rate_type: 'hourly' as DeploymentRateType,
    rate: '',
    minimum_guarantee: '',
    diesel_by: 'customer' as 'owner' | 'customer',
    shifting_charge: '',
    advance_received: '',
    retention_percent: '',
  });

  const [logForm, setLogForm] = useState({
    deployment_id: '',
    log_date: today,
    hmr_start: '',
    hmr_end: '',
    idle_hours: '',
    breakdown_hours: '',
    diesel_litres: '',
    diesel_amount: '',
    operator_name: '',
    site_supervisor: '',
    remarks: '',
  });

  const activeDeployments = deployments.filter(d => d.status === 'active');
  const pendingApprovals = logSheets.filter(s => s.status === 'submitted' || s.status === 'disputed');
  const summaries = useMemo(
    () => deployments.map(d => ({ deployment: d, summary: summarizeDeploymentBilling(d, logSheets) })),
    [deployments, logSheets],
  );
  const totalDue = summaries.reduce((sum, s) => sum + s.summary.amountDue, 0);

  const logDeploymentId = logForm.deployment_id || selectedDeploymentId || activeDeployments[0]?.id || '';
  const logWorkingHours = workingHoursFromHmr(
    parseFloat(logForm.hmr_start) || 0,
    parseFloat(logForm.hmr_end) || 0,
  );
  const logGap = logDeploymentId && logForm.hmr_start
    ? hmrGapHours(logSheets, {
        deployment_id: logDeploymentId,
        log_date: logForm.log_date,
        hmr_start: parseFloat(logForm.hmr_start) || 0,
      })
    : null;

  const prefillHmrStart = (deploymentId: string, logDate: string) => {
    const previous = logSheets
      .filter(s => s.deployment_id === deploymentId && s.log_date < logDate)
      .sort((a, b) => b.log_date.localeCompare(a.log_date))[0];
    if (previous) setLogForm(f => ({ ...f, hmr_start: String(previous.hmr_end) }));
  };

  const handleAddDeployment = async () => {
    if (!depForm.machine_reg || !depForm.customer_name || !depForm.site_name || !depForm.rate) return;
    const result = await createDeployment({
      deployment_number: `DEP-${String(deployments.length + 1).padStart(4, '0')}`,
      machine_type: depForm.machine_type,
      vehicle_id: depForm.vehicle_id || null,
      machine_reg: depForm.machine_reg.toUpperCase(),
      ownership: depForm.ownership,
      customer_id: depForm.customer_id || null,
      customer_name: depForm.customer_name,
      site_name: depForm.site_name,
      site_location: depForm.site_location,
      operator_id: depForm.operator_id || null,
      operator_name: depForm.operator_name,
      start_date: depForm.start_date,
      expected_end_date: depForm.expected_end_date || null,
      rate_type: depForm.rate_type,
      rate: parseFloat(depForm.rate) || 0,
      minimum_guarantee: parseFloat(depForm.minimum_guarantee) || 0,
      diesel_by: depForm.diesel_by,
      shifting_charge: parseFloat(depForm.shifting_charge) || 0,
      advance_received: parseFloat(depForm.advance_received) || 0,
      retention_percent: parseFloat(depForm.retention_percent) || 0,
      status: 'active',
    });
    if (!result.error) setShowDeploymentModal(false);
  };

  const handleAddLogSheet = async () => {
    if (!logDeploymentId || !logForm.hmr_start || !logForm.hmr_end) return;
    const deployment = deployments.find(d => d.id === logDeploymentId);
    const result = await createLogSheet({
      deployment_id: logDeploymentId,
      log_date: logForm.log_date,
      hmr_start: parseFloat(logForm.hmr_start) || 0,
      hmr_end: parseFloat(logForm.hmr_end) || 0,
      working_hours: logWorkingHours,
      idle_hours: parseFloat(logForm.idle_hours) || 0,
      breakdown_hours: parseFloat(logForm.breakdown_hours) || 0,
      diesel_litres: parseFloat(logForm.diesel_litres) || 0,
      diesel_amount: parseFloat(logForm.diesel_amount) || 0,
      operator_name: logForm.operator_name || deployment?.operator_name || '',
      site_supervisor: logForm.site_supervisor,
      remarks: logForm.remarks,
      status: 'submitted',
    });
    if (!result.error) {
      setLogForm(f => ({
        ...f,
        hmr_start: f.hmr_end,
        hmr_end: '',
        idle_hours: '',
        breakdown_hours: '',
        diesel_litres: '',
        diesel_amount: '',
        remarks: '',
      }));
    }
  };

  const exportBillingCsv = () => {
    const rows = [
      ['Deployment', 'Machine', 'Customer', 'Site', 'Rate type', 'Rate', 'Approved days', 'Billable units', 'Unit', 'Base', 'Shifting', 'Diesel chargeable', 'Gross', 'Retention', 'Advance adjusted', 'Amount due'],
      ...summaries.map(({ deployment: d, summary: s }) => [
        d.deployment_number, `${machineLabel(d.machine_type)} ${d.machine_reg}`, d.customer_name, d.site_name,
        d.rate_type, d.rate, s.approvedDays, s.billableUnits, s.unitLabel, s.baseAmount, s.shiftingCharge,
        s.dieselChargeable, s.grossAmount, s.retentionAmount, s.advanceAdjusted, s.amountDue,
      ]),
    ];
    const csv = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'earthmover-billing-summary.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const deploymentName = (id: string) => {
    const d = deployments.find(x => x.id === id);
    return d ? `${machineLabel(d.machine_type)} ${d.machine_reg} · ${d.site_name}` : id;
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
            Sites / Log Sheet
          </h1>
          <p className="mt-1" style={{ color: 'var(--text-tertiary)' }}>
            Earthmover &amp; construction machines on site — hourly / daily / monthly billing from approved log sheets
          </p>
        </div>
        <button
          onClick={() => setShowDeploymentModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
        >
          <Plus className="w-4 h-4" /> New Deployment
        </button>
      </div>

      {(depError || logError) && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800 flex gap-2">
          <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <span>
            Could not load earthmover data. If migration 015 has not been applied to this
            Supabase project yet, deployments and log sheets will start working after it is applied.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[
          { label: 'Active deployments', value: String(activeDeployments.length), icon: HardHat },
          { label: 'Machines on site', value: String(new Set(activeDeployments.map(d => d.machine_reg)).size), icon: HardHat },
          { label: 'Log sheets pending approval', value: String(pendingApprovals.length), icon: ClipboardList },
          { label: 'Amount due (approved)', value: formatCurrency(totalDue), icon: Receipt },
        ].map(card => (
          <div key={card.label} className="rounded-2xl border p-6">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-50 rounded-lg"><card.icon className="w-5 h-5 text-blue-600" /></div>
              <div>
                <p className="text-sm text-[var(--text-tertiary)]">{card.label}</p>
                <p className="text-2xl font-bold text-[var(--text-primary)]">{card.value}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        {([
          ['deployments', 'Deployments'],
          ['logsheet', 'Daily Log Sheet'],
          ['billing', 'Billing Summary'],
        ] as [Tab, string][]).map(([value, label]) => (
          <button
            key={value}
            onClick={() => setTab(value)}
            className={classNames(
              'px-4 py-2 rounded-lg text-sm font-medium transition-colors',
              tab === value ? 'bg-blue-600 text-white' : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'deployments' && (
        <div className="rounded-2xl border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-[var(--bg-secondary)]">
                <tr>
                  {['Deployment', 'Machine', 'Customer / Site', 'Operator', 'Rate', 'Min. guarantee', 'Advance', 'Retention', 'Status'].map(h => (
                    <th key={h} className="text-left px-4 py-3 text-xs font-medium text-[var(--text-tertiary)] uppercase">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {deployments.map(d => (
                  <tr key={d.id} className="hover:bg-[var(--bg-secondary)]">
                    <td className="px-4 py-3 text-sm font-medium text-[var(--text-primary)]">
                      {d.deployment_number}
                      <div className="text-xs text-[var(--text-tertiary)]">{formatDate(d.start_date)}{d.expected_end_date ? ` → ${formatDate(d.expected_end_date)}` : ''}</div>
                    </td>
                    <td className="px-4 py-3 text-sm text-[var(--text-secondary)]">
                      {machineLabel(d.machine_type)} · {d.machine_reg}
                      <div className="text-xs text-[var(--text-tertiary)]">{d.ownership === 'market_hired' ? 'Market hired' : 'Own machine'}</div>
                    </td>
                    <td className="px-4 py-3 text-sm text-[var(--text-secondary)]">
                      {d.customer_name}
                      <div className="text-xs text-[var(--text-tertiary)]">{d.site_name}{d.site_location ? `, ${d.site_location}` : ''}</div>
                    </td>
                    <td className="px-4 py-3 text-sm text-[var(--text-secondary)]">{d.operator_name || '—'}</td>
                    <td className="px-4 py-3 text-sm text-[var(--text-secondary)]">{formatCurrency(d.rate)} / {d.rate_type === 'hourly' ? 'hour' : d.rate_type === 'daily' ? 'day' : 'month'}</td>
                    <td className="px-4 py-3 text-sm text-[var(--text-secondary)]">{d.minimum_guarantee || '—'}</td>
                    <td className="px-4 py-3 text-sm text-[var(--text-secondary)]">{formatCurrency(d.advance_received || 0)}</td>
                    <td className="px-4 py-3 text-sm text-[var(--text-secondary)]">{d.retention_percent ? `${d.retention_percent}%` : '—'}</td>
                    <td className="px-4 py-3">
                      <select
                        value={d.status}
                        onChange={e => updateDeployment(d.id, { status: e.target.value as DeploymentStatus })}
                        className={classNames('px-2 py-1 rounded-full text-xs font-medium border-0', statusBadge(d.status))}
                      >
                        <option value="planned">planned</option>
                        <option value="active">active</option>
                        <option value="completed">completed</option>
                        <option value="cancelled">cancelled</option>
                      </select>
                    </td>
                  </tr>
                ))}
                {deployments.length === 0 && (
                  <tr><td colSpan={9} className="px-4 py-8 text-center text-sm text-[var(--text-tertiary)]">
                    No deployments yet. Add the first machine deployment to start log sheets.
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'logsheet' && (
        <div className="space-y-6">
          <div className="rounded-2xl border p-6 space-y-4">
            <h2 className="text-lg font-bold text-[var(--text-primary)]">Add today&apos;s log sheet</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className={labelCls}>Deployment</label>
                <select
                  value={logDeploymentId}
                  onChange={e => {
                    setLogForm(f => ({ ...f, deployment_id: e.target.value }));
                    setSelectedDeploymentId(e.target.value);
                    prefillHmrStart(e.target.value, logForm.log_date);
                  }}
                  className={inputCls}
                >
                  <option value="">Select deployment</option>
                  {deployments.filter(d => d.status === 'active' || d.status === 'planned').map(d => (
                    <option key={d.id} value={d.id}>{deploymentName(d.id)} ({d.customer_name})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Date</label>
                <input type="date" value={logForm.log_date}
                  onChange={e => { setLogForm(f => ({ ...f, log_date: e.target.value })); if (logDeploymentId) prefillHmrStart(logDeploymentId, e.target.value); }}
                  className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Operator</label>
                <input type="text" value={logForm.operator_name}
                  onChange={e => setLogForm(f => ({ ...f, operator_name: e.target.value }))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>HMR start</label>
                <input type="number" step="0.1" value={logForm.hmr_start}
                  onChange={e => setLogForm(f => ({ ...f, hmr_start: e.target.value }))} className={inputCls} placeholder="e.g. 4521.5" />
              </div>
              <div>
                <label className={labelCls}>HMR end</label>
                <input type="number" step="0.1" value={logForm.hmr_end}
                  onChange={e => setLogForm(f => ({ ...f, hmr_end: e.target.value }))} className={inputCls} placeholder="e.g. 4529.5" />
              </div>
              <div>
                <label className={labelCls}>Working hours (auto)</label>
                <input type="text" readOnly value={logWorkingHours} className={classNames(inputCls, 'bg-[var(--bg-secondary)] font-semibold')} />
              </div>
              <div>
                <label className={labelCls}>Idle hours</label>
                <input type="number" step="0.1" value={logForm.idle_hours}
                  onChange={e => setLogForm(f => ({ ...f, idle_hours: e.target.value }))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Breakdown hours</label>
                <input type="number" step="0.1" value={logForm.breakdown_hours}
                  onChange={e => setLogForm(f => ({ ...f, breakdown_hours: e.target.value }))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Site supervisor</label>
                <input type="text" value={logForm.site_supervisor}
                  onChange={e => setLogForm(f => ({ ...f, site_supervisor: e.target.value }))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Diesel filled (litres)</label>
                <input type="number" step="0.1" value={logForm.diesel_litres}
                  onChange={e => setLogForm(f => ({ ...f, diesel_litres: e.target.value }))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Diesel amount (₹)</label>
                <input type="number" value={logForm.diesel_amount}
                  onChange={e => setLogForm(f => ({ ...f, diesel_amount: e.target.value }))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Remarks</label>
                <input type="text" value={logForm.remarks}
                  onChange={e => setLogForm(f => ({ ...f, remarks: e.target.value }))} className={inputCls} />
              </div>
            </div>
            {logGap !== null && logGap !== 0 && (
              <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                HMR mismatch: start reading is {logGap > 0 ? `${logGap} hours above` : `${Math.abs(logGap)} hours below`} the
                previous day&apos;s end reading. Check the meter before submitting.
              </p>
            )}
            <button onClick={handleAddLogSheet} disabled={!logDeploymentId || !logForm.hmr_start || !logForm.hmr_end}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium disabled:opacity-50">
              Submit log sheet
            </button>
          </div>

          <div className="rounded-2xl border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-[var(--bg-secondary)]">
                  <tr>
                    {['Date', 'Machine / Site', 'HMR', 'Working', 'Idle / Breakdown', 'Diesel', 'Status', 'Action'].map(h => (
                      <th key={h} className="text-left px-4 py-3 text-xs font-medium text-[var(--text-tertiary)] uppercase">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-color)]">
                  {[...logSheets].sort((a, b) => b.log_date.localeCompare(a.log_date)).map(s => (
                    <tr key={s.id} className="hover:bg-[var(--bg-secondary)]">
                      <td className="px-4 py-3 text-sm text-[var(--text-secondary)]">{formatDate(s.log_date)}</td>
                      <td className="px-4 py-3 text-sm text-[var(--text-secondary)]">{deploymentName(s.deployment_id)}</td>
                      <td className="px-4 py-3 text-sm text-[var(--text-secondary)]">{s.hmr_start} → {s.hmr_end}</td>
                      <td className="px-4 py-3 text-sm font-medium text-[var(--text-primary)]">
                        {s.accepted_hours != null ? `${s.accepted_hours} hrs (accepted)` : `${s.working_hours} hrs`}
                      </td>
                      <td className="px-4 py-3 text-sm text-[var(--text-secondary)]">{s.idle_hours || 0} / {s.breakdown_hours || 0} hrs</td>
                      <td className="px-4 py-3 text-sm text-[var(--text-secondary)]">{s.diesel_litres ? `${s.diesel_litres} L` : '—'}</td>
                      <td className="px-4 py-3">
                        <span className={classNames('px-2 py-1 rounded-full text-xs font-medium', statusBadge(s.status))}>{s.status}</span>
                        {s.dispute_reason && <div className="text-xs text-red-600 mt-1">{s.dispute_reason}</div>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          {(s.status === 'submitted' || s.status === 'draft') && (
                            <>
                              <button onClick={() => updateLogSheet(s.id, { status: 'approved' })}
                                className="px-2 py-1 text-xs font-medium bg-green-600 text-white rounded-lg hover:bg-green-700">Approve</button>
                              <button onClick={() => updateLogSheet(s.id, { status: 'disputed', dispute_reason: 'Hours disputed — check paper log sheet' })}
                                className="px-2 py-1 text-xs font-medium bg-red-600 text-white rounded-lg hover:bg-red-700">Dispute</button>
                            </>
                          )}
                          {s.status === 'disputed' && (
                            <>
                              <input type="number" step="0.1" placeholder="Accepted hrs"
                                value={acceptedInputs[s.id] || ''}
                                onChange={e => setAcceptedInputs(prev => ({ ...prev, [s.id]: e.target.value }))}
                                className="w-28 px-2 py-1 border border-slate-300 rounded-lg text-xs" />
                              <button
                                onClick={() => updateLogSheet(s.id, {
                                  status: 'approved',
                                  accepted_hours: parseFloat(acceptedInputs[s.id]) || 0,
                                })}
                                className="px-2 py-1 text-xs font-medium bg-green-600 text-white rounded-lg hover:bg-green-700">
                                Approve accepted
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {logSheets.length === 0 && (
                    <tr><td colSpan={8} className="px-4 py-8 text-center text-sm text-[var(--text-tertiary)]">
                      No log sheets yet. Fill the first day above — only approved hours are billed.
                    </td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'billing' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button onClick={exportBillingCsv}
              className="flex items-center gap-2 px-4 py-2 bg-[var(--bg-secondary)] text-[var(--text-secondary)] rounded-lg hover:bg-[var(--bg-tertiary)] transition-colors text-sm font-medium">
              <Download className="w-4 h-4" /> Export CSV
            </button>
          </div>
          {summaries.map(({ deployment: d, summary: s }) => (
            <div key={d.id} className="rounded-2xl border p-6">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h3 className="font-bold text-[var(--text-primary)]">
                    {machineLabel(d.machine_type)} {d.machine_reg} · {d.site_name}
                  </h3>
                  <p className="text-sm text-[var(--text-tertiary)]">
                    {d.customer_name} · {formatCurrency(d.rate)}/{d.rate_type === 'hourly' ? 'hour' : d.rate_type === 'daily' ? 'day' : 'month'}
                    {d.minimum_guarantee ? ` · min guarantee ${d.minimum_guarantee}` : ''}
                  </p>
                </div>
                <span className={classNames('px-2 py-1 rounded-full text-xs font-medium', statusBadge(d.status))}>{d.status}</span>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4 text-sm">
                <div><p className="text-[var(--text-tertiary)]">Approved days</p><p className="font-semibold text-[var(--text-primary)]">{s.approvedDays}</p></div>
                <div><p className="text-[var(--text-tertiary)]">Working / idle / breakdown</p><p className="font-semibold text-[var(--text-primary)]">{s.totalWorkingHours} / {s.totalIdleHours} / {s.totalBreakdownHours} hrs</p></div>
                <div><p className="text-[var(--text-tertiary)]">Billable</p><p className="font-semibold text-[var(--text-primary)]">{s.billableUnits} {s.unitLabel}</p></div>
                <div><p className="text-[var(--text-tertiary)]">Diesel</p><p className="font-semibold text-[var(--text-primary)]">{s.dieselLitres} L · {formatCurrency(s.dieselAmount)}{d.diesel_by === 'customer' ? ' (customer)' : ''}</p></div>
                <div><p className="text-[var(--text-tertiary)]">Base amount</p><p className="font-semibold text-[var(--text-primary)]">{formatCurrency(s.baseAmount)}</p></div>
                <div><p className="text-[var(--text-tertiary)]">Shifting + diesel charged</p><p className="font-semibold text-[var(--text-primary)]">{formatCurrency(s.shiftingCharge + s.dieselChargeable)}</p></div>
                <div><p className="text-[var(--text-tertiary)]">Retention ({d.retention_percent || 0}%)</p><p className="font-semibold text-[var(--text-primary)]">− {formatCurrency(s.retentionAmount)}</p></div>
                <div><p className="text-[var(--text-tertiary)]">Advance adjusted</p><p className="font-semibold text-[var(--text-primary)]">− {formatCurrency(s.advanceAdjusted)}{s.excessAdvance ? ` (excess ${formatCurrency(s.excessAdvance)})` : ''}</p></div>
              </div>
              <div className="flex items-center justify-between mt-4 pt-4 border-t border-[var(--border-color)]">
                <p className="text-sm text-[var(--text-tertiary)]">
                  {s.pendingDays ? `${s.pendingDays} day(s) pending approval · ` : ''}
                  {s.disputedDays ? `${s.disputedDays} day(s) disputed · ` : ''}
                  Gross {formatCurrency(s.grossAmount)}
                </p>
                <p className="text-lg font-bold text-[var(--text-primary)]">Amount due: {formatCurrency(s.amountDue)}</p>
              </div>
            </div>
          ))}
          {summaries.length === 0 && (
            <p className="text-center text-sm text-[var(--text-tertiary)] py-8">No deployments to bill yet.</p>
          )}
        </div>
      )}

      {showDeploymentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setShowDeploymentModal(false)} />
          <div className="relative bg-[var(--bg-primary)] rounded-2xl shadow-xl w-full max-w-2xl p-6 m-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-[var(--text-primary)]">New site deployment</h2>
              <button onClick={() => setShowDeploymentModal(false)} className="p-1 hover:bg-slate-100 rounded-lg">
                <X className="w-5 h-5 text-[var(--text-tertiary)]" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>Machine type</label>
                <select value={depForm.machine_type}
                  onChange={e => setDepForm(f => ({ ...f, machine_type: e.target.value as MachineType }))} className={inputCls}>
                  {MACHINE_TYPES.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>Machine from fleet (optional)</label>
                <select value={depForm.vehicle_id}
                  onChange={e => {
                    const v = vehicles.find(x => x.id === e.target.value);
                    setDepForm(f => ({ ...f, vehicle_id: e.target.value, machine_reg: v?.reg_number || f.machine_reg }));
                  }} className={inputCls}>
                  <option value="">Not in fleet list</option>
                  {vehicles.map(v => <option key={v.id} value={v.id}>{v.reg_number} · {v.vehicle_type}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>Machine reg. number *</label>
                <input type="text" value={depForm.machine_reg}
                  onChange={e => setDepForm(f => ({ ...f, machine_reg: e.target.value }))} className={inputCls} placeholder="MH12AB1234" />
              </div>
              <div>
                <label className={labelCls}>Ownership</label>
                <select value={depForm.ownership}
                  onChange={e => setDepForm(f => ({ ...f, ownership: e.target.value as 'own' | 'market_hired' }))} className={inputCls}>
                  <option value="own">Own machine</option>
                  <option value="market_hired">Market hired</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Customer</label>
                <select value={depForm.customer_id}
                  onChange={e => {
                    const c = customers.find(x => x.id === e.target.value);
                    setDepForm(f => ({ ...f, customer_id: e.target.value, customer_name: c?.name || f.customer_name }));
                  }} className={inputCls}>
                  <option value="">Type name below</option>
                  {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>Customer name *</label>
                <input type="text" value={depForm.customer_name}
                  onChange={e => setDepForm(f => ({ ...f, customer_name: e.target.value }))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Site name *</label>
                <input type="text" value={depForm.site_name}
                  onChange={e => setDepForm(f => ({ ...f, site_name: e.target.value }))} className={inputCls} placeholder="e.g. Wakad housing site" />
              </div>
              <div>
                <label className={labelCls}>Site location</label>
                <input type="text" value={depForm.site_location}
                  onChange={e => setDepForm(f => ({ ...f, site_location: e.target.value }))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Operator</label>
                <select value={depForm.operator_id}
                  onChange={e => {
                    const dr = drivers.find(x => x.id === e.target.value);
                    setDepForm(f => ({ ...f, operator_id: e.target.value, operator_name: dr?.name || f.operator_name }));
                  }} className={inputCls}>
                  <option value="">Type name below</option>
                  {drivers.map(dr => <option key={dr.id} value={dr.id}>{dr.name}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>Operator name</label>
                <input type="text" value={depForm.operator_name}
                  onChange={e => setDepForm(f => ({ ...f, operator_name: e.target.value }))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Start date</label>
                <input type="date" value={depForm.start_date}
                  onChange={e => setDepForm(f => ({ ...f, start_date: e.target.value }))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Expected end date</label>
                <input type="date" value={depForm.expected_end_date}
                  onChange={e => setDepForm(f => ({ ...f, expected_end_date: e.target.value }))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Rate type</label>
                <select value={depForm.rate_type}
                  onChange={e => setDepForm(f => ({ ...f, rate_type: e.target.value as DeploymentRateType }))} className={inputCls}>
                  <option value="hourly">Hourly</option>
                  <option value="daily">Daily</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Rate (₹) *</label>
                <input type="number" value={depForm.rate}
                  onChange={e => setDepForm(f => ({ ...f, rate: e.target.value }))} className={inputCls}
                  placeholder={depForm.rate_type === 'hourly' ? 'e.g. 1200 per hour' : depForm.rate_type === 'daily' ? 'e.g. 9000 per day' : 'e.g. 180000 per month'} />
              </div>
              <div>
                <label className={labelCls}>
                  Minimum guarantee ({depForm.rate_type === 'hourly' ? 'hours/day' : depForm.rate_type === 'daily' ? 'days' : 'months'})
                </label>
                <input type="number" step="0.5" value={depForm.minimum_guarantee}
                  onChange={e => setDepForm(f => ({ ...f, minimum_guarantee: e.target.value }))} className={inputCls} placeholder="e.g. 8" />
              </div>
              <div>
                <label className={labelCls}>Diesel paid by</label>
                <select value={depForm.diesel_by}
                  onChange={e => setDepForm(f => ({ ...f, diesel_by: e.target.value as 'owner' | 'customer' }))} className={inputCls}>
                  <option value="customer">Customer (not billed)</option>
                  <option value="owner">Owner (added to bill)</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Shifting charge (₹)</label>
                <input type="number" value={depForm.shifting_charge}
                  onChange={e => setDepForm(f => ({ ...f, shifting_charge: e.target.value }))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Advance received (₹)</label>
                <input type="number" value={depForm.advance_received}
                  onChange={e => setDepForm(f => ({ ...f, advance_received: e.target.value }))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Retention (%)</label>
                <input type="number" step="0.5" value={depForm.retention_percent}
                  onChange={e => setDepForm(f => ({ ...f, retention_percent: e.target.value }))} className={inputCls} placeholder="e.g. 5" />
              </div>
            </div>
            <button onClick={handleAddDeployment}
              disabled={!depForm.machine_reg || !depForm.customer_name || !depForm.site_name || !depForm.rate}
              className="w-full mt-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium disabled:opacity-50">
              Create deployment
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
