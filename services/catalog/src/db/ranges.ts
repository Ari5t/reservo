import { customType } from 'drizzle-orm/pg-core';

/** Half-open integer range `[start, end)`, e.g. minutes after local midnight. */
export const int4range = customType<{ data: [number, number]; driverData: string }>({
  dataType: () => 'int4range',
  toDriver: ([start, end]) => `[${start},${end})`,
  fromDriver: (value) => {
    const [start, end] = value.slice(1, -1).split(',').map(Number);
    return [start!, end!];
  },
});

export interface Period {
  start: Date;
  end: Date;
}

/** Half-open timestamp range `[start, end)`. */
export const tstzrange = customType<{ data: Period; driverData: string }>({
  dataType: () => 'tstzrange',
  toDriver: ({ start, end }) => `[${start.toISOString()},${end.toISOString()})`,
  fromDriver: (value) => {
    const [start, end] = value
      .slice(1, -1)
      .split(',')
      .map((part) => new Date(part.replace(/"/g, '')));
    return { start: start!, end: end! };
  },
});
