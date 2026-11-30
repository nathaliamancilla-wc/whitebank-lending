'use client';

import { useState } from 'react';
import { Select, type SelectOption } from '@/components/ui/select';

/**
 * One audit-log filter as the console's own choice list (refine-bell-and-filters
 * D3): it keeps its value and submits it through the Select's hidden input, so
 * the page keeps its plain GET form. A value from the address that is not in
 * the list is added, so Apply keeps it.
 */
export function FilterSelect({
  name,
  defaultValue,
  options,
  labelledBy,
  placeholder,
  invalid,
}: {
  name: string;
  defaultValue: string;
  options: SelectOption[];
  labelledBy: string;
  placeholder: string;
  /** The API refused this filter (its message shows under the field). */
  invalid?: boolean;
}) {
  const [value, setValue] = useState(defaultValue);
  const all = defaultValue && !options.some((o) => o.value === defaultValue) ? [...options, { value: defaultValue, label: defaultValue }] : options;
  return <Select name={name} value={value} onChange={setValue} options={all} labelledBy={labelledBy} placeholder={placeholder} invalid={invalid} />;
}
