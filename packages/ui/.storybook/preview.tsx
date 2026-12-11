/**
 * WHAT   Global Storybook setup: styles, theme switch and a text-direction (RTL) toolbar.
 * WHY    Every component must work in dark mode and in Arabic (right-to-left).
 * TOPIC  Storybook decorators and globals; RTL with Radix Direction.
 * HOW    `withThemeByClassName` toggles `.dark` on <html>. Our `withDirection` decorator sets
 *        `dir` on <html> (for CSS) and wraps the story in Radix `Direction.Provider` (for
 *        keyboard direction in menus and tabs). The a11y addon fails a story on violations.
 * SEE    packages/ui/src/styles/tokens.css
 * TRADE-OFF  Setting dir on <html> from a decorator affects the whole preview frame, which is what we want here.
 * SAY IT "Every story is checked in light, dark, LTR and RTL from the toolbar."
 */
import { withThemeByClassName } from '@storybook/addon-themes';
import type { Decorator, Preview } from '@storybook/react-vite';
import { Direction, Tooltip } from 'radix-ui';
import '../src/styles/storybook.css';

const withDirection: Decorator = (Story, context) => {
  const dir = context.globals.direction === 'rtl' ? 'rtl' : 'ltr';
  document.documentElement.setAttribute('dir', dir);
  return (
    <Direction.Provider dir={dir}>
      <Tooltip.Provider>
        <div className="bg-background p-4 text-foreground">
          <Story />
        </div>
      </Tooltip.Provider>
    </Direction.Provider>
  );
};

const preview: Preview = {
  decorators: [withThemeByClassName({ themes: { light: '', dark: 'dark' }, defaultTheme: 'light' }), withDirection],
  globalTypes: {
    direction: {
      description: 'Text direction',
      toolbar: {
        title: 'Direction',
        icon: 'globe',
        dynamicTitle: true,
        items: [
          { value: 'ltr', title: 'LTR (English)' },
          { value: 'rtl', title: 'RTL (Arabic)' },
        ],
      },
    },
  },
  initialGlobals: { direction: 'ltr' },
  parameters: { a11y: { test: 'error' } },
};

export default preview;
