import type { ComponentProps, ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { TabsList, TabsTrigger, Tabs as TabsRoot } from '@/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import type { AgentStatus } from '../domain/types';
import { statusText } from './text';

/** Side by side: they share the width on a phone and keep their own size on a computer. */
export const Actions = ({ className, ...rest }: ComponentProps<'div'>) => <div className={cn('mt-3 flex flex-wrap items-center gap-2 max-lg:*:[a]:flex-auto max-lg:*:[button]:flex-auto', className)} {...rest} />;

interface Choices<Id extends string> { label: string; options: readonly (readonly [Id, ReactNode])[]; value: Id; onChange: (id: Id) => void }

/** Two or three choices of which one is always on. */
export function Segmented<Id extends string>({ label, options, value, onChange }: Choices<Id>) {
  return (
    <ToggleGroup type="single" spacing={1} className="h-8 max-w-full overflow-x-auto rounded-md border bg-cell px-1 [scrollbar-width:none] max-lg:h-10" aria-label={label} value={value} onValueChange={(id) => { if (id) onChange(id as Id); }}>
      {options.map(([id, text]) => <ToggleGroupItem key={id} value={id} className="h-6 rounded-sm px-2 text-[13px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground data-[state=on]:bg-selected data-[state=on]:text-foreground max-lg:h-8 max-lg:px-2.5">{text}</ToggleGroupItem>)}
    </ToggleGroup>
  );
}

/** Tabs over a part of a panel; `children` is what the chosen tab shows. */
export function Tabbed<Id extends string>({ label, options, value, onChange, children }: Choices<Id> & { children: ReactNode }) {
  return (
    <TabsRoot value={value} onValueChange={(id) => onChange(id as Id)} className="gap-3">
      <TabsList aria-label={label} className="w-full">{options.map(([id, text]) => <TabsTrigger key={id} value={id}>{text}</TabsTrigger>)}</TabsList>
      {children}
    </TabsRoot>
  );
}

/** One card of the side panel. The last one fills what is left of its height. */
export const Panel = ({ className, ...rest }: ComponentProps<'section'>) => <section className={cn('rounded-xl border bg-card p-4 lg:last:flex-auto', className)} {...rest} />;
export const Title = ({ className, ...rest }: ComponentProps<'h2'>) => <h2 className={cn('text-lg leading-tight font-bold tracking-tight text-balance', className)} {...rest} />;
export const Hint = ({ className, ...rest }: ComponentProps<'p'>) => <p className={cn('mt-1.5 text-[13px] text-muted-foreground', className)} {...rest} />;
export const Notice = ({ error, className, ...rest }: ComponentProps<'p'> & { error?: boolean }) => <p className={cn('mt-2.5 text-[13px]', error ? 'text-danger' : 'text-pass', className)} {...rest} />;
export const Empty = ({ children }: { children: ReactNode }) => <p className="px-1 py-2 text-sm text-muted-foreground">{children}</p>;

/** One of several choices, with the round button in front. */
const option = 'flex cursor-pointer gap-2.5 rounded-lg border bg-cell px-3.5 py-3 text-[13px] leading-snug text-muted-foreground transition-colors hover:border-strong [&_strong]:mb-0.5 [&_strong]:text-sm [&_button]:mt-0.5 [&_strong]:block [&_strong]:font-semibold [&_strong]:text-foreground';
/** Choosing on an approval card, and choosing anywhere else. */
export const approvalOptionClass = `${option} has-data-[state=checked]:border-primary has-data-[state=checked]:bg-primary-soft has-data-[state=checked]:text-primary-ink has-data-[state=checked]:[&_strong]:text-foreground`;
export const optionClass = `${option} has-data-[state=checked]:border-strong has-data-[state=checked]:bg-selected [&_button]:text-pass`;
export const scrollBox = 'overflow-auto rounded-lg border bg-cell p-3 font-sans text-sm wrap-anywhere whitespace-pre-wrap';

export function Status({ status, className }: { status: AgentStatus; className?: string }) {
  return (
    <Badge variant="ghost" className={cn('rounded-sm font-medium', status === 'working' ? 'bg-running text-on-running' : status === 'waiting' ? 'border-primary bg-primary-soft text-primary-ink' : ['error', 'limit'].includes(status) ? 'border-danger text-danger' : 'px-0 text-muted-foreground', className)}>{statusText(status)}</Badge>
  );
}
