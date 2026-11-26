import type {LanguageCode} from '../types/sandbox';

export interface Translations {
  appTagline: string;
  navWorkspace: string;
  navDataManager: string;
  navDesktopShell: string;
  newSandbox: string;
  permanentSandboxes: string;
  openWindows: string;
  layoutSingle: string;
  layoutSplit: string;
  layoutGrid: string;
  autoFill: string;
  reload: string;
  inspectData: string;
  closeWindow: string;
  openWindow: string;
  go: string;
  searchPlaceholder: string;
  allGroups: string;
  colSandbox: string;
  colTargetSite: string;
  colCredentials: string;
  colIsolationData: string;
  colLastActive: string;
  colActions: string;
  cookiesLabel: string;
  storageLabel: string;
  cacheLabel: string;
  permanentLabel: string;
  deleteConfirmTitle: string;
  deleteConfirmBody: string;
  cancel: string;
  confirmDelete: string;
  saveChanges: string;
  createSandbox: string;
  editSandbox: string;
  emptySandboxesTitle: string;
  emptySandboxesDesc: string;
  noOpenWindowsTitle: string;
  noOpenWindowsDesc: string;
}

export const COPY: Record<LanguageCode, Translations> = {
  en: {
    appTagline: 'Isolated Sessions',
    navWorkspace: 'Sandbox Browser',
    navDataManager: 'Data Manager',
    navDesktopShell: 'Desktop App',
    newSandbox: 'New Sandbox',
    permanentSandboxes: 'Permanent Sandboxes',
    openWindows: 'Open Windows',
    layoutSingle: 'Single',
    layoutSplit: 'Split 2x',
    layoutGrid: 'Grid 4x',
    autoFill: 'Auto-Fill',
    reload: 'Reload',
    inspectData: 'Inspect',
    closeWindow: 'Hide',
    openWindow: 'Open',
    go: 'Go',
    searchPlaceholder: 'Search sandboxes, URLs, or usernames...',
    allGroups: 'All Groups',
    colSandbox: 'Sandbox Profile',
    colTargetSite: 'Target Website',
    colCredentials: 'Saved Credentials',
    colIsolationData: 'Isolated Storage',
    colLastActive: 'Last Active',
    colActions: 'Actions',
    cookiesLabel: 'Cookies',
    storageLabel: 'Storage',
    cacheLabel: 'Cache',
    permanentLabel: 'Permanent',
    deleteConfirmTitle: 'Permanently Remove Sandbox?',
    deleteConfirmBody:
      'Sandboxes never auto-expire. Removing this sandbox will permanently erase its saved credentials, private cookie jar, localStorage, and cached files.',
    cancel: 'Cancel',
    confirmDelete: 'Remove Permanently',
    saveChanges: 'Save Changes',
    createSandbox: 'Create Sandbox',
    editSandbox: 'Edit Sandbox',
    emptySandboxesTitle: 'No permanent sandboxes yet',
    emptySandboxesDesc:
      'Create an isolated sandbox with website credentials. Each sandbox keeps its own permanent cookies and cache.',
    noOpenWindowsTitle: 'No sandbox windows open',
    noOpenWindowsDesc:
      'Select any permanent sandbox from the sidebar or Data Manager to view its isolated browser session.',
  },
};
