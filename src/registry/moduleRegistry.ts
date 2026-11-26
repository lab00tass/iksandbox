import type {Translations} from '../config/i18n';
import type {ModuleId} from '../types/sandbox';

export interface AppModuleDescriptor {
  id: ModuleId;
  getLabel: (copy: Translations) => string;
  description: string;
}

export const MODULE_REGISTRY: AppModuleDescriptor[] = [
  {
    id: 'browser-workspace',
    getLabel: (copy) => copy.navWorkspace,
    description: 'Isolated multi-session browser tabs powered by WebView2.',
  },
  {
    id: 'data-manager',
    getLabel: (copy) => copy.navDataManager,
    description: 'Manage permanent sandboxes, credentials, cookies, and cache.',
  },
];

export function getRegisteredModule(id: ModuleId): AppModuleDescriptor {
  return MODULE_REGISTRY.find((m) => m.id === id) || MODULE_REGISTRY[0];
}
