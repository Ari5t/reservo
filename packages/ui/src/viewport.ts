// Story viewports. Every story of a responsive part picks one, so no size leaks between stories.
const options = {
  phone: { name: 'Phone', styles: { width: '375px', height: '720px' } },
  console: { name: 'Console', styles: { width: '1280px', height: '720px' } },
};

export const wide = {
  globals: { viewport: { value: 'console' } },
  parameters: { viewport: { options } },
};

/**
 * Also tag the story `tags: ['narrow']`, which makes the visual suite shoot it at this width.
 * The tag must be written in the story: Storybook's index does not see one that is spread in.
 */
export const narrow = {
  globals: { viewport: { value: 'phone' } },
  parameters: { viewport: { options } },
};
