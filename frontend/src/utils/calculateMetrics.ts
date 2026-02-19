
import { Trade } from './fetchDeriverseTrades';

export interface Metrics {
    totalPnL: number;
    winRate: number;
    profitFactor: number;
    maxDrawdown: number;
    equityCurve: { time: number; equity: number }[];
}

export function calculateMetrics(trades: Trade[]): Metrics {
    let totalPnL = 0;
    let wins = 0;
    let losses = 0;
    let grossProfit = 0;
    let grossLoss = 0;

    let peakEquity = 0;
    let currentEquity = 0;
    let maxDrawdown = 0;

    const equityCurve: { time: number; equity: number }[] = [];

    // Map symbol -> { quantity: number, avgPrice: number }
    // quantity > 0 means Long, quantity < 0 means Short
    const positions: Record<string, { quantity: number, avgPrice: number }> = {};

    // Sort trades by time
    const sortedTrades = [...trades].sort((a, b) => a.timestamp - b.timestamp);

    // Initial equity point
    if (sortedTrades.length > 0) {
        equityCurve.push({ time: sortedTrades[0].timestamp - 1, equity: 0 });
    }

    for (const trade of sortedTrades) {
        const symbol = trade.symbol;
        if (!positions[symbol]) {
            positions[symbol] = { quantity: 0, avgPrice: 0 };
        }

        const position = positions[symbol];
        // tradeQty: positive for buy, negative for sell
        const tradeQty = trade.side === 'buy' ? trade.size : -trade.size;

        // Check if trade closes/reduces position
        // Only if we have a position and trade is in opposite direction
        const isReducing = (position.quantity > 0 && tradeQty < 0) || (position.quantity < 0 && tradeQty > 0);

        if (isReducing) {
            // Calculate closed quantity
            const closedQty = Math.min(Math.abs(position.quantity), Math.abs(tradeQty));

            // Calculate PnL on closed quantity
            let realizedPnL = 0;
            if (position.quantity > 0) { // Closing Long
                // Profit = (Exit - Entry) * Qty
                realizedPnL = (trade.price - position.avgPrice) * closedQty;
            } else { // Closing Short
                // Profit = (Entry - Exit) * Qty
                realizedPnL = (position.avgPrice - trade.price) * closedQty;
            }

            // Add fees to realized PnL
            // Assuming trade.fee is net value (e.g. rebate - cost).
            // If fee is cost (positive), usually we subtract it.
            // But if the input `trade.fee` is "rebates" (income), we add it.
            // Let's assume input `fee` is consistent with PnL direction (positive = profit).
            realizedPnL += trade.fee;

            // Update aggregate stats
            totalPnL += realizedPnL;
            if (realizedPnL > 0) {
                wins++;
                grossProfit += realizedPnL;
            } else {
                losses++; // 0 or negative PnL counts as loss
                grossLoss += Math.abs(realizedPnL);
            }

            // Update remaining position
            const remainingQty = Math.abs(position.quantity) - closedQty;

            if (remainingQty <= 0.00000001) {
                position.quantity = 0;
                position.avgPrice = 0;
            } else {
                // Sign remains same
                position.quantity = position.quantity > 0 ? remainingQty : -remainingQty;
            }

            // Handle flip (e.g. Long 10, Sell 15 -> Short 5)
            const flipQty = Math.abs(tradeQty) - closedQty;
            if (flipQty > 0.00000001) {
                // Open new position with the remaining quantity
                // New Quantity has sign of tradeQty
                const newSideQty = tradeQty > 0 ? flipQty : -flipQty;
                position.quantity = newSideQty;
                position.avgPrice = trade.price;
            }

        } else {
            // Increasing Position (or opening new)
            // Update weighted average price
            // Cost is quantity * price
            const oldQty = position.quantity;
            const oldCost = Math.abs(oldQty) * position.avgPrice;
            const newCost = Math.abs(tradeQty) * trade.price;
            const totalAbsQty = Math.abs(oldQty) + Math.abs(tradeQty);

            if (totalAbsQty > 0.00000001) {
                position.avgPrice = (oldCost + newCost) / totalAbsQty;
            } else {
                position.avgPrice = 0;
            }
            // Update quantity
            position.quantity += tradeQty;

            // Apply fees to equity immediately (unrealized PnL impact or realized expense)
            // Since fees are realized immediately upon trade execution.
            totalPnL += trade.fee;
        }

        // Update Drawdown tracking
        currentEquity = totalPnL;

        // Add point to equity curve
        equityCurve.push({ time: trade.timestamp, equity: currentEquity });

        if (currentEquity > peakEquity) {
            peakEquity = currentEquity;
        }

        const drawdown = peakEquity - currentEquity;

        // % Max Drawdown logic relative to Peak Equity
        // We only calculate % if Peak Equity > 0 to avoid division by zero/negative issues
        if (peakEquity > 0) {
            const ddPct = (drawdown / peakEquity) * 100;
            if (ddPct > maxDrawdown) {
                maxDrawdown = ddPct;
            }
        }
    }

    const totalTrades = wins + losses;
    const winRate = totalTrades > 0 ? (wins / totalTrades) * 100 : 0;
    const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : (grossProfit > 0 ? Infinity : 0);

    return {
        totalPnL,
        winRate,
        profitFactor,
        maxDrawdown,
        equityCurve
    };
}
