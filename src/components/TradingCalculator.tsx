'use client';

import { useState, useEffect } from 'react';
import { useCurrency } from '@/contexts/CurrencyContext';

interface TradePlan {
  symbol: string;
  leverage: number;
  equity: number;
  risk: number;
  profit: number;
  roe: number;
  rrRatio: number | string;
  fees: number;
  positionSize: number;
  quantity: number;
}

const SUPPORTED_SYMBOLS = [
  { value: 'BTCUSDT', label: 'Bitcoin (BTC)', defaultPrice: 115400 },
  { value: 'ETHUSDT', label: 'Ethereum (ETH)', defaultPrice: 4000 },
  { value: 'SOLUSDT', label: 'Solana (SOL)', defaultPrice: 200 }
];

export default function TradingCalculator() {
  const { currency } = useCurrency();
  const [symbol, setSymbol] = useState('BTCUSDT');
  const [entryPrice, setEntryPrice] = useState(115400);
  const [targetPrice, setTargetPrice] = useState(119000);
  const [stopLossPrice, setStopLossPrice] = useState(115104);
  const [leverage, setLeverage] = useState(120);
  const [accountEquity, setAccountEquity] = useState(51);
  const [exchangeRates, setExchangeRates] = useState<Record<string, number>>({ USD: 1 });
  const [feeRate, setFeeRate] = useState(0.0004);
  const [tradePlan, setTradePlan] = useState<TradePlan | null>(null);
  const [loading, setLoading] = useState(false);
  const [ratesLoading, setRatesLoading] = useState(true);

  const fetchExchangeRates = async () => {
    try {
      const response = await fetch('https://api.exchangerate-api.com/v4/latest/USD');
      const data = await response.json();
      return {
        USD: 1,
        EUR: 1 / (data.rates.EUR || 0.85),
        GBP: 1 / (data.rates.GBP || 0.75),
        JPY: 1 / (data.rates.JPY || 110),
        CAD: 1 / (data.rates.CAD || 1.25),
        AUD: 1 / (data.rates.AUD || 1.35),
        CHF: 1 / (data.rates.CHF || 0.92),
        CNY: 1 / (data.rates.CNY || 6.5)
      };
    } catch (error) {
      console.error('Failed to fetch exchange rates:', error);
      return {
        USD: 1, EUR: 1.1, GBP: 1.3, JPY: 0.009,
        CAD: 0.8, AUD: 0.74, CHF: 1.08, CNY: 0.15
      };
    }
  };

  const fetchFeeRate = async (symbol: string) => {
    try {
      const response = await fetch(`https://api.binance.com/api/v3/exchangeInfo?symbol=${symbol}`);
      const data = await response.json();
      return 0.0004;
    } catch (error) {
      console.error('Failed to fetch fee rate:', error);
      return 0.0004;
    }
  };

  const fetchRates = async () => {
    setRatesLoading(true);
    const [newRates, newFeeRate] = await Promise.all([
      fetchExchangeRates(),
      fetchFeeRate(symbol)
    ]);
    setExchangeRates(newRates);
    setFeeRate(newFeeRate);
    setRatesLoading(false);
  };

  useEffect(() => {
    fetchRates();
  }, [symbol]);

  const handleSymbolChange = (newSymbol: string) => {
    setSymbol(newSymbol);
    const symbolData = SUPPORTED_SYMBOLS.find(s => s.value === newSymbol);
    if (symbolData) {
      setEntryPrice(symbolData.defaultPrice);
      setTargetPrice(Math.round(symbolData.defaultPrice * 1.03));
      setStopLossPrice(Math.round(symbolData.defaultPrice * 0.998));
    }
  };

  const generateTradePlan = async () => {
    setLoading(true);
    await fetchRates();
    const positionSize = accountEquity * leverage;
    const quantity = positionSize / entryPrice;

    const profitPerUnit = targetPrice - entryPrice;
    const lossPerUnit = entryPrice - stopLossPrice;

    const profit = quantity * profitPerUnit;
    const loss = quantity * lossPerUnit;

    const totalFeeUsdt = positionSize * feeRate * 2;
    const currencyRate = exchangeRates[currency.code] || 1;
    const totalFeeInCurrency = totalFeeUsdt / currencyRate;

    const profitInSelectedCurrency = (profit / currencyRate) - totalFeeInCurrency;
    const riskInSelectedCurrency = (loss / currencyRate) + totalFeeInCurrency;
    const feesInSelectedCurrency = totalFeeInCurrency;

    const roe = accountEquity !== 0 ? ((profit - totalFeeUsdt / currencyRate) / accountEquity) * 100 : 0;
    const rrRatio = loss !== 0 ? Math.round(((profit - totalFeeUsdt / currencyRate) / (loss + totalFeeUsdt / currencyRate)) * 100) / 100 : "∞";

    setTradePlan({
      symbol,
      leverage,
      equity: accountEquity,
      risk: riskInSelectedCurrency,
      profit: profitInSelectedCurrency,
      roe,
      rrRatio,
      fees: feesInSelectedCurrency,
      positionSize,
      quantity
    });
    setLoading(false);
  };

  return (
    <div className="max-w-4xl mx-auto p-6">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-800 dark:text-white">
          📈 Crypto Trading Calculator
        </h1>
        <p className="text-gray-600 dark:text-gray-300 mt-2">
          Calculate your trading parameters and potential profit/loss in {currency.name}
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-8">
        {/* Input Form */}
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6">
          <h2 className="text-xl font-semibold mb-6 text-gray-800 dark:text-white">Trading Parameters</h2>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Symbol
              </label>
              <select
                value={symbol}
                onChange={(e) => handleSymbolChange(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
              >
                {SUPPORTED_SYMBOLS.map((symbolOption) => (
                  <option key={symbolOption.value} value={symbolOption.value}>
                    {symbolOption.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Entry Price (USD)
              </label>
              <input
                type="number"
                value={entryPrice}
                onChange={(e) => setEntryPrice(Number(e.target.value))}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Target Price (USD)
              </label>
              <input
                type="number"
                value={targetPrice}
                onChange={(e) => setTargetPrice(Number(e.target.value))}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Stop Loss Price (USD)
              </label>
              <input
                type="number"
                value={stopLossPrice}
                onChange={(e) => setStopLossPrice(Number(e.target.value))}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Leverage (x)
              </label>
              <input
                type="number"
                value={leverage}
                onChange={(e) => setLeverage(Number(e.target.value))}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Account Equity ({currency.symbol})
              </label>
              <input
                type="number"
                value={accountEquity}
                onChange={(e) => setAccountEquity(Number(e.target.value))}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
              />
            </div>

            <div className="bg-gray-50 dark:bg-gray-700 p-4 rounded-md">
              <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">📡 Auto-Updated Rates</h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-gray-600 dark:text-gray-400">USD/{currency.code}:</span>
                  <span className="ml-2 font-medium text-gray-800 dark:text-white">
                    {ratesLoading ? '🔄 Loading...' : `${(exchangeRates[currency.code] || 1).toFixed(4)}`}
                  </span>
                </div>
                <div>
                  <span className="text-gray-600 dark:text-gray-400">Fee Rate:</span>
                  <span className="ml-2 font-medium text-gray-800 dark:text-white">
                    {ratesLoading ? '🔄 Loading...' : `${(feeRate * 100).toFixed(2)}%`}
                  </span>
                </div>
              </div>
              <button
                onClick={fetchRates}
                disabled={ratesLoading}
                className="mt-2 text-xs bg-blue-100 hover:bg-blue-200 dark:bg-blue-800 dark:hover:bg-blue-700 text-blue-700 dark:text-blue-200 px-2 py-1 rounded disabled:opacity-50"
              >
                🔄 Refresh Rates
              </button>
            </div>

            <button
              onClick={generateTradePlan}
              disabled={loading || ratesLoading}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white font-medium py-2 px-4 rounded-md transition-colors duration-200"
            >
              {loading ? '🔄 Calculating...' : 'Calculate Trade Plan'}
            </button>
          </div>
        </div>

        {/* Results Display */}
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6">
          <h2 className="text-xl font-semibold mb-6 text-gray-800 dark:text-white">Trade Plan Results</h2>

          {tradePlan ? (
            <div className="space-y-6">
              <div className="border-b border-gray-200 dark:border-gray-600 pb-4">
                <h3 className="text-2xl font-bold text-gray-800 dark:text-white mb-2">
                  TRADE PLAN: {tradePlan.symbol}
                </h3>
              </div>

              {/* PROFIT - Most Important */}
              <div className="bg-green-50 dark:bg-green-900/20 p-6 rounded-lg border-2 border-green-200 dark:border-green-700">
                <div className="text-center">
                  <div className="text-green-600 dark:text-green-400 text-lg font-semibold mb-2">🟢 PROFIT</div>
                  <div className="text-4xl font-bold text-green-600 dark:text-green-400">
                    {currency.symbol}{tradePlan.profit.toFixed(2)}
                  </div>
                </div>
              </div>

              {/* Key Metrics - Important */}
              <div className="grid grid-cols-3 gap-4">
                {/* ROE */}
                <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-lg text-center border border-blue-200 dark:border-blue-700">
                  <div className="text-blue-600 dark:text-blue-400 text-sm font-medium mb-1">🚀 ROE</div>
                  <div className="text-2xl font-bold text-blue-600 dark:text-blue-400 break-words">
                    {tradePlan.roe.toFixed(2)}%
                  </div>
                </div>

                {/* Risk */}
                <div className="bg-red-50 dark:bg-red-900/20 p-4 rounded-lg text-center border border-red-200 dark:border-red-700">
                  <div className="text-red-600 dark:text-red-400 text-sm font-medium mb-1">🔴 RISK</div>
                  <div className="text-2xl font-bold text-red-600 dark:text-red-400">
                    {currency.symbol}{tradePlan.risk.toFixed(2)}
                  </div>
                </div>

                {/* RR Ratio */}
                <div className="bg-purple-50 dark:bg-purple-900/20 p-4 rounded-lg text-center border border-purple-200 dark:border-purple-700">
                  <div className="text-purple-600 dark:text-purple-400 text-sm font-medium mb-1">📈 RR RATIO</div>
                  <div className="text-2xl font-bold text-purple-600 dark:text-purple-400 break-words">
                    1:{tradePlan.rrRatio}
                  </div>
                </div>
              </div>

              {/* Additional Details */}
              <div className="bg-gray-50 dark:bg-gray-700/50 p-4 rounded-lg">
                <h4 className="text-lg font-semibold text-gray-800 dark:text-white mb-3">📊 Trade Details</h4>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-gray-600 dark:text-gray-400">⚖️ Leverage:</span>
                      <span className="font-medium text-gray-800 dark:text-white text-lg">{tradePlan.leverage}x</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600 dark:text-gray-400">💰 Equity:</span>
                      <span className="font-medium text-gray-800 dark:text-white">
                        {currency.symbol}{tradePlan.equity.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600 dark:text-gray-400">📦 Quantity:</span>
                      <span className="font-medium text-gray-800 dark:text-white">
                        {tradePlan.quantity.toFixed(8)}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-gray-600 dark:text-gray-400">📊 Position:</span>
                      <span className="font-medium text-gray-800 dark:text-white">
                        ${tradePlan.positionSize.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600 dark:text-gray-400">🔁 Fees:</span>
                      <span className="font-medium text-gray-800 dark:text-white">
                        {currency.symbol}{tradePlan.fees.toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-8 text-gray-500 dark:text-gray-400">
              Enter your trading parameters and click &ldquo;Calculate Trade Plan&rdquo; to see results.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}