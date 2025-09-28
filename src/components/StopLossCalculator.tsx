'use client';

import { useState } from 'react';
import { useCurrency } from '@/contexts/CurrencyContext';

interface CalculationResult {
  stopLossPrice: number;
  targetPrice?: number;
  riskAmount: number;
  riskPercentage: number;
  quantity: number;
  potentialLoss: number;
  potentialProfit?: number;
  rrRatio?: number;
  positionSize: number;
  fees: number;
  roe?: number;
}

export default function StopLossCalculator() {
  const { currency } = useCurrency();
  const [symbol, setSymbol] = useState('BTCUSDT');
  const [entryPrice, setEntryPrice] = useState<number | ''>('');
  const [targetPrice, setTargetPrice] = useState<number | ''>('');
  const [stopLossPrice, setStopLossPrice] = useState<number | ''>('');
  const [accountBalance, setAccountBalance] = useState<number | ''>('');
  const [leverage, setLeverage] = useState<number | ''>('');
  const [isLong, setIsLong] = useState(true);
  const [feeRate, setFeeRate] = useState(0.0004);
  const [riskPercentage, setRiskPercentage] = useState(2);
  const [riskRewardRatio, setRiskRewardRatio] = useState(3);
  const [calculationResult, setCalculationResult] = useState<CalculationResult | null>(null);
  const [isLoadingPrice, setIsLoadingPrice] = useState(false);

  const fetchMarketPrice = async () => {
    setIsLoadingPrice(true);
    try {
      const response = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${symbol}`);
      const data = await response.json();
      const price = Math.round(parseFloat(data.price) * 100) / 100;
      setEntryPrice(price);
    } catch (error) {
      console.error('Error fetching market price:', error);
      const fallbackPrices = {
        'BTCUSDT': 63420.50,
        'ETHUSDT': 3450.75,
        'SOLUSDT': 150.25,
        'ADAUSDT': 0.45
      };
      setEntryPrice(fallbackPrices[symbol as keyof typeof fallbackPrices] || 63420.50);
    } finally {
      setIsLoadingPrice(false);
    }
  };

  const generateTradePlan = () => {
    const entryPriceNum = typeof entryPrice === 'number' ? entryPrice : 0;
    const targetPriceNum = typeof targetPrice === 'number' ? targetPrice : 0;
    const stopLossPriceNum = typeof stopLossPrice === 'number' ? stopLossPrice : 0;
    const accountBalanceNum = typeof accountBalance === 'number' ? accountBalance : 0;
    const leverageNum = typeof leverage === 'number' ? leverage : 1;

    if (!entryPriceNum || !accountBalanceNum || !leverageNum) {
      alert('Please fill in Entry Price, Account Balance and Leverage!');
      return;
    }

    if (!stopLossPriceNum && !targetPriceNum) {
      alert('Please fill in either Stop Loss Price or Target Price!');
      return;
    }

    let calculatedStopLoss = stopLossPriceNum;
    let calculatedTarget = targetPriceNum;

    // Calculate missing price based on custom risk/reward ratio
    if (stopLossPriceNum && !targetPriceNum) {
      const priceDifference = Math.abs(entryPriceNum - stopLossPriceNum);
      const rewardDistance = priceDifference * riskRewardRatio;
      
      calculatedTarget = isLong 
        ? entryPriceNum + rewardDistance
        : entryPriceNum - rewardDistance;
      
      setTargetPrice(Math.round(calculatedTarget * 100) / 100);
    } else if (targetPriceNum && !stopLossPriceNum) {
      const priceDifference = Math.abs(entryPriceNum - targetPriceNum);
      const riskDistance = priceDifference / riskRewardRatio;
      
      calculatedStopLoss = isLong
        ? entryPriceNum - riskDistance
        : entryPriceNum + riskDistance;
      
      setStopLossPrice(Math.round(calculatedStopLoss * 100) / 100);
    }

    // Validate price directions
    if (isLong) {
      if (calculatedTarget && calculatedTarget <= entryPriceNum) {
        alert('For Long positions, Target Price must be higher than Entry Price!');
        return;
      }
      if (calculatedStopLoss && calculatedStopLoss >= entryPriceNum) {
        alert('For Long positions, Stop Loss must be lower than Entry Price!');
        return;
      }
    } else {
      if (calculatedTarget && calculatedTarget >= entryPriceNum) {
        alert('For Short positions, Target Price must be lower than Entry Price!');
        return;
      }
      if (calculatedStopLoss && calculatedStopLoss <= entryPriceNum) {
        alert('For Short positions, Stop Loss must be higher than Entry Price!');
        return;
      }
    }

    // Calculate position
    const positionSize = accountBalanceNum * leverageNum;
    const quantity = positionSize / entryPriceNum;

    const potentialProfit = calculatedTarget 
      ? (isLong
          ? (calculatedTarget - entryPriceNum) * quantity
          : (entryPriceNum - calculatedTarget) * quantity)
      : 0;

    const potentialLoss = calculatedStopLoss
      ? Math.abs((calculatedStopLoss - entryPriceNum) * quantity)
      : 0;

    const totalFeeUsdt = positionSize * feeRate * 2;
    const roe = calculatedTarget ? (potentialProfit / accountBalanceNum) * 100 : 0;
    const rrRatio = calculatedTarget && potentialLoss > 0 
      ? Math.abs(potentialProfit / potentialLoss) 
      : 0;

    const actualRiskPercentage = (potentialLoss / accountBalanceNum) * 100;

    const result: CalculationResult = {
      stopLossPrice: Math.round(calculatedStopLoss * 100) / 100,
      targetPrice: calculatedTarget ? Math.round(calculatedTarget * 100) / 100 : undefined,
      riskAmount: Math.round(potentialLoss * 100) / 100,
      riskPercentage: Math.round(actualRiskPercentage * 100) / 100,
      quantity: Math.round(quantity * 1000000) / 1000000,
      potentialLoss: Math.round(potentialLoss * 100) / 100,
      potentialProfit: potentialProfit ? Math.round(potentialProfit * 100) / 100 : undefined,
      rrRatio: rrRatio > 0 ? Math.round(rrRatio * 100) / 100 : undefined,
      positionSize: Math.round(positionSize * 100) / 100,
      fees: Math.round(totalFeeUsdt * 100) / 100,
      roe: roe > 0 ? Math.round(roe * 100) / 100 : undefined
    };

    setCalculationResult(result);
  };

  const calculateOptimalPrices = () => {
    const entryPriceNum = typeof entryPrice === 'number' ? entryPrice : 0;
    const accountBalanceNum = typeof accountBalance === 'number' ? accountBalance : 0;
    const leverageNum = typeof leverage === 'number' ? leverage : 1;

    if (!entryPriceNum || !accountBalanceNum || !leverageNum) {
      alert('Please set Entry Price, Account Balance and Leverage first!');
      return;
    }

    // Calculate based on custom risk percentage and risk/reward ratio
    const targetRiskAmount = (accountBalanceNum * riskPercentage) / 100;
    const positionSize = accountBalanceNum * leverageNum;
    const quantity = positionSize / entryPriceNum;

    // Calculate stop loss distance for custom risk percentage
    const stopLossDistance = targetRiskAmount / quantity;

    // Calculate optimal stop loss and target prices with custom ratio
    const optimalStopLoss = isLong
      ? entryPriceNum - stopLossDistance
      : entryPriceNum + stopLossDistance;

    const profitDistance = stopLossDistance * riskRewardRatio;
    const optimalTarget = isLong
      ? entryPriceNum + profitDistance
      : entryPriceNum - profitDistance;

    // Calculate potential profit/loss
    const potentialProfit = isLong
      ? (optimalTarget - entryPriceNum) * quantity
      : (entryPriceNum - optimalTarget) * quantity;

    const potentialLoss = Math.abs((optimalStopLoss - entryPriceNum) * quantity);

    // Calculate fees
    const totalFeeUsdt = positionSize * feeRate * 2;

    // Calculate RR ratio and ROE
    const rrRatio = potentialLoss > 0 ? Math.abs(potentialProfit / potentialLoss) : 0;
    const roe = (potentialProfit / accountBalanceNum) * 100;

    // Update state with optimal values
    setStopLossPrice(Math.round(optimalStopLoss * 100) / 100);
    setTargetPrice(Math.round(optimalTarget * 100) / 100);

    const result: CalculationResult = {
      stopLossPrice: Math.round(optimalStopLoss * 100) / 100,
      targetPrice: Math.round(optimalTarget * 100) / 100,
      riskAmount: Math.round(potentialLoss * 100) / 100,
      riskPercentage: Math.round((potentialLoss / accountBalanceNum) * 100 * 100) / 100,
      quantity: Math.round(quantity * 1000000) / 1000000,
      potentialLoss: Math.round(potentialLoss * 100) / 100,
      potentialProfit: Math.round(potentialProfit * 100) / 100,
      rrRatio: Math.round(rrRatio * 100) / 100,
      positionSize: Math.round(positionSize * 100) / 100,
      fees: Math.round(totalFeeUsdt * 100) / 100,
      roe: Math.round(roe * 100) / 100
    };

    setCalculationResult(result);
  };

  return (
    <div className="max-w-4xl mx-auto p-6">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-800 dark:text-white mb-2">
          🎯 Advanced Stop Loss Calculator
        </h1>
        <p className="text-gray-600 dark:text-gray-300">
          Calculate optimal stop loss and take profit with custom risk management and risk/reward ratios
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6">
          <h2 className="text-xl font-semibold mb-6 text-gray-800 dark:text-white">Trading Parameters</h2>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Symbol
              </label>
              <select
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
              >
                <option value="BTCUSDT">Bitcoin (BTC/USDT)</option>
                <option value="ETHUSDT">Ethereum (ETH/USDT)</option>
                <option value="SOLUSDT">Solana (SOL/USDT)</option>
                <option value="ADAUSDT">Cardano (ADA/USDT)</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Position Type
              </label>
              <div className="flex space-x-2">
                <button
                  onClick={() => setIsLong(true)}
                  className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${
                    isLong
                      ? 'bg-green-600 text-white'
                      : 'bg-gray-200 dark:bg-gray-600 text-gray-700 dark:text-gray-300'
                  }`}
                >
                  🟢 Long
                </button>
                <button
                  onClick={() => setIsLong(false)}
                  className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${
                    !isLong
                      ? 'bg-red-600 text-white'
                      : 'bg-gray-200 dark:bg-gray-600 text-gray-700 dark:text-gray-300'
                  }`}
                >
                  🔴 Short
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Risk Percentage (%)
                </label>
                <input
                  type="number"
                  value={riskPercentage}
                  onChange={(e) => setRiskPercentage(Number(e.target.value))}
                  step="0.5"
                  min="0.1"
                  max="100"
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Risk/Reward Ratio
                </label>
                <input
                  type="number"
                  value={riskRewardRatio}
                  onChange={(e) => setRiskRewardRatio(Number(e.target.value))}
                  step="0.1"
                  min="0.5"
                  max="10"
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Entry Price ({currency.symbol})
                </label>
                <button
                  onClick={fetchMarketPrice}
                  disabled={isLoadingPrice}
                  className="px-2 py-1 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 disabled:from-blue-300 disabled:to-blue-400 text-white rounded-md text-xs font-medium transition-all duration-200 flex items-center gap-1 shadow-sm hover:shadow-md"
                >
                  {isLoadingPrice ? (
                    <>
                      <div className="w-3 h-3 border border-white border-t-transparent rounded-full animate-spin"></div>
                      <span className="text-xs">Loading {symbol}</span>
                    </>
                  ) : (
                    <>
                       <span className="text-xs">Market</span>
                    </>
                  )}
                </button>
              </div>
              <input
                type="number"
                value={entryPrice}
                onChange={(e) => {
                  const value = e.target.value;
                  setEntryPrice(value === '' ? '' : Number(value));
                }}
                step="0.01"
                min="0"
                placeholder="Ex: 63420.50"
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Target Price ({currency.symbol}) - Optional
              </label>
              <input
                type="number"
                value={targetPrice}
                onChange={(e) => {
                  const value = e.target.value;
                  setTargetPrice(value === '' ? '' : Number(value));
                }}
                step="0.01"
                min="0"
                placeholder="Will be calculated automatically"
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Stop Loss Price ({currency.symbol}) - Optional
              </label>
              <input
                type="number"
                value={stopLossPrice}
                onChange={(e) => {
                  const value = e.target.value;
                  setStopLossPrice(value === '' ? '' : Number(value));
                }}
                step="0.01"
                min="0"
                placeholder="Will be calculated automatically"
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Account Balance ({currency.symbol})
              </label>
              <input
                type="number"
                value={accountBalance}
                onChange={(e) => {
                  const value = e.target.value;
                  setAccountBalance(value === '' ? '' : Number(value));
                }}
                step="0.01"
                min="0"
                placeholder="Ex: 1000.00"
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
                onChange={(e) => {
                  const value = e.target.value;
                  setLeverage(value === '' ? '' : Number(value));
                }}
                step="1"
                min="1"
                max="500"
                placeholder="Ex: 10"
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Fee Rate (%)
              </label>
              <input
                type="number"
                value={feeRate * 100}
                onChange={(e) => setFeeRate(Number(e.target.value) / 100)}
                step="0.01"
                min="0"
                max="1"
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 pt-4">
              <button
                onClick={generateTradePlan}
                className="py-2 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-md font-medium transition-colors"
              >
                📊 Generate Trade Plan
              </button>
              <button
                onClick={calculateOptimalPrices}
                className="py-2 px-4 bg-green-600 hover:bg-green-700 text-white rounded-md font-medium transition-colors"
              >
                🎯 Calculate Optimal Prices
              </button>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6">
          <h2 className="text-xl font-semibold mb-6 text-gray-800 dark:text-white">📋 Trade Plan Results</h2>

          {calculationResult ? (
            <div className="space-y-6">
              <div className="bg-gradient-to-r from-blue-50 to-blue-100 dark:from-blue-900/20 dark:to-blue-800/20 p-4 rounded-lg border border-blue-200 dark:border-blue-700">
                <h3 className="text-lg font-bold text-blue-800 dark:text-blue-200 mb-2">
                  TRADE PLAN: {symbol}
                </h3>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="text-blue-700 dark:text-blue-300">⚖️ Leverage: <span className="font-bold">{typeof leverage === 'number' ? leverage : 1}x</span></div>
                  <div className="text-blue-700 dark:text-blue-300">💰 Equity: <span className="font-bold">{currency.symbol}{typeof accountBalance === 'number' ? accountBalance.toFixed(2) : '0.00'}</span></div>
                  <div className="text-blue-700 dark:text-blue-300">🎯 Risk: <span className="font-bold">{riskPercentage}%</span></div>
                  <div className="text-blue-700 dark:text-blue-300">📈 R/R: <span className="font-bold">1:{riskRewardRatio}</span></div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="bg-red-50 dark:bg-red-900/20 p-4 rounded-lg">
                  <div className="text-red-600 dark:text-red-400 text-sm font-medium mb-1">🔴 Risk</div>
                  <div className="text-xl font-bold text-red-600 dark:text-red-400">
                    {currency.symbol}{calculationResult.riskAmount.toFixed(2)}
                  </div>
                  <div className="text-xs text-red-500 dark:text-red-300">
                    {calculationResult.riskPercentage.toFixed(2)}% of account
                  </div>
                </div>

                <div className="bg-green-50 dark:bg-green-900/20 p-4 rounded-lg">
                  <div className="text-green-600 dark:text-green-400 text-sm font-medium mb-1">🟢 Profit</div>
                  <div className="text-xl font-bold text-green-600 dark:text-green-400">
                    {currency.symbol}{calculationResult.potentialProfit?.toFixed(2) || '0.00'}
                  </div>
                  {calculationResult.roe && (
                    <div className="text-xs text-green-500 dark:text-green-300">
                      🚀 ROE: {calculationResult.roe.toFixed(2)}%
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-gray-50 dark:bg-gray-700 p-4 rounded-lg">
                <h4 className="text-md font-semibold text-gray-800 dark:text-white mb-3">📈 Price Levels</h4>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-red-600 dark:text-red-400">🔴 Stop Loss:</span>
                    <span className="font-bold">{currency.symbol}{calculationResult.stopLossPrice.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-blue-600 dark:text-blue-400">⭐ Entry:</span>
                    <span className="font-bold">{currency.symbol}{typeof entryPrice === 'number' ? entryPrice.toFixed(2) : '0.00'}</span>
                  </div>
                  {calculationResult.targetPrice && (
                    <div className="flex justify-between">
                      <span className="text-green-600 dark:text-green-400">🟢 Take Profit:</span>
                      <span className="font-bold">{currency.symbol}{calculationResult.targetPrice.toFixed(2)}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="bg-purple-50 dark:bg-purple-900/20 p-4 rounded-lg">
                  <div className="text-purple-600 dark:text-purple-400 text-sm font-medium mb-1">📊 Position Size</div>
                  <div className="text-lg font-bold text-purple-600 dark:text-purple-400">
                    {currency.symbol}{calculationResult.positionSize.toFixed(2)}
                  </div>
                  <div className="text-xs text-purple-500 dark:text-purple-300">
                    📦 Quantity: {calculationResult.quantity.toFixed(6)}
                  </div>
                </div>

                <div className="bg-yellow-50 dark:bg-yellow-900/20 p-4 rounded-lg">
                  <div className="text-yellow-600 dark:text-yellow-400 text-sm font-medium mb-1">📈 RR Ratio</div>
                  <div className="text-lg font-bold text-yellow-600 dark:text-yellow-400">
                    1:{calculationResult.rrRatio?.toFixed(2) || '0.00'}
                  </div>
                  <div className="text-xs text-yellow-500 dark:text-yellow-300">
                    🔁 Fees: {currency.symbol}{calculationResult.fees.toFixed(2)}
                  </div>
                </div>
              </div>

              <div className="bg-gradient-to-r from-gray-50 to-gray-100 dark:from-gray-800 dark:to-gray-700 p-4 rounded-lg border">
                <h4 className="text-md font-semibold text-gray-800 dark:text-white mb-2">📋 Trade Summary</h4>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-gray-600 dark:text-gray-300">
                  <div>Position: <span className="font-medium text-gray-800 dark:text-white">{isLong ? '🟢 Long' : '🔴 Short'}</span></div>
                  <div>Symbol: <span className="font-medium text-gray-800 dark:text-white">{symbol}</span></div>
                  <div>Leverage: <span className="font-medium text-gray-800 dark:text-white">{leverage}x</span></div>
                  <div>Fee Rate: <span className="font-medium text-gray-800 dark:text-white">{(feeRate * 100).toFixed(2)}%</span></div>
                  <div>Risk Setting: <span className="font-medium text-gray-800 dark:text-white">{riskPercentage}%</span></div>
                  <div>Target R/R: <span className="font-medium text-gray-800 dark:text-white">1:{riskRewardRatio}</span></div>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-12">
              <div className="text-gray-400 dark:text-gray-500 text-4xl mb-4">📊</div>
              <p className="text-gray-500 dark:text-gray-400 text-lg mb-2">
                Ready to Generate Your Trade Plan
              </p>
              <p className="text-gray-400 dark:text-gray-500 text-sm">
                Enter your trading parameters and click &ldquo;Generate Trade Plan&rdquo; to see detailed analysis
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="mt-8 bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6">
        <h2 className="text-xl font-semibold mb-4 text-gray-800 dark:text-white">Flexible Risk Management</h2>
        <div className="grid md:grid-cols-2 gap-4 text-sm text-gray-600 dark:text-gray-300">
          <div className="space-y-2">
            <div className="flex items-start">
              <span className="text-blue-500 mr-2">🎯</span>
              <span><strong>Custom Risk %:</strong> Choose how much of your account to risk per trade (0.1% to 100%)</span>
            </div>
            <div className="flex items-start">
              <span className="text-green-500 mr-2">📈</span>
              <span><strong>Flexible R/R Ratio:</strong> Set your desired risk/reward ratio from 1:0.5 to 1:10</span>
            </div>
            <div className="flex items-start">
              <span className="text-purple-500 mr-2">⚡</span>
              <span><strong>Automatic Calculation:</strong> Fill only one price (SL or TP) and the other will be calculated automatically</span>
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex items-start">
              <span className="text-orange-500 mr-2">💡</span>
              <span><strong>Conservative:</strong> 1-2% risk with 1:3 ratio for steady growth</span>
            </div>
            <div className="flex items-start">
              <span className="text-yellow-500 mr-2">🚀</span>
              <span><strong>Aggressive:</strong> 3-5% risk with 1:1.5 ratio for high conviction trades</span>
            </div>
            <div className="flex items-start">
              <span className="text-red-500 mr-2">⚠️</span>
              <span><strong>Risk Warning:</strong> Never risk more than you can afford to lose</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}