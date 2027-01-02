import { addons } from 'storybook/manager-api';
import { storybookThemes, systemTheme } from './theme';

addons.setConfig({ theme: storybookThemes[systemTheme()] });
