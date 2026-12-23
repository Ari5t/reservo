import { mergeAttributes } from './form';

describe('mergeAttributes', () => {
  it('replaces the owned keys, drops an owned empty one and keeps every other key', () => {
    const stored = { city: 'Lisbon', surface: 'clay', parking: true, note: '' };
    expect(mergeAttributes(stored, { city: '', surface: 'hard', indoor: false })).toEqual({
      surface: 'hard',
      parking: true,
      note: '',
      indoor: false,
    });
  });
});
