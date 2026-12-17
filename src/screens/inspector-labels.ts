import type { BlockType, ChartType, DataType, Flag, Place, Size } from '../../shared-code/app'
/** English labels of the model's enums; the UI and the written spec pass them through t(). */
export const dataNames: Record<DataType, string> = {
  text: 'Text',
  longtext: 'Long text',
  number: 'Number',
  currency: 'Currency',
  percent: 'Percent',
  date: 'Date',
  time: 'Time',
  datetime: 'Date and time',
  email: 'Email',
  phone: 'Phone',
  url: 'Web link',
  status: 'Status',
  select: 'Choice',
  boolean: 'Yes or no',
  image: 'Image',
  file: 'File',
  user: 'Person',
  address: 'Address',
  rating: 'Rating',
  tags: 'Tags',
  password: 'Password',
}
export const placeNames: Record<Place, string> = {
  toolbar: 'Toolbar',
  row: 'Each row',
  open: 'Row click',
  item: 'Item click',
  bulk: 'Selected rows',
  footer: 'Footer',
}
export const sizeNames: Record<Size, string> = {
  full: 'Full width',
  'two-thirds': 'Two thirds',
  half: 'Half',
  third: 'Third',
  quarter: 'Quarter',
}
export const chartNames: Record<ChartType, string> = {
  bar: 'Bar',
  line: 'Line',
  area: 'Area',
  pie: 'Pie',
  donut: 'Donut',
  funnel: 'Funnel',
  stacked: 'Stacked bars',
}
export const flagLabels: Record<Flag, string> = {
  required: 'Required',
  readonly: 'Read-only',
  unique: 'Unique',
  filter: 'Filter',
  sort: 'Sort',
  search: 'Search',
  dimension: 'Dimension',
  hidden: 'Hidden',
}
/** The flags that mean something for the items of a block; flags already set are shown as well. */
export function flagsFor(type: BlockType): Flag[] {
  if (type === 'table' || type === 'list') return ['filter', 'sort', 'search', 'hidden']
  if (type === 'form') return ['required', 'unique', 'readonly']
  if (type === 'chart') return ['dimension']
  return []
}
/** What the items of a block are called: the heading, the add button and the name of a new item. */
export function itemWords(type: BlockType): [string, string, string] {
  if (type === 'table') return ['Columns', 'Add column', 'Column']
  if (type === 'kpi' || type === 'chart') return ['Measures', 'Add measure', 'Measure']
  if (type === 'tabs') return ['Tabs', 'Add tab', 'Tab']
  if (type === 'filters') return ['Filters', 'Add filter', 'Filter']
  return ['Fields', 'Add field', 'Field']
}
/** Behaviours offered as one-click settings. Names stay English: the wireframe looks them up by name. */
export const commonSettings = [
  'Search',
  'Filters',
  'Sort',
  'Pagination',
  'Date range',
  'Group by',
  'Refresh',
  'Empty state',
]
