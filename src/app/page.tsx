'use client';

import { useState, useEffect } from 'react';
import TradingCalculator from '@/components/TradingCalculator';
import RealTimeStopLoss from '@/components/RealTimeStopLoss';
import StopLossCalculator from '@/components/StopLossCalculator';
import Navbar from '@/components/Navbar';
import { CurrencyProvider } from '@/contexts/CurrencyContext';

type TabType = 'calculator' | 'stoploss' | 'stoploss-calc';

export default function Home() {
  const [activeTab, setActiveTab] = useState<TabType>('calculator');

  // Load saved tab from localStorage on component mount
  useEffect(() => {
    const savedTab = localStorage.getItem('crypto-trader-active-tab') as TabType;
    if (savedTab && ['calculator', 'stoploss', 'stoploss-calc'].includes(savedTab)) {
      setActiveTab(savedTab);
    }
  }, []);

  // Save tab to localStorage when it changes
  const handleTabChange = (tab: TabType) => {
    setActiveTab(tab);
    localStorage.setItem('crypto-trader-active-tab', tab);
  };

  return (
    <CurrencyProvider>
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
        <Navbar activeTab={activeTab} onTabChange={handleTabChange} />

        <div className="py-8">
          {activeTab === 'calculator' && <TradingCalculator />}
          {activeTab === 'stoploss' && <RealTimeStopLoss />}
          {activeTab === 'stoploss-calc' && <StopLossCalculator />}
        </div>
      </div>
    </CurrencyProvider>
  );
}
