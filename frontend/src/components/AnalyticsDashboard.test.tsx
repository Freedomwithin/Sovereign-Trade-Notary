
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect } from 'vitest';
import AnalyticsDashboard from './AnalyticsDashboard';
import * as fetchUtils from '../utils/fetchDeriverseTrades';
import React from 'react';

// Mock recharts
vi.mock('recharts', () => {
    return {
        ResponsiveContainer: ({ children }: any) => <div data-testid="chart-container">{children}</div>,
        AreaChart: ({ children }: any) => <div data-testid="area-chart">{children}</div>,
        Area: () => <div>Area</div>,
        XAxis: () => <div>XAxis</div>,
        YAxis: () => <div>YAxis</div>,
        CartesianGrid: () => <div>Grid</div>,
        Tooltip: () => <div>Tooltip</div>,
    };
});

// Mock fetchDeriverseTrades
vi.mock('../utils/fetchDeriverseTrades', () => ({
    fetchDeriverseTrades: vi.fn()
}));

describe('AnalyticsDashboard', () => {
    it('renders correctly', () => {
        render(<AnalyticsDashboard />);
        expect(screen.getByText('Deriverse Trading Analytics')).toBeInTheDocument();
        expect(screen.getByPlaceholderText('Solana Wallet Address')).toBeInTheDocument();
    });

    it('handles input change', () => {
        render(<AnalyticsDashboard />);
        const input = screen.getByPlaceholderText('Solana Wallet Address') as HTMLInputElement;
        fireEvent.change(input, { target: { value: '11111111111111111111111111111111' } });
        expect(input.value).toBe('11111111111111111111111111111111');
    });

    it('fetches and displays data', async () => {
        const mockTrades: any[] = [
            { id: '1', timestamp: 1000, symbol: 'SOL', side: 'buy', price: 100, size: 1, fee: 0, type: 'spot' },
            { id: '2', timestamp: 2000, symbol: 'SOL', side: 'sell', price: 110, size: 1, fee: 0, type: 'spot' }
        ];

        (fetchUtils.fetchDeriverseTrades as any).mockResolvedValue(mockTrades);

        render(<AnalyticsDashboard />);

        const input = screen.getByPlaceholderText('Solana Wallet Address');
        fireEvent.change(input, { target: { value: '11111111111111111111111111111111' } });

        const button = screen.getByText('Analyze Wallet');
        fireEvent.click(button);

        await waitFor(() => {
            expect(screen.getByText('Total PnL (Net)')).toBeInTheDocument();
            // We use regex because value might be wrapped in metric-value
            expect(screen.getByText(/\$10.00/)).toBeInTheDocument();
            expect(screen.getByTestId('area-chart')).toBeInTheDocument();
        });
    });

    it('shows error on invalid address', async () => {
        render(<AnalyticsDashboard />);
        const input = screen.getByPlaceholderText('Solana Wallet Address');
        fireEvent.change(input, { target: { value: 'invalid-address' } });

        const button = screen.getByText('Analyze Wallet');
        fireEvent.click(button);

        await waitFor(() => {
            expect(screen.getByText(/Invalid Solana wallet address/i)).toBeInTheDocument();
        });
    });
});
