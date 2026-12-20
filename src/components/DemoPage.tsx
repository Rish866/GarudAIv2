import React, { useMemo, useState } from 'react';
import { Plus, X, Copy, Check, Truck, IndianRupee, Clock, HardHat, ArrowLeft } from 'lucide-react';
import { summarizeDeploymentBilling, type SiteDeployment, type LogSheet } from '../lib/earthmover';

// Public demo mode: no auth, no Supabase. Sample data only, resets on refresh.

type Lang = 'en' | 'hi';
type EntryType = 'ownTrip' | 'marketTrip' | 'deployment' | 'logSheet' | 'payment' | 'expense' | 'vehicle' | 'party';

interface Party { id: string; name: string; pending: number; days: number }
interface Vehicle { id: string; reg: string; type: string; ownership: 'own' | 'market' }
interface Trip { id: string; kind: 'own' | 'market'; party: string; vehicle: string; route: string; freight: number; cost: number; advance: number }
interface Expense { id: string; label: string; amount: number }

const t = {
  en: {
    demoBadge: 'Live Demo — Sample Data', resets: 'Sample data only. It resets when you refresh this page. No login needed.',
    back: 'Back to website', newEntry: 'New Entry', dashboard: 'Dashboard', trips: 'Trips', machines: 'Machines & Log Sheet',
    payments: 'Payment Pending', pricing: 'Pricing', todayTrips: "Today's Trips", marketMargin: 'Market-Hire Margin',
    paymentPending: 'Payment Pending', machinesOnSite: 'Machines on Site', ownTrips: 'Own Vehicle Trips',
    marketTrips: 'Market-Hired Trips', freight: 'Freight', profit: 'Profit', margin: 'Margin', advance: 'Advance',
    tripCost: 'Diesel + Toll + Loading', hireRate: 'Market Hire Rate', party: 'Party', vehicle: 'Vehicle',
    route: 'Route (From – To)', save: 'Save Entry', cancel: 'Cancel', required: 'Please fill all fields with valid values.',
    hmrError: 'HMR end reading must be equal to or greater than the start reading.',
    payError: 'Payment cannot be more than the pending amount.', saved: 'Entry saved. Totals updated.',
    deployment: 'Machine Site Deployment', logSheet: 'Daily Log Sheet', paymentReceived: 'Payment Received',
    expense: 'Expense / Diesel', addVehicle: 'Add Vehicle / Machine', addParty: 'Add Party',
    ownTrip: 'Own Vehicle Trip', marketTrip: 'Market-Hired Trip', machine: 'Machine', site: 'Site Name',
    rateType: 'Rate Type', hourly: 'Per Hour', daily: 'Per Day', monthly: 'Per Month', rate: 'Rate (₹)',
    minGuarantee: 'Minimum Guarantee (hours/day)', retention: 'Retention (%)', shifting: 'Shifting Charge (₹)',
    dieselBy: 'Diesel Paid By', owner: 'Owner (added to bill)', customer: 'Customer (not billed)',
    hmrStart: 'HMR Start Reading', hmrEnd: 'HMR End Reading', idle: 'Idle Hours', breakdown: 'Breakdown Hours',
    dieselAmount: 'Diesel Amount (₹)', workingHours: 'Working Hours', approve: 'Approve', dispute: 'Dispute',
    acceptedHours: 'Accepted Hours', approved: 'Approved', disputed: 'Disputed', submitted: 'Submitted',
    billSummary: 'Bill Summary', billable: 'Billable', baseAmount: 'Base Amount', dieselCharge: 'Diesel (owner-supplied)',
    retentionAmount: 'Retention Deducted', advanceAdjusted: 'Advance Adjusted', excessAdvance: 'Advance Balance Carried Forward',
    amountDue: 'Amount Due', amount: 'Amount (₹)', expenseLabel: 'Expense Details', regNumber: 'Registration Number',
    vehicleType: 'Vehicle / Machine Type', ownership: 'Ownership', own: 'Own', market: 'Market-Hired',
    partyName: 'Party Name', pendingAmount: 'Pending Amount (₹)', pendingDays: 'Pending Since (days)',
    days: 'days', reminder: 'WhatsApp Reminder Draft', copy: 'Copy Message', copied: 'Copied',
    selectParty: 'Select a party to prepare the reminder message.',
    reminderText: (party: string, amt: string, days: number) =>
      `Hello, this is Sharma Transport. This is a gentle reminder that a payment of ${amt} from ${party} has been pending for ${days} days. Kindly arrange the payment at your convenience and share the transaction details. Thank you.`,
    pilot: 'Pilot', pilotDesc: 'One-time setup of your vehicles, machines and parties, with training.',
    basic: 'Basic', basicDesc: 'Up to 10 assets. Market-hire entries unlimited.', growth: 'Growth',
    growthDesc: '11 to 40 assets. Market-hire entries unlimited.', perMonth: '/month', oneTime: 'one-time',
    honestNote: 'Honest note: GPS tracking and e-way bill generation are not included yet. This demo uses sample data; your real data is set up during the pilot.',
    expensesWeek: 'Expenses This Week', paymentsIn: 'Payments Received', noTrips: 'No trips yet. Add one with New Entry.',
    operator: 'Operator Name', date: 'Date', status: 'Status', total: 'Total',
  },
  hi: {
    demoBadge: 'लाइव डेमो — नमूना डेटा', resets: 'यह केवल नमूना डेटा है। पेज रीफ़्रेश करने पर यह रीसेट हो जाता है। लॉगिन की आवश्यकता नहीं है।',
    back: 'वेबसाइट पर वापस जाएँ', newEntry: 'नई एंट्री', dashboard: 'डैशबोर्ड', trips: 'ट्रिप', machines: 'मशीन और लॉग शीट',
    payments: 'भुगतान बकाया', pricing: 'मूल्य', todayTrips: 'आज की ट्रिप', marketMargin: 'मार्केट-हायर मार्जिन',
    paymentPending: 'भुगतान बकाया', machinesOnSite: 'साइट पर मशीनें', ownTrips: 'अपने वाहन की ट्रिप',
    marketTrips: 'मार्केट से लिए वाहन की ट्रिप', freight: 'भाड़ा', profit: 'लाभ', margin: 'मार्जिन', advance: 'अग्रिम',
    tripCost: 'डीज़ल + टोल + लोडिंग', hireRate: 'मार्केट हायर दर', party: 'पार्टी', vehicle: 'वाहन',
    route: 'रूट (कहाँ से – कहाँ तक)', save: 'एंट्री सहेजें', cancel: 'रद्द करें', required: 'कृपया सभी फ़ील्ड सही मान के साथ भरें।',
    hmrError: 'HMR अंतिम रीडिंग, शुरुआती रीडिंग के बराबर या उससे अधिक होनी चाहिए।',
    payError: 'भुगतान बकाया राशि से अधिक नहीं हो सकता।', saved: 'एंट्री सहेजी गई। कुल योग अपडेट हो गया।',
    deployment: 'मशीन साइट डिप्लॉयमेंट', logSheet: 'दैनिक लॉग शीट', paymentReceived: 'भुगतान प्राप्त',
    expense: 'खर्च / डीज़ल', addVehicle: 'वाहन / मशीन जोड़ें', addParty: 'पार्टी जोड़ें',
    ownTrip: 'अपने वाहन की ट्रिप', marketTrip: 'मार्केट से लिए वाहन की ट्रिप', machine: 'मशीन', site: 'साइट का नाम',
    rateType: 'दर का प्रकार', hourly: 'प्रति घंटा', daily: 'प्रति दिन', monthly: 'प्रति माह', rate: 'दर (₹)',
    minGuarantee: 'न्यूनतम गारंटी (घंटे/दिन)', retention: 'रिटेंशन (%)', shifting: 'शिफ़्टिंग शुल्क (₹)',
    dieselBy: 'डीज़ल का भुगतान किसके द्वारा', owner: 'मालिक (बिल में जोड़ा जाएगा)', customer: 'ग्राहक (बिल में नहीं)',
    hmrStart: 'HMR शुरुआती रीडिंग', hmrEnd: 'HMR अंतिम रीडिंग', idle: 'खाली खड़े घंटे', breakdown: 'खराबी के घंटे',
    dieselAmount: 'डीज़ल राशि (₹)', workingHours: 'कार्य घंटे', approve: 'स्वीकृत करें', dispute: 'विवाद दर्ज करें',
    acceptedHours: 'स्वीकृत घंटे', approved: 'स्वीकृत', disputed: 'विवादित', submitted: 'जमा किया गया',
    billSummary: 'बिल सारांश', billable: 'बिल योग्य', baseAmount: 'मूल राशि', dieselCharge: 'डीज़ल (मालिक द्वारा दिया गया)',
    retentionAmount: 'रिटेंशन कटौती', advanceAdjusted: 'अग्रिम समायोजित', excessAdvance: 'अग्रिम शेष आगे ले जाया गया',
    amountDue: 'देय राशि', amount: 'राशि (₹)', expenseLabel: 'खर्च का विवरण', regNumber: 'पंजीकरण संख्या',
    vehicleType: 'वाहन / मशीन का प्रकार', ownership: 'स्वामित्व', own: 'अपना', market: 'मार्केट से लिया',
    partyName: 'पार्टी का नाम', pendingAmount: 'बकाया राशि (₹)', pendingDays: 'बकाया कितने दिनों से (दिन)',
    days: 'दिन', reminder: 'WhatsApp अनुस्मारक ड्राफ़्ट', copy: 'संदेश कॉपी करें', copied: 'कॉपी हो गया',
    selectParty: 'अनुस्मारक संदेश तैयार करने के लिए पार्टी चुनें।',
    reminderText: (party: string, amt: string, days: number) =>
      `नमस्ते, मैं शर्मा ट्रांसपोर्ट से बोल रहा हूँ। यह एक विनम्र अनुस्मारक है कि ${party} की ओर से ${amt} का भुगतान ${days} दिनों से बकाया है। कृपया सुविधानुसार भुगतान कर दें और लेन-देन का विवरण साझा करें। धन्यवाद।`,
    pilot: 'पायलट', pilotDesc: 'आपके वाहनों, मशीनों और पार्टियों का एक बार का सेटअप, प्रशिक्षण सहित।',
    basic: 'बेसिक', basicDesc: '10 एसेट तक। मार्केट-हायर एंट्री असीमित।', growth: 'ग्रोथ',
    growthDesc: '11 से 40 एसेट। मार्केट-हायर एंट्री असीमित।', perMonth: '/माह', oneTime: 'एक बार',
    honestNote: 'स्पष्ट जानकारी: GPS ट्रैकिंग और ई-वे बिल बनाना अभी शामिल नहीं है। इस डेमो में नमूना डेटा है; आपका वास्तविक डेटा पायलट के दौरान सेट किया जाता है।',
    expensesWeek: 'इस सप्ताह के खर्च', paymentsIn: 'प्राप्त भुगतान', noTrips: 'अभी कोई ट्रिप नहीं है। नई एंट्री से जोड़ें।',
    operator: 'ऑपरेटर का नाम', date: 'तिथि', status: 'स्थिति', total: 'कुल',
  },
} as const;

const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');
let seq = 100;
const uid = () => 'id' + (++seq);

const initialParties: Party[] = [
  { id: 'p1', name: 'ABC Infra Projects', pending: 285000, days: 42 },
  { id: 'p2', name: 'Shree Construction', pending: 172450, days: 28 },
  { id: 'p3', name: 'Metro Buildwell', pending: 145000, days: 15 },
];
const initialVehicles: Vehicle[] = [
  { id: 'v1', reg: 'MH-43-AB-1234', type: 'Truck', ownership: 'own' },
  { id: 'v2', reg: 'MH-04-CD-5678', type: 'Tipper', ownership: 'own' },
  { id: 'v3', reg: 'MH-43-EF-9012', type: 'JCB', ownership: 'own' },
];
const initialTrips: Trip[] = [
  { id: 'tr1', kind: 'own', party: 'ABC Infra Projects', vehicle: 'MH-43-AB-1234', route: 'Kalamboli – Bhiwandi', freight: 42000, cost: 18500, advance: 10000 },
  { id: 'tr2', kind: 'market', party: 'Shree Construction', vehicle: 'MH-46-GH-3456', route: 'Taloja – Pune', freight: 65000, cost: 52000, advance: 15000 },
  { id: 'tr3', kind: 'market', party: 'Metro Buildwell', vehicle: 'MH-04-JK-7890', route: 'Vashi – Nashik', freight: 58000, cost: 43000, advance: 0 },
];
const initialDeployments: SiteDeployment[] = [{
  id: 'd1', deployment_number: 'DEP-1', machine_type: 'jcb', machine_reg: 'MH-43-EF-9012',
  ownership: 'own', customer_name: 'ABC Infra Projects', site_name: 'Kamothe Site',
  operator_name: 'Ramesh Kumar', start_date: '2026-12-15', rate_type: 'hourly', rate: 1200,
  minimum_guarantee: 6, diesel_by: 'owner', shifting_charge: 8000, advance_received: 30000,
  retention_percent: 5, status: 'active',
}];
const initialLogs: LogSheet[] = [
  { id: 'l1', deployment_id: 'd1', log_date: '2026-12-18', hmr_start: 4520, hmr_end: 4528, working_hours: 8, idle_hours: 1, breakdown_hours: 0, diesel_litres: 45, diesel_amount: 4200, operator_name: 'Ramesh Kumar', status: 'approved' },
  { id: 'l2', deployment_id: 'd1', log_date: '2026-12-19', hmr_start: 4528, hmr_end: 4535, working_hours: 7, idle_hours: 0.5, breakdown_hours: 1, diesel_litres: 40, diesel_amount: 3750, operator_name: 'Ramesh Kumar', status: 'submitted' },
];

export default function DemoPage() {
  const [lang, setLang] = useState<Lang>('en');
  const L = t[lang];
  const [tab, setTab] = useState<'dashboard' | 'trips' | 'machines' | 'payments' | 'pricing'>('dashboard');
  const [parties, setParties] = useState(initialParties);
  const [vehicles, setVehicles] = useState(initialVehicles);
  const [trips, setTrips] = useState(initialTrips);
  const [deployments, setDeployments] = useState(initialDeployments);
  const [logs, setLogs] = useState(initialLogs);
  const [expenses, setExpenses] = useState<Expense[]>([{ id: 'e1', label: 'Diesel', amount: 31250 }]);
  const [paymentsIn, setPaymentsIn] = useState(0);
  const [entry, setEntry] = useState<EntryType | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reminderParty, setReminderParty] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [accepted, setAccepted] = useState<Record<string, string>>({});

  const marketMargin = trips.filter(x => x.kind === 'market').reduce((s, x) => s + (x.freight - x.cost), 0);
  const totalPending = parties.reduce((s, p) => s + p.pending, 0);
  const expenseTotal = expenses.reduce((s, e) => s + e.amount, 0);

  const entryLabels: Record<EntryType, string> = {
    ownTrip: L.ownTrip, marketTrip: L.marketTrip, deployment: L.deployment, logSheet: L.logSheet,
    payment: L.paymentReceived, expense: L.expense, vehicle: L.addVehicle, party: L.addParty,
  };

  const num = (k: string) => parseFloat(form[k] || '');
  const openEntry = (e: EntryType) => { setEntry(e); setForm({}); setError(''); setNotice(''); };

  const save = () => {
    if (!entry) return;
    const fail = (msg: string) => setError(msg);
    if (entry === 'ownTrip' || entry === 'marketTrip') {
      const freight = num('freight'), cost = num('cost'), advance = num('advance') || 0;
      if (!form.party || !form.vehicle || !form.route || !(freight > 0) || !(cost >= 0) || advance < 0) return fail(L.required);
      setTrips([{ id: uid(), kind: entry === 'ownTrip' ? 'own' : 'market', party: form.party, vehicle: form.vehicle, route: form.route, freight, cost, advance }, ...trips]);
      setParties(parties.map(p => p.name === form.party ? { ...p, pending: p.pending + freight - advance } : p));
    } else if (entry === 'deployment') {
      const rate = num('rate');
      if (!form.machine || !form.party || !form.site || !(rate > 0)) return fail(L.required);
      setDeployments([...deployments, {
        id: uid(), deployment_number: 'DEP-' + seq, machine_type: 'jcb', machine_reg: form.machine,
        ownership: form.ownership === 'market' ? 'market_hired' : 'own', customer_name: form.party,
        site_name: form.site, operator_name: form.operator || '', start_date: new Date().toISOString().slice(0, 10),
        rate_type: (form.rateType as 'hourly' | 'daily' | 'monthly') || 'hourly', rate,
        minimum_guarantee: num('minGuarantee') || 0, diesel_by: form.dieselBy === 'customer' ? 'customer' : 'owner',
        shifting_charge: num('shifting') || 0, advance_received: num('advance') || 0,
        retention_percent: num('retention') || 0, status: 'active',
      }]);
    } else if (entry === 'logSheet') {
      const start = num('hmrStart'), end = num('hmrEnd');
      if (!form.deployment || isNaN(start) || isNaN(end)) return fail(L.required);
      if (end < start) return fail(L.hmrError);
      setLogs([...logs, {
        id: uid(), deployment_id: form.deployment, log_date: form.date || new Date().toISOString().slice(0, 10),
        hmr_start: start, hmr_end: end, working_hours: Math.round((end - start) * 100) / 100,
        idle_hours: num('idle') || 0, breakdown_hours: num('breakdown') || 0,
        diesel_litres: 0, diesel_amount: num('dieselAmount') || 0,
        operator_name: form.operator || '', status: 'submitted',
      }]);
    } else if (entry === 'payment') {
      const amount = num('amount');
      const party = parties.find(p => p.name === form.party);
      if (!party || !(amount > 0)) return fail(L.required);
      if (amount > party.pending) return fail(L.payError);
      setParties(parties.map(p => p.id === party.id ? { ...p, pending: p.pending - amount } : p));
      setPaymentsIn(paymentsIn + amount);
    } else if (entry === 'expense') {
      const amount = num('amount');
      if (!form.label || !(amount > 0)) return fail(L.required);
      setExpenses([{ id: uid(), label: form.label, amount }, ...expenses]);
    } else if (entry === 'vehicle') {
      if (!form.reg || !form.type) return fail(L.required);
      setVehicles([...vehicles, { id: uid(), reg: form.reg.toUpperCase(), type: form.type, ownership: form.ownership === 'market' ? 'market' : 'own' }]);
    } else if (entry === 'party') {
      if (!form.name) return fail(L.required);
      setParties([...parties, { id: uid(), name: form.name, pending: num('pending') || 0, days: num('days') || 0 }]);
    }
    setEntry(null); setNotice(L.saved);
  };

  const field = (key: string, label: string, type = 'text', options?: { value: string; label: string }[]) => (
    <label key={key} className="block text-sm">
      <span className="block mb-1 font-medium text-gray-700">{label}</span>
      {options ? (
        <select value={form[key] || ''} onChange={e => setForm({ ...form, [key]: e.target.value })}
          className="w-full px-3 py-2.5 rounded-lg border border-gray-300 bg-white">
          <option value="">—</option>
          {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ) : (
        <input type={type} inputMode={type === 'number' ? 'decimal' : undefined} value={form[key] || ''}
          onChange={e => setForm({ ...form, [key]: e.target.value })}
          className="w-full px-3 py-2.5 rounded-lg border border-gray-300" />
      )}
    </label>
  );

  const partyOptions = parties.map(p => ({ value: p.name, label: p.name }));
  const vehicleOptions = vehicles.map(v => ({ value: v.reg, label: `${v.reg} (${v.type})` }));

  const entryFields = () => {
    switch (entry) {
      case 'ownTrip': case 'marketTrip': return <>
        {field('party', L.party, 'text', partyOptions)}{field('vehicle', L.vehicle, 'text', vehicleOptions)}
        {field('route', L.route)}{field('freight', L.freight + ' (₹)', 'number')}
        {field('cost', entry === 'ownTrip' ? L.tripCost + ' (₹)' : L.hireRate + ' (₹)', 'number')}
        {field('advance', L.advance + ' (₹)', 'number')}</>;
      case 'deployment': return <>
        {field('machine', L.machine, 'text', vehicleOptions)}{field('party', L.party, 'text', partyOptions)}
        {field('site', L.site)}{field('operator', L.operator)}
        {field('ownership', L.ownership, 'text', [{ value: 'own', label: L.own }, { value: 'market', label: L.market }])}
        {field('rateType', L.rateType, 'text', [{ value: 'hourly', label: L.hourly }, { value: 'daily', label: L.daily }, { value: 'monthly', label: L.monthly }])}
        {field('rate', L.rate, 'number')}{field('minGuarantee', L.minGuarantee, 'number')}
        {field('dieselBy', L.dieselBy, 'text', [{ value: 'owner', label: L.owner }, { value: 'customer', label: L.customer }])}
        {field('shifting', L.shifting, 'number')}{field('advance', L.advance + ' (₹)', 'number')}
        {field('retention', L.retention, 'number')}</>;
      case 'logSheet': return <>
        {field('deployment', L.deployment, 'text', deployments.map(d => ({ value: d.id, label: `${d.machine_reg} — ${d.site_name}` })))}
        {field('date', L.date, 'date')}{field('hmrStart', L.hmrStart, 'number')}{field('hmrEnd', L.hmrEnd, 'number')}
        {field('idle', L.idle, 'number')}{field('breakdown', L.breakdown, 'number')}
        {field('dieselAmount', L.dieselAmount, 'number')}{field('operator', L.operator)}</>;
      case 'payment': return <>{field('party', L.party, 'text', partyOptions)}{field('amount', L.amount, 'number')}</>;
      case 'expense': return <>{field('label', L.expenseLabel)}{field('amount', L.amount, 'number')}</>;
      case 'vehicle': return <>{field('reg', L.regNumber)}{field('type', L.vehicleType)}
        {field('ownership', L.ownership, 'text', [{ value: 'own', label: L.own }, { value: 'market', label: L.market }])}</>;
      case 'party': return <>{field('name', L.partyName)}{field('pending', L.pendingAmount, 'number')}{field('days', L.pendingDays, 'number')}</>;
      default: return null;
    }
  };

  const reminder = useMemo(() => {
    const p = parties.find(x => x.name === reminderParty);
    return p ? L.reminderText(p.name, inr(p.pending), p.days) : '';
  }, [reminderParty, parties, L]);

  const copyReminder = async () => {
    try { await navigator.clipboard.writeText(reminder); }
    catch {
      const ta = document.createElement('textarea'); ta.value = reminder;
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };

  const card = (label: string, value: string, icon: React.ReactNode) => (
    <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm">
      <div className="flex items-center gap-2 text-gray-500 text-xs font-semibold uppercase tracking-wide">{icon}{label}</div>
      <div className="mt-1 text-2xl font-bold text-gray-900">{value}</div>
    </div>
  );

  const tripList = (kind: 'own' | 'market') => {
    const list = trips.filter(x => x.kind === kind);
    if (!list.length) return <p className="text-sm text-gray-500">{L.noTrips}</p>;
    return <div className="space-y-2">{list.map(x => (
      <div key={x.id} className="bg-white rounded-xl border border-gray-200 p-3 text-sm">
        <div className="flex justify-between gap-2 flex-wrap">
          <span className="font-semibold text-gray-900">{x.party}</span>
          <span className={kind === 'own' ? 'text-blue-700 font-semibold' : 'text-emerald-700 font-semibold'}>
            {kind === 'own' ? L.profit : L.margin}: {inr(x.freight - x.cost)}
          </span>
        </div>
        <div className="text-gray-600 mt-1">{x.vehicle} · {x.route}</div>
        <div className="text-gray-600">{L.freight}: {inr(x.freight)} · {kind === 'own' ? L.tripCost : L.hireRate}: {inr(x.cost)} · {L.advance}: {inr(x.advance)}</div>
      </div>))}</div>;
  };

  return (
    <div className="min-h-screen bg-gray-50 font-sans overflow-x-hidden pb-24">
      <header className="bg-gray-900 text-white">
        <div className="max-w-5xl mx-auto px-4 py-4 flex flex-wrap items-center gap-3 justify-between">
          <div>
            <div className="flex items-center gap-2 font-bold text-lg"><Truck size={20} /> Garud AI</div>
            <div className="text-xs text-amber-300 font-semibold mt-0.5">{L.demoBadge}</div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg overflow-hidden border border-white/30 text-sm font-semibold">
              <button onClick={() => setLang('en')} className={`px-3 py-1.5 ${lang === 'en' ? 'bg-white text-gray-900' : 'text-white'}`}>English</button>
              <button onClick={() => setLang('hi')} className={`px-3 py-1.5 ${lang === 'hi' ? 'bg-white text-gray-900' : 'text-white'}`}>हिन्दी</button>
            </div>
            <a href="/" className="flex items-center gap-1 text-sm text-gray-200 hover:text-white"><ArrowLeft size={14} />{L.back}</a>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-5">
        <p className="text-sm text-gray-600 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">{L.resets}</p>
        {notice && <p className="mt-3 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex items-center gap-2"><Check size={16} />{notice}</p>}

        <button onClick={() => setEntry('ownTrip')} className="mt-4 w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow">
          <Plus size={18} /> {L.newEntry}
        </button>
        <div className="mt-3 flex flex-wrap gap-2">
          {(Object.keys(entryLabels) as EntryType[]).map(e => (
            <button key={e} onClick={() => openEntry(e)} className="px-3 py-2 rounded-lg bg-white border border-gray-300 text-sm font-medium text-gray-800 hover:border-blue-500">
              {entryLabels[e]}
            </button>
          ))}
        </div>

        <nav className="mt-5 flex gap-2 overflow-x-auto pb-1">
          {([['dashboard', L.dashboard], ['trips', L.trips], ['machines', L.machines], ['payments', L.payments], ['pricing', L.pricing]] as const).map(([k, label]) => (
            <button key={k} onClick={() => setTab(k)}
              className={`whitespace-nowrap px-4 py-2 rounded-full text-sm font-semibold ${tab === k ? 'bg-gray-900 text-white' : 'bg-white border border-gray-300 text-gray-700'}`}>{label}</button>
          ))}
        </nav>

        {tab === 'dashboard' && (
          <section className="mt-4 space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {card(L.todayTrips, String(trips.length), <Truck size={14} />)}
              {card(L.marketMargin, inr(marketMargin), <IndianRupee size={14} />)}
              {card(L.paymentPending, inr(totalPending), <Clock size={14} />)}
              {card(L.machinesOnSite, String(deployments.filter(d => d.status === 'active').length), <HardHat size={14} />)}
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {card(L.expensesWeek, inr(expenseTotal), <IndianRupee size={14} />)}
              {card(L.paymentsIn, inr(paymentsIn), <IndianRupee size={14} />)}
            </div>
            <h2 className="font-bold text-gray-900">{L.ownTrips}</h2>{tripList('own')}
            <h2 className="font-bold text-gray-900">{L.marketTrips}</h2>{tripList('market')}
          </section>
        )}

        {tab === 'trips' && (
          <section className="mt-4 space-y-4">
            <h2 className="font-bold text-gray-900">{L.ownTrips}</h2>{tripList('own')}
            <h2 className="font-bold text-gray-900">{L.marketTrips}</h2>{tripList('market')}
            <h2 className="font-bold text-gray-900">{L.vehicle}</h2>
            <div className="space-y-2">{vehicles.map(v => (
              <div key={v.id} className="bg-white rounded-xl border border-gray-200 p-3 text-sm flex justify-between flex-wrap gap-2">
                <span className="font-semibold">{v.reg}</span><span className="text-gray-600">{v.type} · {v.ownership === 'own' ? L.own : L.market}</span>
              </div>))}</div>
          </section>
        )}

        {tab === 'machines' && (
          <section className="mt-4 space-y-5">
            {deployments.map(d => {
              const dLogs = logs.filter(x => x.deployment_id === d.id);
              const bill = summarizeDeploymentBilling(d, dLogs);
              return (
                <div key={d.id} className="bg-white rounded-2xl border border-gray-200 p-4">
                  <div className="flex justify-between flex-wrap gap-2">
                    <span className="font-bold text-gray-900">{d.machine_reg} — {d.site_name}</span>
                    <span className="text-sm text-gray-600">{d.customer_name} · {d.ownership === 'own' ? L.own : L.market}</span>
                  </div>
                  <div className="text-sm text-gray-600 mt-1">{L.rate}: {inr(d.rate)} ({d.rate_type === 'hourly' ? L.hourly : d.rate_type === 'daily' ? L.daily : L.monthly}) · {L.operator}: {d.operator_name || '—'}</div>
                  <div className="mt-3 space-y-2">
                    {dLogs.map(x => (
                      <div key={x.id} className="border border-gray-200 rounded-xl p-3 text-sm">
                        <div className="flex justify-between flex-wrap gap-2">
                          <span className="font-semibold">{x.log_date}</span>
                          <span className={x.status === 'approved' ? 'text-emerald-700 font-semibold' : x.status === 'disputed' ? 'text-red-700 font-semibold' : 'text-amber-700 font-semibold'}>
                            {x.status === 'approved' ? L.approved : x.status === 'disputed' ? L.disputed : L.submitted}
                          </span>
                        </div>
                        <div className="text-gray-600 mt-1">
                          HMR {x.hmr_start} → {x.hmr_end} · {L.workingHours}: {x.working_hours} · {L.idle}: {x.idle_hours} · {L.breakdown}: {x.breakdown_hours} · {L.dieselAmount}: {inr(x.diesel_amount)}
                          {x.status === 'disputed' && x.accepted_hours != null && <> · {L.acceptedHours}: {x.accepted_hours}</>}
                        </div>
                        {x.status === 'submitted' && (
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <button onClick={() => setLogs(logs.map(y => y.id === x.id ? { ...y, status: 'approved' } : y))}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold">{L.approve}</button>
                            <input type="number" inputMode="decimal" placeholder={L.acceptedHours} value={accepted[x.id] || ''}
                              onChange={e => setAccepted({ ...accepted, [x.id]: e.target.value })}
                              className="w-36 px-3 py-1.5 rounded-lg border border-gray-300 text-sm" />
                            <button onClick={() => {
                              const acc = parseFloat(accepted[x.id] || '');
                              if (isNaN(acc) || acc < 0 || acc > x.working_hours) { setError(L.required); return; }
                              setError('');
                              setLogs(logs.map(y => y.id === x.id ? { ...y, status: 'disputed', accepted_hours: acc } : y));
                            }} className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-sm font-semibold">{L.dispute}</button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 bg-gray-50 rounded-xl p-4 text-sm space-y-1">
                    <div className="font-bold text-gray-900">{L.billSummary}</div>
                    <div className="flex justify-between"><span>{L.billable}</span><span>{bill.billableUnits} {bill.unitLabel}</span></div>
                    <div className="flex justify-between"><span>{L.baseAmount}</span><span>{inr(bill.baseAmount)}</span></div>
                    <div className="flex justify-between"><span>{L.shifting}</span><span>{inr(bill.shiftingCharge)}</span></div>
                    <div className="flex justify-between"><span>{L.dieselCharge}</span><span>{inr(bill.dieselChargeable)}</span></div>
                    <div className="flex justify-between"><span>{L.retentionAmount}</span><span>− {inr(bill.retentionAmount)}</span></div>
                    <div className="flex justify-between"><span>{L.advanceAdjusted}</span><span>− {inr(bill.advanceAdjusted)}</span></div>
                    {bill.excessAdvance > 0 && <div className="flex justify-between text-emerald-700"><span>{L.excessAdvance}</span><span>{inr(bill.excessAdvance)}</span></div>}
                    <div className="flex justify-between font-bold text-base border-t border-gray-200 pt-2"><span>{L.amountDue}</span><span>{inr(bill.amountDue)}</span></div>
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {tab === 'payments' && (
          <section className="mt-4 space-y-3">
            {parties.map(p => (
              <button key={p.id} onClick={() => setReminderParty(p.name)}
                className={`w-full text-left bg-white rounded-xl border p-4 ${reminderParty === p.name ? 'border-blue-600 ring-1 ring-blue-600' : 'border-gray-200'}`}>
                <div className="flex justify-between flex-wrap gap-2">
                  <span className="font-semibold text-gray-900">{p.name}</span>
                  <span className="font-bold text-red-700">{inr(p.pending)}</span>
                </div>
                <div className="text-sm text-gray-600">{p.days} {L.days}</div>
              </button>
            ))}
            <div className="bg-white rounded-2xl border border-gray-200 p-4">
              <div className="font-bold text-gray-900">{L.reminder}</div>
              {reminder ? <>
                <p className="mt-2 text-sm text-gray-800 bg-gray-50 rounded-xl p-3">{reminder}</p>
                <button onClick={copyReminder} className="mt-3 flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold">
                  {copied ? <Check size={16} /> : <Copy size={16} />}{copied ? L.copied : L.copy}
                </button>
              </> : <p className="mt-2 text-sm text-gray-500">{L.selectParty}</p>}
            </div>
          </section>
        )}

        {tab === 'pricing' && (
          <section className="mt-4">
            <div className="grid sm:grid-cols-3 gap-3">
              {[[L.pilot, '₹2,999', L.oneTime, L.pilotDesc], [L.basic, '₹999', L.perMonth, L.basicDesc], [L.growth, '₹2,499', L.perMonth, L.growthDesc]].map(([name, price, per, desc]) => (
                <div key={name} className="bg-white rounded-2xl border border-gray-200 p-5">
                  <div className="font-bold text-gray-900">{name}</div>
                  <div className="mt-2 text-3xl font-extrabold text-gray-900">{price}<span className="text-sm font-medium text-gray-500"> {per}</span></div>
                  <p className="mt-2 text-sm text-gray-600">{desc}</p>
                </div>
              ))}
            </div>
            <p className="mt-4 text-sm text-gray-700 bg-blue-50 border border-blue-200 rounded-xl px-4 py-3">{L.honestNote}</p>
          </section>
        )}
      </main>

      <button onClick={() => openEntry('ownTrip')}
        className="fixed bottom-5 right-5 z-40 flex items-center gap-2 px-5 py-3.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-xl">
        <Plus size={18} /> {L.newEntry}
      </button>

      {entry && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true">
          <div className="bg-white w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-lg text-gray-900">{entryLabels[entry]}</h2>
              <button onClick={() => setEntry(null)} aria-label={L.cancel} className="p-2 rounded-lg hover:bg-gray-100"><X size={18} /></button>
            </div>
            {error && <p className="mt-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{error}</p>}
            <div className="mt-4 grid sm:grid-cols-2 gap-3">{entryFields()}</div>
            <div className="mt-5 flex gap-2">
              <button onClick={save} className="flex-1 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold">{L.save}</button>
              <button onClick={() => setEntry(null)} className="px-5 py-3 rounded-xl border border-gray-300 font-semibold text-gray-700">{L.cancel}</button>
            </div>
          </div>
        </div>
      )}
      {error && !entry && <p className="fixed bottom-24 left-4 right-4 sm:left-auto sm:right-5 z-40 text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl px-4 py-3 shadow">{error}</p>}
    </div>
  );
}
