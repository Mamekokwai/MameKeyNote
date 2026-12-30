export {
  AppShell,
  type AppShellProps,
  type AppViewTab,
  type AutostartBridge,
  type AutostartStatus,
  type KeypressTrackerBridge,
  type MigratePortableResult,
  type PortableStatus,
  type ResolveObsidianPathResult,
  type SaveToVaultOptions,
  type SaveToVaultResult,
} from "./components/AppShell.js";
export {
  TopBar,
  type TopBarProps,
  type SaveStatus,
  type CopyCodeBlockMode,
} from "./components/TopBar.js";
export { ModifierBar, type ModifierBarProps } from "./components/ModifierBar.js";
export { KeyboardView, type KeyboardViewProps } from "./components/KeyboardView.js";
export {
  BindingSidebar,
  type BindingSidebarProps,
} from "./components/BindingSidebar.js";
export {
  CategoryPicker,
  type CategoryPickerProps,
} from "./components/CategoryPicker.js";
export {
  LayerOverviewPanel,
  type LayerOverviewPanelProps,
} from "./components/LayerOverviewPanel.js";
export {
  StackedKeymapView,
  type StackedKeymapViewProps,
  type StackedKeyClickContext,
} from "./components/StackedKeymapView.js";
export {
  KeyBindingPopover,
  type KeyBindingPopoverProps,
  type PopoverSavePayload,
  type PopoverSaveResult,
} from "./components/KeyBindingPopover.js";
export {
  ExportImageModal,
  type ExportImageModalProps,
  type ExportImageParams,
  type ExportLayerScope,
} from "./components/ExportImageModal.js";
export {
  KleImportModal,
  type KleImportModalProps,
} from "./components/KleImportModal.js";
export { SettingsView, type SettingsViewProps } from "./components/SettingsView.js";
export {
  KeycapGridDesigner,
  type KeycapGridDesignerProps,
} from "./components/KeycapGridDesigner.js";
export {
  GlobalSearchModal,
  type GlobalSearchModalProps,
} from "./components/GlobalSearchModal.js";
export {
  AboutView,
  type AboutViewProps,
  type AboutDiagnosticsContext,
} from "./components/AboutView.js";
export {
  ReferenceAppearancePanel,
  type ReferenceAppearancePanelProps,
  type ReferenceAppearanceState,
  type ReferenceAppearancePatch,
} from "./components/ReferenceAppearancePanel.js";
export {
  ReleaseNotesModal,
  CURRENT_RELEASE_NOTES,
  type ReleaseNotesModalProps,
  type CurrentReleaseNotes,
  type ReleaseNoteGroup,
  type ReleaseNoteItem,
} from "./components/ReleaseNotesModal.js";
export {
  ReferenceModeView,
  type ReferenceModeViewProps,
  type ReferenceBounds,
  type ReferenceHotkeyResult,
  type ReferenceEventHandlers,
  type ReferenceModeController,
} from "./components/ReferenceModeView.js";
export {
  OnboardingModal,
  loadOnboardingCompleted,
  markOnboardingCompleted,
  type OnboardingModalProps,
} from "./components/OnboardingModal.js";
export { HistoryView, type HistoryViewProps, type HistoryViewTab } from "./components/HistoryView.js";
export { initActivityStatsStore, updateActivityStats, getActivityStatsSnapshot, clearActivityStatsData } from "./utils/activityStatsStore.js";
export {
  clearActivityHistory,
  computeActivityStats,
  exportActivityHistoryJson,
  loadActivityHistory,
  recordActivityEvent,
  subscribeActivityHistory,
  type ActivityEvent,
  type ActivityEventKind,
  type ActivityHistoryStats,
  type NewActivityEvent,
  type PracticeActivityMeta,
} from "./utils/activityHistory.js";
export { StoreView, type StoreViewProps } from "./components/StoreView.js";
export {
  StoreImportModal,
  type StoreImportModalProps,
  type StoreImportConfirmPayload,
} from "./components/StoreImportModal.js";

export * from "./shared/index.js";
export * from "./theme/presets.js";
export * from "./theme/typography.js";
export * from "./theme/derive.js";
export * from "./theme/themeController.js";
export * from "./utils/categoryColor.js";
export * from "./utils/deviceSettings.js";
export * from "./utils/settingsCatalog.js";
export * from "./utils/settingsStickyLayout.js";
export * from "./utils/imageExport.js";
export * from "./utils/systemFonts.js";
export * from "./i18n/index.js";
export * from "./utils/shortcutStore.js";
export * from "./utils/updateService.js";
export * from "./utils/diagnostics.js";
export * from "./utils/practiceEngine.js";
export * from "./utils/iconMotion.js";
export {
  useSlidingIndicator,
  type SlidingAxis,
} from "./hooks/useSlidingIndicator.js";
export {
  PracticeSessionBar,
  type PracticeSessionBarProps,
  type PracticeFeedback,
} from "./components/PracticeSessionBar.js";
export {
  usePracticeSession,
  type UsePracticeSessionOptions,
  type PracticeSessionState,
} from "./hooks/usePracticeSession.js";
