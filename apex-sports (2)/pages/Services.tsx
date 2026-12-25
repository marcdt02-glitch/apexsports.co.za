import React, { useState } from 'react';
import { Check, Star, Zap, Shield, Trophy, Activity, ArrowRight, ExternalLink, ChevronRight, Users, Brain, Dumbbell } from 'lucide-react';
import { ApplicationModal } from '../components/ApplicationModal';

const Services: React.FC = () => {
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalTier, setModalTier] = useState('');

    return (
        <div className="min-h-screen bg-black">
            {/* Hero Section (Video Header) */}
            <div className="pt-32 pb-16 px-4 text-center border-b border-neutral-900 bg-black">
                <div className="max-w-5xl mx-auto space-y-10">
                    {/* Text Overlay */}
                    <div className="space-y-6">
                        <h1 className="text-4xl md:text-6xl font-black text-white tracking-tighter uppercase leading-tight">
                            THE JOURNEY TO ELITE <span className="text-red-600">STARTS HERE.</span>
                        </h1>
                        <p className="text-gray-400 text-lg md:text-xl font-medium max-w-2xl mx-auto">
                            Raising the floor. Smashing the ceiling. Welcome to the Apex Services Hub.
                        </p>
                    </div>

                    {/* CTA Buttons - REMOVED as per user request */}
                </div>
            </div>

            {/* SECTION 1: THE APEX MEMBERSHIP (Black) */}
            <div className="py-24 px-4 bg-black border-b border-neutral-900">
                <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
                    <div className="space-y-8">
                        <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center">
                            <Trophy className="w-8 h-8 text-black" />
                        </div>
                        <div>
                            <h2 className="text-4xl md:text-5xl font-black text-white uppercase italic tracking-wide mb-3">
                                Apex Membership
                            </h2>
                            <span className="inline-block bg-white text-black text-xs font-black px-3.5 py-1.5 rounded-full uppercase tracking-widest">
                                Hockey Goalkeepers Only &bull; Limited to 5 Spots
                            </span>
                        </div>
                        <p className="text-gray-400 text-lg leading-relaxed">
                            Built exclusively for committed hockey goalkeepers. Combining quarterly strength testing, remote S&amp;C on BridgeAthletic, psychological profiling, mentorship, and priority coaching discounts in one complete ecosystem.
                        </p>
                        <ul className="space-y-3.5 text-gray-300">
                            <li className="flex items-start gap-3.5">
                                <Check className="w-5 h-5 text-white flex-shrink-0 mt-0.5" />
                                <span><strong className="text-white">Quarterly strength testing</strong></span>
                            </li>
                            <li className="flex items-start gap-3.5">
                                <Check className="w-5 h-5 text-white flex-shrink-0 mt-0.5" />
                                <span><strong className="text-white">Remote Strength &amp; Conditioning</strong> on BridgeAthletic</span>
                            </li>
                            <li className="flex items-start gap-3.5">
                                <Check className="w-5 h-5 text-white flex-shrink-0 mt-0.5" />
                                <span><strong className="text-white">Quarterly remote mentorship meetings</strong></span>
                            </li>
                            <li className="flex items-start gap-3.5">
                                <Check className="w-5 h-5 text-white flex-shrink-0 mt-0.5" />
                                <span><strong className="text-white">Dedicated WhatsApp group</strong> (video feedback, questions, queries &amp; mentorship)</span>
                            </li>
                            <li className="flex items-start gap-3.5">
                                <Check className="w-5 h-5 text-white flex-shrink-0 mt-0.5" />
                                <span><strong className="text-white">SPAT psychological assessment</strong> included</span>
                            </li>
                            <li className="flex items-start gap-3.5">
                                <Check className="w-5 h-5 text-white flex-shrink-0 mt-0.5" />
                                <span><strong className="text-white">Training Load (TL) monitoring</strong> on the app</span>
                            </li>
                            <li className="flex items-start gap-3.5">
                                <Check className="w-5 h-5 text-white flex-shrink-0 mt-0.5" />
                                <span><strong className="text-white">33% off coaching hours</strong> (R400/hour)</span>
                            </li>
                            <li className="flex items-start gap-3.5">
                                <Check className="w-5 h-5 text-white flex-shrink-0 mt-0.5" />
                                <span><strong className="text-white">25% off camps</strong></span>
                            </li>
                        </ul>
                    </div>

                    <div className="bg-neutral-900/60 p-8 rounded-3xl border border-neutral-800 space-y-6 relative overflow-hidden">
                        {/* Scarcity Badge */}
                        <div className="inline-block bg-white text-black text-[11px] font-black px-3.5 py-1.5 rounded-full uppercase tracking-widest">
                            Hockey Goalkeepers Only &bull; Limited to 5 Spots
                        </div>

                        <div className="space-y-4">
                            {/* Monthly Option - VETTING PATH */}
                            <button
                                onClick={() => { setModalTier("Apex Membership (Monthly - R1,750/mo)"); setIsModalOpen(true); }}
                                className="w-full flex items-center justify-between bg-white text-black font-black text-lg py-6 px-8 rounded-xl hover:bg-gray-200 transition-all hover:scale-[1.02] group shadow-xl shadow-white/5"
                            >
                                <span>Monthly Subscription</span>
                                <div className="text-right">
                                    <span className="block text-2xl font-black">R1,750</span>
                                    <span className="text-xs text-neutral-600 font-semibold">/ month</span>
                                </div>
                            </button>

                            {/* Upfront Option (Save 10%) - VETTING PATH */}
                            <button
                                onClick={() => { setModalTier("Apex Membership (Upfront - Save 10%)"); setIsModalOpen(true); }}
                                className="w-full block bg-neutral-950 text-white p-6 rounded-xl hover:bg-neutral-800 transition-all hover:scale-[1.02] group border border-neutral-700 relative overflow-hidden text-left"
                            >
                                <div className="flex justify-between items-start mb-4">
                                    <div>
                                        <span className="text-xl font-black text-white">Pay Up Front</span>
                                        <div className="flex items-center gap-2 mt-1">
                                            <span className="text-neutral-500 line-through text-sm font-bold">R21,000</span>
                                            <span className="text-white bg-neutral-800 border border-neutral-600 px-2 py-0.5 rounded text-xs font-bold uppercase tracking-wider">Save 10%</span>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <span className="block text-3xl font-black text-white">R18,900</span>
                                        <span className="text-xs text-gray-400">12 Months Upfront</span>
                                    </div>
                                </div>

                                <div className="flex justify-between items-center pt-3 border-t border-neutral-800">
                                    <span className="text-xs text-gray-300 font-semibold">Save 10% if paid up front</span>
                                    <span className="text-black font-bold bg-white px-3 py-1 rounded text-xs uppercase">Apply Now</span>
                                </div>
                            </button>
                        </div>
                        <p className="text-center text-gray-400 text-xs mt-2">
                            Save 10% if paid up front &middot; Remote S&amp;C delivered via BridgeAthletic.
                        </p>
                    </div>
                </div>
            </div>

            {/* SECTION 2: S&C & TESTING (Dark Charcoal) */}
            <div className="py-24 px-4 bg-[#0a0a0a] border-b border-neutral-900">
                <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-16 items-center lg:flex-row-reverse">
                    <div className="order-2 lg:order-1 bg-black/50 p-8 rounded-3xl border border-neutral-800 space-y-6">
                        <div className="space-y-6">
                            {/* Option A */}
                            <div className="bg-neutral-900 p-6 rounded-xl border border-neutral-800">
                                <h3 className="text-white font-bold mb-1 flex items-center gap-2 text-lg">
                                    <Zap className="text-white" /> 12-Week General Program
                                </h3>
                                <p className="text-xs text-gray-400 mb-4">Delivered on BridgeAthletic</p>
                                <div className="grid grid-cols-2 gap-4">
                                    <button onClick={() => { setModalTier("General S&C (Once-off)"); setIsModalOpen(true); }} className="bg-black hover:bg-neutral-800 text-center py-3 rounded-lg text-sm text-gray-300 transition-colors border border-neutral-700">
                                        Once-off: <strong className="text-white block text-lg">R1,500</strong>
                                    </button>
                                    <button onClick={() => { setModalTier("General S&C (Monthly)"); setIsModalOpen(true); }} className="bg-black hover:bg-neutral-800 text-center py-3 rounded-lg text-sm text-gray-300 transition-colors border border-neutral-700">
                                        Monthly: <strong className="text-white block text-lg">R500</strong>
                                    </button>
                                </div>
                            </div>

                            {/* Option B - VETTING PATH */}
                            <div className="bg-neutral-900 p-6 rounded-xl border border-neutral-800">
                                <h3 className="text-white font-bold mb-4 flex items-center gap-2 text-lg">
                                    <Shield className="text-blue-500" /> 12-Week Specific Program
                                </h3>
                                <div className="grid grid-cols-2 gap-4">
                                    <button onClick={() => { setModalTier("12-Week Specific (Annual)"); setIsModalOpen(true); }} className="bg-black hover:bg-neutral-800 text-center py-3 rounded-lg text-sm text-gray-300 transition-colors border border-neutral-700">
                                        Annual: <strong className="text-white block text-lg">R15,000</strong>
                                    </button>
                                    <button onClick={() => { setModalTier("12-Week Specific (Monthly)"); setIsModalOpen(true); }} className="bg-black hover:bg-neutral-800 text-center py-3 rounded-lg text-sm text-gray-300 transition-colors border border-neutral-700">
                                        Monthly: <strong className="text-white block text-lg">R1,500</strong>
                                    </button>
                                </div>
                            </div>

                            {/* Option C - VETTING PATH (TESTING) */}
                            <div className="bg-neutral-900 p-6 rounded-xl border border-neutral-800">
                                <h3 className="text-white font-bold mb-4 flex items-center gap-2 text-lg">
                                    <Activity className="text-red-500" /> VALD Performance Testing
                                </h3>
                                <button onClick={() => { setModalTier("VALD Performance Testing"); setIsModalOpen(true); }} className="block w-full bg-white hover:bg-gray-200 text-black text-center py-3 rounded-lg font-bold transition-colors">
                                    Book Dynamo Protocol: R1,000
                                </button>
                                <p className="text-center text-xs text-gray-500 mt-3 font-medium">
                                    Subject to availability—Application required.
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="order-1 lg:order-2 space-y-8">
                        <div className="w-16 h-16 bg-neutral-900 rounded-2xl flex items-center justify-center border border-neutral-800">
                            <Dumbbell className="w-8 h-8 text-white" />
                        </div>
                        <div>
                            <h2 className="text-4xl md:text-5xl font-black text-white uppercase italic tracking-wide mb-2">
                                S&C + Testing
                            </h2>
                            <span className="inline-block bg-neutral-800 text-gray-400 text-xs font-bold px-3 py-1 rounded-full uppercase tracking-widest border border-neutral-700">Data-Driven Training</span>
                        </div>
                        <p className="text-gray-400 text-lg leading-relaxed">
                            Stop guessing. Targeted 12-week blocks designed to increase force output, durability, and match readiness. All programs are validated by objective data measurement through our VALD performance systems.
                        </p>
                        <ul className="space-y-4 text-gray-300">
                            <li className="flex items-start gap-4">
                                <ChevronRight className="w-6 h-6 text-white flex-shrink-0" />
                                <span><strong className="text-white">12-Week General Program:</strong> Solid foundation for developing athletes, delivered via BridgeAthletic.</span>
                            </li>
                            <li className="flex items-start gap-4">
                                <ChevronRight className="w-6 h-6 text-blue-500 flex-shrink-0" />
                                <span><strong className="text-white">Specific Program:</strong> Tailored to position and injury history.</span>
                            </li>
                            <li className="flex items-start gap-4">
                                <ChevronRight className="w-6 h-6 text-blue-500 flex-shrink-0" />
                                <span><strong className="text-white">Dynamo Testing:</strong> Dynamometry profiling.</span>
                            </li>
                        </ul>
                    </div>
                </div>
            </div>

            {/* SECTION 3: TECHNICAL COACHING (Black) */}
            <div className="py-24 px-4 bg-black border-b border-neutral-900">
                <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
                    <div className="space-y-8">
                        <div className="w-16 h-16 bg-neutral-800 rounded-2xl flex items-center justify-center">
                            <Star className="w-8 h-8 text-white" />
                        </div>
                        <div>
                            <h2 className="text-4xl md:text-5xl font-black text-white uppercase italic tracking-wide mb-2">
                                Technical Coaching
                            </h2>
                            <span className="inline-block bg-neutral-800 text-gray-400 text-xs font-bold px-3 py-1 rounded-full uppercase tracking-widest border border-neutral-700">Elite Skill Acquisition</span>
                        </div>
                        <p className="text-gray-400 text-lg leading-relaxed">
                            Professional guidance and technical refinement for goalkeepers and field athletes. This is about the details—game intelligence, tactical understanding, and specific skill execution.
                        </p>
                        <ul className="space-y-4 text-gray-300">
                            <li className="flex items-start gap-4">
                                <Check className="w-6 h-6 text-yellow-500 flex-shrink-0" />
                                <span><strong className="text-white">1-on-1 Sessions:</strong> Personalized attention on the pitch.</span>
                            </li>

                        </ul>
                    </div>

                    <div className="bg-neutral-900/50 p-8 rounded-3xl border border-neutral-800 space-y-4">
                        <div className="flex items-center justify-between bg-black p-4 rounded-xl border border-neutral-800">
                            <span className="text-white font-bold">5-Hour Coaching Pack</span>
                            <button onClick={() => { setModalTier("5-Hour Coaching Pack"); setIsModalOpen(true); }} className="text-white underline text-sm hover:text-gray-300">
                                Apply for R2,500
                            </button>
                        </div>

                        {/* 10 HOUR PACK (NEW) */}
                        <div className="flex items-center justify-between bg-black p-4 rounded-xl border border-neutral-800">
                            <span className="text-white font-bold">10-Hour Coaching Pack</span>
                            <button onClick={() => { setModalTier("10-Hour Coaching Pack"); setIsModalOpen(true); }} className="text-white underline text-sm hover:text-gray-300">
                                Apply for R4,500
                            </button>
                        </div>

                        {/* 25-Hour Pack with Savings Logic */}
                        <div className="bg-neutral-800 p-6 rounded-xl border border-neutral-700 relative overflow-hidden">
                            <div className="absolute top-0 right-0 bg-yellow-500 text-black text-[10px] font-black px-3 py-1 rounded-bl-lg animate-pulse">
                                BEST VALUE
                            </div>
                            <h3 className="text-white font-bold mb-2">25-Hour Elite Pack</h3>
                            <p className="text-gray-400 text-xs mb-4">Serious technical development for committed athletes.</p>

                            <div className="flex items-end justify-between mb-4">
                                <div>
                                    <p className="text-gray-500 line-through text-xs font-bold">Standard: R12,500</p>
                                    <p className="text-2xl font-black text-white">R9,000</p>
                                </div>
                                <span className="text-xs bg-white text-black font-bold px-2 py-1 rounded">Save R3,500</span>
                            </div>

                            <button onClick={() => { setModalTier("25-Hour Elite Pack (Once-off)"); setIsModalOpen(true); }} className="block w-full bg-white hover:bg-gray-200 text-black text-center py-3 rounded-lg font-bold transition-colors mb-2">
                                Apply for Offer
                            </button>
                            <div className="text-center">
                                <button onClick={() => { setModalTier("25-Hour Elite Pack (Monthly)"); setIsModalOpen(true); }} className="text-xs text-gray-400 hover:text-white underline">
                                    Or apply for R833/mo
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* SECTION 4: MENTORSHIP (Charcoal) */}
            <div className="py-24 px-4 bg-[#0a0a0a]">
                <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-16 items-center lg:flex-row-reverse">
                    <div className="order-2 lg:order-1 bg-black/50 p-8 rounded-3xl border border-neutral-800 space-y-6">
                        {/* Goal Setting Access (New) */}
                        <div className="bg-neutral-900 p-8 rounded-xl border border-neutral-800 text-center relative overflow-hidden">
                            <div className="absolute top-0 right-0 bg-neutral-800 text-gray-400 text-[10px] font-bold px-3 py-1 rounded-bl-lg">
                                STARTER
                            </div>
                            <h3 className="text-white font-bold mb-2 text-xl">Goal Setting Access</h3>
                            <p className="text-gray-400 text-sm mb-4">
                                Includes <strong>Psychological Skills Assessment</strong> & Basic Game Footage Review.
                            </p>
                            <button onClick={() => { setModalTier("Goal Setting Access"); setIsModalOpen(true); }} className="block w-full bg-black text-white font-bold py-3 rounded-lg hover:bg-neutral-800 transition-colors border border-neutral-700">
                                Subscribe: R150/pm
                            </button>
                        </div>

                        {/* Full Mentorship */}
                        <div className="bg-neutral-900 p-8 rounded-xl border border-neutral-800 text-center">
                            <h3 className="text-white font-bold mb-2 text-xl">The Mentorship</h3>
                            <p className="text-gray-400 text-sm mb-6">Full access to our psychological curriculum, weekly seminars, and resource library.</p>
                            <div className="space-y-4">
                                <div className="space-y-4">
                                    <button onClick={() => { setModalTier("Mentorship (Once-off)"); setIsModalOpen(true); }} className="block w-full bg-white text-black font-bold py-4 rounded-lg hover:bg-gray-200 transition-colors">
                                        Once-off: R5,000
                                    </button>
                                    <button onClick={() => { setModalTier("Mentorship (Monthly)"); setIsModalOpen(true); }} className="block w-full bg-black text-white font-bold py-4 rounded-lg hover:bg-neutral-800 transition-colors border border-neutral-700">
                                        Monthly: R500
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="order-1 lg:order-2 space-y-8">
                        <div className="w-16 h-16 bg-neutral-900 rounded-2xl flex items-center justify-center border border-neutral-800">
                            <Brain className="w-8 h-8 text-white" />
                        </div>
                        <div>
                            <h2 className="text-4xl md:text-5xl font-black text-white uppercase italic tracking-wide mb-2">
                                The Mentorship
                            </h2>
                            <span className="inline-block bg-neutral-800 text-gray-400 text-xs font-bold px-3 py-1 rounded-full uppercase tracking-widest border border-neutral-700">Psychological Edge</span>
                        </div>
                        <p className="text-gray-400 text-lg leading-relaxed">
                            "The CEO of You." This is our flagship curriculum designed to build antifragile athletes. We develop the person behind the player through structured modules on leadership, resilience, and emotional control.
                        </p>
                        <ul className="space-y-4 text-gray-300">
                            <li className="flex items-start gap-4">
                                <Check className="w-6 h-6 text-blue-500 flex-shrink-0" />
                                <span><strong className="text-white">Goal Setting:</strong> Strategic planning for your career.</span>
                            </li>
                            <li className="flex items-start gap-4">
                                <Check className="w-6 h-6 text-blue-500 flex-shrink-0" />
                                <span><strong className="text-white">Mental Skills:</strong> Visualization, breathwork, and focus.</span>
                            </li>
                        </ul>
                    </div>
                </div>
            </div>

            {/* SECTION 4: TEAM PACKAGES (New) */}
            <div className="py-24 px-4 bg-neutral-900 border-t border-neutral-800">
                <div className="max-w-4xl mx-auto text-center">
                    <span className="inline-block bg-white text-black text-xs font-bold px-3 py-1 rounded-full uppercase tracking-widest mb-6">Coming Soon</span>
                    <h2 className="text-4xl md:text-5xl font-black text-white uppercase italic tracking-wide mb-8">
                        Team Packages
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-12">
                        <div className="bg-black p-8 rounded-2xl border border-neutral-800">
                            <h3 className="text-sm font-bold text-gray-500 uppercase tracking-widest mb-2">Tier 1</h3>
                            <h4 className="text-xl font-bold text-white mb-4">Performance & Wellness Monitoring Package</h4>
                            <p className="text-gray-400 text-sm leading-relaxed">
                                <strong className="text-white">Focus:</strong> Data-driven physical readiness and psychological wellness tracking to optimize team load management.
                            </p>
                        </div>
                        <div className="bg-black p-8 rounded-2xl border border-neutral-800">
                            <h3 className="text-sm font-bold text-gray-500 uppercase tracking-widest mb-2">Tier 2</h3>
                            <h4 className="text-xl font-bold text-white mb-4">Elite Team Performance Package</h4>
                            <p className="text-gray-400 text-sm leading-relaxed">
                                <strong className="text-white">Focus:</strong> Comprehensive S&C integration, advanced mental skills training (PST), and high-performance laboratory testing.
                            </p>
                        </div>
                    </div>
                    <a href="mailto:performance@apexsports.co.za?subject=Team Package Inquiry" className="inline-flex items-center gap-2 bg-white text-black font-bold py-3 px-8 rounded-full hover:bg-gray-200 transition-colors shadow-lg shadow-white/10">
                        <Users className="w-5 h-5" />
                        Inquire for Team Rates
                    </a>
                </div>
            </div>

            {/* CTA */}
            <div className="py-24 px-4 text-center bg-[#0a0a0a] border-t border-neutral-900">
                <h2 className="text-3xl font-bold text-white mb-6">Unsure which pathway fits?</h2>
                <a href="https://wa.me/27721234567" className="inline-flex items-center gap-2 bg-white text-black font-bold py-4 px-8 rounded-full hover:bg-gray-200 transition-colors">
                    Chat with Marc <ArrowRight className="w-5 h-5" />
                </a>
            </div>
            {/* Modal */}
            <ApplicationModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                tierName={modalTier}
            />
        </div >
    );
};

export default Services;
