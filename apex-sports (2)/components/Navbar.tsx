import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X, LogIn } from 'lucide-react';

const Navbar: React.FC = () => {
    const [isOpen, setIsOpen] = useState(false);
    const location = useLocation();

    const toggleMenu = () => setIsOpen(!isOpen);

    /* Split links for clean visual balance */
    const leftLinks = [
        { name: 'Home', path: '/' },
        { name: 'Strength & Conditioning', path: '/strength' },
        { name: 'Mentorship', path: '/mentorship' },
        { name: 'Coaching', path: '/goalkeeper' },
    ];

    const rightLinks = [
        { name: 'Apex Lab', path: '/apex-lab' },
        { name: 'Offers', path: '/services' },
    ];

    const isActive = (path: string) => location.pathname === path;

    return (
        <nav className="fixed w-full z-50 bg-black/95 backdrop-blur-sm border-b border-neutral-800">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex items-center justify-between h-24 relative">

                    {/* Desktop Navigation (Left) */}
                    <div className="hidden xl:flex items-center gap-3 flex-1 justify-start">
                        {leftLinks.map((link) => (
                            <Link
                                key={link.name}
                                to={link.path}
                                className={`px-3 py-2 rounded-md text-sm font-medium transition-all duration-200 ${isActive(link.path)
                                    ? 'text-white bg-neutral-800'
                                    : 'text-neutral-300 hover:text-white hover:bg-neutral-900'
                                    }`}
                            >
                                {link.name}
                            </Link>
                        ))}
                    </div>

                    {/* Logo Section (Center - Absolute) */}
                    <div className="flex-shrink-0 flex items-center justify-center absolute left-1/2 transform -translate-x-1/2 z-10">
                        <Link to="/" className="flex items-center gap-3 group">
                            <img src="/images/logo.png" alt="Apex Sports Logo" className="w-16 h-16 object-contain" />
                        </Link>
                    </div>

                    {/* Mobile Menu Button */}
                    <div className="flex xl:hidden absolute left-4">
                        <button
                            type="button"
                            onClick={toggleMenu}
                            aria-label={isOpen ? 'Close navigation menu' : 'Open navigation menu'}
                            className="inline-flex items-center justify-center p-2 rounded-md text-neutral-400 hover:text-white hover:bg-neutral-800 focus:outline-none"
                        >
                            {isOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
                        </button>
                    </div>

                    {/* Actions (Right) */}
                    <div className="flex items-center gap-4 flex-1 justify-end">

                        {/* Desktop Navigation (Right Split) */}
                        <div className="hidden xl:flex items-center gap-3 mr-3 border-r border-neutral-800 pr-5">
                            {rightLinks.map((link) => (
                                <Link
                                    key={link.name}
                                    to={link.path}
                                    className={`px-3 py-2 rounded-md text-sm font-medium transition-all duration-200 ${isActive(link.path)
                                        ? 'text-white bg-neutral-800'
                                        : 'text-neutral-300 hover:text-white hover:bg-neutral-900'
                                        }`}
                                >
                                    {link.name}
                                </Link>
                            ))}
                        </div>

                        {/* Single Clean Portal Link */}
                        <Link
                            to="/portal"
                            className="px-4 py-2 rounded-full inline-flex items-center gap-2 bg-white text-black hover:bg-neutral-200 text-xs font-bold uppercase tracking-wider transition-colors"
                        >
                            <LogIn className="w-3.5 h-3.5" />
                            <span>Athlete Login</span>
                        </Link>
                    </div>
                </div>
            </div>

            {/* Mobile menu */}
            {isOpen && (
                <div className="xl:hidden bg-black border-b border-neutral-800 absolute w-full top-24 left-0">
                    <div className="px-4 pt-3 pb-5 space-y-1">
                        {[...leftLinks, ...rightLinks].map((link) => (
                            <Link
                                key={link.name}
                                to={link.path}
                                onClick={() => setIsOpen(false)}
                                className={`block px-3 py-2.5 rounded-lg text-base font-medium ${isActive(link.path)
                                    ? 'text-white bg-neutral-800'
                                    : 'text-neutral-300 hover:text-white hover:bg-neutral-900'
                                    }`}
                            >
                                {link.name}
                            </Link>
                        ))}

                        <div className="mt-4 pt-4 border-t border-neutral-800">
                            <Link
                                to="/portal"
                                onClick={() => setIsOpen(false)}
                                className="w-full bg-white text-black hover:bg-neutral-200 px-4 py-3 rounded-xl font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
                            >
                                <LogIn className="w-4 h-4" />
                                <span>Athlete Login / Portal</span>
                            </Link>
                        </div>
                    </div>
                </div>
            )}
        </nav>
    );
};

export default Navbar;
