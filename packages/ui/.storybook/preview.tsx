import type { Decorator, Preview } from '@storybook/react-vite';
import { I18nProvider } from 'react-aria-components';
import '../src/tokens/tokens.css';
import './preview.css';

const withTheme: Decorator = (Story, context) => {
  document.documentElement.setAttribute('data-theme', String(context.globals['theme']));
  return <Story />;
};

// Fixed locale so month and weekday names do not depend on the machine.
const withLocale: Decorator = (Story) => (
  <I18nProvider locale="en-US">
    <Story />
  </I18nProvider>
);

const preview: Preview = {
  decorators: [withTheme, withLocale],
  initialGlobals: { theme: 'light' },
  globalTypes: {
    theme: {
      description: 'Color theme',
      toolbar: {
        title: 'Theme',
        icon: 'circlehollow',
        items: ['light', 'dark'],
        dynamicTitle: true,
      },
    },
  },
  parameters: {
    layout: 'centered',
    a11y: { test: 'error' },
  },
};

export default preview;
