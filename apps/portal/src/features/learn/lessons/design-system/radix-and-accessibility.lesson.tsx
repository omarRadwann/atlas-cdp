/**
 * WHAT   Lesson: what Radix primitives do for accessibility (focus trap, roving focus, ARIA, Escape),
 *        and the `asChild` (Slot) pattern.
 * WHY    Atlas builds its design system on Radix instead of writing dialogs and menus by hand.
 *        In an interview you must explain what you get "for free" and what is still your job.
 * TOPIC  Design system: headless accessible primitives; WAI-ARIA patterns; Slot / asChild.
 * HOW    The demo uses the REAL @atlas/ui Dialog, Tabs and DropdownMenu. A `focusin` listener on
 *        the document shows which element has focus right now, with its role and name, so you can
 *        watch focus move into the dialog, stay trapped there, and come back to the trigger.
 * TRADE-OFF  Radix gives behaviour and ARIA, not looks; we style it ourselves (the shadcn/ui
 *        pattern). The price is more code we own; the gain is full control of the design.
 * SAY IT "Radix gives us the WAI-ARIA behaviour — focus trap, roving tabindex, Escape, focus return — and we own the styles."
 * SEE    packages/ui/src/components/dialog.tsx, packages/ui/src/components/tabs.tsx, packages/ui/src/components/dropdown-menu.tsx
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import {
  Badge,
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Input,
  Label,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@atlas/ui';
import { ChevronDown } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { Callout, CodeBlock } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';

/** A short, readable description of an element: tag, role, accessible name, tabindex. */
function describe(element: Element | null): string {
  if (!element || element === document.body) return '(nothing: body)';
  const tag = element.tagName.toLowerCase();
  const role = element.getAttribute('role');
  const name = element.getAttribute('aria-label') ?? element.textContent.trim().slice(0, 40);
  const tabIndex = element.getAttribute('tabindex');
  return [
    `<${tag}>`,
    role ? `role="${role}"` : '',
    name ? `"${name}"` : '',
    tabIndex === null ? '' : `tabindex=${tabIndex}`,
  ]
    .filter(Boolean)
    .join(' ');
}

function FocusReadout() {
  const [focused, setFocused] = useState('(nothing yet)');
  const [history, setHistory] = useState<readonly string[]>([]);
  useEffect(() => {
    // focusin bubbles (focus does not), so one listener on the document sees every move,
    // including inside the dialog, which Radix renders in a portal at the end of <body>.
    const onFocus = () => {
      const text = describe(document.activeElement);
      setFocused(text);
      setHistory((h) => [text, ...h].slice(0, 5));
    };
    document.addEventListener('focusin', onFocus);
    return () => document.removeEventListener('focusin', onFocus);
  }, []);
  return (
    <div className="grid gap-1 rounded-md bg-muted p-3 text-sm" aria-live="off">
      <p>
        <strong>Focus now:</strong> <code className="break-all">{focused}</code>
      </p>
      <ol className="ms-5 list-decimal text-xs text-muted-foreground">
        {history.slice(1).map((item, index) => (
          <li key={`${item}-${index}`}>{item}</li>
        ))}
      </ol>
    </div>
  );
}

function Demo() {
  const [lastAction, setLastAction] = useState('none');
  const [name, setName] = useState('Spring buyers');
  const nameId = useId();

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Use only the keyboard. Tab to a control, open it with Enter or Space, use the arrow keys, close with Escape.
        Watch the focus readout.
      </p>
      <FocusReadout />

      <div className="grid gap-2">
        <h3 className="text-sm font-semibold">1. Dialog: focus trap and focus return</h3>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline" className="justify-self-start">
              Rename segment…
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogTitle>Rename segment</DialogTitle>
            <DialogDescription>Tab and Shift+Tab stay inside this dialog. Escape closes it.</DialogDescription>
            <div className="grid gap-1">
              <Label htmlFor={nameId}>Name</Label>
              <Input id={nameId} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">Cancel</Button>
              </DialogClose>
              <DialogClose asChild>
                <Button onClick={() => setLastAction(`renamed to "${name}"`)}>Save</Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-2">
        <h3 className="text-sm font-semibold">2. Tabs: one tab stop, arrow keys inside (roving tabindex)</h3>
        <Tabs defaultValue="rules">
          <TabsList aria-label="Segment views">
            <TabsTrigger value="rules">Rules</TabsTrigger>
            <TabsTrigger value="preview">Preview</TabsTrigger>
            <TabsTrigger value="history">History</TabsTrigger>
          </TabsList>
          <TabsContent value="rules" className="text-sm">
            Rules panel. Only the active tab has tabindex=0; the others have -1.
          </TabsContent>
          <TabsContent value="preview" className="text-sm">
            Preview panel. Arrow Left/Right moved focus here (mirrored in RTL).
          </TabsContent>
          <TabsContent value="history" className="text-sm">
            History panel. Home and End jump to the first and last tab.
          </TabsContent>
        </Tabs>
      </div>

      <div className="grid gap-2">
        <h3 className="text-sm font-semibold">3. Menu: arrow keys, typeahead, onSelect</h3>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="justify-self-start">
              Actions <ChevronDown aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuLabel>Segment</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => setLastAction('duplicate')}>Duplicate</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setLastAction('export')}>Export CSV</DropdownMenuItem>
            <DropdownMenuItem disabled>Archive (disabled)</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setLastAction('delete')}>Delete</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <p className="text-sm" aria-live="polite">
        Last action: <Badge tone="primary">{lastAction}</Badge>
      </p>
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>
        Widgets like dialogs, menus and tabs have a defined keyboard and ARIA contract in the{' '}
        <strong>WAI-ARIA Authoring Practices</strong>. Getting every detail right by hand is slow and easy to break.{' '}
        <strong>Radix</strong> primitives implement the contract and ship no styles. Atlas wraps them with Tailwind
        classes in <code>packages/ui</code>.
      </p>
      <h3>What you get</h3>
      <ul>
        <li>
          <strong>Dialog</strong>: focus moves inside on open, Tab is trapped, Escape closes, focus returns to the
          trigger, the page behind is hidden from screen readers (<code>aria-hidden</code>) and does not take pointer
          events, and <code>role=&quot;dialog&quot;</code>, <code>aria-modal</code> and the title/description links are
          set.
        </li>
        <li>
          <strong>Tabs</strong>: <code>role=&quot;tablist&quot;</code>, <code>tab</code>, <code>tabpanel</code>,{' '}
          <code>aria-controls</code>, and a <strong>roving tabindex</strong>: the list is one Tab stop, arrows move
          inside.
        </li>
        <li>
          <strong>DropdownMenu</strong>: <code>role=&quot;menu&quot;</code>, arrow keys, typeahead, disabled items
          skipped, <code>onSelect</code> fires for Enter, Space and click alike.
        </li>
      </ul>
      <h3>What is still your job</h3>
      <ul>
        <li>Give every dialog a title, every icon button a label, every input a label.</li>
        <li>Visible focus styles and enough colour contrast.</li>
        <li>Choosing the right widget: a menu is for actions, a select is for a value.</li>
      </ul>
      <h3>asChild and Slot</h3>
      <p>
        <code>DialogTrigger</code> renders a <code>&lt;button&gt;</code>. If you put our <code>Button</code> inside, you
        get a button inside a button (invalid HTML). With <code>asChild</code> the trigger renders its child instead and{' '}
        <strong>merges</strong> its props, handlers and ref into it.
      </p>
      <CodeBlock
        title="Composition with asChild"
        highlight={[1, 5]}
        code={`<DialogTrigger asChild>
  <Button variant="outline">Rename…</Button>   {/* one <button>, with Radix's onClick, aria-* and ref */}
</DialogTrigger>

<Button asChild>
  <Link to="/segments/new">New segment</Link>  {/* a real link that looks like a button */}
</Button>`}
      />
      <Callout tone="pitfall">
        A <code>&lt;div onClick&gt;</code> is not a button: it is not focusable, Enter and Space do nothing, and screen
        readers do not announce it as a control. Use a real <code>&lt;button&gt;</code>; the lint rules in this repo
        (jsx-a11y) reject the div version.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'design-system/radix-and-accessibility',
  track: 'design-system',
  order: 3,
  title: 'Radix and accessibility',
  summary:
    'Radix primitives give dialogs, tabs and menus the right keyboard behaviour and ARIA. asChild lets them render your own element.',
  sayIt:
    'We use headless Radix primitives for the hard accessibility behaviour — focus trap, roving tabindex, Escape and focus return — and keep the styling in our own cva components.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    { path: 'packages/ui/src/components/dialog.tsx', note: 'Radix Dialog wrapped with styles; the title is required.' },
    { path: 'packages/ui/src/components/tabs.tsx', note: 'Tabs as compound components.' },
    { path: 'packages/ui/src/components/dropdown-menu.tsx', note: 'Menu items use onSelect, not onClick.' },
    { path: 'packages/ui/src/components/button.tsx', note: '`asChild` renders Radix `Slot.Root`.' },
  ],
  questions: [
    {
      q: 'What does a focus trap do in a modal dialog, and what else must a modal handle?',
      a: 'A focus trap keeps Tab and Shift+Tab inside the dialog while it is open, so keyboard users cannot reach the page behind it. On open, focus moves into the dialog, usually to the first field. Escape must close it, and on close focus must return to the element that opened it. The dialog needs role="dialog", aria-modal and an accessible name from its title. The rest of the page should be inert for screen readers.',
      pocket: 'Move focus in, trap Tab, close on Escape, return focus, name the dialog.',
    },
    {
      q: 'What is a roving tabindex?',
      a: 'It is the pattern for composite widgets like tab lists, toolbars and menus. Only one item in the group has tabindex="0"; the others have tabindex="-1". So the whole group is one Tab stop, and arrow keys move focus between items, updating which one is 0. This keeps keyboard navigation short on pages with many widgets. Radix Tabs and menus implement it for us.',
      pocket: 'One Tab stop per widget; arrow keys move inside it.',
    },
    {
      q: 'What does asChild do, and why is it useful?',
      a: 'asChild tells a component to render its single child instead of its own element. Radix Slot merges the props, event handlers, class names and ref of the component into that child. It lets a DialogTrigger use our styled Button without nesting buttons, and lets a Button render a router Link. The HTML stays valid and semantic, and the styling stays in one place.',
      pocket: 'asChild merges a component’s behaviour into your element instead of wrapping it.',
    },
    {
      q: 'Why choose a headless library like Radix instead of a styled one like MUI?',
      a: 'A headless library gives behaviour and accessibility but no visual design. That fits a product with its own design system and tokens, because nothing has to be overridden. A styled library is faster to start but fighting its theme for a custom look is costly. With Radix plus our own cva components, the code is ours and matches the tokens. The trade-off is that we maintain the styles ourselves.',
      pocket: 'Headless gives accessible behaviour without a look we would have to fight.',
    },
  ],
});
