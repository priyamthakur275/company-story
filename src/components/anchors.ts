/** Turns a finding's key into a valid page anchor. */
export const problemId = (key: string) => `problem-${key.replace(/[^\w-]+/g, '-')}`
