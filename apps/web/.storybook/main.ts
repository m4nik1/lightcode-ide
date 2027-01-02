import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
  stories: ['../stories/**/*.stories.tsx'],
  addons: ['@storybook/addon-docs', '@storybook/addon-a11y'],
  framework: {
    name: '@storybook/react-vite',
    options: { builder: { viteConfigPath: '.storybook/vite.config.mts' } },
  },
  storySorts: [
    {
      order: [
        'Overview',
        'Foundations',
        ['Colors', 'Typography', 'Shape', 'Icons'],
        'Primitives',
        [
          'Button',
          'Textarea',
          'Kbd',
          'Separator',
          'Skeleton',
          'Tooltip',
          'Dropdown menu',
          'Context menu',
          'Dialog',
          'Alert dialog',
          'Confirm dialog',
          'Shimmer',
        ],
        'Chat',
        'Sidebar',
        'Settings',
        'App',
      ],
    },
  ],
  core: { disableTelemetry: true },
};

export default config;
