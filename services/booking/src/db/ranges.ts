import { customType } from 'drizzle-orm/pg-core';

export interface Period {
  start: Date;
  end: Date;
}

// shortcut: second copy of the tstzrange type (Catalog has the first); move it to a shared package on a third user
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
