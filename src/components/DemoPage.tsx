import React, { useMemo, useState } from 'react';
import { Plus, X, Copy, Check, Truck, IndianRupee, Clock, HardHat, ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import type { SiteDeployment, LogSheet } from '../lib/earthmover';
import { validateTrip, validateLogSheet, logWorkingHours, partyPending, ownerPayables, demoBillSummary } from '../lib/demoMoney';

// Public demo mode: no auth, no Supabase. Sample data only, resets on refresh.

type Lang = 'en' | 'hi';
type EntryType = 'ownTrip' | 'marketTrip' | 'deployment' | 'logSheet' | 'payment' | 'ownerPayment' | 'expense' | 'vehicle' | 'party';

interface Party { id: string; name: string; openingBalance: number; days: number }
interface Vehicle { id: string; reg: string; type: string; ownership: 'own' | 'market'; ownerName?: string }
interface Trip {
  id: string; kind: 'own' | 'market'; party: string; vehicle: string; route: string; lr: string;
  freight: number; cost: number; advance: number; ownerName?: string; ownerAdvance?: number;
}
interface Expense { id: string; label: string; amount: number }
interface PartyPayment { id: string; party: string; amount: number }
interface OwnerPayment { id: string; owner: string; amount: number }

const t = {
  en: {
    demoBadge: 'Live Demo — Sample Data', resets: 'Sample data only. It resets when you refresh this page. No login needed.',
    back: 'Back to website', newEntry: 'New Entry', dashboard: 'Dashboard', trips: 'Trips', machines: 'Machines & Log Sheet',
    payments: 'Payment Pending', pricing: 'Pricing', todayTrips: "Today's Trips", marketMargin: 'Market-Hire Margin',
    paymentPending: 'Payment Pending', machinesOnSite: 'Machines on Site', ownTrips: 'Own Vehicle Trips',
    marketTrips: 'Market-Hired Trips', freight: 'Freight', profit: 'Profit', margin: 'Margin',
    advanceFromParty: 'Advance Received from Party', tripCost: 'Diesel + Toll + Loading',
    hireAmount: 'Hire Amount Payable to Vehicle Owner', ownerName: 'Vehicle Owner Name',
    advanceToOwner: 'Advance Paid to Vehicle Owner', balancePayable: 'Balance Payable to Owner',
    payableToOwners: 'Payable to Vehicle Owners', payOwner: 'Payment to Vehicle Owner',
    lr: 'LR / Bilty No.', party: 'Party', vehicle: 'Vehicle', route: 'Route (From – To)',
    save: 'Save Entry', cancel: 'Cancel', edit: 'Edit', delete: 'Delete',
    deleteConfirm: 'Delete this trip? Dashboard totals will update.',
    required: 'Please fill all fields with valid values.',
    hireError: 'Hire amount cannot be more than freight. The margin would be negative.',
    advanceError: 'Advance received from the party cannot be more than freight.',
    ownerAdvanceError: 'Advance paid to the vehicle owner cannot be more than the hire amount.',
    hmrError: 'HMR end reading must be equal to or greater than the start reading.',
    idleError: 'Idle plus breakdown hours cannot be more than the meter movement (end minus start). Working hours are the remaining hours.',
    payError: 'Payment cannot be more than the pending amount.',
    ownerPayError: 'Payment cannot be more than the amount payable to this owner.',
    doubleBooking: (machine: string, site: string) => `${machine} is already deployed at ${site}. Complete that deployment before deploying it again.`,
    saved: 'Entry saved. Totals updated.',
    deployment: 'Machine Site Deployment', logSheet: 'Daily Log Sheet', paymentReceived: 'Payment Received from Party',
    expense: 'Expense / Diesel', addVehicle: 'Add Vehicle / Machine', addParty: 'Add Party',
    ownTrip: 'Own Vehicle Trip', marketTrip: 'Market-Hired Trip', machine: 'Machine', site: 'Site Name',
    rateType: 'Rate Type', hourly: 'Per Hour', daily: 'Per Day', monthly: 'Per Month', rate: 'Rate (₹)',
    minGuarantee: 'Minimum Guarantee (hours/day)', minGuaranteeDays: 'Minimum Guarantee (days)',
    retention: 'Retention (%)', shifting: 'Shifting Charge (₹)',
    dieselBy: 'Diesel Paid By', owner: 'Owner (added to bill)', customer: 'Customer (not billed)',
    hmrStart: 'HMR Start Reading', hmrEnd: 'HMR End Reading', idle: 'Idle Hours', breakdown: 'Breakdown Hours',
    dieselAmount: 'Diesel Amount (₹)', workingHours: 'Working Hours', approve: 'Approve', dispute: 'Dispute',
    approveAccepted: 'Approve Accepted Hours',
    acceptedHours: 'Accepted Hours', approved: 'Approved', disputed: 'Disputed', submitted: 'Submitted',
    billSummary: 'Bill Summary', actual: 'Actual', billable: 'Billable', guarantee: 'Minimum Guarantee',
    guaranteeTopUp: 'Guarantee Top-Up', hours: 'hours', daysUnit: 'days', monthsUnit: 'months', perDay: 'per day',
    baseAmount: 'Base Amount', grossAmount: 'Gross Amount', dieselCharge: 'Diesel (owner-supplied)',
    retentionAmount: 'Retention Deducted', advanceReceived: 'Advance Received',
    advanceAdjusted: 'Advance Adjusted', excessAdvance: 'Advance Balance Carried Forward',
    amountDue: 'Amount Due', amount: 'Amount (₹)', expenseLabel: 'Expense Details', regNumber: 'Registration Number',
    vehicleType: 'Vehicle / Machine Type', ownership: 'Ownership', own: 'Own', market: 'Market-Hired',
    partyName: 'Party Name', openingBalance: 'Opening Balance (₹)', pendingDays: 'Pending Since (days)',
    days: 'days', reminder: 'WhatsApp Reminder Draft', copy: 'Copy Message', copied: 'Copied',
    selectParty: 'Select a party to prepare the reminder message.',
    reminderText: (party: string, amt: string, days: number, lrs: string) =>
      `Hello, this is Sharma Transport. This is a gentle reminder that a payment of ${amt} from ${party} has been pending for ${days} days.${lrs ? ` Pending against LR No. ${lrs}.` : ''} Kindly arrange the payment at your convenience and share the transaction details. Thank you.`,
    pilot: 'Pilot', pilotDesc: 'One-time setup of your vehicles, machines and parties, with training.',
    basic: 'Basic', basicDesc: 'Up to 10 assets. Market-hire entries unlimited.', growth: 'Growth',
    growthDesc: '11 to 40 assets. Market-hire entries unlimited.', perMonth: '/month', oneTime: 'one-time',
    honestNote: 'Honest note: GPS tracking and e-way bill generation are not included yet. This demo uses sample data; your real data is set up during the pilot.',
    expensesWeek: 'Expenses This Week', expensesNote: 'Includes trip costs and log-sheet diesel',
    paymentsIn: 'Payments Received', paymentsNote: 'Includes advances received from parties',
    pendingNote: 'Opening balances plus trip balances, minus payments received',
    opening: 'Opening balance', tripBalances: 'Trip balances', received: 'Received',
    noTrips: 'No trips yet. Add one with New Entry.', noPayable: 'Nothing payable to vehicle owners.',
    operator: 'Operator Name', date: 'Date',
  },
  hi: {
    demoBadge: 'लाइव डेमो — नमूना डेटा', resets: 'यह केवल नमूना डेटा है। पेज रीफ़्रेश करने पर यह रीसेट हो जाता है। लॉगिन की आवश्यकता नहीं है।',
    back: 'वेबसाइट पर वापस जाएँ', newEntry: 'नई प्रविष्टि', dashboard: 'डैशबोर्ड', trips: 'ट्रिप', machines: 'मशीन और लॉग शीट',
    payments: 'भुगतान बकाया', pricing: 'मूल्य', todayTrips: 'आज की ट्रिप', marketMargin: 'मार्केट-हायर मार्जिन',
    paymentPending: 'भुगतान बकाया', machinesOnSite: 'साइट पर मशीनें', ownTrips: 'अपने वाहन की ट्रिप',
    marketTrips: 'मार्केट से लिए वाहन की ट्रिप', freight: 'भाड़ा', profit: 'लाभ', margin: 'मार्जिन',
    advanceFromParty: 'पार्टी से प्राप्त अग्रिम', tripCost: 'डीज़ल + टोल + लोडिंग',
    hireAmount: 'वाहन मालिक को देय हायर राशि', ownerName: 'वाहन मालिक का नाम',
    advanceToOwner: 'वाहन मालिक को दिया गया अग्रिम', balancePayable: 'मालिक को देय शेष',
    payableToOwners: 'वाहन मालिकों को देय राशि', payOwner: 'वाहन मालिक को भुगतान',
    lr: 'LR / बिल्टी संख्या', party: 'पार्टी', vehicle: 'वाहन', route: 'रूट (कहाँ से – कहाँ तक)',
    save: 'प्रविष्टि सहेजें', cancel: 'रद्द करें', edit: 'बदलें', delete: 'हटाएँ',
    deleteConfirm: 'क्या यह ट्रिप हटाएँ? डैशबोर्ड के कुल योग अपडेट हो जाएँगे।',
    required: 'कृपया सभी फ़ील्ड सही मान के साथ भरें।',
    hireError: 'हायर राशि भाड़े से अधिक नहीं हो सकती। मार्जिन ऋणात्मक हो जाएगा।',
    advanceError: 'पार्टी से प्राप्त अग्रिम भाड़े से अधिक नहीं हो सकता।',
    ownerAdvanceError: 'वाहन मालिक को दिया गया अग्रिम हायर राशि से अधिक नहीं हो सकता।',
    hmrError: 'HMR अंतिम रीडिंग, शुरुआती रीडिंग के बराबर या उससे अधिक होनी चाहिए।',
    idleError: 'खाली खड़े घंटे और खराबी के घंटे मिलकर मीटर की कुल गति (अंतिम ऋण शुरुआती) से अधिक नहीं हो सकते। कार्य घंटे शेष घंटे होते हैं।',
    payError: 'भुगतान बकाया राशि से अधिक नहीं हो सकता।',
    ownerPayError: 'भुगतान इस मालिक को देय राशि से अधिक नहीं हो सकता।',
    doubleBooking: (machine: string, site: string) => `${machine} पहले से ${site} पर तैनात है। दोबारा तैनात करने से पहले वह तैनाती पूरी करें।`,
    saved: 'प्रविष्टि सहेजी गई। कुल योग अपडेट हो गया।',
    deployment: 'मशीन साइट तैनाती', logSheet: 'दैनिक लॉग शीट', paymentReceived: 'पार्टी से प्राप्त भुगतान',
    expense: 'खर्च / डीज़ल', addVehicle: 'वाहन / मशीन जोड़ें', addParty: 'पार्टी जोड़ें',
    ownTrip: 'अपने वाहन की ट्रिप', marketTrip: 'मार्केट से लिए वाहन की ट्रिप', machine: 'मशीन', site: 'साइट का नाम',
    rateType: 'दर का प्रकार', hourly: 'प्रति घंटा', daily: 'प्रति दिन', monthly: 'प्रति माह', rate: 'दर (₹)',
    minGuarantee: 'न्यूनतम गारंटी (घंटे/दिन)', minGuaranteeDays: 'न्यूनतम गारंटी (दिन)',
    retention: 'रिटेंशन (%)', shifting: 'शिफ़्टिंग शुल्क (₹)',
    dieselBy: 'डीज़ल का भुगतान किसके द्वारा', owner: 'मालिक (बिल में जोड़ा जाएगा)', customer: 'ग्राहक (बिल में नहीं)',
    hmrStart: 'HMR शुरुआती रीडिंग', hmrEnd: 'HMR अंतिम रीडिंग', idle: 'खाली खड़े घंटे', breakdown: 'खराबी के घंटे',
    dieselAmount: 'डीज़ल राशि (₹)', workingHours: 'कार्य घंटे', approve: 'स्वीकृत करें', dispute: 'विवाद दर्ज करें',
    approveAccepted: 'स्वीकृत घंटे मंज़ूर करें',
    acceptedHours: 'स्वीकृत घंटे', approved: 'स्वीकृत', disputed: 'विवादित', submitted: 'जमा किया गया',
    billSummary: 'बिल सारांश', actual: 'वास्तविक', billable: 'बिल योग्य', guarantee: 'न्यूनतम गारंटी',
    guaranteeTopUp: 'गारंटी अतिरिक्त', hours: 'घंटे', daysUnit: 'दिन', monthsUnit: 'माह', perDay: 'प्रति दिन',
    baseAmount: 'मूल राशि', grossAmount: 'कुल राशि', dieselCharge: 'डीज़ल (मालिक द्वारा दिया गया)',
    retentionAmount: 'रिटेंशन कटौती', advanceReceived: 'प्राप्त अग्रिम',
    advanceAdjusted: 'अग्रिम समायोजित', excessAdvance: 'अग्रिम शेष आगे ले जाया गया',
    amountDue: 'देय राशि', amount: 'राशि (₹)', expenseLabel: 'खर्च का विवरण', regNumber: 'पंजीकरण संख्या',
    vehicleType: 'वाहन / मशीन का प्रकार', ownership: 'स्वामित्व', own: 'अपना', market: 'मार्केट से लिया',
    partyName: 'पार्टी का नाम', openingBalance: 'प्रारंभिक शेष (₹)', pendingDays: 'बकाया कितने दिनों से (दिन)',
    days: 'दिन', reminder: 'WhatsApp अनुस्मारक ड्राफ़्ट', copy: 'संदेश कॉपी करें', copied: 'कॉपी हो गया',
    selectParty: 'अनुस्मारक संदेश तैयार करने के लिए पार्टी चुनें।',
    reminderText: (party: string, amt: string, days: number, lrs: string) =>
      `नमस्ते, मैं शर्मा ट्रांसपोर्ट से बोल रहा हूँ। यह एक विनम्र अनुस्मारक है कि ${party} की ओर से ${amt} का भुगतान ${days} दिनों से बकाया है।${lrs ? ` यह LR संख्या ${lrs} के विरुद्ध बकाया है।` : ''} कृपया सुविधानुसार भुगतान कर दें और लेन-देन का विवरण साझा करें। धन्यवाद।`,
    pilot: 'पायलट', pilotDesc: 'आपके वाहनों, मशीनों और पार्टियों का एक बार का सेटअप, प्रशिक्षण सहित।',
    basic: 'बेसिक', basicDesc: '10 परिसंपत्तियों तक। मार्केट-हायर प्रविष्टियाँ असीमित।', growth: 'ग्रोथ',
    growthDesc: '11 से 40 परिसंपत्तियाँ। मार्केट-हायर प्रविष्टियाँ असीमित।', perMonth: '/माह', oneTime: 'एक बार',
    honestNote: 'स्पष्ट जानकारी: GPS ट्रैकिंग और ई-वे बिल बनाना अभी शामिल नहीं है। इस डेमो में नमूना डेटा है; आपका वास्तविक डेटा पायलट के दौरान सेट किया जाता है।',
    expensesWeek: 'इस सप्ताह के खर्च', expensesNote: 'ट्रिप लागत और लॉग शीट डीज़ल सहित',
    paymentsIn: 'प्राप्त भुगतान', paymentsNote: 'पार्टियों से प्राप्त अग्रिम सहित',
    pendingNote: 'प्रारंभिक शेष और ट्रिप शेष, प्राप्त भुगतान घटाकर',
    opening: 'प्रारंभिक शेष', tripBalances: 'ट्रिप शेष', received: 'प्राप्त',
    noTrips: 'अभी कोई ट्रिप नहीं है। नई प्रविष्टि से जोड़ें।', noPayable: 'वाहन मालिकों को कुछ भी देय नहीं है।',
    operator: 'ऑपरेटर का नाम', date: 'तिथि',
  },
} as const;

const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');
let seq = 100;
const uid = () => 'id' + (++seq);

// Sample data reconciles: party pending = opening balance + trip balances.
// Expenses = other expenses + own-trip costs + log-sheet diesel.
// Payments received includes party advances on trips.
const initialParties: Party[] = [
  { id: 'p1', name: 'ABC Infra Projects', openingBalance: 253000, days: 42 },
  { id: 'p2', name: 'Shree Construction', openingBalance: 122450, days: 28 },
  { id: 'p3', name: 'Metro Buildwell', openingBalance: 87000, days: 15 },
];
const initialVehicles: Vehicle[] = [
  { id: 'v1', reg: 'MH-43-AB-1234', type: 'Truck', ownership: 'own' },
  { id: 'v2', reg: 'MH-04-CD-5678', type: 'Tipper', ownership: 'own' },
  { id: 'v3', reg: 'MH-43-EF-9012', type: 'JCB', ownership: 'own' },
  { id: 'v4', reg: 'MH-46-GH-3456', type: 'Truck', ownership: 'market', ownerName: 'Raju Transport' },
  { id: 'v5', reg: 'MH-04-JK-7890', type: 'Truck', ownership: 'market', ownerName: 'Imran Roadlines' },
];
const initialTrips: Trip[] = [
  { id: 'tr1', kind: 'own', party: 'ABC Infra Projects', vehicle: 'MH-43-AB-1234', route: 'Kalamboli – Bhiwandi', lr: 'LR-1042', freight: 42000, cost: 18500, advance: 10000 },
  { id: 'tr2', kind: 'market', party: 'Shree Construction', vehicle: 'MH-46-GH-3456', route: 'Taloja – Pune', lr: 'LR-1043', freight: 65000, cost: 52000, advance: 15000, ownerName: 'Raju Transport', ownerAdvance: 20000 },
  { id: 'tr3', kind: 'market', party: 'Metro Buildwell', vehicle: 'MH-04-JK-7890', route: 'Vashi – Nashik', lr: 'LR-1044', freight: 58000, cost: 43000, advance: 0, ownerName: 'Imran Roadlines', ownerAdvance: 10000 },
];
const initialDeployments: SiteDeployment[] = [{
  id: 'd1', deployment_number: 'DEP-1', machine_type: 'jcb', machine_reg: 'MH-43-EF-9012',
  ownership: 'own', customer_name: 'ABC Infra Projects', site_name: 'Kamothe Site',
  operator_name: 'Ramesh Kumar', start_date: '2026-12-15', rate_type: 'hourly', rate: 1200,
  minimum_guarantee: 6, diesel_by: 'owner', shifting_charge: 8000, advance_received: 30000,
  retention_percent: 5, status: 'active',
}];
// Working = meter movement - idle - breakdown.
const initialLogs: LogSheet[] = [
  { id: 'l1', deployment_id: 'd1', log_date: '2026-12-18', hmr_start: 4520, hmr_end: 4528, working_hours: 7, idle_hours: 1, breakdown_hours: 0, diesel_litres: 45, diesel_amount: 4200, operator_name: 'Ramesh Kumar', status: 'approved' },
  { id: 'l2', deployment_id: 'd1', log_date: '2026-12-19', hmr_start: 4528, hmr_end: 4535, working_hours: 5.5, idle_hours: 0.5, breakdown_hours: 1, diesel_litres: 40, diesel_amount: 3750, operator_name: 'Ramesh Kumar', status: 'submitted' },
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
  const [expenses, setExpenses] = useState<Expense[]>([{ id: 'e1', label: 'Tyre repair', amount: 4800 }]);
  const [partyPayments, setPartyPayments] = useState<PartyPayment[]>([]);
  const [ownerPayments, setOwnerPayments] = useState<OwnerPayment[]>([]);
  const [entry, setEntry] = useState<EntryType | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editingTripId, setEditingTripId] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reminderParty, setReminderParty] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [accepted, setAccepted] = useState<Record<string, string>>({});

  const marketMargin = trips.filter(x => x.kind === 'market').reduce((s, x) => s + (x.freight - x.cost), 0);
  const pendingOf = (p: Party) => partyPending(
    p.openingBalance, trips, p.name,
    partyPayments.filter(x => x.party === p.name).reduce((s, x) => s + x.amount, 0),
  );
  const totalPending = parties.reduce((s, p) => s + pendingOf(p), 0);
  const payables = ownerPayables(trips, ownerPayments);
  const totalPayable = payables.reduce((s, x) => s + x.payable, 0);
  const expenseTotal = expenses.reduce((s, e) => s + e.amount, 0)
    + trips.filter(x => x.kind === 'own').reduce((s, x) => s + x.cost, 0)
    + logs.reduce((s, x) => s + (x.diesel_amount || 0), 0);
  const paymentsIn = partyPayments.reduce((s, x) => s + x.amount, 0)
    + trips.reduce((s, x) => s + x.advance, 0);

  const entryLabels: Record<EntryType, string> = {
    ownTrip: L.ownTrip, marketTrip: L.marketTrip, deployment: L.deployment, logSheet: L.logSheet,
    payment: L.paymentReceived, ownerPayment: L.payOwner, expense: L.expense, vehicle: L.addVehicle, party: L.addParty,
  };

  const num = (k: string) => parseFloat(form[k] || '');
  const openEntry = (e: EntryType) => { setEntry(e); setEditingTripId(null); setForm({}); setError(''); setNotice(''); setMenuOpen(false); };
  const editTrip = (trip: Trip) => {
    setEntry(trip.kind === 'own' ? 'ownTrip' : 'marketTrip');
    setEditingTripId(trip.id);
    setForm({
      party: trip.party, vehicle: trip.vehicle, route: trip.route, lr: trip.lr,
      freight: String(trip.freight), cost: String(trip.cost), advance: String(trip.advance),
      ownerName: trip.ownerName || '', ownerAdvance: String(trip.ownerAdvance || 0),
    });
    setError(''); setNotice('');
  };
  const deleteTrip = (trip: Trip) => {
    if (!window.confirm(L.deleteConfirm)) return;
    setTrips(trips.filter(x => x.id !== trip.id));
    setNotice(L.saved);
  };

  const save = () => {
    if (!entry) return;
    const fail = (msg: string) => setError(msg);
    if (entry === 'ownTrip' || entry === 'marketTrip') {
      const kind = entry === 'ownTrip' ? 'own' : 'market';
      const freight = num('freight'), cost = num('cost'), advance = num('advance') || 0;
      const ownerAdvance = kind === 'market' ? (num('ownerAdvance') || 0) : 0;
      const ownerName = kind === 'market'
        ? (form.ownerName || vehicles.find(v => v.reg === form.vehicle)?.ownerName || '')
        : undefined;
      if (!form.party || !form.vehicle || !form.route || !form.lr) return fail(L.required);
      if (kind === 'market' && !ownerName) return fail(L.required);
      const invalid = validateTrip({ kind, freight, cost, advance, ownerAdvance });
      if (invalid === 'hireExceedsFreight') return fail(L.hireError);
      if (invalid === 'advanceExceedsFreight') return fail(L.advanceError);
      if (invalid === 'ownerAdvanceExceedsHire') return fail(L.ownerAdvanceError);
      if (invalid) return fail(L.required);
      const trip: Trip = {
        id: editingTripId || uid(), kind, party: form.party, vehicle: form.vehicle,
        route: form.route, lr: form.lr, freight, cost, advance,
        ...(kind === 'market' ? { ownerName, ownerAdvance } : {}),
      };
      setTrips(editingTripId ? trips.map(x => x.id === editingTripId ? trip : x) : [trip, ...trips]);
    } else if (entry === 'deployment') {
      const rate = num('rate');
      if (!form.machine || !form.party || !form.site || !(rate > 0)) return fail(L.required);
      const clash = deployments.find(d => d.machine_reg === form.machine && d.status === 'active');
      if (clash) return fail(L.doubleBooking(form.machine, clash.site_name));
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
      const idle = num('idle') || 0, breakdown = num('breakdown') || 0;
      if (!form.deployment) return fail(L.required);
      const invalid = validateLogSheet({ hmrStart: start, hmrEnd: end, idle, breakdown });
      if (invalid === 'hmrOrder') return fail(L.hmrError);
      if (invalid === 'idleBreakdownExceedsMovement') return fail(L.idleError);
      if (invalid) return fail(L.required);
      setLogs([...logs, {
        id: uid(), deployment_id: form.deployment, log_date: form.date || new Date().toISOString().slice(0, 10),
        hmr_start: start, hmr_end: end, working_hours: logWorkingHours(start, end, idle, breakdown),
        idle_hours: idle, breakdown_hours: breakdown,
        diesel_litres: 0, diesel_amount: num('dieselAmount') || 0,
        operator_name: form.operator || '', status: 'submitted',
      }]);
    } else if (entry === 'payment') {
      const amount = num('amount');
      const party = parties.find(p => p.name === form.party);
      if (!party || !(amount > 0)) return fail(L.required);
      if (amount > pendingOf(party)) return fail(L.payError);
      setPartyPayments([...partyPayments, { id: uid(), party: party.name, amount }]);
    } else if (entry === 'ownerPayment') {
      const amount = num('amount');
      const payable = payables.find(x => x.owner === form.owner);
      if (!payable || !(amount > 0)) return fail(L.required);
      if (amount > payable.payable) return fail(L.ownerPayError);
      setOwnerPayments([...ownerPayments, { id: uid(), owner: payable.owner, amount }]);
    } else if (entry === 'expense') {
      const amount = num('amount');
      if (!form.label || !(amount > 0)) return fail(L.required);
      setExpenses([{ id: uid(), label: form.label, amount }, ...expenses]);
    } else if (entry === 'vehicle') {
      if (!form.reg || !form.type) return fail(L.required);
      if (form.ownership === 'market' && !form.ownerName) return fail(L.required);
      setVehicles([...vehicles, {
        id: uid(), reg: form.reg.toUpperCase(), type: form.type,
        ownership: form.ownership === 'market' ? 'market' : 'own',
        ownerName: form.ownership === 'market' ? form.ownerName : undefined,
      }]);
    } else if (entry === 'party') {
      if (!form.name) return fail(L.required);
      setParties([...parties, { id: uid(), name: form.name, openingBalance: num('pending') || 0, days: num('days') || 0 }]);
    }
    setEntry(null); setEditingTripId(null); setNotice(L.saved);
  };

  const field = (key: string, label: string, type = 'text', options?: { value: string; label: string }[]) => (
    <label key={key} className="block text-sm min-w-0">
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
          className="w-full max-w-full px-3 py-2.5 rounded-lg border border-gray-300" />
      )}
    </label>
  );

  const partyOptions = parties.map(p => ({ value: p.name, label: p.name }));
  const ownVehicleOptions = vehicles
    .filter(v => v.ownership === 'own' && ['Truck', 'Tipper', 'Trailer'].includes(v.type))
    .map(v => ({ value: v.reg, label: `${v.reg} (${v.type})` }));
  const marketVehicleOptions = vehicles
    .filter(v => v.ownership === 'market')
    .map(v => ({ value: v.reg, label: `${v.reg} (${v.type})${v.ownerName ? ' — ' + v.ownerName : ''}` }));
  const machineOptions = vehicles
    .filter(v => ['JCB', 'Excavator', 'Loader', 'Crane', 'Tipper', 'Dumper', 'Mixer', 'Tanker'].includes(v.type))
    .map(v => ({ value: v.reg, label: `${v.reg} (${v.type})` }));

  const entryFields = () => {
    switch (entry) {
      case 'ownTrip': return <>
        {field('party', L.party, 'text', partyOptions)}{field('vehicle', L.vehicle, 'text', ownVehicleOptions)}
        {field('route', L.route)}{field('lr', L.lr)}
        {field('freight', L.freight + ' (₹)', 'number')}{field('cost', L.tripCost + ' (₹)', 'number')}
        {field('advance', L.advanceFromParty + ' (₹)', 'number')}</>;
      case 'marketTrip': return <>
        {field('party', L.party, 'text', partyOptions)}{field('vehicle', L.vehicle, 'text', marketVehicleOptions)}
        {field('ownerName', L.ownerName)}{field('route', L.route)}{field('lr', L.lr)}
        {field('freight', L.freight + ' (₹)', 'number')}{field('cost', L.hireAmount + ' (₹)', 'number')}
        {field('advance', L.advanceFromParty + ' (₹)', 'number')}
        {field('ownerAdvance', L.advanceToOwner + ' (₹)', 'number')}</>;
      case 'deployment': return <>
        {field('machine', L.machine, 'text', machineOptions)}{field('party', L.party, 'text', partyOptions)}
        {field('site', L.site)}{field('operator', L.operator)}
        {field('ownership', L.ownership, 'text', [{ value: 'own', label: L.own }, { value: 'market', label: L.market }])}
        {field('rateType', L.rateType, 'text', [{ value: 'hourly', label: L.hourly }, { value: 'daily', label: L.daily }, { value: 'monthly', label: L.monthly }])}
        {field('rate', L.rate, 'number')}
        {field('minGuarantee', form.rateType === 'daily' ? L.minGuaranteeDays : L.minGuarantee, 'number')}
        {field('dieselBy', L.dieselBy, 'text', [{ value: 'owner', label: L.owner }, { value: 'customer', label: L.customer }])}
        {field('shifting', L.shifting, 'number')}{field('advance', L.advanceReceived + ' (₹)', 'number')}
        {field('retention', L.retention, 'number')}</>;
      case 'logSheet': return <>
        {field('deployment', L.deployment, 'text', deployments.map(d => ({ value: d.id, label: `${d.machine_reg} — ${d.site_name}` })))}
        {field('date', L.date, 'date')}{field('hmrStart', L.hmrStart, 'number')}{field('hmrEnd', L.hmrEnd, 'number')}
        {field('idle', L.idle, 'number')}{field('breakdown', L.breakdown, 'number')}
        {field('dieselAmount', L.dieselAmount, 'number')}{field('operator', L.operator)}</>;
      case 'payment': return <>{field('party', L.party, 'text', partyOptions)}{field('amount', L.amount, 'number')}</>;
      case 'ownerPayment': return <>
        {field('owner', L.ownerName, 'text', payables.map(x => ({ value: x.owner, label: `${x.owner} — ${inr(x.payable)}` })))}
        {field('amount', L.amount, 'number')}</>;
      case 'expense': return <>{field('label', L.expenseLabel)}{field('amount', L.amount, 'number')}</>;
      case 'vehicle': return <>{field('reg', L.regNumber)}{field('type', L.vehicleType)}
        {field('ownership', L.ownership, 'text', [{ value: 'own', label: L.own }, { value: 'market', label: L.market }])}
        {form.ownership === 'market' && field('ownerName', L.ownerName)}</>;
      case 'party': return <>{field('name', L.partyName)}{field('pending', L.openingBalance, 'number')}{field('days', L.pendingDays, 'number')}</>;
      default: return null;
    }
  };

  const reminder = useMemo(() => {
    const p = parties.find(x => x.name === reminderParty);
    if (!p) return '';
    const lrs = trips.filter(x => x.party === p.name && x.lr).map(x => x.lr).join(', ');
    return L.reminderText(p.name, inr(pendingOf(p)), p.days, lrs);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reminderParty, parties, trips, partyPayments, L]);

  const copyReminder = async () => {
    try { await navigator.clipboard.writeText(reminder); }
    catch {
      const ta = document.createElement('textarea'); ta.value = reminder;
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };

  const card = (label: string, value: string, icon: React.ReactNode, note?: string) => (
    <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm">
      <div className="flex items-center gap-2 text-gray-500 text-xs font-semibold uppercase tracking-wide">{icon}{label}</div>
      <div className="mt-1 text-2xl font-bold text-gray-900">{value}</div>
      {note && <div className="mt-1 text-xs text-gray-500">{note}</div>}
    </div>
  );

  const payableSection = (
    <section className="bg-white rounded-2xl border border-gray-200 p-4">
      <div className="flex justify-between flex-wrap gap-2">
        <h2 className="font-bold text-gray-900">{L.payableToOwners}</h2>
        <span className="font-bold text-red-700">{inr(totalPayable)}</span>
      </div>
      {payables.length === 0
        ? <p className="mt-2 text-sm text-gray-500">{L.noPayable}</p>
        : <div className="mt-3 space-y-2">{payables.map(x => (
          <div key={x.owner} className="flex justify-between items-center gap-2 text-sm border border-gray-200 rounded-xl px-3 py-2">
            <span className="font-semibold text-gray-900">{x.owner}</span>
            <span className="flex items-center gap-3">
              <span className="font-bold">{inr(x.payable)}</span>
              <button onClick={() => { openEntry('ownerPayment'); setForm({ owner: x.owner }); }}
                className="px-3 py-1.5 rounded-lg bg-gray-900 text-white text-xs font-semibold">{L.payOwner}</button>
            </span>
          </div>))}</div>}
    </section>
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
        <div className="text-gray-600 mt-1">{x.vehicle} · {x.route} · {L.lr}: {x.lr}</div>
        <div className="text-gray-600">
          {L.freight}: {inr(x.freight)} · {kind === 'own' ? L.tripCost : L.hireAmount}: {inr(x.cost)} · {L.advanceFromParty}: {inr(x.advance)}
        </div>
        {kind === 'market' && (
          <div className="text-gray-600">
            {L.ownerName}: {x.ownerName} · {L.advanceToOwner}: {inr(x.ownerAdvance || 0)} · {L.balancePayable}: {inr(x.cost - (x.ownerAdvance || 0))}
          </div>
        )}
        <div className="mt-2 flex gap-2">
          <button onClick={() => editTrip(x)} className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700">
            <Pencil size={12} />{L.edit}
          </button>
          <button onClick={() => deleteTrip(x)} className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-300 text-xs font-semibold text-red-700">
            <Trash2 size={12} />{L.delete}
          </button>
        </div>
      </div>))}</div>;
  };

  const entryMenu = (
    <div className="flex flex-wrap gap-2">
      {(Object.keys(entryLabels) as EntryType[]).map(e => (
        <button key={e} onClick={() => openEntry(e)} className="px-3 py-2 rounded-lg bg-white border border-gray-300 text-sm font-medium text-gray-800 hover:border-blue-500">
          {entryLabels[e]}
        </button>
      ))}
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50 font-sans overflow-x-hidden pb-28">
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
        {error && !entry && <p className="mt-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl px-4 py-3">{error}</p>}

        <button onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen}
          className="mt-4 w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow">
          <Plus size={18} /> {L.newEntry}
        </button>
        {menuOpen && <div className="mt-3">{entryMenu}</div>}

        <div className="relative mt-5">
          <nav className="flex gap-2 overflow-x-auto pb-2 pr-8 [scrollbar-width:thin]">
            {([['dashboard', L.dashboard], ['trips', L.trips], ['machines', L.machines], ['payments', L.payments], ['pricing', L.pricing]] as const).map(([k, label]) => (
              <button key={k} onClick={() => setTab(k)}
                className={`whitespace-nowrap px-4 py-2 rounded-full text-sm font-semibold ${tab === k ? 'bg-gray-900 text-white' : 'bg-white border border-gray-300 text-gray-700'}`}>{label}</button>
            ))}
          </nav>
          <div aria-hidden="true" className="pointer-events-none absolute right-0 top-0 bottom-2 w-10 bg-gradient-to-l from-gray-50 to-transparent flex items-center justify-end text-gray-400 font-bold">›</div>
        </div>

        {tab === 'dashboard' && (
          <section className="mt-4 space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {card(L.todayTrips, String(trips.length), <Truck size={14} />)}
              {card(L.marketMargin, inr(marketMargin), <IndianRupee size={14} />)}
              {card(L.paymentPending, inr(totalPending), <Clock size={14} />, L.pendingNote)}
              {card(L.machinesOnSite, String(deployments.filter(d => d.status === 'active').length), <HardHat size={14} />)}
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              {card(L.payableToOwners, inr(totalPayable), <IndianRupee size={14} />)}
              {card(L.expensesWeek, inr(expenseTotal), <IndianRupee size={14} />, L.expensesNote)}
              {card(L.paymentsIn, inr(paymentsIn), <IndianRupee size={14} />, L.paymentsNote)}
            </div>
            {payableSection}
            <h2 className="font-bold text-gray-900">{L.ownTrips}</h2>{tripList('own')}
            <h2 className="font-bold text-gray-900">{L.marketTrips}</h2>{tripList('market')}
          </section>
        )}

        {tab === 'trips' && (
          <section className="mt-4 space-y-4">
            <h2 className="font-bold text-gray-900">{L.ownTrips}</h2>{tripList('own')}
            <h2 className="font-bold text-gray-900">{L.marketTrips}</h2>{tripList('market')}
            {payableSection}
            <h2 className="font-bold text-gray-900">{L.vehicle}</h2>
            <div className="space-y-2">{vehicles.map(v => (
              <div key={v.id} className="bg-white rounded-xl border border-gray-200 p-3 text-sm flex justify-between flex-wrap gap-2">
                <span className="font-semibold">{v.reg}</span>
                <span className="text-gray-600">{v.type} · {v.ownership === 'own' ? L.own : L.market}{v.ownerName ? ' · ' + v.ownerName : ''}</span>
              </div>))}</div>
          </section>
        )}

        {tab === 'machines' && (
          <section className="mt-4 space-y-5">
            {deployments.map(d => {
              const dLogs = logs.filter(x => x.deployment_id === d.id);
              const bill = demoBillSummary(d, dLogs);
              const unit = bill.unitLabel === 'hours' ? L.hours : bill.unitLabel === 'days' ? L.daysUnit : L.monthsUnit;
              const row = (label: string, value: string, bold = false) => (
                <div className={`flex justify-between gap-2 ${bold ? 'font-bold text-base border-t border-gray-200 pt-2' : ''}`}>
                  <span>{label}</span><span>{value}</span>
                </div>
              );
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
                          {x.accepted_hours != null && <> · {L.acceptedHours}: {x.accepted_hours}</>}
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
                        {x.status === 'disputed' && (
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <input type="number" inputMode="decimal" placeholder={L.acceptedHours}
                              value={accepted[x.id] ?? String(x.accepted_hours ?? '')}
                              onChange={e => setAccepted({ ...accepted, [x.id]: e.target.value })}
                              className="w-36 px-3 py-1.5 rounded-lg border border-gray-300 text-sm" />
                            <button onClick={() => {
                              const acc = parseFloat(accepted[x.id] ?? String(x.accepted_hours ?? ''));
                              if (isNaN(acc) || acc < 0 || acc > x.working_hours) { setError(L.required); return; }
                              setError('');
                              setLogs(logs.map(y => y.id === x.id ? { ...y, status: 'approved', accepted_hours: acc } : y));
                              setNotice(L.saved);
                            }} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold">{L.approveAccepted}</button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 bg-gray-50 rounded-xl p-4 text-sm space-y-1">
                    <div className="font-bold text-gray-900">{L.billSummary}</div>
                    {row(`${L.actual} ${unit}`, `${bill.actualUnits} ${unit}`)}
                    {bill.guarantee > 0 && row(L.guarantee, d.rate_type === 'hourly' ? `${bill.guarantee} ${L.hours} ${L.perDay}` : `${bill.guarantee} ${unit}`)}
                    {bill.guaranteeTopUp > 0 && row(L.guaranteeTopUp, `+ ${bill.guaranteeTopUp} ${unit}`)}
                    {row(`${L.billable} ${unit}`, `${bill.billableUnits} ${unit}`)}
                    {row(L.baseAmount, inr(bill.baseAmount))}
                    {row(L.shifting, inr(bill.shiftingCharge))}
                    {row(L.dieselCharge, inr(bill.dieselChargeable))}
                    {row(L.grossAmount, inr(bill.grossAmount))}
                    {row(`${L.retentionAmount} (${bill.retentionPercent}%)`, `− ${inr(bill.retentionAmount)}`)}
                    {row(L.advanceReceived, inr(bill.advanceReceived))}
                    {row(L.advanceAdjusted, `− ${inr(bill.advanceAdjusted)}`)}
                    {bill.excessAdvance > 0 && row(L.excessAdvance, inr(bill.excessAdvance))}
                    {row(L.amountDue, inr(bill.amountDue), true)}
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {tab === 'payments' && (
          <section className="mt-4 space-y-3">
            <p className="text-sm text-gray-600">{L.pendingNote}</p>
            {parties.map(p => {
              const tripBal = trips.filter(x => x.party === p.name).reduce((s, x) => s + x.freight - x.advance, 0);
              const received = partyPayments.filter(x => x.party === p.name).reduce((s, x) => s + x.amount, 0);
              return (
                <button key={p.id} onClick={() => setReminderParty(p.name)}
                  className={`w-full text-left bg-white rounded-xl border p-4 ${reminderParty === p.name ? 'border-blue-600 ring-1 ring-blue-600' : 'border-gray-200'}`}>
                  <div className="flex justify-between flex-wrap gap-2">
                    <span className="font-semibold text-gray-900">{p.name}</span>
                    <span className="font-bold text-red-700">{inr(pendingOf(p))}</span>
                  </div>
                  <div className="text-sm text-gray-600">
                    {p.days} {L.days} · {L.opening}: {inr(p.openingBalance)} · {L.tripBalances}: {inr(tripBal)}
                    {received > 0 && <> · {L.received}: − {inr(received)}</>}
                  </div>
                </button>
              );
            })}
            {payableSection}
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

      {menuOpen && (
        <div className="fixed bottom-24 right-5 z-40 w-[calc(100vw-2.5rem)] max-w-sm bg-white rounded-2xl border border-gray-200 shadow-xl p-3">
          {entryMenu}
        </div>
      )}
      <button onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen}
        className="fixed bottom-5 right-5 z-40 flex items-center gap-2 px-5 py-3.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-xl">
        <Plus size={18} /> {L.newEntry}
      </button>

      {entry && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true">
          <div className="bg-white w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-lg text-gray-900">{entryLabels[entry]}</h2>
              <button onClick={() => { setEntry(null); setEditingTripId(null); }} aria-label={L.cancel} className="p-2 rounded-lg hover:bg-gray-100"><X size={18} /></button>
            </div>
            {error && <p className="mt-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{error}</p>}
            <div className="mt-4 grid sm:grid-cols-2 gap-3">{entryFields()}</div>
            <div className="mt-5 flex gap-2">
              <button onClick={save} className="flex-1 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold">{L.save}</button>
              <button onClick={() => { setEntry(null); setEditingTripId(null); }} className="px-5 py-3 rounded-xl border border-gray-300 font-semibold text-gray-700">{L.cancel}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
