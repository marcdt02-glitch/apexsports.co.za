import React, { useState } from 'react';
import {
  Check,
  Trophy,
  Activity,
  Dumbbell,
  Brain,
  ArrowRight,
  Users,
  Video,
} from 'lucide-react';
import { ApplicationModal } from '../components/ApplicationModal';

const Services: React.FC = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalTier, setModalTier] = useState('');

  const openModal = (tier: string) => {
    setModalTier(tier);
    setIsModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-black text-white">
      {/* Hero */}
      <section className="pt-32 pb-16 px-4 text-center border-b border-neutral-900 bg-black">
        <div className="max-w-4xl mx-auto space-y-5">
          <p className="text-xs font-mono uppercase tracking-[0.28em] text-neutral-400">
            Biomechanics &middot; Sports Science &middot; Human Performance
          </p>
          <h1 className="text-4xl md:text-6xl font-black text-white tracking-tighter uppercase leading-tight">
            Performance Offers
          </h1>
          <p className="text-neutral-400 text-base md:text-lg max-w-2xl mx-auto leading-relaxed">
            Evidence-based biomechanics, objective strength profiling, remote S&amp;C on BridgeAthletic, and mental performance support built for developing and elite athletes across sports.
          </p>
        </div>
      </section>

      {/* 4 Core Offers */}
      <section className="py-20 px-4 bg-black border-b border-neutral-900">
        <div className="max-w-6xl mx-auto space-y-10">
          {/* OFFER 1: APEX MEMBERSHIP (Featured Monochrome Card) */}
          <div className="bg-neutral-950 border-2 border-white rounded-3xl p-8 md:p-10 shadow-[0_0_40px_rgba(255,255,255,0.08)]">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-7 space-y-6">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="w-11 h-11 bg-white rounded-xl flex items-center justify-center shrink-0">
                    <Trophy className="w-6 h-6 text-black" />
                  </div>
                  <span className="inline-block bg-white text-black text-[11px] font-black px-3.5 py-1.5 rounded-full uppercase tracking-widest">
                    Hockey Goalkeepers Only &bull; Limited to 5 Spots
                  </span>
                </div>

                <div>
                  <h2 className="text-3xl md:text-4xl font-black text-white uppercase tracking-tight">
                    Apex Membership
                  </h2>
                  <p className="text-neutral-400 text-sm md:text-base mt-2 leading-relaxed">
                    Our flagship, all-in-one goalkeeper performance membership combining objective quarterly testing, remote BridgeAthletic S&amp;C, mentorship, SPAT, and priority coaching rates.
                  </p>
                </div>

                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-neutral-200">
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-white shrink-0 mt-0.5" />
                    <span>Quarterly strength testing</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-white shrink-0 mt-0.5" />
                    <span>Remote S&amp;C on BridgeAthletic</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-white shrink-0 mt-0.5" />
                    <span>Quarterly remote mentorship meetings</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-white shrink-0 mt-0.5" />
                    <span>Dedicated WhatsApp group (video feedback, Q&amp;A &amp; mentorship)</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-white shrink-0 mt-0.5" />
                    <span>SPAT psychological assessment included</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-white shrink-0 mt-0.5" />
                    <span>Training Load (TL) monitoring on the app</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-white shrink-0 mt-0.5" />
                    <span>33% off coaching hours (R400/hour)</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-white shrink-0 mt-0.5" />
                    <span>25% off camps</span>
                  </li>
                </ul>
              </div>

              <div className="lg:col-span-5 bg-black border border-neutral-800 rounded-2xl p-6 sm:p-8 flex flex-col justify-between space-y-6">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-widest text-neutral-400">
                    Membership Rate
                  </p>
                  <div className="flex items-baseline gap-2 mt-2">
                    <span className="text-4xl sm:text-5xl font-black text-white">R1,750</span>
                    <span className="text-sm text-neutral-400 font-semibold">/ month</span>
                  </div>
                  <p className="text-xs font-mono text-white bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 mt-4">
                    Save 10% if paid up front (R18,900 / year vs R21,000)
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openModal('Apex Membership (R1,750/month)')}
                  className="w-full py-4 px-6 rounded-xl bg-white text-black font-black text-sm uppercase tracking-wider hover:bg-neutral-200 transition-all flex items-center justify-center gap-2"
                >
                  <span>Apply for Apex Membership</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* OFFERS 2, 3, 4: Crisp 3-Column Core Offer Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* OFFER 2: APEX LAB PACKAGE */}
            <div className="bg-neutral-950 border border-neutral-800 hover:border-neutral-600 transition-colors rounded-3xl p-7 flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-5">
                <div className="w-11 h-11 bg-neutral-900 border border-neutral-800 rounded-xl flex items-center justify-center">
                  <Video className="w-5 h-5 text-white" />
                </div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 border border-neutral-800 px-2.5 py-1 rounded-full">
                  Once-off / Yearly
                </span>
              </div>

              <h3 className="text-2xl font-black text-white uppercase tracking-tight">
                Apex Lab Package
              </h3>
              <p className="text-xs font-mono uppercase tracking-wider text-neutral-400 mt-1">
                Video Lab + Mental + SPAT
              </p>
              <p className="text-sm text-neutral-400 mt-3 leading-relaxed">
                All-in-one digital portal access for multi-sport athletes and academies focused on biomechanics review and mental performance.
              </p>

              <ul className="space-y-3 text-sm text-neutral-300 my-6 flex-grow">
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-white shrink-0 mt-0.5" />
                  <span>Private Video Lab storage &amp; frame-by-frame analyzer</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-white shrink-0 mt-0.5" />
                  <span>SPAT psychological assessment &amp; saved history</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-white shrink-0 mt-0.5" />
                  <span>Mental performance toolkit, goal setting &amp; routines</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-white shrink-0 mt-0.5" />
                  <span>Once-off or yearly all-in-one access</span>
                </li>
              </ul>

              <button
                type="button"
                onClick={() => openModal('Apex Lab Package (Video Lab + Mental + SPAT)')}
                className="w-full py-3.5 px-5 rounded-xl bg-white text-black font-bold text-xs uppercase tracking-wider hover:bg-neutral-200 transition-colors flex items-center justify-center gap-2"
              >
                <span>Enquire Now</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* OFFER 3: 12-WEEK GENERAL PROGRAM */}
            <div className="bg-neutral-950 border border-neutral-800 hover:border-neutral-600 transition-colors rounded-3xl p-7 flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-5">
                <div className="w-11 h-11 bg-neutral-900 border border-neutral-800 rounded-xl flex items-center justify-center">
                  <Dumbbell className="w-5 h-5 text-white" />
                </div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 border border-neutral-800 px-2.5 py-1 rounded-full">
                  BridgeAthletic
                </span>
              </div>

              <h3 className="text-2xl font-black text-white uppercase tracking-tight">
                12-Week General Program
              </h3>
              <div className="flex items-baseline gap-2 mt-2">
                <span className="text-3xl font-black text-white">R1,500</span>
                <span className="text-xs text-neutral-400 font-mono">once-off or R500/mo</span>
              </div>
              <p className="text-sm text-neutral-400 mt-3 leading-relaxed">
                Structured 12-week foundational strength and conditioning cycle delivered remotely on BridgeAthletic.
              </p>

              <ul className="space-y-3 text-sm text-neutral-300 my-6 flex-grow">
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-white shrink-0 mt-0.5" />
                  <span>12-week progressive training cycle</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-white shrink-0 mt-0.5" />
                  <span>Delivered remotely on BridgeAthletic</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-white shrink-0 mt-0.5" />
                  <span>Exercise video demonstrations &amp; tracking</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-white shrink-0 mt-0.5" />
                  <span>Built for multi-sport durability &amp; power</span>
                </li>
              </ul>

              <button
                type="button"
                onClick={() => openModal('12-Week General Program (R1,500 once-off / R500/mo)')}
                className="w-full py-3.5 px-5 rounded-xl bg-white text-black font-bold text-xs uppercase tracking-wider hover:bg-neutral-200 transition-colors flex items-center justify-center gap-2"
              >
                <span>Book Now</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* OFFER 4: PERFORMANCE TESTING */}
            <div className="bg-neutral-950 border border-neutral-800 hover:border-neutral-600 transition-colors rounded-3xl p-7 flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-5">
                <div className="w-11 h-11 bg-neutral-900 border border-neutral-800 rounded-xl flex items-center justify-center">
                  <Activity className="w-5 h-5 text-white" />
                </div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 border border-neutral-800 px-2.5 py-1 rounded-full">
                  VALD DynaMo
                </span>
              </div>

              <h3 className="text-2xl font-black text-white uppercase tracking-tight">
                Performance Testing
              </h3>
              <div className="flex items-baseline gap-2 mt-2">
                <span className="text-3xl font-black text-white">R1,000</span>
                <span className="text-xs text-neutral-400 font-mono">/ session</span>
              </div>
              <p className="text-sm text-neutral-400 mt-3 leading-relaxed">
                Objective strength, limb-asymmetry, and range-of-motion profiling using VALD performance technology.
              </p>

              <ul className="space-y-3 text-sm text-neutral-300 my-6 flex-grow">
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-white shrink-0 mt-0.5" />
                  <span>VALD Dynamometer strength profiling</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-white shrink-0 mt-0.5" />
                  <span>Rate of Force Development (RFD) &amp; ROM screen</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-white shrink-0 mt-0.5" />
                  <span>Limb symmetry &amp; injury-risk benchmarks</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-white shrink-0 mt-0.5" />
                  <span>Detailed athlete performance report</span>
                </li>
              </ul>

              <button
                type="button"
                onClick={() => openModal('Performance Testing (R1,000)')}
                className="w-full py-3.5 px-5 rounded-xl bg-white text-black font-bold text-xs uppercase tracking-wider hover:bg-neutral-200 transition-colors flex items-center justify-center gap-2"
              >
                <span>Book Now</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Coaching, Mentorship & Academy B2B */}
      <section className="py-20 px-4 bg-[#0a0a0a] border-b border-neutral-900">
        <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="bg-black border border-neutral-800 rounded-3xl p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="w-11 h-11 bg-neutral-900 border border-neutral-800 rounded-xl flex items-center justify-center">
                <Brain className="w-5 h-5 text-white" />
              </div>
              <h3 className="text-2xl font-black text-white uppercase tracking-tight">
                1-on-1 Coaching &amp; Mentorship
              </h3>
              <p className="text-sm text-neutral-400 leading-relaxed">
                Dedicated 5-hour (R2,500), 10-hour (R4,500), and 25-hour (R9,000) technical coaching packs, plus standalone remote mentorship (R500/month or R5,000/year).
              </p>
            </div>
            <button
              type="button"
              onClick={() => openModal('1-on-1 Coaching or Mentorship')}
              className="w-full py-3.5 px-5 rounded-xl bg-neutral-900 border border-neutral-700 text-white font-bold text-xs uppercase tracking-wider hover:bg-white hover:text-black transition-colors flex items-center justify-center gap-2"
            >
              <span>Enquire for Coaching</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="bg-black border border-neutral-800 rounded-3xl p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="w-11 h-11 bg-neutral-900 border border-neutral-800 rounded-xl flex items-center justify-center">
                <Users className="w-5 h-5 text-white" />
              </div>
              <h3 className="text-2xl font-black text-white uppercase tracking-tight">
                Schools, Teams &amp; Academies
              </h3>
              <p className="text-sm text-neutral-400 leading-relaxed">
                Custom B2B sports science, biomechanical screening, SPAT squad profiling, and private Video Lab deployments for schools, clubs, and high-performance academies across hockey, golf, padel, and cricket.
              </p>
            </div>
            <a
              href="mailto:performance@apexsports.co.za?subject=Academy%20%26%20Team%20Performance%20Inquiry"
              className="w-full py-3.5 px-5 rounded-xl bg-neutral-900 border border-neutral-700 text-white font-bold text-xs uppercase tracking-wider hover:bg-white hover:text-black transition-colors flex items-center justify-center gap-2"
            >
              <span>Enquire for Team Rates</span>
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </section>

      {/* Modal */}
      <ApplicationModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        tierName={modalTier}
      />
    </div>
  );
};

export default Services;
