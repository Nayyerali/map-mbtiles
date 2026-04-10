import { Expression } from '@maplibre/maplibre-react-native';
import { BlockStatus, STATUS_COLORS } from '../data/blockStatus';

export interface BlockStatusItem {
    Unique_ID: string;
    status: BlockStatus;
}

export const buildColorExpression = (
    allBlockIds: string[],
    statusArray: BlockStatusItem[]
): any[] => {
    const statusMap: Record<string, BlockStatus> = {};

    allBlockIds.forEach(id => {
        statusMap[id] = 'pending';
    });

    statusArray.forEach(item => {
        statusMap[item.Unique_ID] = item.status;
    });

    const expression: any[] = ['match', ['get', 'Unique_ID']];
    // ✅ Pehle pending push karo
    Object.entries(statusMap).forEach(([Unique_ID, status]) => {
        if (status === 'pending') {
            expression.push(Unique_ID);
            expression.push(STATUS_COLORS['pending']);
        }
    });

    // ✅ Phir non-pending push karo
    Object.entries(statusMap).forEach(([Unique_ID, status]) => {
        if (status !== 'pending') {
            expression.push(Unique_ID);
            expression.push(STATUS_COLORS[status]);
        }
    });

    expression.push(STATUS_COLORS['pending']); // default fallback


    return expression;
};

