// Story viewports. Every story of a responsive part picks one, so no size leaks between stories.
const options = {
  phone: { name: 'Phone', styles: { width: '375px', height: '720px' } },
  console: { name: 'Console', styles: { width: '1280px', height: '720px' } },
};

export const wide = {
  globals: { viewport: { value: 'console' } },
  parameters: { viewport: { options } },
};

/** The `narrow` tag also makes the visual suite shoot the story at this width. */
export const narrow = {
  tags: ['narrow'],
  globals: { viewport: { value: 'phone' } },
  parameters: { viewport: { options } },
};
