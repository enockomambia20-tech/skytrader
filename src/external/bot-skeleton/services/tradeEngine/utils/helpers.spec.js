jest.mock('@/components/shared', () => ({
    findValueByKeyRecursively: jest.fn(),
    formatTime: jest.fn(),
    getRoundedNumber: jest.fn(),
    isEmptyObject: jest.fn(),
}));
jest.mock('@/constants/backend-error-messages', () => ({ getLocalizedErrorMessage: jest.fn() }));
jest.mock('@/external/bot-skeleton/constants', () => ({ config: jest.fn() }));
jest.mock('@deriv-com/translations', () => ({ localize: text => text }));
jest.mock('../../../utils/observer', () => ({ observer: { emit: jest.fn() } }));
jest.mock('./broadcast', () => ({ error: jest.fn() }));

import { getDirection, resolveBothContractType } from './helpers';

describe('resolveBothContractType', () => {
    const createTradeEngine = (proposals = [], ticks = [1, 2]) => ({
        options: { contractTypes: ['CALL', 'PUT'] },
        data: { proposals },
        getPurchaseReference: () => 'current',
        getTicks: jest.fn().mockResolvedValue(ticks),
    });

    it('selects the current proposal with the higher payout', async () => {
        const tradeEngine = createTradeEngine([
            { contract_type: 'CALL', purchase_reference: 'old', payout: 20 },
            { contract_type: 'CALL', purchase_reference: 'current', payout: 12 },
            { contract_type: 'PUT', purchase_reference: 'current', payout: 15 },
        ]);

        await expect(resolveBothContractType('both', tradeEngine)).resolves.toBe('PUT');
        expect(tradeEngine.getTicks).not.toHaveBeenCalled();
    });

    it('selects the only valid current proposal', async () => {
        const tradeEngine = createTradeEngine([
            { contract_type: 'CALL', purchase_reference: 'current', error: new Error('unavailable') },
            { contract_type: 'PUT', purchase_reference: 'current', payout: 15 },
        ]);

        await expect(resolveBothContractType('both', tradeEngine)).resolves.toBe('PUT');
        expect(tradeEngine.getTicks).not.toHaveBeenCalled();
    });

    it('uses recent momentum when proposal payouts are tied', async () => {
        const tradeEngine = createTradeEngine(
            [
                { contract_type: 'CALL', purchase_reference: 'current', payout: 15 },
                { contract_type: 'PUT', purchase_reference: 'current', payout: 15 },
            ],
            [100, 102, 101, 103]
        );

        await expect(resolveBothContractType('both', tradeEngine)).resolves.toBe('CALL');
    });

    it('does not resolve Both for non-directional contract pairs', async () => {
        const tradeEngine = createTradeEngine();
        tradeEngine.options.contractTypes = ['ONETOUCH', 'NOTOUCH'];

        await expect(resolveBothContractType('both', tradeEngine)).resolves.toBeNull();
        expect(tradeEngine.getTicks).not.toHaveBeenCalled();
    });

    it('preserves ordinary purchases without reading proposals or ticks', async () => {
        const tradeEngine = createTradeEngine();

        await expect(resolveBothContractType('CALL', tradeEngine)).resolves.toBe('CALL');
        expect(tradeEngine.getTicks).not.toHaveBeenCalled();
    });
});

describe('getDirection', () => {
    it('supports both tick quotes and numeric quote lists', () => {
        expect(getDirection([{ quote: 1 }, { quote: 2 }])).toBe('rise');
        expect(getDirection([2, 1])).toBe('fall');
    });
});
