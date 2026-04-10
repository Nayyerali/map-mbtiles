// src/utils/enrichFeatures.ts

import { BlockStatusItem } from './buildColorExpression';
import { STATUS_COLORS, BlockStatus } from '../data/blockStatus';
import { ParcelFeature } from './extractFeaturesFromMbtiles';

export interface EnrichedFeature extends ParcelFeature {
    properties: ParcelFeature['properties'] & {
        color: string;
        completionStatus: BlockStatus;
    };
}

export const enrichFeaturesWithStatus = (
    features: ParcelFeature[],
    statusArray: BlockStatusItem[]
): EnrichedFeature[] => {

    // Status map banao — O(1) lookup
    const statusMap: Record<string, BlockStatus> = {};
    statusArray.forEach(item => {
        statusMap[item.Unique_ID] = item.status;
    });

    return features.map((feature: any) => {
        const uniqueId = feature.properties['Unique_ID'] ?? '';
        const status = statusMap[uniqueId] ?? 'pending';  // default pending
        const statusColor = STATUS_COLORS[status];

        return {
            ...feature,
            properties: {
                ...feature.properties,
                completionStatus: status,
                statusColor,
            }
        };
    });
};