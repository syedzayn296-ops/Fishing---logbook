import React, { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Download, LockKeyhole, ShieldCheck, Users } from 'lucide-react';

const STORAGE_KEY = 'tidecast_pilot_registrations_v1';
const PIN_KEY = 'tidecast_pilot_admin_pin_hash_v1';

type FishingStyle = 'Rock & surf' | 'Offshore / boat' | 'Estuary' | 'Freshwater' | 'Spearfishing' | 'Other';

interface PilotRegistrationEntry {
  id: string;
  createdAt: string;
  fullName: string;
  mobile: string;
  email: string;
  fishingStyles: FishingStyle[];
  fishingArea: string;
  preferredContact: 'WhatsApp' | 'Email' | 'Either';
  notes: string;
  contactConsent: true;
}

const FISHING_STYLES: FishingStyle[] = [
  'Rock & surf', 'Offshore / boat', 'Estuary', 'Freshwater', 'Spearfishing', 'Other',
];

function readRegistrations(): PilotRegistrationEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is PilotRegistrationEntry =>
      !!entry && typeof entry === 'object' &&
      typeof entry.id === 'string' && typeof entry.fullName === 'string' &&
      typeof entry.mobile === 'string' && Array.isArray(entry.fishingStyles) &&
      typeof entry.createdAt === 'string'
    );
  } catch {
    return [];
  }
}

function csvCell(value: string): string {
  return '"' + value.replace(/"/g, '""') + '"';
}

function downloadFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function hashPin(pin: string): Promise<string> {
  const bytes = new TextEncoder().encode(pin);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export const PilotRegistration: React.FC = () => {
  const [registrations, setRegistrations] = useState<PilotRegistrationEntry[]>(readRegistrations);
  const [view, setView] = useState<'intro' | 'form' | 'success' | 'admin'>('intro');
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [form, setForm] = useState({
    fullName: '', mobile: '', email: '', fishingStyles: [] as FishingStyle[],
    fishingArea: '', preferredContact: 'WhatsApp' as 'WhatsApp' | 'Email' | 'Either',
    notes: '', contactConsent: false,
  });

  const registrationCount = registrations.length;
  const isFull = registrationCount >= 15;
  const canSubmit = form.fullName.trim().length >= 2 &&
    form.mobile.replace(/\\D/g, '').length >= 7 &&
    form.fishingStyles.length > 0 &&
    form.contactConsent &&
    (form.preferredContact !== 'Email' || form.email.trim().length > 0);

  const sortedRegistrations = useMemo(
    () => [...registrations].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [registrations],
  );

  const updateForm = <K extends keyof typeof form>(field: K, value: typeof form[K]) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const toggleStyle = (style: FishingStyle) => {
    setForm((current) => ({
      ...current,
      fishingStyles: current.fishingStyles.includes(style)
        ? current.fishingStyles.filter((item) => item !== style)
        : [...current.fishingStyles, style],
    }));
  };

  const submitRegistration = (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSubmit || isFull) return;

    const entry: PilotRegistrationEntry = {
      id: typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `pilot-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      createdAt: new Date().toISOString(),
      fullName: form.fullName.trim(),
      mobile: form.mobile.trim(),
      email: form.email.trim(),
      fishingStyles: form.fishingStyles,
      fishingArea: form.fishingArea.trim(),
      preferredContact: form.preferredContact,
      notes: form.notes.trim(),
      contactConsent: true,
    };

    try {
      const next = [...registrations, entry];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setRegistrations(next);
      setForm({
        fullName: '', mobile: '', email: '', fishingStyles: [],
        fishingArea: '', preferredContact: 'WhatsApp', notes: '', contactConsent: false,
      });
      setStorageError(false);
      setView('success');
    } catch {
      setStorageError(true);
    }
  };

  const beginNextRegistration = () => {
    setForm({
      fullName: '', mobile: '', email: '', fishingStyles: [],
      fishingArea: '', preferredContact: 'WhatsApp', notes: '', contactConsent: false,
    });
    setView('intro');
  };

  const openAdmin = async () => {
    const existingHash = localStorage.getItem(PIN_KEY);
    if (!existingHash) {
      const first = window.prompt('Create a 6-digit organiser PIN. This is a basic privacy screen for the local registration station, not encryption.');
      if (!first) return;
      if (!/^\\d{6}$/.test(first)) {
        window.alert('Please choose exactly 6 digits.');
        return;
      }
      const second = window.prompt('Enter the same 6-digit PIN again.');
      if (first !== second) {
        window.alert('The PINs did not match. No PIN was saved.');
        return;
      }
      localStorage.setItem(PIN_KEY, await hashPin(first));
      setAdminUnlocked(true);
      setView('admin');
      return;
    }

    const entered = window.prompt('Enter the 6-digit organiser PIN to view pilot registrations.');
    if (!entered) return;
    if (await hashPin(entered) !== existingHash) {
      window.alert('Incorrect PIN.');
      return;
    }
    setAdminUnlocked(true);
    setView('admin');
  };

  const deleteRegistration = (id: string) => {
    const entry = registrations.find((item) => item.id === id);
    if (!entry || !window.confirm(`Remove the registration for ${entry.fullName}? This cannot be undone.`)) return;
    try {
      const next = registrations.filter((item) => item.id !== id);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setRegistrations(next);
    } catch {
      window.alert('The registration could not be removed from this browser.');
    }
  };

  const exportCsv = () => {
    const headers = ['Registered at', 'Full name', 'Mobile / WhatsApp', 'Email', 'Fishing styles', 'Fishing area', 'Preferred contact', 'Notes', 'Contact consent'];
    const rows = sortedRegistrations.map((entry) => [
      entry.createdAt, entry.fullName, entry.mobile, entry.email,
      entry.fishingStyles.join('; '), entry.fishingArea, entry.preferredContact,
      entry.notes, 'Yes',
    ]);
    const csv = [headers, ...rows].map((row) => row.map((value) => csvCell(String(value ?? ''))).join(',')).join('\\r\\n');
    downloadFile(`tidecast-pilot-registrations-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8');
  };

  const exportJsonBackup = () => {
    const backup = {
      format: 'tidecast-pilot-registration-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      registrations: sortedRegistrations,
    };
    downloadFile(`tidecast-pilot-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(backup, null, 2), 'application/json');
  };

  const returnToIntro = () => {
    setAdminUnlocked(false);
    setView('intro');
  };

  return (
    <section className="max-w-4xl mx-auto space-y-5 animate-in fade-in duration-200">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center">
          <Users className="w-5 h-5 text-cyan-300" />
        </div>
        <div>
          <p className="text-xs uppercase tracking-widest font-bold text-cyan-400">TideCast SA</p>
          <h2 className="text-2xl font-bold text-white">Founding Anglers Pilot</h2>
        </div>
      </div>

      {view === 'intro' && (
        <div className="bg-slate-900/80 border border-slate-700 rounded-2xl p-6 sm:p-8 space-y-5">
          <div>
            <p className="text-sm text-cyan-300 font-semibold">14-day pilot programme · Free to join</p>
            <h3 className="text-xl sm:text-2xl font-bold text-white mt-2">Help shape your personal fishing companion.</h3>
            <p className="text-slate-300 mt-3 leading-relaxed">We're inviting a small group of South African anglers to try TideCast, use it on real fishing trips and give honest feedback about what works, what doesn't and what would make it more useful.</p>
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-slate-800/70 p-4"><p className="text-2xl font-bold text-white">{registrationCount}<span className="text-slate-500 text-base"> / 15</span></p><p className="text-xs text-slate-400 mt-1">Registrations captured on this PC</p></div>
            <div className="rounded-xl bg-slate-800/70 p-4"><p className="text-lg font-bold text-white">14 days</p><p className="text-xs text-slate-400 mt-1">Initial testing period</p></div>
            <div className="rounded-xl bg-slate-800/70 p-4"><p className="text-lg font-bold text-white">Your feedback</p><p className="text-xs text-slate-400 mt-1">Helps guide what we improve</p></div>
          </div>
          {isFull ? (
            <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-4 text-amber-200 text-sm">The initial 15 registration places have been filled. Please speak to the TideCast organiser.</div>
          ) : (
            <button onClick={() => setView('form')} className="w-full sm:w-auto rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold px-6 py-3 transition">Register for the pilot</button>
          )}
          <div className="border-t border-slate-800 pt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-xs text-slate-500 max-w-xl">Registration details are saved only in this browser on the organiser's PC. They are not uploaded or shared automatically. The organiser will use them to contact you about this pilot.</p>
            <button onClick={openAdmin} className="inline-flex items-center gap-2 text-xs text-slate-400 hover:text-cyan-300 transition"><LockKeyhole className="w-3.5 h-3.5" /> Organiser: view / export</button>
          </div>
        </div>
      )}

      {view === 'form' && (
        <form onSubmit={submitRegistration} className="bg-slate-900/80 border border-slate-700 rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div><p className="text-xs uppercase tracking-wider text-cyan-400 font-bold">Pilot registration</p><h3 className="text-xl font-bold text-white mt-1">Your details</h3></div>
            <button type="button" onClick={() => setView('intro')} className="text-sm text-slate-400 hover:text-white">Cancel</button>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block"><span className="text-sm text-slate-300">Full name *</span><input required minLength={2} autoComplete="name" value={form.fullName} onChange={(e) => updateForm('fullName', e.target.value)} className="mt-1.5 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2.5 text-white focus:border-cyan-500 focus:outline-none" placeholder="Your name" /></label>
            <label className="block"><span className="text-sm text-slate-300">Mobile / WhatsApp number *</span><input required type="tel" autoComplete="tel" value={form.mobile} onChange={(e) => updateForm('mobile', e.target.value)} className="mt-1.5 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2.5 text-white focus:border-cyan-500 focus:outline-none" placeholder="+27 ..." /></label>
            <label className="block"><span className="text-sm text-slate-300">Email address <span className="text-slate-500">(optional)</span></span><input type="email" autoComplete="email" value={form.email} onChange={(e) => updateForm('email', e.target.value)} className="mt-1.5 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2.5 text-white focus:border-cyan-500 focus:outline-none" placeholder="you@example.com" /></label>
            <label className="block"><span className="text-sm text-slate-300">Main fishing area <span className="text-slate-500">(optional)</span></span><input value={form.fishingArea} onChange={(e) => updateForm('fishingArea', e.target.value)} className="mt-1.5 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2.5 text-white focus:border-cyan-500 focus:outline-none" placeholder="Town / coastline / province" /></label>
          </div>

          <fieldset><legend className="text-sm text-slate-300 mb-2">What type of fishing do you do? * <span className="text-slate-500">(choose all that apply)</span></legend><div className="grid grid-cols-2 sm:grid-cols-3 gap-2">{FISHING_STYLES.map((style) => <label key={style} className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm cursor-pointer transition ${form.fishingStyles.includes(style) ? 'border-cyan-500/60 bg-cyan-950/30 text-cyan-200' : 'border-slate-700 bg-slate-950 text-slate-300'}`}><input type="checkbox" checked={form.fishingStyles.includes(style)} onChange={() => toggleStyle(style)} className="accent-cyan-400" />{style}</label>)}</div></fieldset>

          <label className="block max-w-sm"><span className="text-sm text-slate-300">Preferred way for us to contact you</span><select value={form.preferredContact} onChange={(e) => updateForm('preferredContact', e.target.value as typeof form.preferredContact)} className="mt-1.5 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2.5 text-white focus:border-cyan-500 focus:outline-none"><option>WhatsApp</option><option>Email</option><option>Either</option></select></label>
          <label className="block"><span className="text-sm text-slate-300">Anything you'd particularly like TideCast to help you with? <span className="text-slate-500">(optional)</span></span><textarea rows={3} value={form.notes} onChange={(e) => updateForm('notes', e.target.value)} className="mt-1.5 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2.5 text-white focus:border-cyan-500 focus:outline-none" placeholder="Optional comments" /></label>

          <label className="flex items-start gap-3 rounded-xl border border-slate-700 bg-slate-950/70 p-4"><input type="checkbox" checked={form.contactConsent} onChange={(e) => updateForm('contactConsent', e.target.checked)} className="mt-1 accent-cyan-400" /><span className="text-sm text-slate-300">I agree that the TideCast organiser may use these details to contact me about the 14-day pilot, invitations and pilot feedback. My details will not be added to unrelated marketing lists. *</span></label>

          {storageError && <p role="alert" className="text-sm text-rose-300">This registration could not be saved in the browser. Please tell the organiser; do not submit the form again until they check the saved list.</p>}
          <div className="flex flex-col sm:flex-row gap-3"><button type="submit" disabled={!canSubmit} className="rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-bold px-6 py-3 transition">Submit registration</button><button type="button" onClick={() => setView('intro')} className="rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-800 px-6 py-3 transition">Back</button></div>
        </form>
      )}

      {view === 'success' && (
        <div className="bg-slate-900/80 border border-emerald-500/30 rounded-2xl p-8 text-center space-y-4">
          <CheckCircle2 className="w-14 h-14 text-emerald-400 mx-auto" />
          <h3 className="text-2xl font-bold text-white">Registration captured</h3>
          <p className="text-slate-300">Your details have been saved for the TideCast pilot.</p>
          <p className="text-sm text-slate-400">The organiser will contact you with the pilot access link and next steps.</p>
          <button onClick={beginNextRegistration} className="rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold px-6 py-3 transition">Finish / register next angler</button>
        </div>
      )}

      {view === 'admin' && adminUnlocked && (
        <div className="bg-slate-900/80 border border-slate-700 rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"><div><p className="text-xs uppercase tracking-wider text-cyan-400 font-bold">Organiser area</p><h3 className="text-xl font-bold text-white">Pilot registrations ({registrationCount})</h3></div><button onClick={returnToIntro} className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft className="w-4 h-4" /> Lock / return</button></div>
          <div className="flex flex-wrap gap-3"><button onClick={exportCsv} disabled={registrationCount === 0} className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 font-bold px-4 py-2.5 text-sm"><Download className="w-4 h-4" /> Export spreadsheet (CSV)</button><button onClick={exportJsonBackup} disabled={registrationCount === 0} className="inline-flex items-center gap-2 rounded-lg border border-slate-600 hover:bg-slate-800 text-slate-200 px-4 py-2.5 text-sm"><ShieldCheck className="w-4 h-4" /> Download JSON backup</button></div>
          <p className="text-xs text-amber-200/80">These records exist only in this browser on this PC. Export the CSV for your contact list and keep the JSON backup somewhere safe before clearing browser data.</p>
          {registrationCount === 0 ? <p className="text-sm text-slate-400">No registrations have been captured yet.</p> : <div className="overflow-x-auto rounded-lg border border-slate-700"><table className="min-w-full text-sm"><thead className="bg-slate-800 text-slate-300"><tr>{['Name', 'Mobile', 'Email', 'Fishing style', 'Area', 'Contact', ''].map((heading) => <th key={heading} className="text-left px-3 py-2 font-semibold whitespace-nowrap">{heading}</th>)}</tr></thead><tbody>{sortedRegistrations.map((entry) => <tr key={entry.id} className="border-t border-slate-800"><td className="px-3 py-2 text-white whitespace-nowrap">{entry.fullName}</td><td className="px-3 py-2 text-slate-300 whitespace-nowrap">{entry.mobile}</td><td className="px-3 py-2 text-slate-300">{entry.email || '—'}</td><td className="px-3 py-2 text-slate-300">{entry.fishingStyles.join(', ')}</td><td className="px-3 py-2 text-slate-300">{entry.fishingArea || '—'}</td><td className="px-3 py-2 text-slate-300 whitespace-nowrap">{entry.preferredContact}</td><td className="px-3 py-2"><button onClick={() => deleteRegistration(entry.id)} className="text-xs text-rose-300 hover:text-rose-200 whitespace-nowrap">Remove</button></td></tr>)}</tbody></table></div>}
        </div>
      )}
    </section>
  );
};
