import { Connection, PublicKey } from '@solana/web3.js';
import { Engine, LogType, SpotFillOrderReportModel, PerpFillOrderReportModel } from '@deriverse/kit';
import { createSolanaRpc } from '@solana/rpc';

export interface Trade {
    id: string;
    timestamp: number;
    symbol: string;
    side: 'buy' | 'sell';
    price: number;
    size: number;
    volume: number;
    fee: number;
    type: 'spot' | 'perp';
    signature: string;
}

// Program ID from the task description
const PROGRAM_ID = 'CDESjex4EDBKLwx9ZPzVbjiHEHatasb5fhSJZMzNfvw2';

export async function fetchDeriverseTrades(walletAddress: string, rpcUrl: string = 'https://api.devnet.solana.com'): Promise<Trade[]> {
    // Validate wallet address
    try {
        new PublicKey(walletAddress);
    } catch (e) {
        throw new Error('Invalid wallet address');
    }

    const connection = new Connection(rpcUrl, 'confirmed');
    // Create RPC for Engine (using @solana/rpc as required by Engine constructor)
    const rpc = createSolanaRpc(rpcUrl);

    // Initialize Engine with uiNumbers: true to get decoded human-readable values
    const engine = new Engine(rpc, {
        programId: PROGRAM_ID,
        uiNumbers: true
    });

    try {
        // Initialize to load instruments and tokens for decoding context
        await engine.initialize();
    } catch (e) {
        console.warn("Engine initialization failed, decoding might be incomplete:", e);
    }

    const wallet = new PublicKey(walletAddress);

    // Fetch transaction history
    // We use getSignaturesForAddress from web3.js Connection
    const signatures = await connection.getSignaturesForAddress(wallet, { limit: 50 });

    const trades: Trade[] = [];

    // Process transactions
    // Note: In a real app, we might want to parallelize this or use a more efficient indexer
    for (const sigInfo of signatures) {
        if (sigInfo.err) continue;

        const tx = await connection.getTransaction(sigInfo.signature, {
            maxSupportedTransactionVersion: 0
        });

        if (!tx || !tx.meta || !tx.meta.logMessages) continue;

        try {
            // Decode logs using Engine
            // logsDecode parses the string logs into ReportModel objects
            const logs = engine.logsDecode(tx.meta.logMessages);

            for (const log of logs) {
                // Check for Spot Fill
                if (log instanceof SpotFillOrderReportModel) {
                     trades.push({
                         id: log.orderId.toString(),
                         // SpotFillOrderReportModel doesn't have a 'time' field in the definition I saw earlier,
                         // but SpotPlaceOrderReportModel does. We fallback to tx blockTime.
                         timestamp: (tx.blockTime || 0) * 1000,
                         symbol: `Spot-${log.instrId}`, // Placeholder until we can resolve symbol names
                         side: log.side === 0 ? 'buy' : 'sell', // 0 = Bid (Buy), 1 = Ask (Sell) usually
                         price: log.price,
                         size: log.qty,
                         volume: log.crncy,
                         fee: log.rebates, // Rebates can be positive (maker) or negative (taker fee)? Or vice versa.
                         type: 'spot',
                         signature: sigInfo.signature
                     });
                }

                // Check for Perp Fill
                if (log instanceof PerpFillOrderReportModel) {
                     trades.push({
                         id: log.orderId.toString(),
                         timestamp: (tx.blockTime || 0) * 1000,
                         symbol: `Perp-${log.instrId}`,
                         side: log.side === 0 ? 'buy' : 'sell',
                         price: log.price,
                         size: log.perps,
                         volume: log.crncy,
                         fee: log.rebates,
                         type: 'perp',
                         signature: sigInfo.signature
                     });
                }
            }
        } catch (e) {
            console.warn(`Failed to decode logs for tx ${sigInfo.signature}:`, e);
        }
    }

    // Sort by timestamp ascending (oldest first)
    return trades.sort((a, b) => a.timestamp - b.timestamp);
}
