/** A time field cannot say `24:00`, so `00:00` as an end means midnight at the end of the day. */
export const endTime = (field: string): string => (field === '00:00' ? '24:00' : field);
