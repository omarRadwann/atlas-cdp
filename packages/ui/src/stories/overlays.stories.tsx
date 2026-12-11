/**
 * WHAT   Stories for overlays: Dialog, Sheet, Popover, Tooltip and DropdownMenu.
 * TOPIC  Storybook: interactive overlays; focus management checks by hand.
 */
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../components/button.tsx';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from '../components/dialog.tsx';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../components/dropdown-menu.tsx';
import { Popover, PopoverContent, PopoverTrigger } from '../components/popover.tsx';
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '../components/sheet.tsx';
import { Tooltip } from '../components/tooltip.tsx';

const meta = { title: 'Primitives/Overlays' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const DialogStory: Story = {
  name: 'Dialog',
  render: () => (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="danger">Delete segment</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Delete “VIP Dubai”?</DialogTitle>
        <DialogDescription>This cannot be undone.</DialogDescription>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button variant="danger">Delete</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
};
export const SheetStory: Story = {
  name: 'Sheet',
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline">Open details</Button>
      </SheetTrigger>
      <SheetContent>
        <SheetTitle className="font-semibold">Customer details</SheetTitle>
        <SheetDescription className="text-sm text-muted-foreground">
          Slides in from the end side (right in LTR, left in RTL).
        </SheetDescription>
      </SheetContent>
    </Sheet>
  ),
};
export const PopoverStory: Story = {
  name: 'Popover',
  render: () => (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline">Filters</Button>
      </PopoverTrigger>
      <PopoverContent>Filter content goes here.</PopoverContent>
    </Popover>
  ),
};
export const TooltipStory: Story = {
  name: 'Tooltip',
  render: () => (
    <Tooltip content="Copies the customer id">
      <Button variant="outline">Hover or focus me</Button>
    </Tooltip>
  ),
};
export const DropdownMenuStory: Story = {
  name: 'DropdownMenu',
  render: () => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline">Actions</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuLabel>Segment</DropdownMenuLabel>
        <DropdownMenuItem>Duplicate</DropdownMenuItem>
        <DropdownMenuItem>Rename</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled>Delete</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  ),
};
