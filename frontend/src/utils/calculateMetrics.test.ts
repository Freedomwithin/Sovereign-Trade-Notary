
import { describe, it, expect } from 'vitest';
import { calculateMetrics } from './calculateMetrics';
import { Trade } from './fetchDeriverseTrades';

describe('calculateMetrics', () => {
    const mockTrade = (timestamp: number, symbol: string, side: 'buy' | 'sell', price: number, size: number, fee: number = 0): Trade => ({
        id: Math.random().toString(),
        timestamp,
        symbol,
        side,
        price,
        size,
        volume: price * size,
        fee,
        type: 'spot',
        signature: 'sig'
    });

    it('should calculate metrics for a single profitable trade', () => {
        const trades: Trade[] = [
            mockTrade(100, 'SOL', 'buy', 100, 1),
            mockTrade(200, 'SOL', 'sell', 110, 1)
        ];

        const metrics = calculateMetrics(trades);

        expect(metrics.totalPnL).toBe(10); // (110 - 100) * 1
        expect(metrics.winRate).toBe(100); // 1 win / 1 trade
        expect(metrics.profitFactor).toBe(Infinity);
        expect(metrics.maxDrawdown).toBe(0);
    });

    it('should calculate metrics for a losing trade', () => {
        const trades: Trade[] = [
            mockTrade(100, 'SOL', 'buy', 100, 1),
            mockTrade(200, 'SOL', 'sell', 90, 1)
        ];

        const metrics = calculateMetrics(trades);

        expect(metrics.totalPnL).toBe(-10);
        expect(metrics.winRate).toBe(0);
        expect(metrics.profitFactor).toBe(0);
        expect(metrics.maxDrawdown).toBe(0); // Peak equity was 0, dropped to -10. No peak > 0 to calc %.
    });

    it('should handle fees', () => {
        // Buy 1 @ 100. Fee -1.
        // Sell 1 @ 110. Fee -1.
        // PnL = (110 - 100) * 1 + (-1) = 9.
        // Opening fee -1 (unrealized or realized immediately? Code adds it to totalPnL).
        // Total PnL = Opening Fee + Closing PnL.
        // Closing PnL = 10 + (-1) = 9.
        // Total = -1 + 9 = 8.

        const trades: Trade[] = [
            mockTrade(100, 'SOL', 'buy', 100, 1, -1),
            mockTrade(200, 'SOL', 'sell', 110, 1, -1)
        ];

        const metrics = calculateMetrics(trades);

        expect(metrics.totalPnL).toBe(8);
        expect(metrics.winRate).toBe(100); // Closing trade PnL was 9 > 0. Win.
        expect(metrics.profitFactor).toBe(Infinity);
    });

    it('should handle flip position', () => {
        // Long 1 @ 100.
        // Sell 2 @ 110. (Close 1, Open Short 1 @ 110).
        // PnL on close: (110 - 100) * 1 = 10.
        // Total PnL = 10.
        // Position: Short 1 @ 110.

        const trades: Trade[] = [
            mockTrade(100, 'SOL', 'buy', 100, 1),
            mockTrade(200, 'SOL', 'sell', 110, 2)
        ];

        const metrics = calculateMetrics(trades);

        expect(metrics.totalPnL).toBe(10);
        expect(metrics.winRate).toBe(100);
    });

    it('should calculate max drawdown', () => {
        // 1. Win 10. Equity 10. Peak 10.
        // 2. Loss 5. Equity 5. Peak 10. DD 5. % 50%.
        // 3. Loss 2. Equity 3. Peak 10. DD 7. % 70%.

        const trades: Trade[] = [
            mockTrade(100, 'SOL', 'buy', 100, 1),
            mockTrade(200, 'SOL', 'sell', 110, 1), // +10

            mockTrade(300, 'SOL', 'buy', 110, 1),
            mockTrade(400, 'SOL', 'sell', 105, 1), // -5

            mockTrade(500, 'SOL', 'buy', 105, 1),
            mockTrade(600, 'SOL', 'sell', 103, 1)  // -2
        ];

        const metrics = calculateMetrics(trades);

        expect(metrics.totalPnL).toBe(3);
        expect(metrics.maxDrawdown).toBe(70); // (10 - 3) / 10 = 0.7
    });
});
