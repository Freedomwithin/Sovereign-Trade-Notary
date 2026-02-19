import React, { useState } from 'react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import bs58 from 'bs58';
import { fetchDeriverseTrades, Trade } from '../utils/fetchDeriverseTrades';
import { calculateMetrics, Metrics } from '../utils/calculateMetrics';
import './AnalyticsDashboard.css';

const AnalyticsDashboard: React.FC = () => {
    const [walletAddress, setWalletAddress] = useState('');
    const [trades, setTrades] = useState<Trade[]>([]);
    const [metrics, setMetrics] = useState<Metrics | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [chartData, setChartData] = useState<{ time: number; equity: number }[]>([]);

    const handleFetch = async () => {
        if (!walletAddress) return;

        // Validate Base58
        try {
            bs58.decode(walletAddress);
        } catch (e) {
            setError('Invalid Solana wallet address (Base58)');
            return;
        }

        setLoading(true);
        setError('');
        setMetrics(null);
        setChartData([]);

        try {
            // Use devnet for now as standard testing environment
            // In production this would likely be configurable or mainnet
            const data = await fetchDeriverseTrades(walletAddress, 'https://api.devnet.solana.com');
            setTrades(data);

            const calcMetrics = calculateMetrics(data);
            setMetrics(calcMetrics);
            setChartData(calcMetrics.equityCurve);

        } catch (err: any) {
            console.error(err);
            setError(err.message || 'Failed to fetch data');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="analytics-dashboard">
            <div className="dashboard-header">
                <div>
                    <h2 style={{ fontSize: '1.5rem', fontWeight: 'bold' }}>Deriverse Trading Analytics</h2>
                    <p style={{ color: '#a0a0a0', fontSize: '0.9rem' }}>Analyze PnL, Win Rate, and Drawdown</p>
                </div>

                <div className="input-group">
                    <input
                        type="text"
                        value={walletAddress}
                        onChange={(e) => setWalletAddress(e.target.value)}
                        placeholder="Solana Wallet Address"
                    />
                    <button
                        onClick={handleFetch}
                        disabled={loading || !walletAddress}
                    >
                        {loading ? 'Scanning...' : 'Analyze Wallet'}
                    </button>
                </div>
            </div>

            {error && (
                <div style={{
                    backgroundColor: 'rgba(239, 68, 68, 0.1)',
                    color: '#f87171',
                    padding: '10px',
                    borderRadius: '6px',
                    marginBottom: '20px',
                    border: '1px solid #ef4444'
                }}>
                    Error: {error}
                </div>
            )}

            {metrics && (
                <div className="metrics-grid">
                    <MetricCard
                        title="Total PnL (Net)"
                        value={`$${metrics.totalPnL.toFixed(2)}`}
                        color={metrics.totalPnL >= 0 ? '#4ade80' : '#f87171'}
                    />
                    <MetricCard
                        title="Win Rate"
                        value={`${metrics.winRate.toFixed(1)}%`}
                        color={metrics.winRate > 50 ? '#4ade80' : 'white'}
                    />
                    <MetricCard
                        title="Profit Factor"
                        value={metrics.profitFactor === Infinity ? 'Inf' : metrics.profitFactor.toFixed(2)}
                        color={metrics.profitFactor > 1.5 ? '#4ade80' : 'white'}
                    />
                    <MetricCard
                        title="Max Drawdown"
                        value={`${metrics.maxDrawdown.toFixed(1)}%`}
                        color="#f87171"
                    />
                </div>
            )}

            {chartData.length > 0 && (
                <div className="chart-container">
                    <h3>Cumulative PnL</h3>
                    <div style={{ width: '100%', height: '350px' }}>
                        <ResponsiveContainer>
                            <AreaChart data={chartData}>
                                <defs>
                                    <linearGradient id="colorEquity" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" stroke="#404040" vertical={false} />
                                <XAxis
                                    dataKey="time"
                                    tickFormatter={(tick) => new Date(tick).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                                    stroke="#9ca3af"
                                    fontSize={12}
                                    tickMargin={10}
                                />
                                <YAxis
                                    stroke="#9ca3af"
                                    fontSize={12}
                                    tickFormatter={(val) => `$${val}`}
                                />
                                <Tooltip
                                    contentStyle={{ backgroundColor: '#1f2937', borderColor: '#374151', borderRadius: '4px', color: '#fff' }}
                                    itemStyle={{ color: '#3b82f6' }}
                                    labelStyle={{ color: '#9ca3af', marginBottom: '5px' }}
                                    labelFormatter={(label) => new Date(label).toLocaleString()}
                                    formatter={(value: any) => [`$${parseFloat(value).toFixed(2)}`, 'Equity']}
                                />
                                <Area
                                    type="monotone"
                                    dataKey="equity"
                                    stroke="#3b82f6"
                                    strokeWidth={2}
                                    fillOpacity={1}
                                    fill="url(#colorEquity)"
                                />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            )}
        </div>
    );
};

const MetricCard = ({ title, value, color }: { title: string, value: string, color?: string }) => (
    <div className="metric-card">
        <div className="metric-title">{title}</div>
        <div className="metric-value" style={{ color: color || 'white' }}>{value}</div>
    </div>
);

export default AnalyticsDashboard;
