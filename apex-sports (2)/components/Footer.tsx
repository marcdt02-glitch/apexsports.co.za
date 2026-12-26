import React from 'react';
import { Link } from 'react-router-dom';
import { Phone, Mail, MapPin, Instagram, MessageCircle, Shield, LogIn } from 'lucide-react';

const Footer: React.FC = () => {
  return (
    <footer className="bg-neutral-950 text-white pt-14 pb-10 border-t border-neutral-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-12 mb-12 text-center md:text-left">

          {/* Brand */}
          <div className="flex flex-col items-center md:items-start">
            <div className="flex items-center gap-3 mb-4">
              <img src="/images/logo.png" alt="Apex Sports Logo" className="w-12 h-12 object-contain" />
              <span className="font-extrabold text-xl tracking-widest uppercase">APEX SPORTS</span>
            </div>
            <p className="text-neutral-400 text-sm max-w-sm leading-relaxed">
              Biomechanics, objective strength profiling, remote S&amp;C on BridgeAthletic, and sports psychology for athletes and academies.
            </p>
            <Link
              to="/portal"
              className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-black font-bold text-xs uppercase tracking-wider hover:bg-neutral-200 transition-colors"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Athlete Login / Portal</span>
            </Link>
          </div>

          {/* Navigation & Legal */}
          <div className="flex flex-col items-center md:items-start">
            <h3 className="text-xs font-mono uppercase tracking-widest text-neutral-400 mb-4">
              Navigation &amp; Legal
            </h3>
            <ul className="space-y-2.5 text-sm text-neutral-300">
              <li><Link to="/services" className="hover:text-white transition-colors">Offers &amp; Pricing</Link></li>
              <li><Link to="/strength" className="hover:text-white transition-colors">Strength &amp; Conditioning</Link></li>
              <li><Link to="/mentorship" className="hover:text-white transition-colors">Mentorship</Link></li>
              <li><Link to="/goalkeeper" className="hover:text-white transition-colors">Coaching</Link></li>
              <li><Link to="/apex-lab" className="hover:text-white transition-colors">Apex Lab</Link></li>
              <li>
                <Link to="/privacy" className="inline-flex items-center gap-1.5 text-white font-semibold hover:underline underline-offset-4">
                  <Shield className="w-3.5 h-3.5 text-neutral-400" />
                  <span>Privacy &amp; POPIA Policy</span>
                </Link>
              </li>
              <li><Link to="/terms" className="hover:text-white transition-colors">Terms of Service</Link></li>
            </ul>
          </div>

          {/* Contact Info */}
          <div className="flex flex-col items-center md:items-start">
            <h3 className="text-xs font-mono uppercase tracking-widest text-neutral-400 mb-4">
              Contact Us
            </h3>
            <div className="space-y-3 text-sm text-neutral-300 flex flex-col items-center md:items-start">
              <a href="tel:+27823788258" className="flex items-center gap-3 hover:text-white transition-colors">
                <Phone className="w-4 h-4 text-neutral-500" />
                <span>+27 82 378 8258</span>
              </a>
              <a href="https://wa.me/27823788258" target="_blank" rel="noreferrer" className="flex items-center gap-3 hover:text-white transition-colors">
                <MessageCircle className="w-4 h-4 text-neutral-500" />
                <span>WhatsApp (+27 82 378 8258)</span>
              </a>
              <a href="mailto:performance@apexsports.co.za" className="flex items-center gap-3 hover:text-white transition-colors">
                <Mail className="w-4 h-4 text-neutral-500" />
                <span>performance@apexsports.co.za</span>
              </a>
              <a href="https://instagram.com/apex_sports_ZA" target="_blank" rel="noreferrer" className="flex items-center gap-3 hover:text-white transition-colors">
                <Instagram className="w-4 h-4 text-neutral-500" />
                <span>@apex_sports_ZA</span>
              </a>
              <a href="https://maps.google.com/?q=Stellenbosch,+South+Africa" target="_blank" rel="noreferrer" className="flex items-center gap-3 hover:text-white transition-colors">
                <MapPin className="w-4 h-4 text-neutral-500 shrink-0" />
                <span>Stellenbosch, South Africa</span>
              </a>
            </div>
          </div>
        </div>

        {/* Bottom Trust & Copyright Bar */}
        <div className="border-t border-neutral-800 pt-6 flex flex-col md:flex-row justify-between items-center gap-4 text-xs text-neutral-500">
          <p>
            &copy; {new Date().getFullYear()} Marc du Toit T/A Apex Sports. All rights reserved.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4 font-mono">
            <span>POPIA Compliant &middot; Encrypted EU-West Storage</span>
            <Link to="/privacy" className="text-neutral-300 hover:text-white underline underline-offset-4">
              /privacy
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
