import React from 'react';
import { Link } from 'react-router-dom';
import { Shield, Lock, Server, Video, Mail, ArrowLeft, UserCheck } from 'lucide-react';
import { ApexLogo } from '../components/ApexLogo';

const Privacy: React.FC = () => {
  return (
    <div className="min-h-screen bg-black text-white">
      {/* Minimal Monochrome Header */}
      <header className="border-b border-neutral-800 bg-black/95 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
          <Link to="/portal" className="inline-flex items-center gap-2.5 text-neutral-300 hover:text-white transition-colors text-xs font-mono uppercase tracking-widest">
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Portal</span>
          </Link>
          <div className="flex items-center gap-2">
            <ApexLogo className="w-5 h-5 text-white" />
            <span className="text-xs font-mono uppercase tracking-[0.22em] text-neutral-400">
              Apex Sports
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
        {/* Title */}
        <div className="space-y-3 border-b border-neutral-800 pb-8">
          <p className="text-[11px] font-mono uppercase tracking-[0.28em] text-neutral-500">
            POPIA Compliance &amp; Data Protection
          </p>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
            Privacy &amp; Data Policy
          </h1>
          <p className="text-sm text-neutral-400 leading-relaxed max-w-2xl">
            Apex Sports South Africa processes athlete personal, psychological, and biomechanical performance data strictly in accordance with the Protection of Personal Information Act (POPIA).
          </p>
        </div>

        {/* Sections */}
        <div className="space-y-5">
          <section className="bg-neutral-950 border border-neutral-800 rounded-2xl p-6 space-y-3">
            <div className="flex items-center gap-3">
              <Server className="w-5 h-5 text-white shrink-0" />
              <h2 className="text-base font-bold uppercase tracking-wider text-white">
                1. Data Storage &amp; Security
              </h2>
            </div>
            <p className="text-sm text-neutral-300 leading-relaxed">
              All athlete profiles, SPAT mental performance assessments, and portal records are hosted on{' '}
              <span className="text-white font-semibold">Supabase (eu-west-1)</span> with TLS encryption in transit and AES-256 encryption at rest. Database Row-Level Security (RLS) ensures each athlete can only access their own records.
            </p>
            <p className="text-sm text-neutral-400 leading-relaxed">
              We never sell, rent, or share athlete personal or performance data with third-party advertisers or external brokers.
            </p>
          </section>

          <section className="bg-neutral-950 border border-neutral-800 rounded-2xl p-6 space-y-3">
            <div className="flex items-center gap-3">
              <Video className="w-5 h-5 text-white shrink-0" />
              <h2 className="text-base font-bold uppercase tracking-wider text-white">
                2. Video Lab Privacy
              </h2>
            </div>
            <p className="text-sm text-neutral-300 leading-relaxed">
              Video footage uploaded for biomechanical or markerless screening analysis is stored in a{' '}
              <span className="text-white font-semibold">private Supabase Storage bucket</span> isolated by athlete user ID. Videos are never given public URLs.
            </p>
            <ul className="list-disc list-inside text-sm text-neutral-400 space-y-1.5 pl-1">
              <li>Playback inside the portal uses temporary, expiring <span className="text-neutral-200">signed URLs</span> (1-hour lifetime).</li>
              <li>Video storage requires explicit athlete (and guardian, if under 18) consent.</li>
              <li>You may permanently delete any uploaded video at any time inside Video Lab, which removes both the stored video file and its database record.</li>
            </ul>
          </section>

          <section className="bg-neutral-950 border border-neutral-800 rounded-2xl p-6 space-y-3">
            <div className="flex items-center gap-3">
              <UserCheck className="w-5 h-5 text-white shrink-0" />
              <h2 className="text-base font-bold uppercase tracking-wider text-white">
                3. Minors &amp; Guardian Consent
              </h2>
            </div>
            <p className="text-sm text-neutral-300 leading-relaxed">
              For athletes under the age of 18, verifiable parent or legal guardian permission (including guardian full name and email address) is required before creating a profile, recording assessments, or uploading video footage.
            </p>
          </section>

          <section className="bg-neutral-950 border border-neutral-800 rounded-2xl p-6 space-y-3">
            <div className="flex items-center gap-3">
              <Shield className="w-5 h-5 text-white shrink-0" />
              <h2 className="text-base font-bold uppercase tracking-wider text-white">
                4. Your POPIA Rights
              </h2>
            </div>
            <p className="text-sm text-neutral-300 leading-relaxed">
              Under POPIA, athletes and parents/guardians have the right at any time to:
            </p>
            <ul className="list-disc list-inside text-sm text-neutral-400 space-y-1.5 pl-1">
              <li>Request a full copy of the personal and performance data we hold.</li>
              <li>Request correction of inaccurate or outdated athlete details.</li>
              <li>Withdraw consent for coaching data or video analysis processing.</li>
              <li>Request permanent deletion of your account, assessments, and stored videos.</li>
            </ul>
          </section>

          <section className="bg-neutral-950 border border-neutral-800 rounded-2xl p-6 space-y-3">
            <div className="flex items-center gap-3">
              <Lock className="w-5 h-5 text-white shrink-0" />
              <h2 className="text-base font-bold uppercase tracking-wider text-white">
                5. Information Officer &amp; Contact
              </h2>
            </div>
            <p className="text-sm text-neutral-400 leading-relaxed">
              To exercise your POPIA access, correction, or deletion rights, or for any privacy questions, contact Apex Sports South Africa:
            </p>
            <div className="pt-1 space-y-2 text-sm">
              <a
                href="mailto:admin@apexsports.co.za?subject=POPIA%20Data%20Request"
                className="inline-flex items-center gap-2.5 text-white font-semibold hover:underline underline-offset-4"
              >
                <Mail className="w-4 h-4 text-neutral-400" />
                admin@apexsports.co.za
              </a>
              <p className="text-xs font-mono uppercase tracking-wider text-neutral-500">
                Apex Sports South Africa &middot; Stellenbosch, Western Cape
              </p>
            </div>
          </section>
        </div>

        <footer className="pt-4 text-center text-[11px] font-mono uppercase tracking-widest text-neutral-600">
          Apex Sports &middot; apexsports.co.za
        </footer>
      </main>
    </div>
  );
};

export default Privacy;
