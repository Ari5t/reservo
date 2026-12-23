import { missingItems } from './missing';

const court = { id: 'c1', archivedAt: null };
const service = { resourceIds: ['c1'], archivedAt: null };

describe('missingItems', () => {
  it('lists everything for a new venue', () => {
    expect(missingItems({ resources: [], services: [], openingHours: [] })).toEqual([
      'courts',
      'services',
      'hours',
    ]);
  });

  it('lists nothing for a complete venue', () => {
    expect(missingItems({ resources: [court], services: [service], openingHours: [{}] })).toEqual(
      [],
    );
  });

  it('counts only active services on an active court', () => {
    const old = { id: 'c2', archivedAt: '2026-01-01T00:00:00Z' };
    const venue = { resources: [court, old], openingHours: [{}] };
    expect(missingItems({ ...venue, services: [{ ...service, resourceIds: ['c2'] }] })).toEqual([
      'services',
    ]);
    expect(
      missingItems({ ...venue, services: [{ ...service, archivedAt: '2026-01-01T00:00:00Z' }] }),
    ).toEqual(['services']);
    expect(missingItems({ ...venue, resources: [old], services: [service] })).toEqual([
      'courts',
      'services',
    ]);
  });
});
