import React from 'react';
import { Phone, Mail, MapPin, Instagram, MessageCircle } from 'lucide-react';
import { ApexLogo } from './ApexLogo';

const Footer: React.FC = () => {
  return (
    <footer className="bg-neutral-900 text-white pt-12 pb-8 border-t border-gray-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center text-center gap-12 mb-12">

          {/* Brand */}
          <div className="flex flex-col items-center">
            <div className="flex items-center gap-2 mb-4">
              <img src="/images/logo.png" alt="Apex Sports Logo" className="w-24 h-auto object-contain border-2 border-white" />
              <span className="font-extrabold text-xl tracking-widest uppercase">APEX SPORTS</span>
            </div>
            <p className="text-gray-400 text-sm max-w-sm">
              Providing world-class support to individuals and teams looking to smash their goals through scientific rigor and passion.
            </p>
          </div>

          <div className="flex flex-col md:flex-row gap-8 md:gap-16 w-full justify-center">
            {/* Quick Links */}
            <div className="flex flex-col items-center">
              <h3 className="text-lg font-semibold mb-4 text-white">Services</h3>
              <ul className="space-y-2 text-gray-400">
                <li><a href="#/strength" className="hover:text-white transition-colors">Strength & Conditioning</a></li>
                <li><a href="#/mentorship" className="hover:text-white transition-colors">Mentorship</a></li>
                <li><a href="#/goalkeeper" className="hover:text-white transition-colors">Coaching</a></li>
                <li><a href="#/services" className="hover:text-white transition-colors">Service Hub</a></li>
                <li><a href="/privacy" className="hover:text-white transition-colors">Privacy &amp; POPIA Policy</a></li>
                <li><a href="/terms" className="hover:text-white transition-colors">Terms of Service</a></li>
              </ul>
            </div>
          </div>

          {/* Athlete Login (Centered) */}
          <div className="w-full flex justify-center my-4">
            <a href="#/portal" className="group relative bg-black border border-neutral-800 text-white font-bold py-4 px-12 rounded-full overflow-hidden flex items-center gap-3 transition-all hover:border-blue-500/50 hover:scale-105">
              <div className="absolute inset-0 bg-gradient-to-r from-blue-600/20 to-purple-600/20 opacity-0 group-hover:opacity-100 transition-opacity"></div>
              <span className="w-2 h-2 bg-blue-500 rounded-full animate-pulse relative z-10"></span>
              <span className="relative z-10 tracking-widest uppercase">Apex Lab</span>
              <span className="relative z-10 text-[10px] bg-blue-600 text-white px-1.5 py-0.5 rounded font-black tracking-wider ml-1">BETA</span>
            </a>
          </div>

          {/* Contact Info */}
          <div className="flex flex-col items-center">
            <h3 className="text-lg font-semibold mb-4 text-white">Contact Us</h3>
            <div className="space-y-4 text-gray-400 flex flex-col items-center">
              <a href="tel:+27823788258" className="flex items-center justify-center gap-3 hover:text-white transition-colors">
                <Phone className="w-5 h-5" />
                <span>+27 82 378 8258</span>
              </a>
              <a href="https://wa.me/27823788258" target="_blank" rel="noreferrer" className="flex items-center justify-center gap-3 hover:text-green-400 transition-colors">
                <MessageCircle className="w-5 h-5" />
                <span>WhatsApp (+27 82 378 8258)</span>
              </a>
              <a href="mailto:performance@apexsports.co.za" className="flex items-center justify-center gap-3 hover:text-white transition-colors">
                <Mail className="w-5 h-5" />
                <span>performance@apexsports.co.za</span>
              </a>
              <a href="https://instagram.com/apex_sports_ZA" target="_blank" rel="noreferrer" className="flex items-center justify-center gap-3 hover:text-pink-400 transition-colors">
                <Instagram className="w-5 h-5" />
                <span>@apex_sports_ZA</span>
              </a>
              <a href="https://maps.google.com/?q=Stellenbosch,+South+Africa" target="_blank" rel="noreferrer" className="flex items-center justify-center gap-3 mt-4 text-gray-400 hover:text-white transition-colors">
                <MapPin className="w-5 h-5 shrink-0" />
                <p>Stellenbosch, South Africa</p>
              </a>
            </div>
          </div>
        </div>

        <div className="border-t border-gray-800 pt-8 flex flex-col md:flex-row justify-between items-center">
          <p className="text-gray-500 text-sm">
            &copy; {new Date().getFullYear()} Marc du Toit T/A Apex Sports. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;