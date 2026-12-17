import { resolveChoice } from './picker';

const services = [
  { id: 's1', resourceIds: ['c1', 'c2'] },
  { id: 's2', resourceIds: ['c3', 'gone'] },
];
const active = new Set(['c1', 'c2', 'c3']);

describe('resolveChoice', () => {
  it('defaults to the first service and court', () => {
    expect(resolveChoice(services, active, {})).toEqual({ serviceId: 's1', resourceId: 'c1' });
  });

  it('keeps a valid request', () => {
    expect(resolveChoice(services, active, { service: 's1', court: 'c2' })).toEqual({
      serviceId: 's1',
      resourceId: 'c2',
    });
  });

  it('ignores a court the service does not offer or that is archived', () => {
    expect(resolveChoice(services, active, { service: 's2', court: 'c1' })?.resourceId).toBe('c3');
    expect(resolveChoice(services, active, { service: 's2', court: 'gone' })?.resourceId).toBe(
      'c3',
    );
  });

  it('ignores an unknown service', () => {
    expect(resolveChoice(services, active, { service: 'nope' })?.serviceId).toBe('s1');
  });

  it('returns undefined when nothing is bookable', () => {
    expect(resolveChoice([], active, {})).toBeUndefined();
    expect(resolveChoice([{ id: 's', resourceIds: ['x'] }], active, {})).toBeUndefined();
  });
});
