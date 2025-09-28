'use client';

import { useState, useEffect, useRef } from 'react';
import { useCurrency } from '@/contexts/CurrencyContext';

interface StopLossData {
  symbol: string;
  currentPrice: number;
  entryPrice: number;
  stopLossPrice: number;
  leverage: number;
  positionSize: number;
  currentPnL: number;
  riskAmount: number;
  stopLossTriggered: boolean;
  timestamp: number;
}

interface CandleData {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  pnl: number;
}

interface PricePoint {
  price: number;
  timestamp: number;
  pnl: number;
}

const SUPPORTED_SYMBOLS = [
  { value: 'BTCUSDT', label: 'Bitcoin (BTC)', defaultPrice: 109000 },
  { value: 'ETHUSDT', label: 'Ethereum (ETH)', defaultPrice: 4000 },
  { value: 'SOLUSDT', label: 'Solana (SOL)', defaultPrice: 200 }
];

const TIMEFRAMES = [
  { value: '1m', label: '1m', interval: 60000, updateInterval: 1000 },
  { value: '5m', label: '5m', interval: 300000, updateInterval: 5000 },
  { value: '1h', label: '1h', interval: 3600000, updateInterval: 10000 },
  { value: '4h', label: '4h', interval: 14400000, updateInterval: 30000 },
  { value: '1d', label: '1d', interval: 86400000, updateInterval: 60000 },
  { value: '1w', label: '1w', interval: 604800000, updateInterval: 300000 }
];

export default function RealTimeStopLoss() {
  const { currency } = useCurrency();
  const [symbol, setSymbol] = useState('BTCUSDT');
  const [entryPrice, setEntryPrice] = useState(109000);
  const [stopLossPrice, setStopLossPrice] = useState(108700); // Default for long position
  const [leverage, setLeverage] = useState(120);
  const [positionSize, setPositionSize] = useState(6000);
  const [isLong, setIsLong] = useState(true);
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [currentData, setCurrentData] = useState<StopLossData | null>(null);
  const [priceHistory, setPriceHistory] = useState<PricePoint[]>([]);
  const [candleHistory, setCandleHistory] = useState<CandleData[]>([]);
  const [alerts, setAlerts] = useState<string[]>([]);
  const [timeframe, setTimeframe] = useState('5m');
  const [chartType, setChartType] = useState<'line' | 'candlestick'>('candlestick');
  const [currentCandle, setCurrentCandle] = useState<CandleData | null>(null);
  const [isLoadingPrice, setIsLoadingPrice] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const monitoringInterval = useRef<NodeJS.Timeout | null>(null);

  const initializeStaticData = () => {
    if (candleHistory.length === 0) return;

    const lastCandle = candleHistory[candleHistory.length - 1];
    const staticPrice = lastCandle.close;
    const quantity = positionSize / entryPrice;
    const staticPnL = isLong
      ? (staticPrice - entryPrice) * quantity * leverage
      : (entryPrice - staticPrice) * quantity * leverage;

    const riskAmount = Math.abs((stopLossPrice - entryPrice) * quantity * leverage);

    const staticData: StopLossData = {
      symbol,
      currentPrice: staticPrice,
      entryPrice,
      stopLossPrice,
      leverage,
      positionSize,
      currentPnL: staticPnL,
      riskAmount,
      stopLossTriggered: false,
      timestamp: Date.now()
    };

    setCurrentData(staticData);
  };

  const fetchMarketPrice = async () => {
    setIsLoadingPrice(true);
    try {
      const response = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${symbol}`);
      const data = await response.json();
      const price = Math.round(parseFloat(data.price));
      setEntryPrice(price);

      // Update the current chart price to match the market price
      if (candleHistory.length > 0) {
        const lastCandle = candleHistory[candleHistory.length - 1];
        const updatedCandle = {
          ...lastCandle,
          close: price,
          high: Math.max(lastCandle.high, price),
          low: Math.min(lastCandle.low, price)
        };

        setCandleHistory(prev => [...prev.slice(0, -1), updatedCandle]);

        // Update current data with the new market price
        const quantity = positionSize / price;
        const currentPnL = isLong
          ? (price - price) * quantity * leverage  // PnL will be 0 since entry = current
          : (price - price) * quantity * leverage;

        setCurrentData(prevData => prevData ? {
          ...prevData,
          currentPrice: price,
          entryPrice: price
        } : null);
      }
    } catch (error) {
      console.error('Error fetching market price:', error);
      // Use the current chart price as fallback if available
      const currentPrice = candleHistory.length > 0
        ? candleHistory[candleHistory.length - 1].close
        : SUPPORTED_SYMBOLS.find(s => s.value === symbol)?.defaultPrice || 109000;
      setEntryPrice(Math.round(currentPrice));
    } finally {
      setIsLoadingPrice(false);
    }
  };

  const generateHistoricalData = () => {
    // Use entry price if set, otherwise use current chart price, otherwise use default
    const basePrice = entryPrice ||
      (candleHistory.length > 0 ? candleHistory[candleHistory.length - 1].close : null) ||
      SUPPORTED_SYMBOLS.find(s => s.value === symbol)?.defaultPrice || 109000;
    const candles: CandleData[] = [];
    const prices: PricePoint[] = [];

    // Generate 50 historical candles
    for (let i = 49; i >= 0; i--) {
      const selectedTimeframe = TIMEFRAMES.find(tf => tf.value === timeframe);
      const timeInterval = selectedTimeframe ? selectedTimeframe.interval : 300000;
      const timestamp = Date.now() - (i * timeInterval);

      const prevCandle = candles[candles.length - 1];
      const open = prevCandle ? prevCandle.close : basePrice * (0.98 + Math.random() * 0.04);

      const volatility = 0.0008; // Reduced volatility for more realistic historical data
      const trend = (Math.random() - 0.5) * 0.0005; // Smaller trend component

      const priceChanges = Array.from({length: 4}, () =>
        (Math.random() - 0.5) * 2 * volatility * basePrice + trend * basePrice
      );

      const prices_intra = priceChanges.map(change => open + change);
      const close = open + priceChanges[3];

      const high = Math.max(open, close, ...prices_intra) + Math.random() * volatility * basePrice * 0.3;
      const low = Math.min(open, close, ...prices_intra) - Math.random() * volatility * basePrice * 0.3;

      const volume = 800 + Math.random() * 3000;

      const quantity = positionSize / entryPrice;
      const currentPnL = isLong
        ? (close - entryPrice) * quantity * leverage
        : (entryPrice - close) * quantity * leverage;

      const candle: CandleData = {
        timestamp,
        open,
        high,
        low,
        close,
        volume,
        pnl: currentPnL
      };

      const pricePoint: PricePoint = {
        price: close,
        timestamp,
        pnl: currentPnL
      };

      candles.push(candle);
      prices.push(pricePoint);
    }

    setCandleHistory(candles);
    setPriceHistory(prices);
  };

  const updateRealtimeCandle = () => {
    if (candleHistory.length === 0) return;

    const lastCandle = candleHistory[candleHistory.length - 1];
    const basePrice = lastCandle.close;

    // Only update prices if monitoring, otherwise use static price
    let newPrice = basePrice;
    if (isMonitoring) {
      const volatility = 0.0003; // Reduced volatility for more realistic movements
      // Smooth price movements with trend continuation
      const trend = Math.random() > 0.5 ? 1 : -1;
      const priceChange = (Math.random() * volatility + (trend * volatility * 0.2)) * basePrice;
      newPrice = Math.max(0, basePrice + priceChange);
    }

    const quantity = positionSize / entryPrice;
    const currentPnL = isLong
      ? (newPrice - entryPrice) * quantity * leverage
      : (entryPrice - newPrice) * quantity * leverage;

    // Only update candles if monitoring
    if (isMonitoring) {
      // Better candle formation logic
      const timeSinceStart = Date.now() - lastCandle.timestamp;
      const timeframeMs = TIMEFRAMES.find(tf => tf.value === timeframe)?.interval || 300000;

      // If it's time for a new candle, create one
      if (timeSinceStart >= timeframeMs) {
      const newCandle: CandleData = {
        timestamp: Date.now(),
        open: lastCandle.close, // Start from previous candle's close
        high: Math.max(lastCandle.close, newPrice),
        low: Math.min(lastCandle.close, newPrice),
        close: newPrice,
        volume: 500 + Math.random() * 2000,
        pnl: currentPnL
      };

      setCandleHistory(prev => {
        const updated = [...prev, newCandle];
        return updated.slice(-50);
      });

      setCurrentCandle(newCandle);

      // Add new point to price history
      setPriceHistory(prev => {
        const newPricePoint: PricePoint = {
          price: newPrice,
          timestamp: Date.now(),
          pnl: currentPnL
        };
        const updated = [...prev, newPricePoint];
        return updated.slice(-50);
      });
    } else {
      // Update the current candle
      const updatedCandle: CandleData = {
        ...lastCandle,
        close: newPrice,
        high: Math.max(lastCandle.high, newPrice),
        low: Math.min(lastCandle.low, newPrice),
        volume: lastCandle.volume + Math.random() * 50,
        pnl: currentPnL,
        timestamp: lastCandle.timestamp // Keep original timestamp
      };

      setCandleHistory(prev => {
        const updated = [...prev.slice(0, -1), updatedCandle];
        return updated;
      });

      setCurrentCandle(updatedCandle);

      // Update last point in price history
      setPriceHistory(prev => {
        const newPricePoint: PricePoint = {
          price: newPrice,
          timestamp: Date.now(),
          pnl: currentPnL
        };
        const updated = [...prev.slice(0, -1), newPricePoint];
        return updated;
      });
    }
    } // Close the if (isMonitoring) block

    // Update current data
    const riskAmount = Math.abs((stopLossPrice - entryPrice) * quantity * leverage);
    const stopLossTriggered = isLong
      ? newPrice <= stopLossPrice  // Long: stop loss when price goes DOWN (below stop loss)
      : newPrice >= stopLossPrice; // Short: stop loss when price goes UP (above stop loss)

    // Debug info
    if (stopLossTriggered) {
      console.log(`Stop Loss Triggered: Position=${isLong ? 'Long' : 'Short'}, Price=${newPrice}, StopLoss=${stopLossPrice}, Entry=${entryPrice}, Monitoring=${isMonitoring}`);
    }

    const newData: StopLossData = {
      symbol,
      currentPrice: isMonitoring ? newPrice : basePrice, // Use static price when not monitoring
      entryPrice,
      stopLossPrice,
      leverage,
      positionSize,
      currentPnL: isMonitoring ? currentPnL : 0, // Reset PnL when not monitoring
      riskAmount,
      stopLossTriggered: isMonitoring ? stopLossTriggered : false, // No triggers when not monitoring
      timestamp: Date.now()
    };

    setCurrentData(newData);

    if (stopLossTriggered && isMonitoring) {
      setAlerts(prev => [
        `🚨 STOP LOSS TRIGGERED! Price: ${currency.symbol}${newPrice.toFixed(0)} | Loss: ${currency.symbol}${(-riskAmount).toFixed(0)}`,
        ...prev.slice(0, 4)
      ]);
      setIsMonitoring(false);
    } else if (isMonitoring) {
      // Clear stop loss alerts if position is back in safe zone
      setAlerts(prev => prev.filter(alert => !alert.includes('STOP LOSS TRIGGERED')));

      if (Math.abs(currentPnL) > riskAmount * 0.8) {
        setAlerts(prev => [
          `⚠️ WARNING: Approaching stop loss! Current PnL: ${currency.symbol}${currentPnL.toFixed(0)}`,
          ...prev.slice(0, 4)
        ]);
      }
    }
  };

  const startMonitoring = () => {
    setIsMonitoring(true);
    setAlerts([]);

    // Generate historical data first
    generateHistoricalData();

    // Start real-time updates with appropriate interval for timeframe
    const selectedTimeframe = TIMEFRAMES.find(tf => tf.value === timeframe);
    const updateInterval = selectedTimeframe ? selectedTimeframe.updateInterval : 5000;
    monitoringInterval.current = setInterval(updateRealtimeCandle, updateInterval);
  };

  const stopMonitoring = () => {
    setIsMonitoring(false);
    if (monitoringInterval.current) {
      clearInterval(monitoringInterval.current);
      monitoringInterval.current = null;
    }
    // Clear all alerts when stopping monitoring
    setAlerts([]);
  };

  const changeTimeframe = (newTimeframe: string) => {
    setTimeframe(newTimeframe);

    // Always regenerate historical data for new timeframe
    setTimeout(() => {
      generateHistoricalData();
    }, 100);

    // If monitoring, update with new timeframe interval
    if (isMonitoring) {
      if (monitoringInterval.current) {
        clearInterval(monitoringInterval.current);
      }
      const selectedTimeframe = TIMEFRAMES.find(tf => tf.value === newTimeframe);
      const updateInterval = selectedTimeframe ? selectedTimeframe.updateInterval : 5000;
      monitoringInterval.current = setInterval(updateRealtimeCandle, updateInterval);
    }
  };

  useEffect(() => {
    // Generate initial historical data when component mounts
    generateHistoricalData();

    // Initialize currentData for display even when not monitoring
    setTimeout(() => {
      if (candleHistory.length > 0) {
        initializeStaticData();
      }
    }, 100);

    return () => {
      if (monitoringInterval.current) {
        clearInterval(monitoringInterval.current);
      }
    };
  }, []);

  // Regenerate data when symbol changes
  useEffect(() => {
    generateHistoricalData();

    // Initialize currentData after data generation
    setTimeout(() => {
      if (candleHistory.length > 0) {
        initializeStaticData();
      }
    }, 100);
  }, [symbol, timeframe]);

  useEffect(() => {
    drawChart();
  }, [priceHistory, candleHistory, entryPrice, stopLossPrice, chartType, zoomLevel]);

  const drawChart = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Optimize performance
    ctx.save();

    // Set canvas background
    ctx.fillStyle = '#0B0E18';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const dataToUse = chartType === 'candlestick' ? candleHistory : priceHistory;
    if (dataToUse.length === 0) {
      ctx.restore();
      return;
    }

    const padding = 60;
    const chartWidth = canvas.width - 2 * padding;
    const chartHeight = canvas.height - 2 * padding;

    // Calculate price range with zoom
    let minPrice, maxPrice;
    if (chartType === 'candlestick') {
      const candles = candleHistory;
      const lows = candles.map(c => c.low);
      const highs = candles.map(c => c.high);
      // Include current price, entry price and stop loss in range calculation
      const currentPrice = currentData?.currentPrice || (candles.length > 0 ? candles[candles.length - 1].close : entryPrice);
      const baseMin = Math.min(...lows, stopLossPrice, currentPrice, entryPrice);
      const baseMax = Math.max(...highs, entryPrice, currentPrice, stopLossPrice);

      // Apply zoom
      const center = (baseMax + baseMin) / 2;
      const range = (baseMax - baseMin) / zoomLevel;
      minPrice = center - range / 2;
      maxPrice = center + range / 2;
    } else {
      const prices = priceHistory.map(p => p.price);
      // Include current price, entry price and stop loss in range calculation
      const currentPrice = currentData?.currentPrice || (prices.length > 0 ? prices[prices.length - 1] : entryPrice);
      const baseMin = Math.min(...prices, stopLossPrice, currentPrice, entryPrice);
      const baseMax = Math.max(...prices, entryPrice, currentPrice, stopLossPrice);

      // Apply zoom
      const center = (baseMax + baseMin) / 2;
      const range = (baseMax - baseMin) / zoomLevel;
      minPrice = center - range / 2;
      maxPrice = center + range / 2;
    }

    const priceRange = maxPrice - minPrice;

    // Draw professional grid
    const gridColor = '#1A1D2E';
    const gridLineColor = '#2A2D42';

    // Horizontal grid lines
    const gridLines = 8;
    ctx.strokeStyle = gridLineColor;
    ctx.lineWidth = 0.5;
    ctx.setLineDash([2, 4]);

    for (let i = 0; i <= gridLines; i++) {
      const y = padding + (i / gridLines) * chartHeight;
      ctx.beginPath();
      ctx.moveTo(padding, y);
      ctx.lineTo(canvas.width - padding, y);
      ctx.stroke();

      // Price labels
      const price = maxPrice - (i / gridLines) * priceRange;
      ctx.fillStyle = '#6B7280';
      ctx.font = '11px Inter, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`${currency.symbol}${price.toFixed(0)}`, padding - 10, y + 4);
    }

    // Vertical grid lines
    const timeLines = 6;
    for (let i = 0; i <= timeLines; i++) {
      const x = padding + (i / timeLines) * chartWidth;
      ctx.beginPath();
      ctx.moveTo(x, padding);
      ctx.lineTo(x, canvas.height - padding);
      ctx.stroke();
    }

    ctx.setLineDash([]);

    // Draw trading levels
    const entryY = padding + (maxPrice - entryPrice) / priceRange * chartHeight;
    const stopLossY = padding + (maxPrice - stopLossPrice) / priceRange * chartHeight;

    // Entry level
    ctx.strokeStyle = '#3B82F6';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 4]);
    ctx.beginPath();
    ctx.moveTo(padding, entryY);
    ctx.lineTo(canvas.width - padding, entryY);
    ctx.stroke();

    // Stop loss level
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 4]);
    ctx.beginPath();
    ctx.moveTo(padding, stopLossY);
    ctx.lineTo(canvas.width - padding, stopLossY);
    ctx.stroke();

    ctx.setLineDash([]);

    // Draw chart data
    if (chartType === 'candlestick' && candleHistory.length > 0) {
      // Draw candlesticks with better performance
      const candleWidth = Math.max(2, Math.min(8, chartWidth / candleHistory.length * 0.8));

      // Batch drawing operations
      const greenWicks: Array<{x: number, highY: number, lowY: number}> = [];
      const redWicks: Array<{x: number, highY: number, lowY: number}> = [];
      const greenBodies: Array<{x: number, bodyY: number, bodyHeight: number, candleWidth: number}> = [];
      const redBodies: Array<{x: number, bodyY: number, bodyHeight: number, candleWidth: number}> = [];

      candleHistory.forEach((candle, index) => {
        const x = padding + (index / (candleHistory.length - 1)) * chartWidth;
        const openY = padding + (maxPrice - candle.open) / priceRange * chartHeight;
        const closeY = padding + (maxPrice - candle.close) / priceRange * chartHeight;
        const highY = padding + (maxPrice - candle.high) / priceRange * chartHeight;
        const lowY = padding + (maxPrice - candle.low) / priceRange * chartHeight;

        const isGreen = candle.close >= candle.open;
        const bodyHeight = Math.abs(openY - closeY);
        const bodyY = Math.min(openY, closeY);

        // Collect wick data
        if (isGreen) {
          greenWicks.push({x, highY, lowY});
          greenBodies.push({x, bodyY, bodyHeight, candleWidth});
        } else {
          redWicks.push({x, highY, lowY});
          redBodies.push({x, bodyY, bodyHeight, candleWidth});
        }
      });

      // Draw all green wicks at once
      if (greenWicks.length > 0) {
        ctx.strokeStyle = '#22C55E';
        ctx.lineWidth = 1;
        ctx.beginPath();
        greenWicks.forEach(wick => {
          ctx.moveTo(wick.x, wick.highY);
          ctx.lineTo(wick.x, wick.lowY);
        });
        ctx.stroke();
      }

      // Draw all red wicks at once
      if (redWicks.length > 0) {
        ctx.strokeStyle = '#EF4444';
        ctx.lineWidth = 1;
        ctx.beginPath();
        redWicks.forEach(wick => {
          ctx.moveTo(wick.x, wick.highY);
          ctx.lineTo(wick.x, wick.lowY);
        });
        ctx.stroke();
      }

      // Draw all green bodies at once
      if (greenBodies.length > 0) {
        ctx.fillStyle = '#22C55E';
        greenBodies.forEach(body => {
          if (body.bodyHeight < 1) {
            ctx.fillRect(body.x - body.candleWidth/2, body.bodyY, body.candleWidth, 1);
          } else {
            ctx.fillRect(body.x - body.candleWidth/2, body.bodyY, body.candleWidth, body.bodyHeight);
          }
        });
      }

      // Draw all red bodies at once
      if (redBodies.length > 0) {
        ctx.fillStyle = '#EF4444';
        redBodies.forEach(body => {
          if (body.bodyHeight < 1) {
            ctx.fillRect(body.x - body.candleWidth/2, body.bodyY, body.candleWidth, 1);
          } else {
            ctx.fillRect(body.x - body.candleWidth/2, body.bodyY, body.candleWidth, body.bodyHeight);
          }
        });
      }
    } else {
      // Draw line chart
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 2;
      ctx.beginPath();

      priceHistory.forEach((point, index) => {
        const x = padding + (index / (priceHistory.length - 1)) * chartWidth;
        const y = padding + (maxPrice - point.price) / priceRange * chartHeight;

        if (index === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      });
      ctx.stroke();

      // Add glow effect
      ctx.shadowColor = '#10B981';
      ctx.shadowBlur = 10;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    // Draw price labels
    ctx.fillStyle = '#3B82F6';
    ctx.font = 'bold 12px Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Entry: ${currency.symbol}${entryPrice.toFixed(0)}`, padding + 10, entryY - 8);

    ctx.fillStyle = '#EF4444';
    ctx.fillText(`Stop Loss: ${currency.symbol}${stopLossPrice.toFixed(0)}`, padding + 10, stopLossY + 20);

    // Draw border
    ctx.strokeStyle = '#374151';
    ctx.lineWidth = 1;
    ctx.strokeRect(padding, padding, chartWidth, chartHeight);

    ctx.restore();
  };

  return (
    <div className="max-w-6xl mx-auto p-6">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-800 dark:text-white mb-2">
          📊 Real Time Trade Simulation
        </h1>
        <p className="text-gray-600 dark:text-gray-300">
          Simulate real-time trading with stop loss monitoring and risk management alerts
        </p>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6">
            <h2 className="text-xl font-semibold mb-6 text-gray-800 dark:text-white">Position Setup</h2>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Symbol
                </label>
                <select
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value)}
                  disabled={isMonitoring}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white disabled:opacity-50"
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
                  Position Type
                </label>
                <div className="flex space-x-2">
                  <button
                    onClick={() => {
                      setIsLong(true);
                      // Auto-adjust stop loss for long position (below entry price)
                      if (stopLossPrice >= entryPrice) {
                        setStopLossPrice(entryPrice - 300); // Set stop loss below entry
                      }
                    }}
                    disabled={isMonitoring}
                    className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${
                      isLong
                        ? 'bg-green-600 text-white'
                        : 'bg-gray-200 dark:bg-gray-600 text-gray-700 dark:text-gray-300'
                    } disabled:opacity-50`}
                  >
                    🟢 Long
                  </button>
                  <button
                    onClick={() => {
                      setIsLong(false);
                      // Auto-adjust stop loss for short position (above entry price)
                      if (stopLossPrice <= entryPrice) {
                        setStopLossPrice(entryPrice + 300); // Set stop loss above entry
                      }
                    }}
                    disabled={isMonitoring}
                    className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${
                      !isLong
                        ? 'bg-red-600 text-white'
                        : 'bg-gray-200 dark:bg-gray-600 text-gray-700 dark:text-gray-300'
                    } disabled:opacity-50`}
                  >
                    🔴 Short
                  </button>
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Entry Price ({currency.symbol})
                  </label>
                  <button
                    onClick={fetchMarketPrice}
                    disabled={isLoadingPrice || isMonitoring}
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
                  onChange={(e) => setEntryPrice(Number(e.target.value))}
                  disabled={isMonitoring}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white disabled:opacity-50"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Stop Loss Price ({currency.symbol})
                </label>
                <input
                  type="number"
                  value={stopLossPrice}
                  onChange={(e) => setStopLossPrice(Number(e.target.value))}
                  disabled={isMonitoring}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white disabled:opacity-50"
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
                  disabled={isMonitoring}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white disabled:opacity-50"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Position Size ({currency.symbol})
                </label>
                <input
                  type="number"
                  value={positionSize}
                  onChange={(e) => setPositionSize(Number(e.target.value))}
                  disabled={isMonitoring}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white disabled:opacity-50"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Chart Type
                </label>
                <div className="flex space-x-2 mb-4">
                  <button
                    onClick={() => setChartType('candlestick')}
                    className={`flex-1 py-2 px-3 rounded-md text-sm font-medium transition-colors ${
                      chartType === 'candlestick'
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-200 dark:bg-gray-600 text-gray-700 dark:text-gray-300'
                    }`}
                  >
                    📊 Candlesticks
                  </button>
                  <button
                    onClick={() => setChartType('line')}
                    className={`flex-1 py-2 px-3 rounded-md text-sm font-medium transition-colors ${
                      chartType === 'line'
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-200 dark:bg-gray-600 text-gray-700 dark:text-gray-300'
                    }`}
                  >
                    📈 Line
                  </button>
                </div>
              </div>

              <button
                onClick={isMonitoring ? stopMonitoring : startMonitoring}
                className={`w-full py-2 px-4 rounded-md font-medium transition-colors ${
                  isMonitoring
                    ? 'bg-red-600 hover:bg-red-700 text-white'
                    : 'bg-green-600 hover:bg-green-700 text-white'
                }`}
              >
                {isMonitoring ? '⏹️ Stop Monitoring' : '▶️ Start Monitoring'}
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-semibold text-gray-800 dark:text-white">
                Professional {symbol} Chart
              </h2>
              <div className="flex items-center space-x-3">
                {/* Zoom Controls */}
                <div className="flex items-center space-x-1 bg-gray-100 dark:bg-gray-700 p-1 rounded-lg">
                  <button
                    onClick={() => setZoomLevel(Math.max(0.5, zoomLevel - 0.5))}
                    className="px-2 py-1 rounded-md text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-white dark:hover:bg-gray-600 transition-all duration-200"
                    title="Zoom Out"
                  >
                    🔍-
                  </button>
                  <span className="px-2 py-1 text-xs font-medium text-gray-600 dark:text-gray-300">
                    {zoomLevel.toFixed(1)}x
                  </span>
                  <button
                    onClick={() => setZoomLevel(Math.min(5, zoomLevel + 0.5))}
                    className="px-2 py-1 rounded-md text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-white dark:hover:bg-gray-600 transition-all duration-200"
                    title="Zoom In"
                  >
                    🔍+
                  </button>
                </div>

                {/* Timeframe Buttons */}
                <div className="flex space-x-1 bg-gray-100 dark:bg-gray-700 p-1 rounded-lg">
                  {TIMEFRAMES.map((tf) => (
                    <button
                      key={tf.value}
                      onClick={() => changeTimeframe(tf.value)}
                      className={`px-3 py-1 rounded-md text-xs font-medium transition-all duration-200 ${
                        timeframe === tf.value
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-gray-600 dark:text-gray-300 hover:bg-white dark:hover:bg-gray-600'
                      }`}
                    >
                      {tf.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="relative">
              <canvas
                ref={canvasRef}
                width={800}
                height={400}
                className="w-full rounded-md"
                style={{ backgroundColor: '#0B0E18' }}
              />

              {/* Chart overlay controls */}
              <div className="absolute top-4 left-4 flex space-x-2">
                {currentData && (
                  <div className="bg-black/30 backdrop-blur-sm rounded-lg px-3 py-1 border border-white/10">
                    <span className="text-white text-sm font-medium">
                      {currency.symbol}{currentData.currentPrice.toFixed(0)}
                    </span>
                  </div>
                )}
              </div>

              {/* Volume indicator */}
              {chartType === 'candlestick' && currentCandle && (
                <div className="absolute bottom-4 left-4 bg-black/20 backdrop-blur-sm rounded-lg px-3 py-1">
                  <span className="text-white text-xs">
                    Vol: {currentCandle.volume.toFixed(0)}
                  </span>
                </div>
              )}
            </div>
          </div>

          {currentData && (
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6">
              <h2 className="text-xl font-semibold mb-4 text-gray-800 dark:text-white">Position Status</h2>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-lg text-center">
                  <div className="text-blue-600 dark:text-blue-400 text-sm font-medium mb-1">Current Price</div>
                  <div className="text-xl font-bold text-blue-600 dark:text-blue-400">
                    {currency.symbol}{currentData.currentPrice.toFixed(0)}
                  </div>
                </div>

                <div className={`p-4 rounded-lg text-center ${
                  currentData.currentPnL >= 0
                    ? 'bg-green-50 dark:bg-green-900/20'
                    : 'bg-red-50 dark:bg-red-900/20'
                }`}>
                  <div className={`text-sm font-medium mb-1 ${
                    currentData.currentPnL >= 0
                      ? 'text-green-600 dark:text-green-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}>
                    Current PnL
                  </div>
                  <div className={`text-xl font-bold ${
                    currentData.currentPnL >= 0
                      ? 'text-green-600 dark:text-green-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}>
                    {currency.symbol}{currentData.currentPnL.toFixed(0)}
                  </div>
                </div>

                <div className="bg-red-50 dark:bg-red-900/20 p-4 rounded-lg text-center">
                  <div className="text-red-600 dark:text-red-400 text-sm font-medium mb-1">Risk Amount</div>
                  <div className="text-xl font-bold text-red-600 dark:text-red-400">
                    {currency.symbol}{currentData.riskAmount.toFixed(0)}
                  </div>
                </div>

                <div className={`p-4 rounded-lg text-center ${
                  currentData.stopLossTriggered
                    ? 'bg-red-100 dark:bg-red-900/40'
                    : 'bg-gray-50 dark:bg-gray-700'
                }`}>
                  <div className={`text-sm font-medium mb-1 ${
                    currentData.stopLossTriggered
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-gray-600 dark:text-gray-400'
                  }`}>
                    Status
                  </div>
                  <div className={`text-lg font-bold ${
                    currentData.stopLossTriggered
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-green-600 dark:text-green-400'
                  }`}>
                    {currentData.stopLossTriggered ? '🚨 TRIGGERED' : '✅ ACTIVE'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {alerts.length > 0 && (
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6">
              <h2 className="text-xl font-semibold mb-4 text-gray-800 dark:text-white">Alerts</h2>
              <div className="space-y-2">
                {alerts.map((alert, index) => (
                  <div
                    key={index}
                    className="p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-700 rounded-md text-yellow-800 dark:text-yellow-200 text-sm"
                  >
                    {alert}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}