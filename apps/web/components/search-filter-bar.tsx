'use client';

import { ListFilter, Loader2, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

type SearchFilterBarProps = Omit<
  React.ComponentProps<'input'>,
  'id' | 'value' | 'onChange' | 'onSubmit' | 'className' | 'children'
> & {
  id: string;
  /** Read by screen readers; the placeholder is the visible hint. */
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Set when a search runs on Enter or the button, not on each keystroke. */
  onSubmit?: () => void;
  isSearching?: boolean;
  /** How many filters are on: the badge on the filter button. */
  activeFilters?: number;
  onClearFilters?: () => void;
  /** The filter controls. Without them there is no filter button. */
  children?: React.ReactNode;
  className?: string;
};

/** The search box of a page, and its filters behind one button. */
export function SearchFilterBar({
  id,
  label,
  value,
  onChange,
  onSubmit,
  isSearching = false,
  activeFilters = 0,
  onClearFilters,
  children,
  className,
  ...inputProps
}: SearchFilterBarProps) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <form
        role="search"
        aria-label={label}
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit?.();
        }}
        className="relative min-w-0 flex-1"
      >
        <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
        <input
          {...inputProps}
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={cn(
            'h-10 w-full rounded-xl border border-border bg-card pl-11 text-[15px] outline-none focus:border-cedar-500 focus:ring-4 focus:ring-cedar-500/15',
            onSubmit ? 'pr-28' : 'pr-4',
          )}
        />
        {onSubmit && (
          <Button
            type="submit"
            size="sm"
            disabled={isSearching}
            className="absolute top-1/2 right-1.5 -translate-y-1/2"
          >
            {isSearching && <Loader2 className="animate-spin" />}
            Search
          </Button>
        )}
      </form>

      {children && (
        <FilterMenu
          activeFilters={activeFilters}
          onClearFilters={onClearFilters}
        >
          {children}
        </FilterMenu>
      )}
    </div>
  );
}

/** The filter button and its popover, alone on a page with no search box. */
export function FilterMenu({
  activeFilters = 0,
  onClearFilters,
  children,
}: Pick<
  SearchFilterBarProps,
  'activeFilters' | 'onClearFilters' | 'children'
>) {
  return (
    <Popover>
      <PopoverTrigger
        aria-label={
          activeFilters ? `Filters, ${activeFilters} active` : 'Filters'
        }
        title="Filters"
        className={cn(
          'relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-card transition-colors outline-none hover:bg-muted focus-visible:ring-4 focus-visible:ring-cedar-500/15',
          activeFilters
            ? 'border-cedar-700 text-cedar-700'
            : 'border-border text-muted-foreground',
        )}
      >
        <ListFilter className="h-4 w-4" />
        {activeFilters > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-cedar-700 px-1 text-[11px] font-semibold text-white tabular-nums">
            {activeFilters}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={16}
        aria-label="Filters"
        className="max-h-(--radix-popover-content-available-height) w-80 max-w-[calc(100vw-2rem)] space-y-4 overflow-y-auto rounded-2xl"
      >
        <div className="flex h-8 items-center justify-between">
          <p className="text-sm font-semibold">Filters</p>
          {onClearFilters && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={!activeFilters}
              onClick={onClearFilters}
            >
              Clear all
            </Button>
          )}
        </div>
        {children}
      </PopoverContent>
    </Popover>
  );
}

/** A named control inside the filter popover. */
export function FilterField({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      {htmlFor ? (
        <Label htmlFor={htmlFor}>{label}</Label>
      ) : (
        <p className="text-sm leading-none font-medium">{label}</p>
      )}
      {children}
    </div>
  );
}

/** The "all" item of a filter select: no slug or enum value has underscores around it. */
export const ALL = '__all__';

/** A filter with one choice from a list, or all of them (undefined). */
export function FilterSelect<T extends string>({
  id,
  label,
  allLabel,
  options,
  value,
  onChange,
}: {
  id: string;
  label: string;
  allLabel: string;
  options: { value: T; label: string }[];
  value: T | undefined;
  onChange: (value: T | undefined) => void;
}) {
  return (
    <FilterField label={label} htmlFor={id}>
      <Select
        value={value ?? ALL}
        onValueChange={(v) => onChange(v === ALL ? undefined : (v as T))}
      >
        <SelectTrigger id={id} className="w-full shadow-none">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{allLabel}</SelectItem>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FilterField>
  );
}
