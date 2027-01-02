import { useEffect, useState, type ComponentProps } from 'react';
import type { Preview } from '@storybook/react-vite';
import { DocsContainer } from '@storybook/addon-docs/blocks';
import { addons } from 'storybook/preview-api';
import './preview.css';
import { TooltipProvider } from '@/components/ui/tooltip';
import { queryClient, resetServer } from '../stories/mocks/trpc';
import { isThemeId, type ThemeId } from '../src/context/useTheme';
import { applyTheme, onThemeChosen } from './colorScheme';
import { storybookThemes, systemTheme } from './theme';

// Browsers omit crypto.randomUUID on plain-HTTP hosts (such as a tailnet IP).
if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID !== 'function') {
  let seq = 0;
  Object.defineProperty(globalThis.crypto, 'randomUUID', {
    value: () => `story-${Date.now().toString(16)}-${(++seq).toString(16)}`,
  });
}

// A theme picked on the Settings page moves the toolbar too.
onThemeChosen((theme) => {
  addons.getChannel().emit('updateGlobals', { globals: { theme } });
});

function ThemedDocs(props: ComponentProps<typeof DocsContainer>) {
  const [theme, setTheme] = useState<ThemeId>(() => {
    const globals = new URLSearchParams(location.search).get('globals') ?? '';
    const theme = /theme:(\w+)/.exec(globals)?.[1];
    return isThemeId(theme) ? theme : systemTheme();
  });

  useEffect(() => {
    const channel = addons.getChannel();
    const update = ({ globals }: { globals: { theme?: string } }) => {
      if (isThemeId(globals.theme)) setTheme(globals.theme);
    };
    channel.on('globalsUpdated', update);
    return () => channel.off('globalsUpdated', update);
  }, []);

  applyTheme(theme);
  return <DocsContainer {...props} theme={storybookThemes[theme]} />;
}

const preview: Preview = {
  initialGlobals: { theme: systemTheme() },
  globalTypes: {
    theme: {
      description: 'Theme',
      toolbar: {
        icon: 'mirror',
        dynamicTitle: true,
        items: [
          { value: 'novus', title: 'Novus' },
          { value: 'light', title: 'Light' },
          { value: 'dark', title: 'Dark' },
        ],
      },
    },
  },
  parameters: {
    layout: 'padded',
    backgrounds: { disable: true },
    controls: { expanded: true },
    docs: { container: ThemedDocs },
  },
  beforeEach: ({ parameters }) => {
    resetServer(parameters.server);
    queryClient.clear();
  },
  decorators: [
    (Story, { globals }) => {
      applyTheme(isThemeId(globals.theme) ? globals.theme : 'novus');
      return (
        <TooltipProvider delay={150}>
          <div className="font-sans text-[13px] text-fg">
            <Story />
          </div>
        </TooltipProvider>
      );
    },
  ],
};

export default preview;
