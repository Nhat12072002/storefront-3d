/**
 * The admin kit: the pieces every admin page is built from, in the store's drawing-sheet language.
 *
 *   <AdminPageHeader section="orders" title="Orders" lead="…" actions={…} />
 *   const query = ORDER_LIST.parse(await searchParams);            // defineAdminList, list-query.ts
 *   <FilterBar list={ORDER_LIST} query={query} label="Filter orders" search={…} selects={…} total={…} noun={…} />
 *   <DataTable caption="Orders" columns={COLUMNS} rows={…} rowKey={…} rowHref={…} sort={ORDER_LIST.tableSort(query)} empty={<EmptyState … />} />
 *   <ListFooter list={ORDER_LIST} query={query} result={result} noun={…} />
 *
 * Server-safe unless marked: ConfirmDialog, AdminSaveBar, FilterForm, OneTimeSecretDialog and
 * ScrollFrame are Client Components, and focusWhenSettled runs in the browser only; everything else
 * renders on the server and inside Client Components alike.
 */
export {
  LOCKED_CONTROL_CLASSES,
  LockedNote,
  LockedValues,
  ViewOnlyNote,
  type ViewOnlyNoteProps,
} from "./access-notes";
export { AdminFormSection, type AdminFormSectionProps } from "./admin-form-section";
export {
  AdminPageHeader,
  AdminPageHeaderSkeleton,
  type AdminPageHeaderProps,
  type AdminPageHeaderSkeletonProps,
} from "./admin-page-header";
export { AdminSaveBar, type AdminSaveBarProps } from "./admin-save-bar";
export { CheckboxGroup, type CheckboxGroupProps } from "./checkbox-group";
export { ConfirmDialog, type ConfirmDialogProps } from "./confirm-dialog";
export {
  DataTable,
  DataTableSkeleton,
  type DataTableColumn,
  type DataTableColumnShape,
  type DataTableProps,
  type DataTableSkeletonProps,
} from "./data-table";
export { EmptyState, type EmptyStateProps } from "./empty-state";
export {
  FilterBar,
  type FilterBarProps,
  type FilterOption,
  type FilterSearch,
  type FilterSelect,
} from "./filter-bar";
export { focusWhenSettled, type FocusWhenSettledOptions } from "./focus";
export { formatCount, formatCountNoun, type CountNoun } from "./format";
export { ListFooter, type ListFooterProps } from "./list-footer";
export { AdminListSkeleton, type AdminListSkeletonProps } from "./list-skeleton";
export {
  DEFAULT_PAGE_SIZES,
  defineAdminList,
  LIST_PARAMS,
  LIST_SEARCH_MAX_LENGTH,
  normalizeSearchText,
  pageWindow,
  type AdminList,
  type AdminListOptions,
  type AdminListPatch,
  type AdminListQuery,
  type AdminListResult,
  type FilterSchemas,
  type FilterValues,
  type ListPageWindow,
  type ListSortState,
  type RawSearchParams,
  type SortDirection,
} from "./list-query";
export { OneTimeSecretDialog, type OneTimeSecretDialogProps } from "./one-time-secret-dialog";
export { DefinitionList, Panel, type DefinitionItem, type DefinitionListProps, type PanelProps } from "./panel";
export { ScrollFrame, type ScrollFrameProps } from "./scroll-frame";
export {
  StatGrid,
  StatGridSkeleton,
  StatTile,
  type StatDelta,
  type StatDeltaDirection,
  type StatDeltaTone,
  type StatGridColumns,
  type StatGridProps,
  type StatGridSkeletonProps,
  type StatTileProps,
} from "./stat-tile";
export { StatusBadge, type StatusBadgeProps, type StatusTone } from "./status-badge";
export type { AdminSectionKey } from "@/components/admin/shell/admin-sections";
