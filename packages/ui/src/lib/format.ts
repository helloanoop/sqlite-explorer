const exact = new Intl.NumberFormat('en-US');
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

/** 1204 → "1,204" */
export const formatCount = (value: number) => exact.format(value);

/** 1204 → "1.2K" */
export const formatCompact = (value: number) => compact.format(value);

export const plural = (count: number, noun: string) => `${formatCount(count)} ${noun}${count === 1 ? '' : 's'}`;
