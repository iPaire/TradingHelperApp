'use client';

import { useState } from 'react';
import { useCurrency, SUPPORTED_CURRENCIES } from '@/contexts/CurrencyContext';

type TabType = 'calculator' | 'stoploss' | 'stoploss-calc';

interface NavbarProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
}

export default function Navbar({ activeTab, onTabChange }: NavbarProps) {
  const { currency, setCurrency } = useCurrency();

  return (
    <nav className="bg-white dark:bg-gray-800 shadow-lg border-b border-gray-200 dark:border-gray-700">
      <div className="max-w-6xl mx-auto px-4">
        <div className="flex justify-between items-center h-16">
          <div className="flex items-center space-x-4">
            <h1 className="text-xl font-bold text-gray-800 dark:text-white">
              📈 Crypto Trader
            </h1>
          </div>

          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-2">
              <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                Currency:
              </label>
              <select
                value={currency.code}
                onChange={(e) => {
                  const selectedCurrency = SUPPORTED_CURRENCIES.find(c => c.code === e.target.value);
                  if (selectedCurrency) {
                    setCurrency(selectedCurrency);
                  }
                }}
                className="px-3 py-1 border border-gray-300 dark:border-gray-600 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
              >
                {SUPPORTED_CURRENCIES.map((curr) => (
                  <option key={curr.code} value={curr.code}>
                    {curr.symbol} {curr.code}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex space-x-1 bg-gray-100 dark:bg-gray-700 p-1 rounded-lg">
              <button
                onClick={() => onTabChange('calculator')}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 ${
                  activeTab === 'calculator'
                    ? 'bg-blue-600 text-white shadow-sm transform scale-105'
                    : 'text-gray-600 dark:text-gray-300 hover:text-gray-800 dark:hover:text-white hover:bg-white dark:hover:bg-gray-600'
                }`}
              >
                🧮 Trading Calculator
              </button>

              <button
                onClick={() => onTabChange('stoploss')}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 ${
                  activeTab === 'stoploss'
                    ? 'bg-blue-600 text-white shadow-sm transform scale-105'
                    : 'text-gray-600 dark:text-gray-300 hover:text-gray-800 dark:hover:text-white hover:bg-white dark:hover:bg-gray-600'
                }`}
              >
                📊 Real-Time Analysis
              </button>

              <button
                onClick={() => onTabChange('stoploss-calc')}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 ${
                  activeTab === 'stoploss-calc'
                    ? 'bg-blue-600 text-white shadow-sm transform scale-105'
                    : 'text-gray-600 dark:text-gray-300 hover:text-gray-800 dark:hover:text-white hover:bg-white dark:hover:bg-gray-600'
                }`}
              >
                🎯 Stop Loss Calculator
              </button>
            </div>
          </div>
        </div>
      </div>
    </nav>
  );
}