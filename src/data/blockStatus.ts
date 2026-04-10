export type BlockStatus = 'completed' | 'in-complete' | 'cancelled' | 'pending';

export const STATUS_COLORS: Record<BlockStatus, string> = {
    'completed': '#ff0af7',  // ✅ 6 digit
    'in-complete': '#1f4093',  // ✅ 6 digit
    'cancelled': '#8E8E93',  // ✅ 6 digit
    'pending': '#effa7a',  // ✅ 6 digit
};