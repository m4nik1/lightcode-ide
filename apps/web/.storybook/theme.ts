import { create } from 'storybook/theming';
import type { ThemeId } from '../src/context/useTheme';

export const systemTheme = (): ThemeId =>
  window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'novus';

const fonts = {
  fontBase: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "SF Pro", system-ui, sans-serif',
  fontCode: 'ui-monospace, "SF Mono", Menlo, monospace',
};

// Storybook's own chrome can't read CSS variables, so these repeat the
// palettes in src/index.css.
export const storybookThemes = {
  novus: create({
    base: 'dark',
    brandTitle: 'Novus · base-mira',
    ...fonts,
    colorPrimary: '#e79b65',
    colorSecondary: '#c4652a',
    appBg: '#0b1414',
    appContentBg: '#0b1414',
    appPreviewBg: '#0b1414',
    appBorderColor: 'rgba(246, 233, 200, 0.12)',
    appBorderRadius: 8,
    barBg: '#111c1c',
    barTextColor: '#a9a496',
    barSelectedColor: '#f0ae7f',
    barHoverColor: '#f0ae7f',
    textColor: '#f4efe3',
    textMutedColor: '#a9a496',
    inputBg: '#111c1c',
    inputBorder: 'rgba(246, 233, 200, 0.18)',
    inputTextColor: '#f4efe3',
  }),
  light: create({
    base: 'light',
    brandTitle: 'Novus · base-mira',
    ...fonts,
    colorPrimary: '#c4652a',
    colorSecondary: '#a4501c',
    appBg: '#f6f6f3',
    appContentBg: '#f6f6f3',
    appPreviewBg: '#f6f6f3',
    appBorderColor: 'rgba(16, 34, 33, 0.11)',
    appBorderRadius: 8,
    barBg: '#ffffff',
    barTextColor: '#56625f',
    barSelectedColor: '#a4501c',
    barHoverColor: '#a4501c',
    textColor: '#102221',
    textMutedColor: '#56625f',
    inputBg: '#ffffff',
    inputBorder: 'rgba(16, 34, 33, 0.22)',
    inputTextColor: '#102221',
  }),
  dark: create({
    base: 'dark',
    brandTitle: 'Novus · base-mira',
    ...fonts,
    colorPrimary: '#ffffff',
    colorSecondary: '#e4e4e7',
    appBg: '#09090b',
    appContentBg: '#09090b',
    appPreviewBg: '#09090b',
    appBorderColor: 'rgba(255, 255, 255, 0.12)',
    appBorderRadius: 8,
    barBg: '#111113',
    barTextColor: '#a1a1aa',
    barSelectedColor: '#ffffff',
    barHoverColor: '#ffffff',
    textColor: '#fafafa',
    textMutedColor: '#a1a1aa',
    inputBg: '#111113',
    inputBorder: 'rgba(255, 255, 255, 0.17)',
    inputTextColor: '#fafafa',
  }),
};
