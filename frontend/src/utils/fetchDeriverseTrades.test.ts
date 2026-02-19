
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchDeriverseTrades } from './fetchDeriverseTrades';
import { Connection, PublicKey } from '@solana/web3.js';
import { Engine, SpotFillOrderReportModel, PerpFillOrderReportModel } from '@deriverse/kit';

// Mock dependencies
vi.mock('@solana/web3.js', () => {
  const ConnectionMock = vi.fn();
  ConnectionMock.prototype.getSignaturesForAddress = vi.fn();
  ConnectionMock.prototype.getTransaction = vi.fn();

  const PublicKeyMock = vi.fn();

  return {
    Connection: ConnectionMock,
    PublicKey: PublicKeyMock
  };
});

vi.mock('@deriverse/kit', () => {
  const EngineMock = vi.fn();
  EngineMock.prototype.initialize = vi.fn().mockResolvedValue(true);
  EngineMock.prototype.logsDecode = vi.fn();

  return {
    Engine: EngineMock,
    LogType: { spotFillOrder: 11, perpFillOrder: 19 },
    SpotFillOrderReportModel: class {
        constructor(props: any) { Object.assign(this, props); }
    },
    PerpFillOrderReportModel: class {
        constructor(props: any) { Object.assign(this, props); }
    }
  };
});

vi.mock('@solana/rpc', () => ({
  createSolanaRpc: vi.fn()
}));

describe('fetchDeriverseTrades', () => {
  let connectionMock: any;
  let engineMock: any;

  beforeEach(() => {
    vi.clearAllMocks();
    connectionMock = new Connection('http://localhost') as any;
    engineMock = new Engine({} as any);

    // Setup default mocks
    (Connection as any).mockImplementation(() => connectionMock);
    (Engine as any).mockImplementation(() => engineMock);
  });

  it('should fetch and parse spot trades correctly', async () => {
    const walletAddress = '11111111111111111111111111111111';
    const signature = 'signature1';

    // Mock getSignaturesForAddress
    connectionMock.getSignaturesForAddress.mockResolvedValue([
      { signature, err: null }
    ]);

    // Mock getTransaction
    connectionMock.getTransaction.mockResolvedValue({
      blockTime: 1234567890,
      meta: {
        logMessages: ['log1', 'log2']
      }
    });

    // Mock logsDecode to return a SpotFillOrderReportModel
    const spotFill = new SpotFillOrderReportModel({
        instrId: 1,
        orderId: 100n, // Use BigInt if possible, or string/number depending on SDK
        side: 0, // Buy
        price: 50,
        qty: 10,
        crncy: 500, // 50 * 10
        rebates: 0
    });
    // Fix: SpotFillOrderReportModel constructor might not copy props like this in real SDK,
    // but our mock class does. Also verify if orderId is BigInt or number.
    // Based on previous inspection, orderId seemed to be number or BigInt.
    // Let's assume number for simplicity in mock, or BigInt if strict.
    // The inspection showed "offset" constants, implying it reads from buffer.
    // But logsDecode returns instances.

    engineMock.logsDecode.mockReturnValue([spotFill]);

    const trades = await fetchDeriverseTrades(walletAddress);

    expect(trades).toHaveLength(1);
    expect(trades[0]).toEqual({
      id: '100',
      timestamp: 1234567890000,
      symbol: 'Spot-1',
      side: 'buy',
      price: 50,
      size: 10,
      volume: 500,
      fee: 0,
      type: 'spot',
      signature: 'signature1'
    });
  });

  it('should fetch and parse perp trades correctly', async () => {
    const walletAddress = '11111111111111111111111111111111';
    const signature = 'signature2';

    connectionMock.getSignaturesForAddress.mockResolvedValue([
      { signature, err: null }
    ]);

    connectionMock.getTransaction.mockResolvedValue({
      blockTime: 1234567890,
      meta: {
        logMessages: ['log1']
      }
    });

    const perpFill = new PerpFillOrderReportModel({
        instrId: 2,
        orderId: 200n,
        side: 1, // Sell
        price: 100,
        perps: 5,
        crncy: 500,
        rebates: 1
    });

    engineMock.logsDecode.mockReturnValue([perpFill]);

    const trades = await fetchDeriverseTrades(walletAddress);

    expect(trades).toHaveLength(1);
    expect(trades[0]).toEqual({
      id: '200',
      timestamp: 1234567890000,
      symbol: 'Perp-2',
      side: 'sell',
      price: 100,
      size: 5,
      volume: 500,
      fee: 1,
      type: 'perp',
      signature: 'signature2'
    });
  });

  it('should handle errors gracefully', async () => {
     const walletAddress = '11111111111111111111111111111111';
     connectionMock.getSignaturesForAddress.mockRejectedValue(new Error('Network Error'));

     await expect(fetchDeriverseTrades(walletAddress)).rejects.toThrow('Network Error');
  });
});
